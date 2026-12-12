import { sql } from "drizzle-orm";
import {
  date,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", ["intern", "mentor", "admin"]);
export const blockerStatus = pgEnum("blocker_status", ["open", "claimed", "resolved"]);

export type UserRole = (typeof userRole.enumValues)[number];
export type BlockerStatus = (typeof blockerStatus.enumValues)[number];

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull().unique(),
    name: text("name"),
    image: text("image"),
    role: userRole("role").notNull().default("intern"),
    team: text("team"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Team filter on feed / blockers and the distinct-teams dropdown.
    index("users_team_idx").on(t.team),
  ],
);

export const standups = pgTable(
  "standups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Calendar day in Asia/Kolkata, stored as a plain DATE ("YYYY-MM-DD").
    date: date("date", { mode: "string" }).notNull(),
    yesterday: text("yesterday").notNull(),
    today: text("today").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Also serves "does user X have a standup on day D" lookups.
    unique("standups_user_id_date_unique").on(t.userId, t.date),
    // Feed: all standups for a given day.
    index("standups_date_idx").on(t.date),
  ],
);

export const blockers = pgTable(
  "blockers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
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
    // Blocker board: WHERE status = ? ORDER BY created_at DESC, id DESC.
    index("blockers_status_created_at_idx").on(t.status, t.createdAt.desc(), t.id.desc()),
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

export type User = typeof users.$inferSelect;
export type Standup = typeof standups.$inferSelect;
export type Blocker = typeof blockers.$inferSelect;
export type Comment = typeof comments.$inferSelect;
