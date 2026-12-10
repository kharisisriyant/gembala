# AI Provider Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Platform admins manage AI providers, models and the fallback order from the web app; the Telegram bot calls models through one gateway that falls back on failure and records cost per org and per person.

**Architecture:** A new `apps/api/src/llm` module owns four DB tables plus usage, an `LlmGateway.complete()` entry point (profile resolution → ordered fallback → OpenAI-compatible adapter → usage row), and a platform-admin controller at `/api/platform/ai`. The Telegram agent swaps its raw `fetch` for the gateway. A new web page `/platform/ai` has Providers, Models & fallback, and Usage tabs.

**Tech Stack:** NestJS, Drizzle/Postgres, zod (`packages/shared`), nestjs-zod, Jest; React 19, TanStack Query, shadcn/ui, react-i18next.

**Spec:** `docs/superpowers/specs/2026-12-10-ai-provider-management-design.md`

## Global Constraints

- Code style: no semicolons, double quotes, 2-space indent (AGENTS.md).
- Every route gets `@ApiTags`, `@ApiOperation`, a success response DTO, and an `@Api*Response` per domain error; response types live in `packages/shared/src/response-schemas.ts` with `satisfies z.ZodType<T>` and a `createZodDto` class in `apps/api/src/swagger/response-dtos.ts`.
- Services never import `drizzle-orm`; repositories are the only query builders (`apps/api/architecture.md`).
- After changing `packages/shared`, run `pnpm --filter @gembala/shared build` before type-checking api/web.
- All web copy through react-i18next, EN and ID, new namespace `platformAi`.
- API keys never appear in API responses, logs, error strings or `ai_usage` rows; responses expose `apiKeyLast4` only.
- New env var `AI_KEYS_ENCRYPTION_KEY` (32+ chars, optional). Remove `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` everywhere.
- Per-attempt timeout 30 s. Base URLs stored without trailing slash.
- Bot replies stay exactly: `"The AI assistant isn't configured yet."` and `"Sorry, something went wrong. Please try again."`

## Review Focus

1. **Stored key can't be decrypted** (encryption key changed or unset after saving) → that attempt is recorded as an error `"API key unreadable"` and the gateway falls back; it never crashes the bot. Test in Task 5.
2. **Usage insert throws** (DB hiccup) → the reply is still returned. Test in Task 5.
3. **Provider error body echoes request data** → error strings are truncated to 200 chars and must not contain the API key. Test in Task 5.
4. **PATCH provider without `apiKey`** keeps the old key; `apiKey: ""` is rejected by validation. Test in Task 6.
5. **Fallback order with an unknown, duplicate or disabled model id** → 400, order unchanged. Test in Task 6.

---

## File Structure

```
apps/api/src/common/secret-box.ts            AES-256-GCM encrypt/decrypt with a given secret (extracted from Google)
apps/api/src/authz/*                         isPlatformAdmin on AuthContext, @RequirePlatformAdmin, guard branch
apps/api/src/llm/
  llm.schema.ts                              ai_providers, ai_models, ai_profiles, ai_profile_models, ai_usage
  llm.types.ts                               ChatMessage, ToolDef, AssistantMessage, LlmResult, ChatAdapter, ProviderError
  llm-cost.ts                                costFor() + catalog price parsing (pure)
  openai-compatible.adapter.ts               the one ChatAdapter: /chat/completions and /models
  llm.repository.ts                          all queries for the module
  llm-gateway.ts                             LlmGateway.complete()
  llm-admin.service.ts                       providers / models / fallback order / test / catalog
  llm-usage.service.ts                       usage aggregations
  platform-ai.controller.ts                  /api/platform/ai/*
  llm.module.ts                              exports LlmGateway
apps/api/src/telegram/telegram-agent.service.ts   uses LlmGateway
apps/web/src/pages/platform-ai.tsx           page with 3 tabs (split tab bodies into components/platform-ai/* if > ~300 lines)
```

