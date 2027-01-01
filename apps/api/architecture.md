# apps/api architecture

Conventions for this NestJS + Drizzle backend. See
`docs/superpowers/specs/2026-09-25-backend-schema-repository-refactor-design.md`
for the one-time migration plan that brought existing modules to this
shape; this file is the standing reference for new/changed code.

## Module folder layout

Each feature is a folder under `src/`:

```
members/
  members.module.ts            # DI wiring: controller + service + repository
  members.controller.ts        # HTTP layer: routing, request/response, guards
  members.service.ts           # business logic
  members.service.spec.ts      # unit tests for the service (mocked repository)
  members.repository.ts        # all Drizzle queries for this module
  members.schema.ts            # this module's pgTable defs + enums + relations
  dto.ts                       # request DTOs (createZodDto), if shared across files; otherwise
                               # declared as small classes at the top of the controller
  member-relationships.service.ts      # sub-feature: same pattern, own repo
  member-relationships.service.spec.ts
  member-relationships.repository.ts
```

A sub-feature within a module (e.g. `member-relationships`,
`attendance`) gets its own `service.ts` + `repository.ts` pair rather
than being folded into the parent module's files.

Cross-cutting, not a feature module:

```
swagger/
  setup-swagger.ts             # builds + serves the OpenAPI document (called from app.setup.ts, not in production)
  extensions.ts                # x-* vendor-extension keys shared with authz/decorators.ts
  response-dtos.ts             # createZodDto classes for every response type (docs only)
```

Top-level, alongside `src/`:

```
apps/api/
  src/
  test/
    jest-e2e.json              # e2e Jest config (separate from unit test config)
    setup-test-db.ts           # resets/migrates the test DB, imported by e2e specs
    members.e2e-spec.ts        # HTTP-level tests per module, one file per module
    groups.e2e-spec.ts
    ...
```

## Layer responsibilities

