# Asset Management and Standalone Bookings — Design

Date: 2026-12-12
Status: proposed (design agreed in grilling session; nothing built)

> **Update 2027-01-01:** decisions 1 and 4 are superseded. Users with
> `bookings:create` can now request bookings, and `bookings:update` approves
> them. See "State machines" in `apps/api/architecture.md`.

## Goal

Let staff lend church assets (the van, a projector, a sound system) with the
same booking flow as rooms, and detach room booking from events so a room or
asset can be booked without an event.

## Decisions (agreed)

1. **Staff enter bookings.** No member or outsider self-service in v1.
2. **Booking is its own record**, optionally linked to an event. Rooms are
   detached from events too.
3. **Borrower** = optional `memberId` plus free-text `borrowerName` /
   `borrowerContact`, so outsiders can borrow.
4. **No approval workflow.** Bookings are created `confirmed`. A `status`
   column (`confirmed` | `cancelled`) leaves room for `requested` later.
5. **Single-unit assets only.** No quantity or stock items.
6. **Asset `category`** is a simple enum (`vehicle` | `equipment` | `other`).
   No custom fields; plate number etc. go in `description`.
7. **One generic `bookings` table** for rooms and assets (see below).
8. **Existing room bookings are migrated**, then `events.room_id` is dropped.
9. **One event can own many bookings** (hall + projector + sound system).
10. **Reservation only.** No pickup/return tracking, overdue state, or
    notifications. Telegram bot is untouched.

## Data model

```
assets
  id, org_id, name, category (vehicle|equipment|other),
  description, is_active, created_at

bookings
  id, org_id,
  room_id  -> rooms  (ON DELETE RESTRICT, nullable)
  asset_id -> assets (ON DELETE RESTRICT, nullable)
  event_id -> events (ON DELETE CASCADE,  nullable)
  title, start_at, end_at,
  status (confirmed|cancelled),
  member_id -> members (ON DELETE SET NULL, nullable),
  borrower_name, borrower_contact, notes,
  created_by, created_at

  CHECK  num_nonnulls(room_id, asset_id) = 1
  CHECK  end_at > start_at
  CHECK  event_id IS NOT NULL OR borrower_name <> ''
  EXCLUDE USING gist (
    coalesce(room_id, asset_id) WITH =,
    tstzrange(start_at, end_at, '[)') WITH &&
  ) WHERE (status = 'confirmed')
```

- Needs the `btree_gist` extension (`CREATE EXTENSION IF NOT EXISTS btree_gist`).
- Half-open ranges: back-to-back bookings are allowed. Cancelled rows do not
  block. No buffer time. The constraint closes the read-then-write race in the
  current `assertNoConflict`; the service maps the violation to a 409 with the
  conflicting booking's title.
- `room_id` and `asset_id` are UUIDs from different tables, so collision in
  `coalesce` is not a practical concern. If it bothers us, add a generated
  `resource_id` column instead.
- Event-linked bookings store `title`, `start_at`, `end_at` copied from the
  event and kept in sync (below).

## Event ↔ booking lifecycle

- Event delete cascades to its bookings.
- Event create/update with `resourceIds` (rooms and assets) diffs the linked
  bookings in one transaction: insert new, delete removed, move times on
  existing. Any conflict rolls back the whole edit with 409.
- Standalone bookings are edited freely. Deleting a booking never touches the
  event.
- `EventResponse.room` becomes `EventResponse.resources[]`.
  `EventCreateInput.roomId` becomes `resourceIds`, a list of `{ type, id }`.

## Migration (phase 1, riskiest)

1. Create `assets`, `bookings`, `btree_gist`.
2. For every event with `room_id`, insert one confirmed booking
   (`event_id`, `room_id`, title/times copied, `borrower_name` empty,
   allowed because `event_id` is set).
3. Drop `events.room_id` and its index.

Pre-check: if two existing events already overlap in one room, the exclusion
constraint will fail the migration. The migration script must detect these and
abort with a list instead of a raw constraint error. Rollback is a plain
restore of `events.room_id` from the booking rows, so ship the down-migration.

## Retiring resources

- Deactivate: hidden from pickers, blocks new bookings, keeps existing ones.
- Delete: 409 if any confirmed booking ends in the future. Past bookings
  keep the FK (`RESTRICT`), so a resource with any booking history cannot be
  hard-deleted. Staff deactivate instead. This replaces today's silent
  `SET NULL`.

## Permissions

Permissions are `resource:action` pairs (`permissionResourceSchema`), so this
adds two resources, each with the usual create/read/update/delete:

- `assets` — catalog management, mirrors `rooms`.
- `bookings` — creating and managing bookings for rooms and assets.

Migration/seed: grant `bookings:*` to every role that holds `events:create`,
and `assets:*` to every role that holds `rooms:create`, so no one loses access.
The seed's Leader baseline gains `assets:read` and `bookings:read`.
Rooms keep `rooms:*` for the catalog only. Event create with resources also
requires `bookings:create` (the service checks it when `resourceIds` is
non-empty).

> Refines the earlier `assets.manage` / `assets.book` wording to fit the
> repo's CRUD permission model.

## API

- `assets` module: CRUD, mirrors `rooms` (controller, service, repository,
  schema, spec).
- `bookings` module: list (filter by date range, room, asset, status),
  detail, create, update, cancel (`PATCH` status), delete.
- Existing `rooms` and `events` modules are changed to match.
- Every route has Swagger decorators, response DTOs in
  `swagger/response-dtos.ts`, zod mirrors in `response-schemas.ts`
  (AGENTS.md). Check `/api/docs-json` operation count after.
- Service tests with mocked repositories. One integration-style test for the
  exclusion constraint against real Postgres if the repo has a pattern for it.

## Google Calendar sync

- Sync is driven by **bookings**, not events.
- Rooms calendar: confirmed room bookings as `Room: title`.
- New assets calendar: confirmed asset bookings as `Asset: title`.
- Cancelled or deleted bookings are removed. Events calendar unchanged.
- `google_calendar_connections` gains `assets_calendar_id` and a `syncAssets`
  toggle beside `syncRooms`.

## Web

- Rooms page unchanged. New Assets page (same pattern as Rooms).
- New Bookings page: list, filters, "new booking" dialog with a room/asset
  picker and borrower fields (member search or free text).
- Calendar: the room usage week view shows assets too, with a resource-type
  filter.
- Add/edit event dialogs: room picker becomes a rooms+assets multi-select.
- All strings through react-i18next, EN and ID, new `assets` and `bookings`
  namespaces, reuse `common:` keys.

## Phases (each tested and shippable)

1. `bookings` table, migration, exclusion constraint, conflict handling;
   switch rooms and events over; permissions seed.
2. `assets` module, shared zod schemas, Swagger.
3. Bookings page, calendar changes, event dialog multi-select, Assets page.
4. Google sync for bookings and the assets calendar.

## Out of scope (v1)

Self-service requests, approval, quantity stock, pickup/return and overdue
tracking, notifications and reminders, Telegram queries, buffer time,
custom asset fields, recurring bookings.

## Open risks

- Migration aborts if existing room double-bookings exist (handled by the
  pre-check, but someone has to fix the data).
- Public event pages (`events.is_public`) may display the room. Verify what
  they read from `events.room_id` before dropping it.