---

### Task 1: Shared SecretBox, Google uses it

**Files:**
- Create: `apps/api/src/common/secret-box.ts`, `apps/api/src/common/secret-box.spec.ts`
- Modify: `apps/api/src/google/google-oauth.service.ts:125-147`

**Interfaces:**
- Produces: `class SecretBox { constructor(secret: string); encrypt(plain: string): string; decrypt(stored: string): string }` — key is `sha256(secret)`, format `iv.tag.ciphertext` base64url, byte-for-byte the current Google format so existing stored tokens still decrypt.

- [ ] **Step 1: Write failing tests** in `secret-box.spec.ts`:
  - `round-trips`: `new SecretBox("x".repeat(32))`, `decrypt(encrypt("sk-abc"))` equals `"sk-abc"`.
  - `different ciphertext each time`: two `encrypt("a")` results differ.
  - `wrong secret throws`: encrypt with `"a".repeat(32)`, decrypt with `"b".repeat(32)` → `toThrow()`.
  - `reads the Google format`: build a ciphertext with the current inline Google code (copy its 4 lines into the test) and assert `SecretBox.decrypt` returns the plaintext.
- [ ] **Step 2:** `cd apps/api && npx jest src/common/secret-box` → FAIL (module not found).
- [ ] **Step 3:** Implement `SecretBox`. In `GoogleOAuthService`, keep public `encrypt`/`decrypt` but delegate to `new SecretBox(config.getOrThrow("GOOGLE_TOKEN_ENCRYPTION_KEY"))` (construct lazily — the env var is optional).
- [ ] **Step 4:** `npx jest src/common src/google` → PASS.
- [ ] **Step 5:** Commit `refactor(api): extract SecretBox from Google OAuth`.

### Task 2: Platform-admin access rule

**Files:**
- Modify: `apps/api/src/authz/auth-context.ts`, `auth-context.service.ts` (+ spec), `decorators.ts`, `permissions.guard.ts`; `apps/api/src/swagger/extensions.ts`, `setup-swagger.ts:49-55`; `apps/api/src/auth/auth.service.ts:54-60`, `auth.controller.ts:35-37`
- Test: `apps/api/src/authz/auth-context.service.spec.ts`, new `apps/api/src/authz/permissions.guard.spec.ts`

**Interfaces:**
- Produces: `AuthContext.isPlatformAdmin: boolean`; `RequirePlatformAdmin()` decorator; `PLATFORM_ADMIN_KEY`; `X_PLATFORM_ADMIN = "x-platform-admin"`.

- [ ] **Step 1: Failing tests.**
  - `AuthContextService.load`: with `PLATFORM_ADMIN_EMAILS=" Boss@x.org , other@y.org"` and a system-admin user `boss@x.org` → `isPlatformAdmin: true`; same email but not system admin → `false`; system admin not listed → `false`. Constructor gains `ConfigService` (second arg).
  - `PermissionsGuard`: handler with `PLATFORM_ADMIN_KEY` metadata and `auth.isPlatformAdmin=false, isSystemAdmin=true` → throws `ForbiddenException("platform admin access required")`; `isPlatformAdmin=true` → `true`.
- [ ] **Step 2:** Run `npx jest src/authz` → FAIL.
- [ ] **Step 3:** Compute `isPlatformAdmin` in `load()` (move the rule from `AuthService.isPlatformAdmin`, delete that private method, read `auth.isPlatformAdmin` in `me()`). Add `RequirePlatformAdmin = () => applyDecorators(SetMetadata(PLATFORM_ADMIN_KEY, true), ApiExtension(X_PLATFORM_ADMIN, true))`; guard checks it before the system-admin branch. Swagger note: `"Requires a **platform admin** (system admin listed in PLATFORM_ADMIN_EMAILS)."` Switch `createOrganizationInvite` to `@RequirePlatformAdmin()` only if `AuthService.createOrganizationInvite` already rejects non-platform-admins (keep the service check either way).
- [ ] **Step 4:** `npx jest src/authz src/auth` and `npx tsc --noEmit -p tsconfig.json` → PASS (fix any `AuthContext` fixtures missing the new field).
- [ ] **Step 5:** Commit `feat(api): platform-admin access rule`.