**Controller** — HTTP concerns only: route definitions, param/body
parsing via DTOs, guards/decorators, and the Swagger decorators that
document each route (see [API documentation](#api-documentation-swagger)).
No business logic, no DB access.

**Service** — business logic: scope and permission checks, validation
beyond DTO shape, orchestration across repositories/other services,
mapping repository rows to response DTOs, opening transactions. A
service never imports from `drizzle-orm` or builds a query — the one
exception is calling `this.db.transaction(...)` to coordinate multiple
repository calls atomically (see below). Constructor-injects the
repositories and services it needs.

**Repository** — the only place that imports `drizzle-orm` operators
(`eq`, `and`, `inArray`, ...) and this module's (or another module's)
schema tables to build queries. One method per query shape the service
layer needs — not a generic CRUD wrapper. Methods return raw row shapes
(`typeof members.$inferSelect` or join-result objects), never API
response DTOs. A repository may query another module's tables directly
(e.g. `members.repository.ts` joining `groups`/`tags` for a read) — that
mirrors real query needs and avoids N+1s from staying strictly
per-module.

**Schema** — `pgTable` definitions, enums, and `relations()` for the
tables this module owns. Imported by this module's repository, and by
any other module's repository/schema that needs the table for a
join/FK. `db/schema.ts` is a barrel re-exporting every module's schema
file — that's what `drizzle.config.ts` points at, and it's how code that
wants "any table" (seed scripts, etc.) still does
`import { x } from "../db/schema"`.

## Transactions across repositories

When a service method must do multiple writes atomically, the **service**
opens the transaction and passes the transaction handle through to each
repository call as an optional trailing argument, defaulting to the
injected `db`:

```ts
// members.repository.ts
async insert(orgId: string, input: MemberCreateInput, tx: Db = this.db) {
  const [row] = await tx.insert(members).values({ orgId, ...input }).returning()
  return row
}

async attachTags(memberId: string, tagIds: string[], tx: Db = this.db) {
  await tx.insert(memberTags).values(tagIds.map((tagId) => ({ memberId, tagId })))
}
```

```ts
// members.service.ts
async create(auth: AuthContext, input: MemberCreateInput) {
  const tagIds = await this.tagsService.resolveTagIds(auth.orgId, input.tags)
  const row = await this.db.transaction(async (tx) => {
    const created = await this.membersRepo.insert(auth.orgId, input, tx)
    await this.membersRepo.attachTags(created.id, tagIds, tx)
    return created
  })
  return this.toResponse(row, input.tags)
}
```

The service holds `@InjectDb()` solely to call `.transaction()` — it
never builds a query itself.

## Testing

Jest, `@nestjs/testing`, and `supertest`. Unit tests are colocated with
the code they test; e2e tests live in `apps/api/test/`, one file per
module, run against a real Postgres test database (not mocked) so
queries and constraints are actually exercised.

**Unit tests — service layer only.** A service's `.spec.ts` mocks its
repository (plain object of `jest.fn()`s, or `jest.mocked<Repo>`), so the
test exercises business logic — scope/permission checks, DTO mapping,
error cases (404s, validation) — without a database:

```ts
// members.service.spec.ts
const repo = { orgMembersWithTags: jest.fn(), insert: jest.fn(), attachTags: jest.fn() }
const scope = { expandedScope: jest.fn(), memberVisible: jest.fn(), assertCanWriteMemberTags: jest.fn() }

describe("MembersService.list", () => {
  it("filters out-of-scope members", async () => {
    repo.orgMembersWithTags.mockResolvedValue([{ id: "1", tags: ["youth"], ... }])
    scope.expandedScope.mockResolvedValue(someScope)
    scope.memberVisible.mockReturnValue(false)
    const service = new MembersService(repo as any, scope as any, tagsService as any)
    expect(await service.list(auth)).toEqual([])
  })
})
```

Repositories are **not** unit tested in isolation — they're thin query
builders whose only real behavior is the SQL Drizzle generates, which is
covered by e2e tests running against a real database. Don't mock the DB
to unit-test a repository; if a repository method has logic worth
testing on its own, that logic probably belongs in the service instead.

**E2e tests — full HTTP stack.** One `x.e2e-spec.ts` per module, boots
the real Nest app (`Test.createTestingModule({ imports: [AppModule] })`)
against a disposable/reset test database, and drives it through
`supertest` like a real client — including auth (login or a seeded JWT)
and guards:

```ts
// test/members.e2e-spec.ts
describe("Members (e2e)", () => {
  let t: TestApp
  let admin: string

  beforeAll(async () => {
    t = await createTestApp()
    admin = await registerOrg(t, "First Church", "admin@first.test")
  })
  afterAll(() => t?.app.close())

  it("creates a member", () =>
    t.http().post("/api/members").auth(admin, { type: "bearer" })
      .send(memberInput("Jane", ["members"])).expect(201))
})
```

`test/test-app.ts` boots the app exactly as `main.ts` does (both call
`setupApp`), replaces mail with a recorder, and blanks every env var first so a
local `.env` cannot reach Telegram, Resend or Google. `@nestjs/schedule` is
ESM-only, so `jest-e2e.json` maps it to a no-op stub: crons never fire in tests.
The defaults expect Postgres on 5433 and Redis on 6380 (`pnpm db:up`); point
`TEST_DATABASE_ADMIN_URL` and `TEST_REDIS_URL` elsewhere if those are taken.

Test DB: a separate Postgres database (or schema) from dev, reset via
migration + optional seed before each e2e run — never point e2e tests at
the dev/seed database. `test/setup-test-db.ts` centralizes that
reset/migrate logic so every `*.e2e-spec.ts` calls the same setup.

**Coverage expectation for new/refactored modules:** each module's
Phase 2 PR (service/repository split) adds `x.service.spec.ts` covering
that service's business-logic branches, and `test/x.e2e-spec.ts`
covering its controller's endpoints (happy path + the main error cases:
404/out-of-scope, validation failure, permission denied). Existing
modules without tests don't block the schema-split (Phase 1); test
coverage is added as each module goes through Phase 2.

**Scripts** (add to `apps/api/package.json`):
```json
"test": "jest",
"test:watch": "jest --watch",
"test:cov": "jest --coverage",
"test:e2e": "jest --config ./test/jest-e2e.json"
```

## Adding a new module

1. Create the folder with `x.module.ts`, `x.controller.ts`,
   `x.service.ts`, `x.repository.ts`, and `x.schema.ts` if it owns
   tables.
2. Add `export * from "../x/x.schema"` to `db/schema.ts` if it owns
   tables.
