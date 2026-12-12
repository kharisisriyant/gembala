CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
CREATE TYPE "public"."asset_category" AS ENUM('vehicle', 'equipment', 'other');--> statement-breakpoint
CREATE TYPE "public"."booking_status" AS ENUM('confirmed', 'cancelled');--> statement-breakpoint
CREATE TABLE "assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"category" "asset_category" DEFAULT 'other' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"room_id" uuid,
	"asset_id" uuid,
	"event_id" uuid,
	"title" text NOT NULL,
	"start_at" timestamp with time zone NOT NULL,
	"end_at" timestamp with time zone NOT NULL,
	"status" "booking_status" DEFAULT 'confirmed' NOT NULL,
	"member_id" uuid,
	"borrower_name" text DEFAULT '' NOT NULL,
	"borrower_contact" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_one_resource" CHECK (num_nonnulls("bookings"."room_id", "bookings"."asset_id") = 1),
	CONSTRAINT "bookings_end_after_start" CHECK ("bookings"."end_at" > "bookings"."start_at"),
	CONSTRAINT "bookings_borrower_or_event" CHECK ("bookings"."event_id" IS NOT NULL OR "bookings"."borrower_name" <> '')
);
--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assets_org_idx" ON "assets" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "bookings_org_start_idx" ON "bookings" USING btree ("org_id","start_at");--> statement-breakpoint
CREATE INDEX "bookings_room_idx" ON "bookings" USING btree ("room_id");--> statement-breakpoint
CREATE INDEX "bookings_asset_idx" ON "bookings" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "bookings_event_idx" ON "bookings" USING btree ("event_id");--> statement-breakpoint
-- Existing room bookings (events with a room) become event-linked bookings.
-- Abort with a readable list if two of them overlap: the exclusion constraint
-- below would otherwise fail with an opaque error. Fix the data, then re-run.
DO $$
DECLARE clash text;
BEGIN
  SELECT string_agg(format('"%s" (%s) overlaps "%s" (%s) in room %s', a.title, a.id, b.title, b.id, a.room_id), E'\n')
    INTO clash
    FROM events a
    JOIN events b ON a.room_id = b.room_id AND a.id < b.id
     AND a.start_at < b.end_at AND b.start_at < a.end_at
   WHERE a.room_id IS NOT NULL;
  IF clash IS NOT NULL THEN
    RAISE EXCEPTION E'Cannot migrate room bookings, overlapping events in the same room:\n%', clash;
  END IF;
  IF EXISTS (SELECT 1 FROM events WHERE room_id IS NOT NULL AND end_at <= start_at) THEN
    RAISE EXCEPTION 'Cannot migrate room bookings: an event with a room ends before it starts';
  END IF;
END $$;--> statement-breakpoint
INSERT INTO "bookings" ("org_id", "room_id", "event_id", "title", "start_at", "end_at")
SELECT "org_id", "room_id", "id", "title", "start_at", "end_at"
FROM "events"
WHERE "room_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "events" DROP CONSTRAINT "events_room_id_rooms_id_fk";--> statement-breakpoint
DROP INDEX "events_room_idx";--> statement-breakpoint
ALTER TABLE "events" DROP COLUMN "room_id";--> statement-breakpoint
-- Two confirmed bookings of one resource may not overlap. Half-open range, so
-- back-to-back bookings are fine; cancelled bookings do not block.
-- room_id and asset_id are uuids from different tables, so coalesce cannot collide.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_no_overlap" EXCLUDE USING gist (
  (coalesce("room_id", "asset_id")) WITH =,
  tstzrange("start_at", "end_at", '[)') WITH &&
) WHERE ("status" = 'confirmed');--> statement-breakpoint
-- Keep access as it was: whoever could create events may manage bookings,
-- whoever could create rooms may manage assets; Leaders can read both.
-- Keep in step with LEADER_BASELINE_PERMISSIONS in auth.service.ts and seed.ts.
INSERT INTO "role_permissions" ("role_id", "permission")
SELECT rp."role_id", p.permission
FROM "role_permissions" rp
CROSS JOIN (VALUES ('bookings:create'), ('bookings:read'), ('bookings:update'), ('bookings:delete')) AS p(permission)
WHERE rp."permission" = 'events:create'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "permission")
SELECT rp."role_id", p.permission
FROM "role_permissions" rp
CROSS JOIN (VALUES ('assets:create'), ('assets:read'), ('assets:update'), ('assets:delete')) AS p(permission)
WHERE rp."permission" = 'rooms:create'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "permission")
SELECT r."id", p.permission
FROM "roles" r
CROSS JOIN (VALUES ('assets:read'), ('bookings:read')) AS p(permission)
WHERE r."name" = 'Leader'
ON CONFLICT DO NOTHING;
