import { ConflictException, Injectable, NotFoundException } from "@nestjs/common"
import type { EventCreateInput, EventResourceResponse, EventResponse, EventUpdateInput } from "@gembala/shared"
import { BookingsService } from "../bookings/bookings.service"
import { InjectDb, type Db } from "../db/drizzle.module"
import { events } from "../db/schema"
import { GoogleCalendarService } from "../google/google-calendar.service"
import { EventsRepository } from "./events.repository"

type EventRow = typeof events.$inferSelect

function toResponse(row: EventRow, resources: EventResourceResponse[]): EventResponse {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    startAt: row.startAt.toISOString(),
    endAt: row.endAt.toISOString(),
    isPublic: row.isPublic,
    resources,
  }
}

// An event owns bookings for the rooms and assets it uses. Event writes and
// their bookings commit together, so a conflict rolls the whole edit back.
@Injectable()
export class EventsService {
  constructor(
    private readonly events: EventsRepository,
    private readonly bookings: BookingsService,
    private readonly googleCalendar: GoogleCalendarService,
    @InjectDb() private readonly db: Db,
  ) {}

  async list(orgId: string): Promise<EventResponse[]> {
    const rows = await this.events.listByOrg(orgId)
    const resources = await this.bookings.resourcesByEvent(orgId, rows.map((r) => r.id))
    return rows
      .map((r) => toResponse(r, resources.get(r.id) ?? []))
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
  }

  async detail(orgId: string, id: string): Promise<EventResponse> {
    const row = await this.events.findByIdInOrg(orgId, id)
    if (!row) throw new NotFoundException("event not found")
    return this.withResources(orgId, row)
  }

  private async withResources(orgId: string, row: EventRow): Promise<EventResponse> {
    const resources = await this.bookings.resourcesByEvent(orgId, [row.id])
    return toResponse(row, resources.get(row.id) ?? [])
  }

  async create(orgId: string, input: EventCreateInput): Promise<EventResponse> {
    const { row, bookingIds } = await this.db.transaction(async (tx) => {
      const row = await this.events.insert(
        {
          orgId,
          title: input.title,
          description: input.description,
          startAt: input.startAt,
          endAt: input.endAt,
          isPublic: input.isPublic,
        },
        tx,
      )
      const bookingIds = await this.bookings.syncForEvent(orgId, row, input.resources, tx)
      return { row, bookingIds }
    })
    this.googleCalendar.eventChanged(orgId, row.id)
    this.googleCalendar.bookingsChanged(orgId, bookingIds)
    return this.withResources(orgId, row)
  }

  async update(orgId: string, id: string, input: EventUpdateInput): Promise<EventResponse> {
    const existing = await this.events.findByIdInOrg(orgId, id)
    if (!existing) throw new NotFoundException("event not found")

    const startAt = input.startAt ?? existing.startAt
    const endAt = input.endAt ?? existing.endAt
    if (endAt <= startAt) throw new ConflictException("end must be after start")

    const { row, bookingIds } = await this.db.transaction(async (tx) => {
      const row = await this.events.update(
        orgId,
        id,
        {
          startAt,
          endAt,
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
        },
        tx,
      )
      const bookingIds = await this.bookings.syncForEvent(orgId, row, input.resources, tx)
      return { row, bookingIds }
    })
    this.googleCalendar.eventChanged(orgId, id)
    this.googleCalendar.bookingsChanged(orgId, bookingIds)
    return this.withResources(orgId, row)
  }

  async remove(orgId: string, id: string): Promise<void> {
    const existing = await this.events.findByIdInOrg(orgId, id)
    if (!existing) throw new NotFoundException("event not found")
    const bookingIds = await this.bookings.idsForEvent(orgId, id)
    await this.events.delete(orgId, id)
    this.googleCalendar.eventChanged(orgId, id)
    this.googleCalendar.bookingsChanged(orgId, bookingIds)
  }
}