3. Register `x.repository.ts` in `x.module.ts` providers; export it only
   if another module's service legitimately needs to inject it directly
   (prefer going through the owning service instead).
4. Add `x.service.spec.ts` next to the service and `test/x.e2e-spec.ts`
   for its controller (see Testing above).
5. Document every route with Swagger decorators and add response
   schemas/DTOs for new response types (see API documentation above).

## API documentation (Swagger)

The API describes itself with OpenAPI via `@nestjs/swagger`, wired up in
`swagger/setup-swagger.ts` and called from `app.setup.ts` after the global
prefix is set. It is not served when `NODE_ENV=production`. Because `useGlobalPrefix` is on, it is served at:

| URL | What |
|---|---|
| `/api/docs` | Swagger UI ("Authorize" takes the JWT from `POST /api/auth/login`) |
| `/api/docs-json` | raw OpenAPI 3 document |

These routes are registered on the HTTP adapter directly, so they bypass
`JwtAuthGuard` and need no token.

**Every route must be documented.** A controller change that adds or
alters an endpoint updates its Swagger decorators in the same commit.
Per controller and route:

- Class: `@ApiTags("<Feature>")` above `@Controller(...)`.
- Method: `@ApiOperation({ summary })` (imperative, one line) and one
  success response — `@ApiOkResponse` / `@ApiCreatedResponse` with
  `type: XResponseDto` (`[XResponseDto]` for arrays), or
  `@ApiNoContentResponse` for `204`. The status must match `@HttpCode` /
  the HTTP-method default.
- Method: one `@Api*Response({ description })` for each *domain* error the
  service can throw (`404` not found / out of scope, `409` conflict,
  `400` business-rule failures, `403` service-level forbidden). Read the
  service to find them; do not guess.
- `@ApiQuery` for `@Query` params (path params are inferred).

**What you get for free — don't repeat it:**

- Request bodies: `@Body() dto: XDto` where `XDto extends createZodDto(schema)`
  is documented from the zod schema automatically (via `nestjs-zod`).
  `nestjs-zod` v5 needs no patching; `setupSwagger` runs the document
  through `cleanupOpenApiDoc`.
- Auth: `setupSwagger` post-processes every operation. Routes marked
  `@Public()` get `security: []`; all others get the bearer requirement
  and a `401`. `@RequirePermission(...)` / `@RequireSystemAdmin()` add a
  `403` and a "Requires permission `x:y`" line to the description. This
  works because those decorators (in `authz/decorators.ts`) also set
  `x-public` / `x-required-permission` / `x-system-admin` extensions —
  keep new auth decorators doing the same.
- `400 Request validation failed` on any route with a DTO body.

**Response schemas.** Responses are plain TypeScript types in
`packages/shared/src/schemas.ts` (`MemberResponse`, ...), which the web
app also uses. Swagger needs runtime schemas, so each has a zod mirror in
`packages/shared/src/response-schemas.ts`, written as
`z.object({...}) satisfies z.ZodType<MemberResponse>` so the compiler
fails if the mirror and the type drift. `swagger/response-dtos.ts` wraps
each in a `createZodDto` class (`MemberResponseDto`) that the decorators
reference. To add a response type: add the TS type, add its schema with
`satisfies`, add the DTO class, then use it in `@ApiOkResponse`.
Response DTOs are documentation only — they are not used to validate or
serialize output.

Union responses (e.g. Telegram link status) can't be a DTO class; describe
them inline with `@ApiOkResponse({ schema: { oneOf: [...] } })`.

## State machines

Every lifecycle in the app, so nobody has to rediscover them. Guarded ones live
in `packages/shared/src/lifecycle.ts` (`canTransition` + a table) and are used by
both the API (reject with 409) and the web (hide the action). Add a new guarded
lifecycle there, not inline.

