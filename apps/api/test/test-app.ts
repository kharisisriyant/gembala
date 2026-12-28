import type { NestExpressApplication } from "@nestjs/platform-express"
import { Test } from "@nestjs/testing"
import { createHash, randomBytes } from "node:crypto"
import request from "supertest"
import type { AuthResponse } from "@gembala/shared"
import { envSchema } from "../src/config/env"
import { DRIZZLE, type Db } from "../src/db/drizzle.module"
import { organizationInvites, users } from "../src/db/schema"
import { MailService } from "../src/mail/mail.service"
import { resetTestDb } from "./setup-test-db"

export const WEB_ORIGIN = "http://web.test"
export const PASSWORD = "correct-horse-battery"
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex")

export type SentLink = { to: string; link: string }
export type TestApp = { app: NestExpressApplication; db: Db; mail: SentLink[]; http: () => ReturnType<typeof request> }

// Boots the whole AppModule on a fresh database, the way main.ts does.
// Once per spec file: AppModule keeps the env it was first imported with.
export async function createTestApp(env: Record<string, string> = {}): Promise<TestApp> {
  const url = await resetTestDb()
  // Blank every known variable first: a developer's apps/api/.env must not reach
  // the tests and register a real Telegram webhook or send real mail.
  for (const key of Object.keys(envSchema.shape)) process.env[key] = ""
  Object.assign(process.env, {
    NODE_ENV: "test",
    DATABASE_URL: url,
    JWT_SIGNING_KEYS: `default:${"x".repeat(40)}`,
    JWT_ISSUER: "gembala-api",
    JWT_AUDIENCE: "gembala-web",
    JWT_REFRESH_TTL_SECONDS: "3600",
    WEB_ORIGIN,
    NOTIFICATIONS_WORKERS: "false",
    ...env,
  })

  const mail: SentLink[] = []
  const fakeMail = {
    sendPasswordReset: async (to: string, link: string) => void mail.push({ to, link }),
    sendInvite: async (to: string, _org: string, link: string) => void mail.push({ to, link }),
    sendNotification: async () => ({}),
  }

  // Imported late: ConfigModule validates process.env when AppModule is loaded.
  const { AppModule } = await import("../src/app.module")
  const { setupApp } = await import("../src/app.setup")
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailService)
    .useValue(fakeMail)
    .compile()
  const app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true, logger: ["error"] })
  setupApp(app)
  await app.listen(0) // one shared server; supertest would otherwise open one per request
  return { app, db: app.get<Db>(DRIZZLE), mail, http: () => request(app.getHttpServer()) }
}

// Creates a church and returns its admin's bearer token.
export async function registerOrg({ db, http }: TestApp, name: string, email: string): Promise<string> {
  const token = randomBytes(16).toString("hex")
  const [operator] = await db.insert(users).values({ email: `operator+${email}`, name: "Operator" }).returning({ id: users.id })
  await db.insert(organizationInvites).values({ email, invitedBy: operator.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 60_000) })
  const res = await http().post("/api/auth/register").send({ token, email, name: `${name} Admin`, password: PASSWORD, organizationName: name }).expect(201)
  return (res.body as AuthResponse).accessToken
}

// Invites a user with the default Leader role and accepts the invite.
export async function addLeader({ http, mail }: TestApp, adminToken: string, email: string, scopeTags: string[]): Promise<string> {
  const roles = await http().get("/api/roles").auth(adminToken, { type: "bearer" }).expect(200)
  const roleIds = [roles.body.find((r: { name: string }) => r.name === "Leader").id]
  await http().post("/api/invites").auth(adminToken, { type: "bearer" }).send({ email, roleIds, scopeTags }).expect(201)
  const { link } = mail.filter((m) => m.to === email).at(-1)!
  const token = new URL(link).searchParams.get("token")
  const res = await http().post("/api/auth/accept-invite").send({ token, name: "Leader", password: PASSWORD }).expect(201)
  return (res.body as AuthResponse).accessToken
}

export const memberInput = (name: string, tags: string[]) => ({
  name, tags, email: "", phone: "", address: "", occupation: "", notes: "", photoUrl: "",
})