### Task 3: Schema, migration, env

**Files:**
- Create: `apps/api/src/llm/llm.schema.ts`, migration via `pnpm --filter @gembala/api db:generate` (name it `0023_ai_providers`)
- Modify: `apps/api/src/db/schema.ts` (export), `apps/api/src/config/env.ts`, `apps/api/.env.example`, `docker-compose.prod.yml`

- [ ] **Step 1:** Write the tables exactly as the spec's "Data model" section (names, columns, FKs, cascade rules, `unique(provider_id, model_id)`, `unique(profile_id, position)`, partial unique index on `ai_profiles(is_default) where is_default`, `ai_usage` indexes `(org_id, created_at)` and `(created_at)`). Use `numeric` for prices/cost.
- [ ] **Step 2:** Generate the migration, then append to the generated SQL: `INSERT INTO ai_profiles (name, is_default) VALUES ('Default', true);`
- [ ] **Step 3:** `env.ts`: remove `LLM_*`, add `AI_KEYS_ENCRYPTION_KEY: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(32).optional())` (compose passes unset vars as `""`). `.env.example`: replace the LLM block with a commented `AI_KEYS_ENCRYPTION_KEY=` and one line saying providers are managed at `/platform/ai`. Compose: replace the three `LLM_*` lines with `AI_KEYS_ENCRYPTION_KEY: ${AI_KEYS_ENCRYPTION_KEY}`. Add a test in `apps/api/src/config/env.spec.ts` (create if missing): `validateEnv({...minimalValidEnv, AI_KEYS_ENCRYPTION_KEY: ""}).AI_KEYS_ENCRYPTION_KEY` is `undefined`; a 10-char value throws.
- [ ] **Step 4:** `pnpm db:up && pnpm --filter @gembala/api db:migrate` → applies; `psql ... -c "select name,is_default from ai_profiles"` shows `Default | t`.
- [ ] **Step 5:** Commit `feat(api): AI provider tables`.

### Task 4: Shared request/response schemas

**Files:**
- Modify: `packages/shared/src/schemas.ts`, `packages/shared/src/response-schemas.ts`, `apps/api/src/swagger/response-dtos.ts`

**Interfaces (Produces, exact names):**
- Inputs:
  - `aiProviderCreateSchema = { name: string 1-60 trimmed, baseUrl: url, apiKey: string min 1 }`
  - `aiProviderUpdateSchema` = all optional `{ name, baseUrl, enabled: boolean, apiKey: string min 1 }`
  - `aiModelCreateSchema = { providerId: uuid, modelId: string 1-200, label?: string|null, inputPricePerMtok?: number>=0|null, outputPricePerMtok?: number>=0|null }`
  - `aiModelUpdateSchema` = optional `{ label, inputPricePerMtok, outputPricePerMtok, enabled }`
  - `aiFallbackOrderSchema = { modelIds: uuid[] max 20 }`
  - `aiUsageQuerySchema = { from: YYYY-MM-DD, to: YYYY-MM-DD (inclusive), groupBy?: "org"|"model" default "org" }`
