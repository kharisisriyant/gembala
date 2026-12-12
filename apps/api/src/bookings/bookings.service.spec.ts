import { ConflictException, NotFoundException } from "@nestjs/common"
import { BookingsService } from "./bookings.service"
import type { BookingsRepository } from "./bookings.repository"

function makeRepo(): jest.Mocked<BookingsRepository> {
  return {
    findRoomInOrg: jest.fn(),
    findAssetInOrg: jest.fn(),
    memberExistsInOrg: jest.fn(),
    list: jest.fn(),
    findWithResource: jest.fn(),
    listConfirmedForEvents: jest.fn(),
    listAllForEvent: jest.fn(),
    findConflict: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    deleteMany: jest.fn(),
  } as unknown as jest.Mocked<BookingsRepository>
}

const orgId = "org-1"
const start = new Date("2026-01-04T09:00:00Z")
const end = new Date("2026-01-04T10:00:00Z")
const room = { id: "room-1", orgId, name: "Main Hall", isActive: true }
const van = { id: "asset-1", orgId, name: "Van", isActive: true }
const bookingRow = {
  id: "b1",
  orgId,
  roomId: "room-1",
  assetId: null,
  eventId: null,
  title: "Choir practice",
  startAt: start,
  endAt: end,
  status: "confirmed" as const,
  memberId: null,
  borrowerName: "Budi",
  borrowerContact: "",
  notes: "",
  createdBy: null,
  createdAt: new Date(),
}
// What pg raises on an exclusion violation, as drizzle wraps it.
const overlapError = Object.assign(new Error("failed query"), { cause: { code: "23P01" } })

