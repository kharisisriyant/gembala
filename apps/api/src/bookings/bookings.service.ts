import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common"
import type {
  BookingCreateInput,
  BookingListQuery,
  BookingResourceRef,
  BookingResponse,
  BookingStatus,
  BookingUpdateInput,
  EventResourceResponse,
} from "@gembala/shared"
import { bookingLifecycle, canTransition } from "@gembala/shared"
import type { AuthContext } from "../authz/auth-context"
import type { Db, Tx } from "../db/drizzle.module"
import { GoogleCalendarService } from "../google/google-calendar.service"
import { BookingsRepository, type BookingWithResource } from "./bookings.repository"

const EXCLUSION_VIOLATION = "23P01"

// pg's exclusion_violation, which drizzle may wrap in a query error.
function isOverlapViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null
  return e?.code === EXCLUSION_VIOLATION || e?.cause?.code === EXCLUSION_VIOLATION
}

// Approvers decide on requests and change any booking; their own need no approval.
// Everyone else requests, and changes only what they entered.
const isApprover = (auth: AuthContext) => auth.isSystemAdmin || auth.permissions.has("bookings:update")

export function resourceOf({ room, asset }: Pick<BookingWithResource, "room" | "asset">): EventResourceResponse {
  if (room) return { type: "room", id: room.id, name: room.name }
  return { type: "asset", id: asset!.id, name: asset!.name }
}

function toResponse(row: BookingWithResource): BookingResponse {
  const b = row.booking
  return {
    id: b.id,
    resource: resourceOf(row),
    eventId: b.eventId,
    title: b.title,
    startAt: b.startAt.toISOString(),
    endAt: b.endAt.toISOString(),
    status: b.status,
    memberId: b.memberId,
    borrowerName: b.borrowerName,
    borrowerContact: b.borrowerContact,
    notes: b.notes,
    createdBy: row.creator,
    decisionNote: b.decisionNote,
  }
}

const refOf = (row: BookingWithResource["booking"]): BookingResourceRef =>
  row.roomId ? { type: "room", id: row.roomId } : { type: "asset", id: row.assetId! }

const refKey = (ref: BookingResourceRef) => `${ref.type}:${ref.id}`

@Injectable()
export class BookingsService {
  constructor(private readonly bookings: BookingsRepository, private readonly googleCalendar: GoogleCalendarService) {}

  async list(orgId: string, query: BookingListQuery): Promise<BookingResponse[]> {
    const rows = await this.bookings.list(orgId, query)
    return rows.map(toResponse).sort((a, b) => a.startAt.localeCompare(b.startAt))
  }

  async detail(orgId: string, id: string): Promise<BookingResponse> {
    return toResponse(await this.load(orgId, id))
  }

  async create(auth: AuthContext, input: BookingCreateInput): Promise<BookingResponse> {
    const { orgId, userId } = auth
    const status = isApprover(auth) ? "confirmed" : "pending"
    await this.assertBookable(orgId, input.resource)
    if (input.memberId) await this.assertMember(orgId, input.memberId)
    if (status === "pending") await this.assertFree(orgId, input.resource, input.startAt, input.endAt)

    const row = await this.guardOverlap(orgId, input.resource, input.startAt, input.endAt, undefined, () =>
      this.bookings.insert({
        orgId,
        roomId: input.resource.type === "room" ? input.resource.id : null,
        assetId: input.resource.type === "asset" ? input.resource.id : null,
        title: input.title,
        startAt: input.startAt,
        endAt: input.endAt,
        status,
        memberId: input.memberId ?? null,
        borrowerName: input.borrowerName,
        borrowerContact: input.borrowerContact,
        notes: input.notes,
        createdBy: userId,
      }),
    )
    this.googleCalendar.bookingsChanged(orgId, [row.id])
    return this.detail(orgId, row.id)
  }

