import { createTestApp, memberInput, registerOrg, type TestApp } from "./test-app"

describe("Members (e2e)", () => {
  let t: TestApp
  let admin: string

  const as = (token: string) => ({
    get: (path: string) => t.http().get(`/api${path}`).auth(token, { type: "bearer" }),
    post: (path: string, body: object) => t.http().post(`/api${path}`).auth(token, { type: "bearer" }).send(body),
    delete: (path: string) => t.http().delete(`/api${path}`).auth(token, { type: "bearer" }),
  })

  beforeAll(async () => {
    t = await createTestApp()
    admin = await registerOrg(t, "Members Church", "admin@members.test")
    for (const name of ["youth", "elders"]) await as(admin).post("/tags", { name, parent: null }).expect(201)
  })
  afterAll(() => t?.app.close())

  describe("list filters", () => {
    it("searches by name and filters by exact tag", async () => {
      await as(admin).post("/members", memberInput("Jane Doe", ["youth"])).expect(201)
      await as(admin).post("/members", memberInput("John Roe", ["elders"])).expect(201)

      const bySearch = await as(admin).get("/members?search=jane").expect(200)
      expect(bySearch.body.map((m: { name: string }) => m.name)).toEqual(["Jane Doe"])

      const byTag = await as(admin).get("/members?tag=elders").expect(200)
      expect(byTag.body.map((m: { name: string }) => m.name)).toEqual(["John Roe"])
    })
  })

  describe("bulk import", () => {
    it("imports valid rows and reports failures without failing the whole batch", async () => {
      const res = await as(admin)
        .post("/members/import", {
          members: [memberInput("Import One", ["youth"]), memberInput("Import Two", ["nonexistent-tag"])],
        })
        .expect(201)
      expect(res.body.created).toHaveLength(1)
      expect(res.body.errors).toHaveLength(1)

      const list = await as(admin).get("/members?search=Import One").expect(200)
      expect(list.body).toHaveLength(1)
    })

    it("rejects an empty batch", () => as(admin).post("/members/import", { members: [] }).expect(400))
  })

  describe("relationships", () => {
    let a: string
    let b: string

    beforeAll(async () => {
      a = (await as(admin).post("/members", memberInput("Parent", ["youth"])).expect(201)).body.id
      b = (await as(admin).post("/members", memberInput("Child", ["youth"])).expect(201)).body.id
    })

    it("rejects relating a member to themselves", () =>
      as(admin).post(`/members/${a}/relationships`, { relatedMemberId: a, relationType: "parent_of" }).expect(400))

    it("creates a relationship and lists it from both sides with the right label", async () => {
      const created = await as(admin)
        .post(`/members/${a}/relationships`, { relatedMemberId: b, relationType: "parent_of" })
        .expect(201)
      expect(created.body).toMatchObject({ relatedMemberId: b, relationType: "parent_of", label: "child" })

      const fromA = await as(admin).get(`/members/${a}/relationships`).expect(200)
      expect(fromA.body).toEqual([{ relatedMemberId: b, relatedMemberName: "Child", relationType: "parent_of", label: "child" }])

      const fromB = await as(admin).get(`/members/${b}/relationships`).expect(200)
      expect(fromB.body).toEqual([{ relatedMemberId: a, relatedMemberName: "Parent", relationType: "parent_of", label: "parent" }])
    })

    it("conflicts on a duplicate relationship", () =>
      as(admin).post(`/members/${a}/relationships`, { relatedMemberId: b, relationType: "parent_of" }).expect(409))

    it("removes a relationship", async () => {
      await as(admin).delete(`/members/${a}/relationships/${b}/parent_of`).expect(200)
      const fromA = await as(admin).get(`/members/${a}/relationships`).expect(200)
      expect(fromA.body).toEqual([])
    })

    it("404s on an unknown member for relationship routes", async () => {
      const fakeId = "00000000-0000-0000-0000-000000000000"
      await as(admin).get(`/members/${fakeId}/relationships`).expect(404)
      await as(admin).post(`/members/${fakeId}/relationships`, { relatedMemberId: a, relationType: "parent_of" }).expect(404)
    })
  })
})
