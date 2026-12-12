import { ConflictException, NotFoundException } from "@nestjs/common"
import { EventsService } from "./events.service"
import type { EventsRepository } from "./events.repository"
import type { BookingsService } from "../bookings/bookings.service"

function makeRepo(): jest.Mocked<EventsRepository> {
  return {
    listByOrg: jest.fn(),
    findByIdInOrg: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  } as unknown as jest.Mocked<EventsRepository>
}

function makeBookings(): jest.Mocked<BookingsService> {
  return {
    resourcesByEvent: jest.fn().mockResolvedValue(new Map()),
    idsForEvent: jest.fn().mockResolvedValue([]),
    syncForEvent: jest.fn().mockResolvedValue([]),
  } as unknown as jest.Mocked<BookingsService>
}

const orgId = "org-1"
const eventRow = {
  id: "e1",
  orgId,
  title: "Sunday Service",
  description: "",
  startAt: new Date("2026-01-04T09:00:00Z"),
  endAt: new Date("2026-01-04T10:00:00Z"),
  isPublic: true,
  createdAt: new Date(),
}
const hall = { type: "room" as const, id: "room-1", name: "Main Hall" }

describe("EventsService", () => {
  let repo: jest.Mocked<EventsRepository>
  let bookings: jest.Mocked<BookingsService>
  let service: EventsService
  let googleCalendar: { eventChanged: jest.Mock; bookingsChanged: jest.Mock }
  const tx = { tx: true }
  const db = { transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)) }

  beforeEach(() => {
    repo = makeRepo()
    bookings = makeBookings()
    googleCalendar = { eventChanged: jest.fn(), bookingsChanged: jest.fn() }
    db.transaction.mockClear()
    service = new EventsService(repo, bookings, googleCalendar as any, db as any)
  })

  describe("create", () => {
    it("inserts the event and syncs its bookings in one transaction", async () => {
      repo.insert.mockResolvedValue(eventRow as any)
      bookings.syncForEvent.mockResolvedValue(["b1"])
      bookings.resourcesByEvent.mockResolvedValue(new Map([["e1", [hall]]]))
      const resources = [{ type: "room" as const, id: "room-1" }]

      const result = await service.create(orgId, {
        title: "Sunday Service",
        description: "",
        startAt: eventRow.startAt,
        endAt: eventRow.endAt,
        isPublic: true,
        resources,
      })

      expect(db.transaction).toHaveBeenCalledTimes(1)
      expect(repo.insert).toHaveBeenCalledWith(expect.not.objectContaining({ roomId: expect.anything() }), tx)
      expect(bookings.syncForEvent).toHaveBeenCalledWith(orgId, eventRow, resources, tx)
      expect(googleCalendar.bookingsChanged).toHaveBeenCalledWith(orgId, ["b1"])
      expect(result.resources).toEqual([hall])
    })

    it("does not touch Google when the booking sync fails", async () => {
      repo.insert.mockResolvedValue(eventRow as any)
      bookings.syncForEvent.mockRejectedValue(new ConflictException("room already booked"))

      await expect(
        service.create(orgId, { title: "x", description: "", startAt: eventRow.startAt, endAt: eventRow.endAt, isPublic: false, resources: [hall] }),
      ).rejects.toThrow(ConflictException)
      expect(googleCalendar.eventChanged).not.toHaveBeenCalled()
      expect(googleCalendar.bookingsChanged).not.toHaveBeenCalled()
    })
  })

  describe("update", () => {
    it("404s on unknown event", async () => {
      repo.findByIdInOrg.mockResolvedValue(undefined as any)

      await expect(service.update(orgId, "missing", {} as any)).rejects.toThrow(NotFoundException)
    })

    it("rejects end before start", async () => {
      repo.findByIdInOrg.mockResolvedValue(eventRow as any)

      await expect(
        service.update(orgId, eventRow.id, {
          startAt: new Date("2026-01-04T12:00:00Z"),
          endAt: new Date("2026-01-04T11:00:00Z"),
        } as any),
      ).rejects.toThrow(ConflictException)
      expect(db.transaction).not.toHaveBeenCalled()
    })

    it("moves bookings with the event and leaves resources alone when none are given", async () => {
      repo.findByIdInOrg.mockResolvedValue(eventRow as any)
      const moved = { ...eventRow, startAt: new Date("2026-01-04T11:00:00Z"), endAt: new Date("2026-01-04T12:00:00Z") }
      repo.update.mockResolvedValue(moved as any)

      await service.update(orgId, eventRow.id, { startAt: moved.startAt, endAt: moved.endAt })

      expect(bookings.syncForEvent).toHaveBeenCalledWith(orgId, moved, undefined, tx)
    })
  })

  describe("remove", () => {
    it("404s on unknown event", async () => {
      repo.findByIdInOrg.mockResolvedValue(undefined as any)

      await expect(service.remove(orgId, "missing")).rejects.toThrow(NotFoundException)
      expect(repo.delete).not.toHaveBeenCalled()
    })

    it("deletes the event and refreshes Google for the bookings that went with it", async () => {
      repo.findByIdInOrg.mockResolvedValue(eventRow as any)
      bookings.idsForEvent.mockResolvedValue(["b1", "b2"])

      await service.remove(orgId, eventRow.id)

      expect(repo.delete).toHaveBeenCalledWith(orgId, eventRow.id)
      expect(googleCalendar.eventChanged).toHaveBeenCalledWith(orgId, eventRow.id)
      expect(googleCalendar.bookingsChanged).toHaveBeenCalledWith(orgId, ["b1", "b2"])
    })
  })

  describe("list", () => {
    it("sorts by start time and attaches resources", async () => {
      repo.listByOrg.mockResolvedValue([
        { ...eventRow, id: "e2", startAt: new Date("2026-01-05T09:00:00Z"), endAt: new Date("2026-01-05T10:00:00Z") },
        eventRow,
      ] as any)
      bookings.resourcesByEvent.mockResolvedValue(new Map([["e1", [hall]]]))

      const result = await service.list(orgId)

      expect(result.map((e) => e.id)).toEqual(["e1", "e2"])
      expect(result[0].resources).toEqual([hall])
      expect(result[1].resources).toEqual([])
    })
  })
})
