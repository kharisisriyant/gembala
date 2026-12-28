# gembala

> _Gembala_ (Indonesian: "shepherd") — a tool for church leaders, teachers, and
> coordinators to shepherd their people.

Full-stack pnpm monorepo:

```
apps/web          React 19 + Vite + shadcn/ui frontend (TanStack Query)
apps/api          NestJS + Drizzle + PostgreSQL REST API
packages/shared   zod schemas + tag-tree helpers shared by both
```

## Run

```bash
pnpm install
pnpm db:up          # PostgreSQL 17 via docker compose (host port 5433)
pnpm db:migrate     # apply drizzle migrations
pnpm db:seed        # demo org with members, groups, sessions, logins
pnpm dev            # api on :3000, web on :5173
```

Run the tests with `pnpm --filter @gembala/api test`, `pnpm --filter @gembala/web test`,
`pnpm --filter @gembala/shared test`, and `pnpm --filter @gembala/api test:e2e` (needs
`pnpm db:up`; it drops and recreates the `gembala_test` database).

Interactive API docs (Swagger UI) are at <http://localhost:3000/api/docs>; the raw
OpenAPI document is at `/api/docs-json`.

Seeded logins (password `password123`):

| Email | Role | Scope |
|---|---|---|
| `pastor.david@gembala.dev` | Admin | everything |
| `andrew@gembala.dev` | Youth Leader | `#youth` subtree |
| `hana@gembala.dev` | Worship Coordinator | `#worship` subtree |
| `gerald@gembala.dev` | Couples Coordinator | `#married` subtree |

## Features

- **Auth** — email/password register, login, forgot/reset password.
  Registering creates a new **organization** (tenant) with you as admin.
- **Invites** — admins invite leaders by email with a role label + scope tags
  (`/settings/invites`). Dev mailer logs the accept/reset links to the API console.
- **Dashboard** (`/`) — stats, recent group meetings, tag breakdown, latest prayer notes.
- **Small Groups** (`/groups`, `/groups/:id`) — komsel/cell groups with
  **attendance tracking**: per-meeting who-came, topic, and prayer notes.
- **Members** (`/members`) — directory with search, tag filtering, and a detail panel.
- **Care & Prayer requests** (`/care-requests`, member detail panel) — leaders log
  prayer or care needs about a member, then close (with a note) or reopen them.
  Visibility follows the member's tags: you see a request only if you can see its
  member. Leaders get create/read/update; delete is admin-only. Each request has an
  **owner** (default: you) and a **due date** (default: 7 days), and shows as overdue
  once past due.
- **Spiritual journey** (`/journey`, member detail panel) — track each member's
  faith journey: dated **milestones** (first visit, joined a class/group, baptism,
  sidi…), enrollment in a church-defined **course catalog** (katekisasi, baptism/sidi
  prep, discipleship), and **leadership-potential** assessments. `/journey` lists who
  needs a next step: newcomers to follow up, members ready for baptism or sidi, and
  leader candidates — derived from the records, not stored. A baptism milestone also
  syncs the member's baptism fields. Visibility follows the member's tags. Leaders
  get journey create/read/update and course read; deleting milestones and managing
  the course catalog are admin-only.
- **Weekly digest** — every Monday 07:00 (Asia/Jakarta) each leader gets one message
  with what needs them that week: their open care requests, members absent two or
  more sessions, newcomers due a follow-up, and birthdays. Sent to Telegram when
  linked, otherwise email; skipped when there is nothing to report. Admins get an
  org-wide summary. Turn it off, pick the language, and preview it on `/profile`.
- **Tags** (`/tags`) — **structured (nested) tags** with per-tag member counts
  (direct and whole-subtree). Deleting a tag re-parents its children; tags used
  as a group's scope can't be deleted (409). Admin-only writes.

## Tag-based RBAC

Roles are expressed entirely through **tags**. A member carries tags like
`#youth #guitarist #members`. An org member either:

- is an **admin** (`scopeTags: null`) and sees everyone, or
- is a **leader scoped to tags** (e.g. a youth leader scoped to `#youth`) and only
  sees members/groups carrying one of those tags. Leaders get scoped writes:
  they can manage members, groups, and attendance inside their scope; tags and
  invites are admin-only.

**Tags are hierarchical.** Scoping to a parent tag automatically grants its whole
subtree — a youth leader scoped to `#youth` also sees members tagged `#teen` or
`#college`. The forest helpers live in `packages/shared/src/tag-tree.ts` and are
used by **both** the web UI and the API's `ScopeService`, so client and server
agree on subtree semantics. Authorization is enforced server-side on every
request (`apps/api/src/authz/`).

## Structure

```
apps/web/src/
  components/      layout, sidebar, user menu, dialogs, shadcn ui/
  lib/api.ts       fetch wrapper (VITE_API_URL, bearer token, 401 handling)
  lib/auth.tsx     AuthProvider + RequireAuth
  lib/queries.ts   TanStack Query hooks per endpoint
  pages/           dashboard, small-groups, group-detail, members, tags, invites, auth/

apps/api/src/
  auth/            register, login, reset password, accept invite
  authz/           JwtAuthGuard, PermissionsGuard, ScopeService (tag-subtree RBAC)
  db/              drizzle module, schema, seed
  invites/ members/ groups/ tags/ dashboard/  domain modules
  mail/            MailService abstraction + console stub

packages/shared/src/
  schemas.ts       zod schemas + request/response types
  tag-tree.ts      pure forest helpers (roots, children, descendants, expansion)
```

Environment: copy `apps/api/.env.example` to `apps/api/.env`. The web app reads
`VITE_API_URL` from `apps/web/.env.development`. For production, see [DEPLOY.md](DEPLOY.md).

### Invite-only organization registration

Public signup requires a single-use organization invite, bound to the invited
email address and valid for seven days. Existing organization member invites
continue to work independently.

Apply the database migration with `pnpm --filter @gembala/api db:migrate`.
Set `PLATFORM_ADMIN_EMAILS=kharisisriyant@gmail.com` in the API environment
(comma-separated for multiple operators), then restart the API. The allowlist
is empty by default. An operator must already have an account with the existing
organization Admin role; the allowlist does not create an account or grant that
role. The existing `isSystemAdmin` flag means organization administrator, not
platform-wide access.

Sign in as an allowlisted admin and open **Settings → Invites**. Under
**New organization invites**, enter the recipient's email, create a link, and
copy it to share manually. The recipient chooses their organization name and
password. The API stores only the token hash and atomically consumes it during
registration. New organization admins do not gain platform-admin privileges.
Requests for access on the landing and login pages go to
`kharisisriyant@gmail.com`.
