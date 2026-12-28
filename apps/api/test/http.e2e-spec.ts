import { createTestApp, type TestApp } from "./test-app"

describe("HTTP setup (e2e)", () => {
  let t: TestApp
  beforeAll(async () => {
    t = await createTestApp()
  })
  afterAll(() => t?.app.close())

  it("reports health without a token and sends security headers", async () => {
    const res = await t.http().get("/api/health").expect(200)
    expect(res.body).toEqual({ status: "ok" })
    expect(res.headers).toMatchObject({ "x-content-type-options": "nosniff", "x-frame-options": "DENY" })
    expect(res.headers).not.toHaveProperty("x-powered-by")
  })

  it("documents its routes", async () => {
    const { body } = await t.http().get("/api/docs-json").expect(200)
    expect(body.paths).toHaveProperty("/api/health")
  })
})