| Entity | States | Kind | Rule |
| --- | --- | --- | --- |
| Care request | `open` ⇄ `closed` | stored, guarded | `careRequestLifecycle`; editing only while open; close/reopen set/clear `closedAt`, `closedByUserId`, `closeNote`. `overdue` is derived: open and `dueAt` before today (Asia/Jakarta) |
| Weekly digest (per user, week) | `pending` → `sent` / `failed` | stored in `digest_log` | unique `(user_id, week_start)`; `DigestRepository.claim` retakes `failed` and stale `pending` rows, so the Monday 07:00 and 09:00 runs never double-send |
| Booking | `pending` → `confirmed` / `rejected`; `cancelled` | stored, guarded | `bookingLifecycle`. Without `bookings:update` a new booking is `pending`, only its creator may change it, and changing the purpose or times of a confirmed one (or anything on a rejected one) returns it to `pending`. Approvers (`bookings:update`) skip approval and may change any booking. Only `confirmed` holds the slot (exclusion constraint). Booking resources through an event needs `bookings:update` |
| Invite | `pending` → `accepted` / `revoked` / `expired` | derived from `acceptedAt`/`revokedAt`/`expiresAt` | `deriveInviteStatus`, `inviteLifecycle`; terminal states are final; revoke is atomic (`revokePending`) |
| Course enrollment | `enrolled`, `completed`, `dropped` | stored, free (any → any) | `completedAt` is set on `completed` (kept if already set) and cleared otherwise |
| Pipeline stage | per `journey_stages` rule | derived, never stored | `journey/pipeline.ts` computes from milestones, enrollments, assessments |
| Baptism | `members.baptismStatus` ↔ `baptism` milestone | stored twice, kept in step | milestone add/remove syncs the member in one transaction; a direct `baptismStatus` PATCH can still diverge |
| Member status | `active`, `newcomer`, `inactive`, `moved` | stored, free | `inactive`/`moved` members drop out of the pipeline and dashboard |
| Auth user | `active`, `disabled`, `locked`, `suspended` | stored | only `active` may log in/refresh; nothing sets the other three yet |
| Auth session / refresh token | live → revoked / expired / reuse-detected | derived from `revokedAt`/`expiresAt` | refresh rotation in `auth.service` |
| Telegram link | code (TTL) → link → revoked | derived from `expiresAt`/`revokedAt` | partial unique index on active chat id |
| Google Calendar connection (per org) | not connected → connected ⇄ sync error → disconnected | row in `google_calendar_connections`; error derived from `lastError` | a feed is on while its calendar id is non-null; a successful full sync clears `lastError`; disconnect deletes the row and the app-created calendars |

## Cross-cutting modules

`authz` owns no tables but does run queries against other modules'
tables (`orgMemberships`, `membershipRoles`, `tags`, ...) to resolve
scope/permissions. It follows the same service/repository split
(`authz.repository.ts`) without a corresponding schema file — its
repository imports schema from the modules whose tables it reads.

`dashboard` aggregates other modules' services and `mail` has no DB
access — neither needs a repository unless that changes.

`attention` is the single definition of "who needs a leader's attention"
(absent streaks, birthdays, an `AttentionService.forUser` for care, newcomers and
next steps). The pure rules in `attention/attention.ts` are shared by `dashboard`
and `digest`; the service computes everything through the given user's own scope.
It has no tables.

`digest` sends one message per leader every Monday (07:00 Asia/Jakarta, retry
09:00) by Telegram when linked, else email, skipping weeks with nothing to report.
Admins get an org-wide summary instead. Rendering (`digest.render.ts`) is pure
and locale-aware (`en`/`id`); messages carry names and request types only, never
request text. Preferences live in `digest_preferences` (no row = enabled, `id`).
"Today" is always `todayInZone()` from `@gembala/shared` (fixed Asia/Jakarta).

`google` holds both Google features. `GoogleOAuthService` is the OAuth code flow
(plain `fetch`, no SDK) shared by sign-in (`auth`) and the org calendar
connection; `state` is a signed JWT that is also set as an HttpOnly cookie, so a
callback only works in the browser that started it. Calendar sync is one-way,
Gembala to Google, into calendars the app created in the church's own Google
account (one per feed: events, room usage). A Google event's id is the Gembala
event UUID without dashes, so writes are idempotent and there is no mapping
table. `EventsService` and `RoomsService` call `eventChanged` / `orgChanged`
after a write; those never throw, and the nightly `reconcileAll` (plus the manual
"Sync now") repairs anything a failed push missed. The cron lives in
`google-calendar.scheduler.ts`, like the other schedulers, because
`@nestjs/schedule` is ESM-only and cannot be imported by a file a Jest spec loads.
