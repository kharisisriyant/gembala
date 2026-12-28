import { addLeader, createTestApp, memberInput, registerOrg, type TestApp } from "./test-app"

// Who can see and change what: across churches, and by tag scope inside one.
describe("Tenant isolation and tag scope (e2e)", () => {
  let t: TestApp
  let admin: string
  let otherAdmin: string
  let leader: string
  let teenId: string
  let elderId: string

  const as = (token: string) => ({
    get: (path: string) => t.http().get(`/api${path}`).auth(token, { type: "bearer" }),
    post: (path: string, body: object) => t.http().post(`/api${path}`).auth(token, { type: "bearer" }).send(body),
    patch: (path: string, body: object) => t.http().patch(`/api${path}`).auth(token, { type: "bearer" }).send(body),
  })
  const names = (res: { body: { name: string }[] }) => res.body.map((m) => m.name)

  beforeAll(async () => {
    t = await createTestApp()
    admin = await registerOrg(t, "First Church", "admin@first.test")
    otherAdmin = await registerOrg(t, "Second Church", "admin@second.test")
    for (const [name, parent] of [["youth", null], ["teen", "youth"], ["elders", null]]) {
      await as(admin).post("/tags", { name, parent }).expect(201)
    }
    teenId = (await as(admin).post("/members", memberInput("Teen", ["teen"])).expect(201)).body.id
    elderId = (await as(admin).post("/members", memberInput("Elder", ["elders"])).expect(201)).body.id
    leader = await addLeader(t, admin, "leader@first.test", ["youth"])
  })
  afterAll(() => t?.app.close())

  it("hides another church's members from lists, details and writes", async () => {
    expect(names(await as(otherAdmin).get("/members").expect(200))).toEqual([])
    await as(otherAdmin).get(`/members/${teenId}`).expect(404)
    await as(otherAdmin).patch(`/members/${teenId}`, { name: "Hijacked" }).expect(404)
    expect((await as(admin).get(`/members/${teenId}`).expect(200)).body.name).toBe("Teen")
  })

  it("limits a leader to the subtree of their scope tag", async () => {
    expect(names(await as(leader).get("/members").expect(200))).toEqual(["Teen"])
    await as(leader).get(`/members/${teenId}`).expect(200)
    await as(leader).get(`/members/${elderId}`).expect(404)
    await as(leader).patch(`/members/${elderId}`, { name: "Nope" }).expect(404)
  })

  it("stops a leader from creating members outside their scope or using admin routes", async () => {
    await as(leader).post("/members", memberInput("Stray", ["elders"])).expect(403)
    await as(leader).post("/members", memberInput("New teen", ["teen"])).expect(201)
    await as(leader).post("/tags", { name: "sneaky", parent: null }).expect(403)
    await as(leader).get("/roles").expect(403)
  })

  it("rejects invalid input", () => as(admin).post("/members", { name: "" }).expect(400))
})