  async update(auth: AuthContext, id: string, input: BookingUpdateInput): Promise<BookingResponse> {
    const { orgId } = auth
    const existing = await this.load(orgId, id)
    const current = existing.booking
    this.assertMayUpdate(auth, current, input)

    const touchesSchedule = input.title !== undefined || input.startAt !== undefined || input.endAt !== undefined
    if (current.eventId && (touchesSchedule || input.status === "pending")) {
      throw new ConflictException("this booking follows its event; edit the event instead")
    }

    const startAt = input.startAt ?? current.startAt
    const endAt = input.endAt ?? current.endAt
    if (endAt <= startAt) throw new ConflictException("end must be after start")
    const borrowerName = input.borrowerName ?? current.borrowerName
    if (!current.eventId && borrowerName.trim() === "") throw new ConflictException("borrower name is required")
    if (input.memberId) await this.assertMember(orgId, input.memberId)

    const moved = +startAt !== +current.startAt || +endAt !== +current.endAt
    const reworded = input.title !== undefined && input.title !== current.title
    const status = this.nextStatus(auth, current.status, input.status, moved || reworded)
    const ref = refOf(current)
    const approving = status === "confirmed" && (current.status === "pending" || current.status === "rejected")
    if (approving) await this.assertBookable(orgId, ref)
    if (status === "pending" && (moved || current.status !== "pending")) {
      await this.assertFree(orgId, ref, startAt, endAt, id)
    }

    const row = await this.guardOverlap(orgId, ref, startAt, endAt, id, () =>
      this.bookings.updateUnchanged(current, {
        startAt,
        endAt,
        borrowerName,
        status,
        ...this.decisionPatch(auth, current.status, status, input.decisionNote),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.memberId !== undefined ? { memberId: input.memberId } : {}),
        ...(input.borrowerContact !== undefined ? { borrowerContact: input.borrowerContact } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      }),
    )
    if (!row) throw new ConflictException("this booking was just changed; refresh and try again")
    this.googleCalendar.bookingsChanged(orgId, [id])
    return this.detail(orgId, id)
  }

  async remove(orgId: string, id: string): Promise<void> {
    await this.load(orgId, id)
    await this.bookings.delete(orgId, id)
    this.googleCalendar.bookingsChanged(orgId, [id])
  }

  // ---- used by EventsService --------------------------------------------

  // The confirmed resources booked for each event, keyed by event id.
  async resourcesByEvent(orgId: string, eventIds: string[]): Promise<Map<string, EventResourceResponse[]>> {
    const rows = await this.bookings.listConfirmedForEvents(orgId, eventIds)
    const byEvent = new Map<string, EventResourceResponse[]>()
    for (const row of rows) {
      const list = byEvent.get(row.booking.eventId!) ?? []
      list.push(resourceOf(row))
      byEvent.set(row.booking.eventId!, list)
    }
    for (const list of byEvent.values()) list.sort((a, b) => a.name.localeCompare(b.name))
    return byEvent
  }

  async idsForEvent(orgId: string, eventId: string): Promise<string[]> {
    return (await this.bookings.listAllForEvent(orgId, eventId)).map((b) => b.id)
  }

  // Makes an event's bookings match `resources` (when given) and its current
  // schedule, inside the caller's transaction. Returns every booking id touched,
  // deleted ones included, so the caller can refresh Google after the commit.
  async syncForEvent(
    orgId: string,
    event: { id: string; title: string; startAt: Date; endAt: Date },
    resources: BookingResourceRef[] | undefined,
    tx: Db | Tx,
  ): Promise<string[]> {
    const existing = await this.bookings.listAllForEvent(orgId, event.id, tx)
    const keep = resources ? new Map(resources.map((r) => [refKey(r), r])) : null
    const touched: string[] = []

    const stale = keep ? existing.filter((b) => !keep.has(refKey(refOf(b)))) : []
    await this.bookings.deleteMany(orgId, stale.map((b) => b.id), tx)
    touched.push(...stale.map((b) => b.id))

    const staleIds = new Set(stale.map((b) => b.id))
    for (const b of existing) {
      if (staleIds.has(b.id)) continue
      const unchanged = b.title === event.title && +b.startAt === +event.startAt && +b.endAt === +event.endAt
      if (unchanged) continue
      await this.guardOverlap(orgId, refOf(b), event.startAt, event.endAt, b.id, () =>
        this.bookings.update(orgId, b.id, { title: event.title, startAt: event.startAt, endAt: event.endAt }, tx),
      )
      touched.push(b.id)
    }

    const have = new Set(existing.map((b) => refKey(refOf(b))))
    for (const ref of keep?.values() ?? []) {
      if (have.has(refKey(ref))) continue
      await this.assertBookable(orgId, ref, tx)
      const row = await this.guardOverlap(orgId, ref, event.startAt, event.endAt, undefined, () =>
        this.bookings.insert(
          {
            orgId,
            eventId: event.id,
            roomId: ref.type === "room" ? ref.id : null,
            assetId: ref.type === "asset" ? ref.id : null,
            title: event.title,
            startAt: event.startAt,
            endAt: event.endAt,
          },
          tx,
        ),
      )
      touched.push(row.id)
    }
    return touched
  }

