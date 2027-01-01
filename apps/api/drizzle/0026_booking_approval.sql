ALTER TYPE "public"."booking_status" ADD VALUE 'pending' BEFORE 'confirmed';--> statement-breakpoint
ALTER TYPE "public"."booking_status" ADD VALUE 'rejected' BEFORE 'cancelled';--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "decided_by" uuid;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "decided_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "decision_note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- bookings:create without bookings:update now means "may request". Leaders get it.
-- Keep in step with LEADER_BASELINE_PERMISSIONS in auth.service.ts and seed.ts.
INSERT INTO "role_permissions" ("role_id", "permission")
SELECT r."id", 'bookings:create'
FROM "roles" r
WHERE r."name" = 'Leader'
ON CONFLICT DO NOTHING;
