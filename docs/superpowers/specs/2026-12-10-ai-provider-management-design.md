# AI Provider Management — Design

Status: Approved for planning
Date: 2026-12-10

## Context

The Telegram bot's AI assistant (`apps/api/src/telegram/telegram-agent.service.ts`)
calls one OpenAI-compatible Chat Completions endpoint configured by three env
vars (`LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`, commit `b092a35`). Changing
provider or model needs an env edit and a restart; there is no fallback when
the provider fails, and the per-call cost the provider returns (`usage.cost`)
is thrown away.

There is one bot for the whole platform, shared by every organization, so AI
configuration is platform-wide. A *platform admin* is an org admin
(`isSystemAdmin`) whose email is listed in `PLATFORM_ADMIN_EMAILS`
(`AuthService.isPlatformAdmin`); today that only gates the organization-invite
form.

## Intent

The platform admin wants to run the AI assistant like an operator:

1. **Compare cost** — see what each model actually costs, and what each
   organization and each person in it costs, to pick the default model and to
   price paid tiers later.
2. **Fallback** — when the main model fails, the bot answers with the next
   model instead of "something went wrong".
3. **Paid vs free orgs (later)** — different orgs will use different models.
   This design makes that a small follow-up; it does not build it.
4. **Dynamic** — add/remove providers and models from the web app, with no
   code change, env edit or deploy.

## Goals

- A platform-admin-only page to manage providers (base URL + API key), models,
  and the ordered fallback list.
- Every AI call made for a user is recorded with org, user, model, tokens, cost,
  outcome and latency.
- A usage view: cost per org, per person within an org, and per model, over a
  date range.
- The bot tries models in fallback order until one succeeds.

## Non-goals

- Assigning profiles to orgs, paid/free tiers, billing, quotas or spend limits.
- Per-org API keys (orgs bringing their own key).
- Provider types that are not OpenAI Chat Completions–compatible (native
  Anthropic, Gemini). The adapter seam allows them later; only one adapter is
  built now.
- Streaming, prompt caching, changing the bot's tools or prompt.

## Anti-goals

- API keys readable after saving — not in API responses, logs, error messages
  or usage rows.
- Any org admin (non-platform-admin) seeing or changing AI config or other
  orgs' usage.
- Silent fallback: a failed attempt must still be visible in usage.
- The bot breaking when the AI config is empty — it must keep giving the
  existing "assistant isn't configured yet" reply.

## Approaches considered

- **A. DB-backed config behind one `llm` module in the API (chosen).** Tables
  for providers, models, profiles and usage; one entry point the bot calls,
  which resolves the profile, walks the fallback list, talks to the provider
  and records usage. All inside gembala; per-person cost is natural because
  the caller already knows the user; tiers later are one `org → profile` column.
- **B. Self-hosted AI proxy (e.g. LiteLLM).** Fallback and cost tracking for
  free, but another service to run and secure, its admin UI lives outside
  gembala, and it tracks cost by key, not by gembala users — per-person cost
  would still need our own records.
- **C. Env vars / config file.** Rejected: not dynamic, needs a restart.

The user picked **A**.

## Design

### Data model (new `llm` module, `llm.schema.ts`, one migration)

