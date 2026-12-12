import { Injectable } from "@nestjs/common"
import { and, eq, gte } from "drizzle-orm"
import { InjectDb, type Db } from "../db/drizzle.module"
import { assets, bookings, events, googleCalendarConnections, organizations, rooms } from "../db/schema"

export type GoogleCalendarConnection = typeof googleCalendarConnections.$inferSelect
export type GoogleCalendarConnectionPatch = Partial<Omit<typeof googleCalendarConnections.$inferInsert, "orgId">>

@Injectable()
export class GoogleCalendarRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async findByOrg(orgId: string) {
    const [row] = await this.db.select().from(googleCalendarConnections).where(eq(googleCalendarConnections.orgId, orgId))
    return row
  }

  async listAll() {
    return this.db.select().from(googleCalendarConnections)
  }

  async upsert(input: typeof googleCalendarConnections.$inferInsert) {
    const { orgId, ...rest } = input
    const [row] = await this.db
      .insert(googleCalendarConnections)
      .values(input)
      .onConflictDoUpdate({ target: googleCalendarConnections.orgId, set: rest })
      .returning()
    return row
  }

  async update(orgId: string, patch: GoogleCalendarConnectionPatch) {
    const [row] = await this.db
      .update(googleCalendarConnections)
      .set(patch)
      .where(eq(googleCalendarConnections.orgId, orgId))
      .returning()
    return row
  }

  async delete(orgId: string) {
    await this.db.delete(googleCalendarConnections).where(eq(googleCalendarConnections.orgId, orgId))
  }

  async orgName(orgId: string) {
    const [row] = await this.db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, orgId))
    return row?.name
  }

  async findEvent(orgId: string, eventId: string) {
    const [row] = await this.db.select().from(events).where(and(eq(events.id, eventId), eq(events.orgId, orgId)))
    return row
  }

  async eventsEndingAfter(orgId: string, cutoff: Date) {
    return this.db.select().from(events).where(and(eq(events.orgId, orgId), gte(events.endAt, cutoff)))
  }

  async roomNamesForEvent(orgId: string, eventId: string) {
    const rows = await this.db
      .select({ name: rooms.name })
      .from(bookings)
      .innerJoin(rooms, eq(rooms.id, bookings.roomId))
      .where(and(eq(bookings.orgId, orgId), eq(bookings.eventId, eventId), eq(bookings.status, "confirmed")))
    return rows.map((r) => r.name).sort((a, b) => a.localeCompare(b))
  }

  // A booking with its room or asset and, when it belongs to one, its event (for the description).
  async booking(orgId: string, bookingId: string) {
    const [row] = await this.bookingQuery().where(and(eq(bookings.id, bookingId), eq(bookings.orgId, orgId)))
    return row
  }

  async confirmedBookingsEndingAfter(orgId: string, cutoff: Date) {
    return this.bookingQuery().where(
      and(eq(bookings.orgId, orgId), eq(bookings.status, "confirmed"), gte(bookings.endAt, cutoff)),
    )
  }

  private bookingQuery() {
    return this.db
      .select({ booking: bookings, room: rooms, asset: assets, event: events })
      .from(bookings)
      .leftJoin(rooms, eq(rooms.id, bookings.roomId))
      .leftJoin(assets, eq(assets.id, bookings.assetId))
      .leftJoin(events, eq(events.id, bookings.eventId))
  }
}
