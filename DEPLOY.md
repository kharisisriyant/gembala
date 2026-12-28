# Deploying gembala

Two deployable images (`apps/api/Dockerfile`, `apps/web/Dockerfile`) plus
Postgres and Redis. Both Dockerfiles build from the **monorepo root** as
context (they need the workspace lockfile and `packages/shared`).

## Images

| Image | Base | Exposes | Notes |
|---|---|---|---|
| `gembala-api` | `node:22-alpine` | 3000 | NestJS, runs `node dist/main.js`; `GET /api/health` answers 503 when Postgres is unreachable |
| `gembala-api` (`--target migrate`) | `node:22-alpine` | — | runs `drizzle-kit migrate`, exits |
| `gembala-web` | `nginx:1.27-alpine` | 80 | static Vite build, SPA fallback |

`apps/web`'s API URL (`VITE_API_URL`) is baked into the JS bundle at **build
time**, not read at runtime — you need a separate web image build per
environment that points at a different API host (staging vs production).

## Required environment variables

**api / migrate**

| Var | Example |
|---|---|
| `DATABASE_URL` | `postgres://gembala:***@db-host:5432/gembala` |
| `JWT_SIGNING_KEYS` | `default:<openssl rand -hex 32>`; comma-separated `kid:secret` pairs, unique per environment. The legacy single `JWT_SECRET` still works, but the API refuses to boot with neither |
| `JWT_ACTIVE_KID` | `default`; the key that signs new tokens. To rotate, add a new pair, switch this to it, and drop the old pair once its access tokens have expired (15 minutes) |
| `PORT` | `3000` |
| `TRUST_PROXY_HOPS` | number of reverse proxies in front of the API: `1` behind a single TLS proxy (the compose default), `0` if clients connect directly. Too low and all users share one rate limit; too high and clients can fake their IP |
| `PLATFORM_ADMIN_EMAILS` | comma-separated; organization admins who may invite new organizations and manage AI providers. Empty = nobody can |
| `WEB_ORIGIN` | `https://app.staging.gembala.dev` (CORS allow-list, exact match) |
| `RESEND_API_KEY` | `re_...` API key from Resend |
| `RESEND_FROM_EMAIL` | `noreply@example.com` — address at a Resend-verified domain |
| `RESEND_FROM_NAME` | `Gembala` |
| `NOTIFICATION_LINK_SECRET` | 32+ random chars; signs unsubscribe links (required in production) |
| `API_PUBLIC_URL` | `https://api.staging.gembala.dev/api`, target for one-click unsubscribe |
| `RESEND_WEBHOOK_SECRET` | `whsec_...` from the Resend webhook for `POST /api/webhooks/resend` (events: delivered, bounced, complained) |
| `TELEGRAM_WEBHOOK_SECRET` | letters, digits, `_` and `-` only. Registered with Telegram as `secret_token`; the webhook (`POST /api/telegram/webhook`) rejects requests without the matching `X-Telegram-Bot-Api-Secret-Token` header |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_URL` | optional Telegram bot; the URL is `https://<api>/api/telegram/webhook` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_TOKEN_ENCRYPTION_KEY` | optional Google sign-in and calendar sync; set all three or none (redirect URIs: `apps/api/.env.example`) |
| `REDIS_URL` | `redis://redis:6379` (compose service by default; managed Redis works by changing this only) |
| `NOTIFICATIONS_WORKERS` | `true` to run the notification relay and workers in this process |
| `AI_KEYS_ENCRYPTION_KEY` | 32+ random chars; encrypts AI provider API keys at rest. Providers, models and the fallback order are then managed by platform admins at `/platform/ai`. Unset = the Telegram assistant replies "not configured yet". Changing it makes stored keys unreadable: re-enter them on that page |

**web (build-time only)**

| Var | Example |
|---|---|
| `VITE_API_URL` | `https://api.staging.gembala.dev/api` |

