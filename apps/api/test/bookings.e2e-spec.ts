import { addLeader, createTestApp, registerOrg, type TestApp } from "./test-app"

describe("Booking overlap (e2e)", () => {
  let t: TestApp
  let admin: string
  let roomId: string

  const post = (path: string, body: object, token = admin) =>
    t.http().post(`/api${path}`).auth(token, { type: "bearer" }).send(body)
  const booking = (from: string, to: string) => ({
    resource: { type: "room", id: roomId },
    title: "Practice",
    borrowerName: "Choir",
    startAt: `2027-01-10T${from}:00Z`,
    endAt: `2027-01-10T${to}:00Z`,
  })

  beforeAll(async () => {
    t = await createTestApp()
    admin = await registerOrg(t, "Booking Church", "admin@booking.test")
    roomId = (await post("/rooms", { name: "Hall", description: "" }).expect(201)).body.id
  })
  afterAll(() => t?.app.close())

  it("refuses an overlap but allows back-to-back bookings", async () => {
    await post("/bookings", booking("09:00", "10:00")).expect(201)
    await post("/bookings", booking("09:30", "10:30")).expect(409)
    await post("/bookings", booking("10:00", "11:00")).expect(201)
  })

  it("lets exactly one of several simultaneous requests win", async () => {
    const statuses = await Promise.all(Array.from({ length: 5 }, async () => (await post("/bookings", booking("13:00", "14:00"))).status))
    expect(statuses.sort()).toEqual([201, 409, 409, 409, 409])
  })

  it("frees the slot when a booking is cancelled", async () => {
    const { body } = await post("/bookings", booking("15:00", "16:00")).expect(201)
    await t.http().patch(`/api/bookings/${body.id}`).auth(admin, { type: "bearer" }).send({ status: "cancelled" }).expect(200)
    await post("/bookings", booking("15:00", "16:00")).expect(201)
  })

  it("rolls an event back when its room is taken", async () => {
    await post("/events", { title: "Clash", description: "", startAt: "2027-01-10T09:00:00Z", endAt: "2027-01-10T10:00:00Z", resources: [{ type: "room", id: roomId }] }).expect(409)
    const events = await t.http().get("/api/events").auth(admin, { type: "bearer" }).expect(200)
    expect(events.body).toEqual([])
  })

  it("does not book another church's room", async () => {
    const other = await registerOrg(t, "Other Church", "admin@other.test")
    await post("/bookings", booking("18:00", "19:00"), other).expect(404)
  })

  describe("approval", () => {
    let ana: string
    let ben: string
    const patch = (id: string, body: object, token: string) =>
      t.http().patch(`/api/bookings/${id}`).auth(token, { type: "bearer" }).send(body)

    beforeAll(async () => {
      ana = await addLeader(t, admin, "ana@booking.test", ["members"])
      ben = await addLeader(t, admin, "ben@booking.test", ["members"])
    })

    it("holds a leader's request until an admin approves it", async () => {
      const { body } = await post("/bookings", booking("20:00", "21:00"), ana).expect(201)
      expect(body.status).toBe("pending")
      expect(body.createdBy.name).toBe("Leader")

      await patch(body.id, { status: "confirmed" }, ana).expect(403)
      const approved = await patch(body.id, { status: "confirmed" }, admin).expect(200)
      expect(approved.body.status).toBe("confirmed")
      await post("/bookings", booking("20:00", "21:00"), ben).expect(409)
    })

    it("lets everyone see a booking but only its owner or an approver change it", async () => {
      const { body } = await post("/bookings", booking("06:00", "07:00"), ana).expect(201)
      const seen = await t.http().get("/api/bookings").auth(ben, { type: "bearer" }).expect(200)
      expect(seen.body.map((b: { id: string }) => b.id)).toContain(body.id)

      await patch(body.id, { notes: "mine" }, ben).expect(403)
      await patch(body.id, { notes: "projector" }, ana).expect(200)
      await patch(body.id, { notes: "by admin" }, admin).expect(200)
      await t.http().delete(`/api/bookings/${body.id}`).auth(ana, { type: "bearer" }).expect(403)
    })

    it("accepts competing requests and confirms only one", async () => {
      const first = (await post("/bookings", booking("04:00", "05:00"), ana).expect(201)).body
      const second = (await post("/bookings", booking("04:30", "05:30"), ben).expect(201)).body
      await patch(first.id, { status: "confirmed" }, admin).expect(200)
      await patch(second.id, { status: "confirmed" }, admin).expect(409)
      const rejected = await patch(second.id, { status: "rejected", decisionNote: "Taken" }, admin).expect(200)
      expect(rejected.body).toMatchObject({ status: "rejected", decisionNote: "Taken" })
    })

    it("asks for approval again when the owner moves a confirmed booking", async () => {
      const { body } = await post("/bookings", booking("02:00", "03:00"), ana).expect(201)
      await patch(body.id, { status: "confirmed" }, admin).expect(200)
      const moved = await patch(body.id, { endAt: "2027-01-10T03:30:00Z" }, ana).expect(200)
      expect(moved.body.status).toBe("pending")
    })
  })
})
