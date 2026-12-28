import { createTestApp, type TestApp } from "./test-app"

describe("HTTP setup in production (e2e)", () => {
  let t: TestApp
  beforeAll(async () => {
    t = await createTestApp({ NODE_ENV: "production", NOTIFICATION_LINK_SECRET: "y".repeat(40) })
  })
  afterAll(() => t?.app.close())

  it("sends HSTS and hides the API docs", async () => {
    await t.http().get("/api/health").expect(200).expect("Strict-Transport-Security", /max-age/)
    await t.http().get("/api/docs-json").expect(404)
    await t.http().get("/api/docs").expect(404)
  })
})