describe("BookingsService", () => {
  let repo: jest.Mocked<BookingsRepository>
  let google: { bookingsChanged: jest.Mock }
  let service: BookingsService

  beforeEach(() => {
    repo = makeRepo()
    google = { bookingsChanged: jest.fn() }
    service = new BookingsService(repo, google as any)
  })

  describe("create", () => {
    const input = { resource: { type: "room" as const, id: "room-1" }, title: "Choir", startAt: start, endAt: end, borrowerName: "Budi", borrowerContact: "", notes: "" }

    it("404s when the room is not in this org", async () => {
      repo.findRoomInOrg.mockResolvedValue(undefined as any)
      await expect(service.create(orgId, "u1", input)).rejects.toThrow(NotFoundException)
      expect(repo.insert).not.toHaveBeenCalled()
    })

    it("refuses an inactive asset", async () => {
      repo.findAssetInOrg.mockResolvedValue({ ...van, isActive: false } as any)
      await expect(service.create(orgId, "u1", { ...input, resource: { type: "asset", id: "asset-1" } })).rejects.toThrow(ConflictException)
      expect(repo.insert).not.toHaveBeenCalled()
    })

    it("books an asset and refreshes Google", async () => {
      repo.findAssetInOrg.mockResolvedValue(van as any)
      repo.insert.mockResolvedValue({ ...bookingRow, id: "b2", roomId: null, assetId: "asset-1" } as any)
      repo.findWithResource.mockResolvedValue({ booking: { ...bookingRow, id: "b2", roomId: null, assetId: "asset-1" }, room: null, asset: van } as any)

      const result = await service.create(orgId, "u1", { ...input, resource: { type: "asset", id: "asset-1" } })

      expect(repo.insert).toHaveBeenCalledWith(expect.objectContaining({ roomId: null, assetId: "asset-1", createdBy: "u1", orgId }))
      expect(result.resource).toEqual({ type: "asset", id: "asset-1", name: "Van" })
      expect(google.bookingsChanged).toHaveBeenCalledWith(orgId, ["b2"])
    })

    it("turns the database's overlap rejection into a 409 naming the clash", async () => {
      repo.findRoomInOrg.mockResolvedValue(room as any)
      repo.insert.mockRejectedValue(overlapError)
      repo.findConflict.mockResolvedValue({ id: "b0", title: "Existing Meeting" })

      await expect(service.create(orgId, "u1", input)).rejects.toThrow(/Existing Meeting/)
      expect(google.bookingsChanged).not.toHaveBeenCalled()
    })

    it("rethrows other database errors untouched", async () => {
      repo.findRoomInOrg.mockResolvedValue(room as any)
      const boom = new Error("connection lost")
      repo.insert.mockRejectedValue(boom)
      await expect(service.create(orgId, "u1", input)).rejects.toBe(boom)
    })
  })

  describe("update", () => {
    it("refuses to reschedule a booking that follows an event", async () => {
      repo.findWithResource.mockResolvedValue({ booking: { ...bookingRow, eventId: "e1" }, room, asset: null } as any)
      await expect(service.update(orgId, "b1", { startAt: end })).rejects.toThrow(ConflictException)
      expect(repo.update).not.toHaveBeenCalled()
    })

    it("still lets an event booking be cancelled", async () => {
      const linked = { ...bookingRow, eventId: "e1", borrowerName: "" }
      repo.findWithResource.mockResolvedValue({ booking: linked, room, asset: null } as any)
      repo.update.mockResolvedValue(linked as any)

      await service.update(orgId, "b1", { status: "cancelled" })

      expect(repo.update).toHaveBeenCalledWith(orgId, "b1", expect.objectContaining({ status: "cancelled" }))
    })

    it("requires a borrower on a standalone booking", async () => {
      repo.findWithResource.mockResolvedValue({ booking: bookingRow, room, asset: null } as any)
      await expect(service.update(orgId, "b1", { borrowerName: " " })).rejects.toThrow(ConflictException)
    })

    it("re-confirming a cancelled booking that now clashes is a 409", async () => {
      repo.findWithResource.mockResolvedValue({ booking: { ...bookingRow, status: "cancelled" }, room, asset: null } as any)
      repo.update.mockRejectedValue(overlapError)
      repo.findConflict.mockResolvedValue(undefined as any)

      await expect(service.update(orgId, "b1", { status: "confirmed" })).rejects.toThrow(ConflictException)
      expect(repo.findConflict).toHaveBeenCalledWith(orgId, { type: "room", id: "room-1" }, start, end, "b1")
    })
  })

  describe("remove", () => {
    it("404s on an unknown booking", async () => {
      repo.findWithResource.mockResolvedValue(undefined as any)
      await expect(service.remove(orgId, "nope")).rejects.toThrow(NotFoundException)
    })

    it("deletes and refreshes Google", async () => {
      repo.findWithResource.mockResolvedValue({ booking: bookingRow, room, asset: null } as any)
      await service.remove(orgId, "b1")
      expect(repo.delete).toHaveBeenCalledWith(orgId, "b1")
      expect(google.bookingsChanged).toHaveBeenCalledWith(orgId, ["b1"])
    })
  })

  describe("syncForEvent", () => {
    const tx = {} as any
    const event = { id: "e1", title: "Service", startAt: start, endAt: end }
    const linked = { ...bookingRow, id: "b1", eventId: "e1", title: "Service", borrowerName: "" }

    it("adds a missing resource, drops a removed one and leaves a matching one", async () => {
      repo.listAllForEvent.mockResolvedValue([linked, { ...linked, id: "b2", roomId: null, assetId: "asset-1" }] as any)
      repo.findAssetInOrg.mockResolvedValue(van as any)
      repo.findRoomInOrg.mockResolvedValue({ ...room, id: "room-2" } as any)
      repo.insert.mockResolvedValue({ ...linked, id: "b3", roomId: "room-2" } as any)

      const touched = await service.syncForEvent(
        orgId,
        event,
        [
          { type: "room", id: "room-1" },
          { type: "room", id: "room-2" },
        ],
        tx,
      )

      expect(repo.deleteMany).toHaveBeenCalledWith(orgId, ["b2"], tx)
      expect(repo.insert).toHaveBeenCalledTimes(1)
      expect(repo.update).not.toHaveBeenCalled()
      expect(touched.sort()).toEqual(["b2", "b3"])
    })

    it("moves existing bookings when the event is rescheduled and resources are omitted", async () => {
      repo.listAllForEvent.mockResolvedValue([linked] as any)
      const later = { ...event, startAt: end, endAt: new Date("2026-01-04T11:00:00Z") }

      const touched = await service.syncForEvent(orgId, later, undefined, tx)

      expect(repo.deleteMany).toHaveBeenCalledWith(orgId, [], tx)
      expect(repo.update).toHaveBeenCalledWith(orgId, "b1", { title: "Service", startAt: later.startAt, endAt: later.endAt }, tx)
      expect(touched).toEqual(["b1"])
    })

    it("fails the whole sync with a 409 when a move clashes", async () => {
      repo.listAllForEvent.mockResolvedValue([linked] as any)
      repo.update.mockRejectedValue(overlapError)
      repo.findConflict.mockResolvedValue({ id: "b9", title: "Wedding" })

      await expect(service.syncForEvent(orgId, { ...event, endAt: new Date("2026-01-04T11:00:00Z") }, undefined, tx)).rejects.toThrow(/Wedding/)
    })

    it("de-duplicates a resource listed twice", async () => {
      repo.listAllForEvent.mockResolvedValue([])
      repo.findRoomInOrg.mockResolvedValue(room as any)
      repo.insert.mockResolvedValue({ ...linked, id: "b4" } as any)

      await service.syncForEvent(orgId, event, [{ type: "room", id: "room-1" }, { type: "room", id: "room-1" }], tx)

      expect(repo.insert).toHaveBeenCalledTimes(1)
    })
  })
})