- Responses (type + schema each):
  - `AiProviderResponse { id, name, baseUrl, apiKeyLast4, enabled, createdAt }`
  - `AiProviderTestResponse { ok: boolean, httpStatus: number|null, error: string|null }`
  - `AiCatalogResponse { models: { modelId: string, inputPricePerMtok: number|null, outputPricePerMtok: number|null }[] }`
  - `AiModelResponse { id, providerId, providerName, modelId, label: string|null, inputPricePerMtok: number|null, outputPricePerMtok: number|null, enabled, fallbackPosition: number|null }`
  - `AiFallbackResponse { profileName: string, models: AiModelResponse[] }` (ordered)
  - `AiUsageRow { key: string, label: string, calls: number, errors: number, inputTokens: number, outputTokens: number, costUsd: number, unpricedCalls: number, avgLatencyMs: number }`
  - `AiUsageResponse { from, to, rows: AiUsageRow[] }`
  - `AiOrgUsageResponse { from, to, orgId, orgName, byUser: AiUsageRow[], byModel: AiUsageRow[] }`
- DTO classes `<Name>Dto` for each response; request DTOs via `createZodDto` in Task 6's controller.

- [ ] **Step 1:** Add schemas/types/DTOs. **Step 2:** `pnpm --filter @gembala/shared build && cd apps/api && npx tsc --noEmit -p tsconfig.json` → PASS. **Step 3:** Commit `feat(shared): AI provider schemas`.

### Task 5: LlmGateway, adapter, cost

**Files:**
- Create: `apps/api/src/llm/llm.types.ts`, `llm-cost.ts` (+ spec), `openai-compatible.adapter.ts` (+ spec), `llm.repository.ts`, `llm-gateway.ts` (+ spec), `llm.module.ts`
- Modify: `apps/api/src/app.module.ts` (import `LlmModule`)

**Interfaces:**
- Consumes: `SecretBox` (Task 1); tables (Task 3).
- Produces (in `llm.types.ts`):
  - `ChatMessage`, `ToolCall`, `AssistantMessage { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }`, `ToolDef` — move the shapes now in `telegram-agent.service.ts:55-70`.
  - `LlmResult = { ok: true; message: AssistantMessage } | { ok: false; reason: "not_configured" | "all_failed" }`
  - `ProviderTarget { name: string; baseUrl: string; apiKey: string }`
  - `ProviderUsage { inputTokens: number | null; outputTokens: number | null; costUsd: number | null }`
  - `class ProviderError extends Error { constructor(message: string, readonly httpStatus: number | null) }`
  - `interface ChatAdapter { chat(t: ProviderTarget, modelId: string, req: { messages: ChatMessage[]; tools?: ToolDef[] }): Promise<{ message: AssistantMessage; usage: ProviderUsage }>; listModels(t: ProviderTarget): Promise<AiCatalogResponse["models"]> }`
  - `CHAT_ADAPTER` injection token; `AI_SECRET_BOX` token → `SecretBox | null` (null when `AI_KEYS_ENCRYPTION_KEY` unset).
  - `LlmGateway.complete(req, ctx: { orgId: string; userId: string; feature: "telegram" }): Promise<LlmResult>`
  - `llm-cost.ts`: `costFor(usage: ProviderUsage, prices: { input: number | null; output: number | null }): { costUsd: number | null; source: "provider" | "price" | null }`; `perTokenToPerMtok(v: unknown): number | null` (accepts number or numeric string, ×1e6, null otherwise).
  - Repository (used by Tasks 5–7): `fallbackChain(): Promise<{ aiModelId, modelId, inputPrice, outputPrice, providerName, baseUrl, apiKeyEnc }[]>` — default profile, `position` asc, model and provider enabled; `insertUsage(row)`.