Never bake `.env` files into the images — they're excluded via
`.dockerignore`. Inject secrets at deploy time (compose `environment:`,
your platform's secrets manager, etc).

## Option A — single host via docker compose

Good for staging or a small production VM.

The compose file runs the API, the web app and Redis. **Postgres is not
included**: use a managed database, or one on the host through
`host.docker.internal`.

```bash
cp .env.example .env      # fill in the required values
docker compose -f docker-compose.prod.yml up -d --build
curl http://localhost:4000/api/health      # {"status":"ok"}
```

`migrate` runs once and exits, and `api` waits for it to succeed, so running
the same `up` command for a later deploy applies new migrations before the API
restarts.

Put a reverse proxy (Caddy/Traefik/nginx) in front for TLS:

| Host | Forward to |
|---|---|
| `api.example.com` | port `4000` |
| `app.example.com` | port `4001` |

It must set `X-Forwarded-For`, and should send `Strict-Transport-Security` for
the web app (the API sends its own). Docker publishes 4000 and 4001 on every
interface, so firewall them: a client that bypasses the proxy can fake its IP.

## Option B — separate registry + host (typical staging/production split)

1. **Build and push**, tagged per environment:

   ```bash
   docker build -f apps/api/Dockerfile -t registry.example.com/gembala-api:$(git rev-parse --short HEAD) .
   docker build -f apps/web/Dockerfile \
     --build-arg VITE_API_URL=https://api.staging.gembala.dev/api \
     -t registry.example.com/gembala-web:staging-$(git rev-parse --short HEAD) .

   docker push registry.example.com/gembala-api:$(git rev-parse --short HEAD)
   docker push registry.example.com/gembala-web:staging-$(git rev-parse --short HEAD)
   ```

   Repeat the `web` build with production's `VITE_API_URL` for a separate
   production tag.

2. **Migrate** before rolling the api out — run the `migrate` target as a
   one-off job against the target environment's `DATABASE_URL`:

   ```bash
   docker run --rm \
     -e DATABASE_URL=$DATABASE_URL \
     registry.example.com/gembala-api-migrate:$(git rev-parse --short HEAD)
   ```

   (build it with `--target migrate` and push it, or run migrations from CI
   directly against the DB using the `build` stage.)

3. **Roll out** `api` and `web` on your platform of choice (ECS, Cloud Run,
   Fly.io, Kubernetes, a plain VM with `docker run`/systemd). Point each at
   the env vars table above. Managed Postgres (RDS, Cloud SQL, Neon, etc.)
   is recommended. Use `GET /api/health` as the health check.

## First deploy checklist

- [ ] `JWT_SIGNING_KEYS` set, unique per environment, not reused from dev
- [ ] `TRUST_PROXY_HOPS` matches the number of proxies in front of the API
- [ ] `WEB_ORIGIN` matches the exact web origin (CORS is exact-match, not wildcard)
- [ ] Resend sender domain verified; `RESEND_API_KEY` and `RESEND_FROM_EMAIL` configured
- [ ] Email deliverability (EM-2; the API refuses to boot in production from `@resend.dev`): the sending domain passes SPF, DKIM and DMARC. Check with
      `dig +short TXT <domain>` (v=spf1 includes Resend), `dig +short TXT resend._domainkey.<domain>`
      and `dig +short TXT _dmarc.<domain>`; Resend's domain page must show "Verified"
- [ ] Resend webhook created for `https://<api>/api/webhooks/resend` (delivered, bounced, complained) and
      `RESEND_WEBHOOK_SECRET` set
- [ ] Redis reachable at `REDIS_URL` with `appendonly yes` and `maxmemory-policy noeviction` (the compose
      service does this; managed Redis must be configured the same, or queued jobs can be evicted)
- [ ] `VITE_API_URL` matches the environment the web image was built for
- [ ] `migrate` run against the target DB before `api` serves traffic
- [ ] Postgres reachable and backed up (managed service recommended)
- [ ] TLS terminated in front of both `api` and `web` (reverse proxy or platform LB)
- [ ] Resend is configured in production; without `RESEND_API_KEY`, mail is
      logged to the API console for local development

The interactive API docs (`/api/docs`) are not served in production.

## Rolling back

Images are tagged by commit SHA — redeploy the previous tag for `api`/`web`.
Migrations are forward-only (Drizzle); a rollback that depends on a schema
change requires either a compensating migration or restoring the DB from
backup.

## Notification operations

Operator commands run from the compiled API (`pnpm --filter @gembala/api build`, then
`pnpm --filter @gembala/api notifications <command>`; in the container,
`node dist/notifications/cli.js <command>`):

- `replay [channel]` puts failed deliveries back in the queue (a running worker picks them up)
- `kill list | add [--type KEY] [--channel CH] [--reason TEXT] | remove <id>` is the kill switch,
  effective immediately and without a deploy. A matching delivery is skipped, not held
- `preview <type> <en|id> '<json>'` renders a template; `send <type> <email> '<json>'` sends a test to one user

Alert on error log lines from `NotificationDelivery` (they carry `correlation=<id>`). Delivery health
comes from SQL over `notification_deliveries` (status, error_code, skip_reason by channel).
