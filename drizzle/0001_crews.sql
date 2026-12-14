-- Multi-crew migration. Runs inside one transaction (drizzle's migrator wraps all pending
-- migrations in a single transaction), so a failure leaves the database unchanged.
--
-- Existing data is carried over into one crew, "CSX Winter Interns" (Asia/Kolkata):
--   admin -> owner, mentor -> mentor, intern -> member, team kept, joined_at = user created_at.
--   If there are no admins, the earliest user becomes owner, so every crew has an owner.
--   Every existing standup and blocker gets that crew's id.
-- On an empty database (no users) no crew is created.

-- 1. New types and tables --------------------------------------------------------------
CREATE TYPE "public"."crew_role" AS ENUM('owner', 'mentor', 'member');--> statement-breakpoint
CREATE TABLE "crews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"join_code" text NOT NULL,
	"join_enabled" boolean DEFAULT true NOT NULL,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crews_join_code_unique" UNIQUE("join_code")
);
--> statement-breakpoint
CREATE TABLE "crew_members" (
	"crew_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "crew_role" DEFAULT 'member' NOT NULL,
	"team" text,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crew_members_crew_id_user_id_pk" PRIMARY KEY("crew_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "login_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"attempted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"success" boolean NOT NULL
);
--> statement-breakpoint
ALTER TABLE "crews" ADD CONSTRAINT "crews_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crew_members" ADD CONSTRAINT "crew_members_crew_id_crews_id_fk" FOREIGN KEY ("crew_id") REFERENCES "public"."crews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crew_members" ADD CONSTRAINT "crew_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "password_hash" text;--> statement-breakpoint

-- 2. crew_id on standups and blockers: nullable first so existing rows can be filled in ---
ALTER TABLE "standups" ADD COLUMN "crew_id" uuid;--> statement-breakpoint
ALTER TABLE "blockers" ADD COLUMN "crew_id" uuid;--> statement-breakpoint

-- 3. Carry existing data over -------------------------------------------------------------
-- One crew, only if there are users. created_by = earliest admin, else earliest user.
-- Join code: 8 characters from the unambiguous alphabet (no 0/O/1/I/L), using bytes of a
-- gen_random_uuid() that are fully random (bytes 6 and 8 hold the version/variant bits).
INSERT INTO "crews" ("name", "join_code", "timezone", "created_by")
SELECT
	'CSX Winter Interns',
	(
		SELECT string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', (get_byte(r.b, i) % 31) + 1, 1), '' ORDER BY i)
		FROM (SELECT uuid_send(gen_random_uuid()) AS b) r, unnest(ARRAY[0, 1, 2, 3, 4, 5, 10, 11]) AS i
	),
	'Asia/Kolkata',
	first_user.id
FROM (
	SELECT "id" FROM "users" ORDER BY ("role" = 'admin') DESC, "created_at" ASC, "id" ASC LIMIT 1
) AS first_user;--> statement-breakpoint

INSERT INTO "crew_members" ("crew_id", "user_id", "role", "team", "joined_at")
SELECT
	c."id",
	u."id",
	(CASE
		WHEN u."role" = 'admin' THEN 'owner'
		WHEN NOT EXISTS (SELECT 1 FROM "users" WHERE "role" = 'admin') AND u."id" = c."created_by" THEN 'owner'
		WHEN u."role" = 'mentor' THEN 'mentor'
		ELSE 'member'
	END)::"crew_role",
	u."team",
	u."created_at"
FROM "users" u
CROSS JOIN "crews" c;--> statement-breakpoint

UPDATE "standups" SET "crew_id" = (SELECT "id" FROM "crews" LIMIT 1);--> statement-breakpoint
UPDATE "blockers" SET "crew_id" = (SELECT "id" FROM "crews" LIMIT 1);--> statement-breakpoint

-- 4. Tighten: crew_id required, crew-scoped constraints and indexes ---------------------
ALTER TABLE "standups" ALTER COLUMN "crew_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "blockers" ALTER COLUMN "crew_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "standups" ADD CONSTRAINT "standups_crew_id_crews_id_fk" FOREIGN KEY ("crew_id") REFERENCES "public"."crews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blockers" ADD CONSTRAINT "blockers_crew_id_crews_id_fk" FOREIGN KEY ("crew_id") REFERENCES "public"."crews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standups" DROP CONSTRAINT "standups_user_id_date_unique";--> statement-breakpoint
ALTER TABLE "standups" ADD CONSTRAINT "standups_crew_id_user_id_date_unique" UNIQUE("crew_id","user_id","date");--> statement-breakpoint
DROP INDEX "standups_date_idx";--> statement-breakpoint
DROP INDEX "blockers_status_created_at_idx";--> statement-breakpoint
CREATE INDEX "standups_crew_id_date_idx" ON "standups" USING btree ("crew_id","date");--> statement-breakpoint
CREATE INDEX "blockers_crew_id_status_created_at_idx" ON "blockers" USING btree ("crew_id","status","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "crew_members_user_id_idx" ON "crew_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "crew_members_crew_id_team_idx" ON "crew_members" USING btree ("crew_id","team");--> statement-breakpoint
CREATE INDEX "login_attempts_email_attempted_at_idx" ON "login_attempts" USING btree ("email","attempted_at");--> statement-breakpoint

-- 5. Drop the old global role and team -----------------------------------------------------
DROP INDEX "users_team_idx";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "role";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "team";--> statement-breakpoint
DROP TYPE "public"."user_role";