- [ ] **Step 1: Failing tests.**
  - `llm-cost.spec.ts`: provider cost `0.0021` wins over prices → `{ 0.0021, "provider" }`; no provider cost, tokens 1000/500, prices 3/15 per Mtok → `0.0105, "price"`; one price missing → `{ null, null }`; `perTokenToPerMtok("0.000003")` → `3`; `perTokenToPerMtok(undefined)` → `null`.
  - `openai-compatible.adapter.spec.ts` (mock `global.fetch`): posts to `https://r.test/v1/chat/completions` with `Authorization: Bearer sk-1` and body `{ model, messages, tools }`; maps `usage.prompt_tokens/completion_tokens/cost`; non-2xx `500` body `"boom sk-1 ..."` → throws `ProviderError` with `httpStatus 500`, message ≤ 200 chars and **not containing `"sk-1"`**; 2xx without `choices[0].message` → `ProviderError("empty response", 200)`; `listModels` maps `data[].id` and `pricing.prompt/completion` per token.
  - `llm-gateway.spec.ts` (fake adapter, mocked repo, real `SecretBox`):
    - empty chain → `{ ok: false, reason: "not_configured" }`, adapter not called.
    - secret box null → `not_configured`.
    - first model throws `ProviderError("x", 502)`, second succeeds → `ok: true`, two `insertUsage` calls: `{status:"error", httpStatus:502, modelId:"m1"}` then `{status:"ok", modelId:"m2", orgId, userId, feature:"telegram", costSource:"provider"}`.
    - all throw → `{ ok: false, reason: "all_failed" }`, one usage row per model.
    - **Review Focus 1:** first model's `apiKeyEnc` encrypted under another secret → row `{status:"error", error:"API key unreadable", httpStatus:null}`, falls back to second.
    - **Review Focus 2:** `insertUsage` rejects → result still `ok: true`.
- [ ] **Step 2:** `npx jest src/llm` → FAIL.
- [ ] **Step 3:** Implement. Adapter uses `AbortSignal.timeout(30_000)`; timeouts/network errors become `ProviderError(reason, null)`. Strip any occurrence of the key from error text before truncating. Gateway measures `latency_ms` with `Date.now()` around each attempt, logs `LLM attempt failed: <provider>/<model> <status> <reason>` via Nest `Logger`. `LlmModule` exports `LlmGateway` and provides `CHAT_ADAPTER` → `OpenAiCompatibleAdapter`.
- [ ] **Step 4:** `npx jest src/llm` → PASS.
- [ ] **Step 5:** Commit `feat(api): LLM gateway with fallback and usage recording`.

### Task 6: Admin endpoints — providers, models, fallback order

**Files:**
- Create: `apps/api/src/llm/llm-admin.service.ts` (+ spec), `apps/api/src/llm/platform-ai.controller.ts`
- Modify: `llm.repository.ts`, `llm.module.ts`

