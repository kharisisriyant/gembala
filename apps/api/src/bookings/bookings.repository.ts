import { Injectable } from "@nestjs/common"
import { and, eq, gt, inArray, lt, ne, sql } from "drizzle-orm"
import type { BookingListQuery, BookingResourceRef } from "@gembala/shared"
import { InjectDb, type Db, type Tx } from "../db/drizzle.module"
import { assets, bookings, members, rooms, users } from "../db/schema"

export type BookingInsert = typeof bookings.$inferInsert
export type BookingPatch = Partial<typeof bookings.$inferInsert>
export type BookingWithResource = {
  booking: typeof bookings.$inferSelect
  room: typeof rooms.$inferSelect | null
  asset: typeof assets.$inferSelect | null
  creator: { id: string; name: string } | null
}

const resourceColumn = (ref: BookingResourceRef) => (ref.type === "room" ? bookings.roomId : bookings.assetId)

@Injectable()
export class BookingsRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  private selectWithResource(tx: Db | Tx) {
    return tx
      .select({ booking: bookings, room: rooms, asset: assets, creator: { id: users.id, name: users.name } })
      .from(bookings)
      .leftJoin(rooms, eq(rooms.id, bookings.roomId))
      .leftJoin(assets, eq(assets.id, bookings.assetId))
      .leftJoin(users, eq(users.id, bookings.createdBy))
  }

  async findRoomInOrg(orgId: string, id: string, tx: Db | Tx = this.db) {
    const [row] = await tx.select().from(rooms).where(and(eq(rooms.id, id), eq(rooms.orgId, orgId)))
    return row
  }

  async findAssetInOrg(orgId: string, id: string, tx: Db | Tx = this.db) {
    const [row] = await tx.select().from(assets).where(and(eq(assets.id, id), eq(assets.orgId, orgId)))
    return row
  }

  async memberExistsInOrg(orgId: string, id: string, tx: Db | Tx = this.db) {
    const [row] = await tx
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.id, id), eq(members.orgId, orgId)))
    return Boolean(row)
  }

  async list(orgId: string, query: BookingListQuery, tx: Db | Tx = this.db) {
    return this.selectWithResource(tx).where(
      and(
        eq(bookings.orgId, orgId),
        ...(query.from ? [gt(bookings.endAt, query.from)] : []),
        ...(query.to ? [lt(bookings.startAt, query.to)] : []),
        ...(query.roomId ? [eq(bookings.roomId, query.roomId)] : []),
        ...(query.assetId ? [eq(bookings.assetId, query.assetId)] : []),
        ...(query.status ? [eq(bookings.status, query.status)] : []),
      ),
    )
  }

  async findWithResource(orgId: string, id: string, tx: Db | Tx = this.db) {
    const [row] = await this.selectWithResource(tx).where(and(eq(bookings.id, id), eq(bookings.orgId, orgId)))
    return row
  }

  async listConfirmedForEvents(orgId: string, eventIds: string[], tx: Db | Tx = this.db) {
    if (eventIds.length === 0) return []
    return this.selectWithResource(tx).where(
      and(eq(bookings.orgId, orgId), eq(bookings.status, "confirmed"), inArray(bookings.eventId, eventIds)),
    )
  }

  async listAllForEvent(orgId: string, eventId: string, tx: Db | Tx = this.db) {
    return tx
      .select()
      .from(bookings)
      .where(and(eq(bookings.orgId, orgId), eq(bookings.eventId, eventId)))
  }

  // The confirmed booking that overlaps the range on the same resource, if any.
  // Words the 409 and turns away requests for a taken slot; the exclusion
  // constraint is what enforces it.
  async findConflict(
    orgId: string,
    ref: BookingResourceRef,
    startAt: Date,
    endAt: Date,
    excludeBookingId: string | undefined,
    tx: Db | Tx = this.db,
  ) {
    const [row] = await tx
      .select({ id: bookings.id, title: bookings.title })
      .from(bookings)
      .where(
        and(
          eq(bookings.orgId, orgId),
          eq(resourceColumn(ref), ref.id),
          eq(bookings.status, "confirmed"),
          lt(bookings.startAt, endAt),
          gt(bookings.endAt, startAt),
          ...(excludeBookingId ? [ne(bookings.id, excludeBookingId)] : []),
        ),
      )
      .limit(1)
    return row
  }

  // Bookings of a resource, used to decide whether it can be deleted.
  async resourceBookingStats(orgId: string, ref: BookingResourceRef, now: Date, tx: Db | Tx = this.db) {
    const [row] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        upcoming: sql<number>`count(*) filter (where ${bookings.status} = 'confirmed' and ${bookings.endAt} > ${now})::int`,
      })
      .from(bookings)
      .where(and(eq(bookings.orgId, orgId), eq(resourceColumn(ref), ref.id)))
    return row
  }

  async insert(input: BookingInsert, tx: Db | Tx = this.db) {
    const [row] = await tx.insert(bookings).values(input).returning()
    return row
  }

  async update(orgId: string, id: string, patch: BookingPatch, tx: Db | Tx = this.db) {
    const [row] = await tx
      .update(bookings)
      .set(patch)
      .where(and(eq(bookings.id, id), eq(bookings.orgId, orgId)))
      .returning()
    return row
  }

  // Writes only if the booking still has the status, purpose and times the caller
  // read, so an approval and a requester's edit cannot silently overtake each other.
  async updateUnchanged(current: BookingWithResource["booking"], patch: BookingPatch, tx: Db | Tx = this.db) {
    const [row] = await tx
      .update(bookings)
      .set(patch)
      .where(
        and(
          eq(bookings.id, current.id),
          eq(bookings.orgId, current.orgId),
          eq(bookings.status, current.status),
          eq(bookings.title, current.title),
          eq(bookings.startAt, current.startAt),
          eq(bookings.endAt, current.endAt),
        ),
      )
      .returning()
    return row
  }

  async delete(orgId: string, id: string, tx: Db | Tx = this.db) {
    await tx.delete(bookings).where(and(eq(bookings.id, id), eq(bookings.orgId, orgId)))
  }

  async deleteMany(orgId: string, ids: string[], tx: Db | Tx = this.db) {
    if (ids.length === 0) return
    await tx.delete(bookings).where(and(eq(bookings.orgId, orgId), inArray(bookings.id, ids)))
  }
}