```
ai_providers
  id uuid pk
  name text unique not null            -- "ariaseta", "openrouter"
  base_url text not null               -- https://router.ariaseta.com/v1 (no trailing slash)
  api_key_enc text not null            -- AES-256-GCM, see "Secrets"
  api_key_last4 text not null          -- for display only
  enabled boolean not null default true
  created_at, updated_at

ai_models
  id uuid pk
  provider_id uuid fk → ai_providers (cascade)
  model_id text not null               -- id sent to the provider, e.g. "claude-sonnet-5"
  label text                           -- optional display name
  input_price_per_mtok  numeric(12,6)  -- USD per 1M input tokens, nullable
  output_price_per_mtok numeric(12,6)  -- USD per 1M output tokens, nullable
  enabled boolean not null default true
  created_at, updated_at
  unique (provider_id, model_id)

ai_profiles
  id uuid pk
  name text unique not null            -- "Default" (seeded by the migration)
  is_default boolean not null          -- exactly one true (partial unique index)
  created_at, updated_at

ai_profile_models                      -- the ordered fallback list
  profile_id uuid fk → ai_profiles (cascade)
  model_id  uuid fk → ai_models (cascade)
  position int not null
  pk (profile_id, model_id), unique (profile_id, position)

ai_usage                               -- one row per attempt, success or failure
  id uuid pk
  created_at timestamptz not null default now()
  org_id  uuid fk → organizations (cascade)
  user_id uuid fk → users (set null)   -- the person the call was made for
  feature text not null                -- "telegram" (only caller today)
  provider_name text not null          -- snapshotted: rows survive provider/model deletion
  model_id text not null               -- snapshotted provider model id
  ai_model_id uuid fk → ai_models (set null)
  status text not null                 -- "ok" | "error"
  error text                           -- short reason, never contains the key
  http_status int
  input_tokens int, output_tokens int
  cost_usd numeric(14,8)               -- null when unknown
  cost_source text                     -- "provider" | "price" | null
  latency_ms int not null
  index (org_id, created_at), index (created_at)
```

Profiles exist now with only the seeded "Default", so paid/free tiers later
are: add profiles, add `organizations.ai_profile_id` (null → default). Only the
profile resolution inside `LlmGateway` changes.

### The `llm` module's interface to the rest of the API

One deep entry point; callers never see providers, fallback or usage:

```ts
// LlmGateway
complete(
  request: { messages: ChatMessage[]; tools?: ToolDef[] },   // OpenAI chat shape
  ctx: { orgId: string; userId: string; feature: "telegram" },
): Promise<LlmResult>

type LlmResult =
  | { ok: true; message: AssistantMessage }                  // content + tool_calls
  | { ok: false; reason: "not_configured" | "all_failed" }
```

Behaviour behind it:

1. Resolve the profile for `ctx.orgId` (today: the default profile) and its
   models in `position` order, skipping disabled models and models whose
   provider is disabled.
2. Empty list → `{ ok: false, reason: "not_configured" }`.
3. For each model: call the provider adapter, time it, write one `ai_usage`
   row (ok or error), return on the first success.
