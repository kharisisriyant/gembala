import { sql } from "drizzle-orm"
import { check, index, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core"
import { assets } from "../assets/assets.schema"
import { organizations, users } from "../auth/auth.schema"
import { events } from "../events/events.schema"
import { members } from "../members/members.schema"
import { rooms } from "../rooms/rooms.schema"

export const bookingStatus = pgEnum("booking_status", ["pending", "confirmed", "rejected", "cancelled"])

// A reservation of exactly one room or one asset for a time range. Overlap of
// confirmed bookings on the same resource is blocked by an exclusion constraint
// that drizzle cannot express; it lives in the migration (see 0024).
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    roomId: uuid("room_id").references(() => rooms.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").references(() => assets.id, { onDelete: "restrict" }),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    status: bookingStatus("status").notNull().default("confirmed"),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "set null" }),
    borrowerName: text("borrower_name").notNull().default(""),
    borrowerContact: text("borrower_contact").notNull().default(""),
    notes: text("notes").notNull().default(""),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    // Set when a request is approved or rejected, cleared when it is pending again.
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionNote: text("decision_note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("bookings_org_start_idx").on(t.orgId, t.startAt),
    index("bookings_room_idx").on(t.roomId),
    index("bookings_asset_idx").on(t.assetId),
    index("bookings_event_idx").on(t.eventId),
    check("bookings_one_resource", sql`num_nonnulls(${t.roomId}, ${t.assetId}) = 1`),
    check("bookings_end_after_start", sql`${t.endAt} > ${t.startAt}`),
    check("bookings_borrower_or_event", sql`${t.eventId} IS NOT NULL OR ${t.borrowerName} <> ''`),
  ],
)
