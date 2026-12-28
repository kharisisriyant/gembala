import { createTestApp, registerOrg, type TestApp } from "./test-app"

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
})
