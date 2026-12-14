import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const crewRole = pgEnum("crew_role", ["owner", "mentor", "member"]);
export const blockerStatus = pgEnum("blocker_status", ["open", "claimed", "resolved"]);

export type CrewRole = (typeof crewRole.enumValues)[number];
export type BlockerStatus = (typeof blockerStatus.enumValues)[number];

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Always stored lowercased and trimmed.
  email: text("email").notNull().unique(),
  name: text("name"),
  image: text("image"),
  // null = Google-only account. Accounts are never linked across sign-in methods.
  passwordHash: text("password_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const crews = pgTable("crews", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  // Stored normalised: 8 uppercase characters, no dash. Shown as XXXX-XXXX.
  joinCode: text("join_code").notNull().unique(),
  joinEnabled: boolean("join_enabled").notNull().default(true),
  // IANA zone; "today" and weekends are computed in it.
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const crewMembers = pgTable(
  "crew_members",
  {
    crewId: uuid("crew_id")
      .notNull()
      .references(() => crews.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: crewRole("role").notNull().default("member"),
    team: text("team"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.crewId, t.userId] }),
    // "My crews": the switcher and the "/" redirect.
    index("crew_members_user_id_idx").on(t.userId),
    // Team filter and the team list per crew.
    index("crew_members_crew_id_team_idx").on(t.crewId, t.team),
  ],
);

export const standups = pgTable(
  "standups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    crewId: uuid("crew_id")
      .notNull()
      .references(() => crews.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Calendar day in the crew's timezone, stored as a plain DATE ("YYYY-MM-DD").
    date: date("date", { mode: "string" }).notNull(),
    yesterday: text("yesterday").notNull(),
    today: text("today").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("standups_crew_id_user_id_date_unique").on(t.crewId, t.userId, t.date),
    // Feed: all standups for a crew on a given day.
    index("standups_crew_id_date_idx").on(t.crewId, t.date),
  ],
);

export const blockers = pgTable(
  "blockers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    crewId: uuid("crew_id")
      .notNull()
      .references(() => crews.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    standupId: uuid("standup_id").references(() => standups.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description").notNull(),
    tags: text("tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    status: blockerStatus("status").notNull().default("open"),
    claimedById: uuid("claimed_by_id").references(() => users.id, { onDelete: "set null" }),
    resolution: text("resolution"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [
    // Blocker board: WHERE crew_id = ? AND status = ? ORDER BY created_at DESC, id DESC.
    index("blockers_crew_id_status_created_at_idx").on(t.crewId, t.status, t.createdAt.desc(), t.id.desc()),
    // Feed badges: blockers linked to a page of standups.
    index("blockers_standup_id_idx").on(t.standupId),
    // Tag filter: tags @> ARRAY[...].
    index("blockers_tags_gin_idx").using("gin", t.tags),
  ],
);

export const comments = pgTable(
  "comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => blockers.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("comments_blocker_id_created_at_idx").on(t.blockerId, t.createdAt)],
);

/** Password sign-in attempts, for the per-email lockout (10 failures in 15 minutes). */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().defaultNow(),
    success: boolean("success").notNull(),
  },
  (t) => [index("login_attempts_email_attempted_at_idx").on(t.email, t.attemptedAt)],
);

export type User = typeof users.$inferSelect;
export type Crew = typeof crews.$inferSelect;
export type CrewMember = typeof crewMembers.$inferSelect;
export type Standup = typeof standups.$inferSelect;
export type Blocker = typeof blockers.$inferSelect;
export type Comment = typeof comments.$inferSelect;