4. **Fallback on any failure** — network error, timeout (30 s per attempt),
   any non-2xx (402/403/404/429/5xx all mean "this model can't serve this
   now"), or a 2xx body without `choices[0].message`. Each failed attempt is
   recorded and logged (status + short reason, never the key).
5. All attempts failed → `{ ok: false, reason: "all_failed" }`.

**Cost:** use the provider's `usage.cost` when present; otherwise
`prompt_tokens × input price + completion_tokens × output price` when both
prices are set; otherwise null. `cost_source` records which.

- Ariaseta's docs state every response reports `usage.cost` in USD, with no
  request flag needed. Its `/models` lists prices per token.
- OpenRouter's catalog `pricing.prompt` / `pricing.completion` are per-token
  USD strings.
- The catalog parser multiplies per-token prices by 1,000,000 to fill the
  per-1M columns.
- *Builder's call:* the adapter sends no provider-specific usage flag, since
  unknown parameters can be rejected by other providers. When a provider
  omits `usage.cost`, the configured prices cover it. The usage view shows
  "—" for null cost, so a missing price is visible rather than counted as $0.

**Adapter seam (internal):** `OpenAiCompatibleAdapter.chat(provider, modelId,
request) → { message, usage } | throws ProviderError(httpStatus, reason)`.
One adapter today; it posts to `${base_url}/chat/completions` with
`Authorization: Bearer <key>`. Unit tests replace it with a fake to test
fallback order, usage recording and cost calculation without HTTP.

Usage writes must not fail the reply: a failed insert is logged and swallowed.

### Telegram bot changes

- `TelegramAgentService` drops `ConfigService`/`fetch`/`LLM_*` and calls
  `LlmGateway.complete(..., { orgId: auth.orgId, userId: auth.userId, feature: "telegram" })`
  once per tool-loop round. Each round gets the full fallback list.
- `isConfigured` goes away; `TelegramService` uses `reason: "not_configured"`
  to send the existing "assistant isn't configured yet" reply and
  `"all_failed"` for the existing "something went wrong" reply.
- Remove `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` from `env.ts`,
  `.env.example` and `docker-compose.prod.yml`. Config lives only in the DB;
  after deploy, the platform admin adds the provider on the new page.

### Secrets

Extract the AES-256-GCM `encrypt`/`decrypt` in
`GoogleOAuthService` into one shared helper that takes the key, used by both
Google and `llm`. AI keys use a new required-when-used env var
`AI_KEYS_ENCRYPTION_KEY` (32+ chars) — separate from the Google key so either
can be rotated alone. If it is unset, the providers endpoints refuse writes
with a clear error and the gateway reports `not_configured`.

API responses expose only `apiKeyLast4`. Updating a provider without a new key
keeps the old one.

### Access

New `@RequirePlatformAdmin()` decorator in `authz/decorators.ts` (with its own
Swagger extension), enforced by the existing permissions guard using the same
rule as `AuthService.isPlatformAdmin`, which moves into `authz` so both use one
implementation. All `llm` endpoints use it.

### HTTP API (`/api/platform/ai/...`, all platform-admin, all in Swagger)

| Method | Path | Purpose |
|---|---|---|
| GET | `/providers` | list (no keys) |
| POST | `/providers` | create (name, baseUrl, apiKey) |
| PATCH | `/providers/:id` | edit name/baseUrl/enabled, optional new apiKey |
| DELETE | `/providers/:id` | delete (cascades its models) |
| POST | `/providers/:id/test` | `GET {baseUrl}/models` with the key → ok / error + status |
| GET | `/providers/:id/catalog` | the provider's `/models` list: id + prices when given, for "add model" |
| GET | `/models` | list with provider name |
| POST | `/models` | add (providerId, modelId, label?, prices?) |
| PATCH | `/models/:id` | edit label/prices/enabled |
| DELETE | `/models/:id` | delete |
| GET | `/profiles/default` | ordered model list |
| PUT | `/profiles/default/models` | replace the ordered list (array of model ids) |
| GET | `/usage?from&to&groupBy=org\|model` | totals: calls, errors, input/output tokens, cost |
| GET | `/usage/orgs/:orgId?from&to` | per person and per model within one org |

Request/response schemas go in `packages/shared` per AGENTS.md. Catalog
parsing is best effort: read `data[].id` and, when present, prices from the
known shapes (ariaseta/OpenRouter `pricing`), converted to per-1M-token USD.

### Web page (`/platform/ai`, platform admins only)

Sidebar entry visible only when `me.isPlatformAdmin`. Three tabs; all copy in
a new `platformAi` i18n namespace, EN and ID.

```
Providers
  ariaseta    https://router.ariaseta.com/v1   ••••3f2a   enabled  [Test] [Edit]
  openrouter  https://openrouter.ai/api/v1     ••••91bc   enabled  [Test] [Edit]
  [+ Add provider]

Models & fallback
  Fallback order (Default)
    1. claude-sonnet-5   ariaseta     $3.00 / $15.00 per 1M   [↑][↓][Remove]
    2. gpt-5-mini        ariaseta     $0.25 / $2.00           [↑][↓][Remove]
  All models
    [+ Add model]  → pick provider → pick from its catalog or type an id
    model id · provider · prices · enabled · [Add to fallback] [Edit] [Delete]

Usage                                       [Last 30 days ▾]
  By organization     calls  errors  tokens in/out   cost
    GKI Pondok Indah   412     3     1.2M / 180k     $4.12   →
  By model            calls  errors  avg latency     cost
  Org detail (→): per person (name, email, calls, cost) and per model
```

## Left to the builder

- Whether the gateway caches the resolved profile or reads it per call (per
  call is fine at current volume).
- Exact error-reason strings and the usage date-range presets.
- Seed data: optional demo provider/model rows for local dev (no real key).