  // ---- internals ---------------------------------------------------------

  private async load(orgId: string, id: string): Promise<BookingWithResource> {
    const row = await this.bookings.findWithResource(orgId, id)
    if (!row) throw new NotFoundException("booking not found")
    return row
  }

  private assertMayUpdate(auth: AuthContext, current: BookingWithResource["booking"], input: BookingUpdateInput): void {
    if (isApprover(auth)) return
    if (current.createdBy !== auth.userId) throw new ForbiddenException("you can only change your own bookings")
    if (input.status === "confirmed" || input.status === "rejected" || input.decisionNote !== undefined) {
      throw new ForbiddenException("only an approver can approve or reject a booking")
    }
  }

  // Where an update leaves the booking. A requester who changes what was approved
  // (purpose or times), or anything on a rejected request, asks for approval again.
  private nextStatus(
    auth: AuthContext,
    from: BookingStatus,
    wanted: BookingStatus | undefined,
    changed: boolean,
  ): BookingStatus {
    const to = wanted ?? from
    if (to !== from && !canTransition(bookingLifecycle, from, to)) {
      throw new ConflictException(`a ${from} booking cannot become ${to}`)
    }
    if (isApprover(auth)) return to
    return to === "rejected" || (to === "confirmed" && changed) ? "pending" : to
  }

  private decisionPatch(auth: AuthContext, from: BookingStatus, to: BookingStatus, note: string | undefined) {
    if (from === to) return {}
    if (to === "pending") return { decidedBy: null, decidedAt: null, decisionNote: "" }
    if (to === "cancelled") return {}
    return { decidedBy: auth.userId, decidedAt: new Date(), decisionNote: note ?? "" }
  }

  // Requests do not hold a slot, so the constraint ignores them. Turn away one
  // that could not be approved as things stand.
  private async assertFree(orgId: string, ref: BookingResourceRef, startAt: Date, endAt: Date, excludeId?: string): Promise<void> {
    const conflict = await this.bookings.findConflict(orgId, ref, startAt, endAt, excludeId)
    if (conflict) throw new ConflictException(`${ref.type} already booked for "${conflict.title}" at that time`)
  }

  private async assertMember(orgId: string, memberId: string): Promise<void> {
    if (!(await this.bookings.memberExistsInOrg(orgId, memberId))) throw new NotFoundException("member not found")
  }

  // The resource must exist in the org and be active. Existing bookings of a
  // since-deactivated resource are left alone; only new ones are refused.
  private async assertBookable(orgId: string, ref: BookingResourceRef, tx?: Db | Tx): Promise<void> {
    const row =
      ref.type === "room"
        ? await this.bookings.findRoomInOrg(orgId, ref.id, tx)
        : await this.bookings.findAssetInOrg(orgId, ref.id, tx)
    if (!row) throw new NotFoundException(`${ref.type} not found`)
    if (!row.isActive) throw new ConflictException(`${ref.type} "${row.name}" is not active`)
  }

  // Runs a write and turns the database's overlap rejection into a 409 that
  // names the booking in the way. Concurrent requests are decided by Postgres,
  // not by a read in this process.
  private async guardOverlap<T>(
    orgId: string,
    ref: BookingResourceRef,
    startAt: Date,
    endAt: Date,
    excludeBookingId: string | undefined,
    write: () => Promise<T>,
  ): Promise<T> {
    try {
      return await write()
    } catch (err) {
      if (!isOverlapViolation(err)) throw err
      const conflict = await this.bookings.findConflict(orgId, ref, startAt, endAt, excludeBookingId)
      throw new ConflictException(
        conflict ? `${ref.type} already booked for "${conflict.title}" at that time` : `${ref.type} already booked at that time`,
      )
    }
  }
}
