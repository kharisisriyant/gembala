import { sql } from "drizzle-orm"
import { AuthService } from "../src/auth/auth.service"
import { createTestApp, PASSWORD, registerOrg, WEB_ORIGIN, type TestApp } from "./test-app"

describe("Auth (e2e)", () => {
  let t: TestApp
  const email = "admin@auth.test"

  beforeAll(async () => {
    t = await createTestApp({ TRUST_PROXY_HOPS: "1", AUTH_REFRESH_RATE_LIMIT: "5" })
    await registerOrg(t, "Auth Church", email)
  })
  afterAll(() => t?.app.close())

  const login = (ip: string, password = PASSWORD) =>
    t.http().post("/api/auth/login").set("X-Forwarded-For", ip).send({ email, password })
  const cookieOf = (res: { headers: Record<string, unknown> }) => (res.headers["set-cookie"] as string[])[0].split(";")[0]
  const csrf = async (cookie: string) =>
    (await t.http().get("/api/auth/csrf").set("Origin", WEB_ORIGIN).set("Cookie", cookie).expect(200)).body.csrfToken as string
  const refresh = (cookie: string, token: string, ip: string) =>
    t.http().post("/api/auth/refresh").set({ Origin: WEB_ORIGIN, Cookie: cookie, "X-CSRF-Token": token, "X-Forwarded-For": ip })

  it("rejects requests without a token and accepts a logged-in user", async () => {
    await t.http().get("/api/auth/me").expect(401)
    const { body } = await login("10.0.0.1").expect(200)
    const me = await t.http().get("/api/auth/me").auth(body.accessToken, { type: "bearer" }).expect(200)
    expect(me.body).toMatchObject({ user: { email }, isSystemAdmin: true })
  })

  it("rejects a wrong password", () => login("10.0.0.2", "wrong-password").expect(401))

  it("rotates the refresh cookie and revokes the session when an old one is replayed", async () => {
    const first = cookieOf(await login("10.0.0.3").expect(200))
    const rotated = await refresh(first, await csrf(first), "10.0.0.3").expect(200)
    const second = cookieOf(rotated)
    expect(second).not.toBe(first)

    await t.http().get("/api/auth/csrf").set("Origin", WEB_ORIGIN).set("Cookie", first).expect(401)
    await t.http().get("/api/auth/me").auth(rotated.body.accessToken, { type: "bearer" }).expect(401)
  })

  it("keeps separate rate limits for clients behind the same proxy", async () => {
    for (let i = 0; i < 5; i++) await refresh("", "", "10.0.1.1").expect(401)
    await refresh("", "", "10.0.1.1").expect(429)
    await refresh("", "", "10.0.1.2").expect(401)
  })

  it("does not let parallel requests exceed the limit", async () => {
    const statuses = await Promise.all(Array.from({ length: 20 }, async () => (await refresh("", "", "10.0.2.1")).status))
    expect(statuses.filter((s) => s === 401)).toHaveLength(5)
    expect(statuses.filter((s) => s === 429)).toHaveLength(15)
  })

  it("purges expired auth rows and keeps live sessions", async () => {
    const live = await login("10.0.0.6").expect(200)
    await login("10.0.0.7").expect(200)
    await t.db.execute(sql`update auth_sessions set expires_at = now() - interval '1 minute' where ip_address = '10.0.0.7'`)
    await t.db.execute(sql`update auth_rate_limits set window_started_at = now() - interval '2 days' where key like '%10.0.0.7%'`)

    const purged = await t.app.get(AuthService).purgeExpired()

    expect(purged).toMatchObject({ sessions: 1 })
    expect(purged.rateLimits).toBeGreaterThan(0)
    await t.http().get("/api/auth/me").auth(live.body.accessToken, { type: "bearer" }).expect(200)
  })

  it("resets a password once and ends existing sessions", async () => {
    const { body } = await login("10.0.0.4").expect(200)
    await t.http().post("/api/auth/forgot-password").send({ email }).expect(204)
    const token = new URL(t.mail.at(-1)!.link).searchParams.get("token")
    await t.http().post("/api/auth/reset-password").send({ token, password: "a-brand-new-password" }).expect(204)

    await t.http().get("/api/auth/me").auth(body.accessToken, { type: "bearer" }).expect(401)
    await login("10.0.0.5", "a-brand-new-password").expect(200)
    await t.http().post("/api/auth/reset-password").send({ token, password: "another-password" }).expect(401)
  })
})