**Interfaces:**
- Consumes: `RequirePlatformAdmin` (Task 2), schemas (Task 4), `ChatAdapter`, `AI_SECRET_BOX` (Task 5).
- Produces routes under `@Controller("platform/ai")`, `@ApiTags("Platform AI")`, every handler `@RequirePlatformAdmin()` (put it on the class):
  `GET/POST /providers`, `PATCH/DELETE /providers/:id`, `POST /providers/:id/test`, `GET /providers/:id/catalog`, `GET/POST /models`, `PATCH/DELETE /models/:id`, `GET /fallback`, `PUT /fallback`.
  (The spec's `/profiles/default` paths become `/fallback` — only one profile exists and the UI never names it; rename when tiers land.)

- [ ] **Step 1: Failing service tests** (mock repo, fake adapter, real `SecretBox`):
  - create provider stores `apiKeyEnc` that decrypts to the key, `apiKeyLast4 = "3f2a"` for `"sk-...3f2a"`, `baseUrl` `"https://r.test/v1/"` saved as `"https://r.test/v1"`; response has no `apiKey`/`apiKeyEnc` property.
  - create when secret box is null → `ServiceUnavailableException("AI_KEYS_ENCRYPTION_KEY is not set")`.
  - duplicate provider name / duplicate `(providerId, modelId)` → `ConflictException` (repo throws unique violation `23505`).
  - **Review Focus 4:** update without `apiKey` does not pass `apiKeyEnc` to the repo; `aiProviderUpdateSchema.safeParse({ apiKey: "" }).success === false`.
  - **Review Focus 5:** `setFallback(["a","a"])`, unknown id, or a disabled model → `BadRequestException`; repo `replaceFallback` not called. Valid list calls `replaceFallback(profileId, ids)` which writes positions 0..n-1 in one transaction.
  - test provider: adapter `listModels` resolves → `{ ok: true, httpStatus: 200, error: null }`; throws `ProviderError("bad key", 401)` → `{ ok: false, httpStatus: 401, error: "bad key" }`.
  - unknown id on any `:id` route → `NotFoundException`.
- [ ] **Step 2:** `npx jest src/llm/llm-admin` → FAIL.
- [ ] **Step 3:** Implement service, repository methods and controller with full Swagger (`ApiNotFoundResponse`, `ApiConflictResponse`, `ApiBadRequestResponse`, `ApiServiceUnavailableResponse` where thrown; `ApiNoContentResponse` + `@HttpCode(204)` on deletes).
- [ ] **Step 4:** `npx jest src/llm && npx tsc --noEmit -p tsconfig.json` → PASS. Boot the API; `curl -s localhost:3000/api/docs-json | jq '[.paths[][]] | length'` grows by 12.
- [ ] **Step 5:** Commit `feat(api): platform AI provider and model management`.

### Task 7: Usage endpoints

**Files:**
- Create: `apps/api/src/llm/llm-usage.service.ts` (+ spec)
- Modify: `llm.repository.ts`, `platform-ai.controller.ts`

**Interfaces:**
- Produces: `GET /platform/ai/usage?from&to&groupBy` → `AiUsageResponse`; `GET /platform/ai/usage/orgs/:orgId?from&to` → `AiOrgUsageResponse`.
- Row semantics: `calls` = rows with `status="ok"`; `errors` = `status="error"`; tokens and `costUsd` summed over all rows (null cost counts 0); `unpricedCalls` = ok rows with null cost; `avgLatencyMs` over ok rows, rounded. `to` is inclusive (`created_at < to + 1 day`). Rows sorted by `costUsd` desc.
- Keys/labels: by org → `orgId` / org name; by model → `providerName/modelId` for both; by user → `userId` / `"<name> (<email>)"`, `userId` null → key `"deleted"`, label `"Deleted user"`.

- [ ] **Step 1: Failing service tests:** maps repo aggregates (numeric strings) to numbers; `from > to` → `BadRequestException`; range over 366 days → `BadRequestException`; unknown org → `NotFoundException`; null user row maps to `"Deleted user"`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement; aggregation is SQL `GROUP BY` in the repository. **Step 4:** PASS + tsc. **Step 5:** Commit `feat(api): AI usage reporting`.

### Task 8: Telegram bot uses the gateway

**Files:**
- Modify: `apps/api/src/telegram/telegram-agent.service.ts` (+ spec), `telegram.service.ts:138-141` (+ spec), `telegram.module.ts` (import `LlmModule`)

**Interfaces:**
- Consumes: `LlmGateway.complete`, types from `llm.types.ts`.
- Produces: `TelegramAgentService.processMessage(auth, chatId, text): Promise<string>` (unchanged signature); `isConfigured` removed.

- [ ] **Step 1: Failing tests** (`telegram-agent.service.spec.ts`, gateway mocked):
  - gateway `{ ok:false, reason:"not_configured" }` → returns `"The AI assistant isn't configured yet."` and history for the chat stays empty.
  - `{ ok:false, reason:"all_failed" }` → `"Sorry, something went wrong. Please try again."`
  - tool loop: first result has `tool_calls`, second plain → gateway called twice, each with `{ orgId: auth.orgId, userId: auth.userId, feature: "telegram" }`.
  - `telegram.service.spec.ts`: drop `isConfigured` cases; linked chat → reply is whatever `processMessage` returns.
- [ ] **Step 2:** `npx jest src/telegram` → FAIL.
- [ ] **Step 3:** Replace `ConfigService`/`callLlm`/`fetch` with the gateway; delete local message types in favour of `llm.types.ts`; remove the `isConfigured` branch from `TelegramService.handleFreeText`.
- [ ] **Step 4:** `npx jest && npx tsc --noEmit -p tsconfig.json`; `grep -rn "LLM_\|OPENROUTER" apps/api/src docker-compose.prod.yml apps/api/.env.example` → no output.
- [ ] **Step 5:** Commit `feat(api): Telegram bot calls models through LlmGateway`.

### Task 9: Web page `/platform/ai`

**Files:**
- Create: `apps/web/src/pages/platform-ai.tsx` (tab bodies may go in `apps/web/src/components/platform-ai/{providers,models,usage}-tab.tsx`), `apps/web/src/i18n/locales/{en,id}/platform-ai.json`
- Modify: `apps/web/src/lib/queries.ts`, `apps/web/src/lib/auth.tsx` (add `RequirePlatformAdmin` beside `RequireSystemAdmin`, using `me?.isPlatformAdmin`), `apps/web/src/App.tsx` (route), `apps/web/src/components/app-sidebar.tsx` (item `nav.platformAi`, icon `Bot`, shown only when `me?.isPlatformAdmin`), `apps/web/src/i18n/index.ts` (register `platformAi`), `locales/{en,id}/common.json` (`nav.platformAi`: "AI providers" / "Penyedia AI")

**Interfaces:**
- Consumes: Task 4 types and Task 6–7 routes.
- Produces hooks in `queries.ts`: `useAiProviders`, `useCreateAiProvider`, `useUpdateAiProvider`, `useDeleteAiProvider`, `useTestAiProvider`, `useAiCatalog(providerId)` (enabled only when a provider is picked), `useAiModels`, `useCreateAiModel`, `useUpdateAiModel`, `useDeleteAiModel`, `useAiFallback`, `useSetAiFallback`, `useAiUsage({from,to,groupBy})`, `useAiOrgUsage(orgId,{from,to})`. Query keys under `["platform-ai", ...]`; mutations invalidate `["platform-ai"]`.

- [ ] **Step 1:** Hooks + guard + route + sidebar + i18n registration.
- [ ] **Step 2:** Providers tab: table (name, base URL, `••••{last4}`, enabled switch, Test, Edit, Delete-with-confirm). Add/Edit dialog; API key field is password type, empty on edit with hint "Leave blank to keep the current key". Test shows a toast with ok / `httpStatus` + error.
- [ ] **Step 3:** Models & fallback tab: ordered fallback list with up/down/remove, saved via `useSetAiFallback`; all-models table with prices shown as `$3.00 / $15.00 per 1M` (or "—"), enabled switch, "Add to fallback", Edit, Delete. Add-model dialog: pick provider → combobox from `useAiCatalog` (prices prefilled) with free-text fallback when the catalog call fails.
- [ ] **Step 4:** Usage tab: range select (7 / 30 / 90 days, default 30) and By organization / By model toggle; table columns calls, errors, tokens in/out, cost (`$4.12`, append `*` with a tooltip when `unpricedCalls > 0`), avg latency. Clicking an org opens a sheet with `byUser` and `byModel` tables from `useAiOrgUsage`.
- [ ] **Step 5:** `pnpm --filter @gembala/web exec tsc --noEmit` (or the web package's typecheck/build script) → PASS; every key exists in both `en` and `id` files (`diff <(jq -r 'paths|join(".")' en/platform-ai.json) <(jq -r 'paths|join(".")' id/platform-ai.json)` → empty).
- [ ] **Step 6:** Run the app (`pnpm dev`), sign in as a platform admin, add a provider, test it, add a model from the catalog, put it in the fallback list, send the bot a message from a linked chat, and confirm a row appears in Usage. Sign in as a non-platform org admin: no sidebar item, `/platform/ai` shows Forbidden, `GET /api/platform/ai/providers` → 403.
- [ ] **Step 7:** Commit `feat(web): platform AI providers page`.
