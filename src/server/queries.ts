import "server-only";
import { and, arrayContains, asc, count, desc, eq, ilike, inArray, isNotNull, notExists, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { blockers, comments, standups, users, type BlockerStatus } from "@/db/schema";
import { escapeLike } from "@/lib/utils";

export const FEED_PAGE_SIZE = 20;
export const NOT_POSTED_PAGE_SIZE = 50;
export const BLOCKERS_PAGE_SIZE = 20;
export const USERS_PAGE_SIZE = 50;

const publicUser = {
  id: users.id,
  name: users.name,
  email: users.email,
  image: users.image,
  team: users.team,
};

/** Offset pagination that fetches one extra row to know whether a next page exists (no COUNT needed). */
function paginate<T>(rows: T[], pageSize: number) {
  return { items: rows.slice(0, pageSize), hasNext: rows.length > pageSize };
}

export async function listTeams(): Promise<string[]> {
  const rows = await db
    .selectDistinct({ team: users.team })
    .from(users)
    .where(isNotNull(users.team))
    .orderBy(asc(users.team));
  return rows.map((r) => r.team!).filter(Boolean);
}

// ---------------------------------------------------------------------------
// Standups
// ---------------------------------------------------------------------------

export async function getStandupWithBlocker(userId: string, date: string) {
  const [standup] = await db
    .select()
    .from(standups)
    .where(and(eq(standups.userId, userId), eq(standups.date, date)))
    .limit(1);
  if (!standup) return { standup: null, blocker: null };

  const [blocker] = await db
    .select({
      id: blockers.id,
      title: blockers.title,
      description: blockers.description,
      tags: blockers.tags,
      status: blockers.status,
    })
    .from(blockers)
    .where(eq(blockers.standupId, standup.id))
    .orderBy(desc(blockers.createdAt))
    .limit(1);
  return { standup, blocker: blocker ?? null };
}

export async function getFeed({ date, team, page }: { date: string; team?: string; page: number }) {
  const rows = await db
    .select({
      id: standups.id,
      yesterday: standups.yesterday,
      today: standups.today,
      createdAt: standups.createdAt,
      updatedAt: standups.updatedAt,
      user: publicUser,
    })
    .from(standups)
    .innerJoin(users, eq(users.id, standups.userId))
    .where(and(eq(standups.date, date), team ? eq(users.team, team) : undefined))
    .orderBy(desc(standups.createdAt), desc(standups.id))
    .limit(FEED_PAGE_SIZE + 1)
    .offset((page - 1) * FEED_PAGE_SIZE);

  const { items, hasNext } = paginate(rows, FEED_PAGE_SIZE);

  const linked = items.length
    ? await db
        .select({ id: blockers.id, standupId: blockers.standupId, title: blockers.title, status: blockers.status })
        .from(blockers)
        .where(inArray(
          blockers.standupId,
          items.map((s) => s.id),
        ))
        .orderBy(desc(blockers.createdAt))
    : [];

  return {
    items: items.map((s) => ({ ...s, blockers: linked.filter((b) => b.standupId === s.id) })),
    hasNext,
  };
}

/** Interns with no standup on `date` (optionally within one team). */
export async function getNotPosted({ date, team, page }: { date: string; team?: string; page: number }) {
  const where = and(
    eq(users.role, "intern"),
    team ? eq(users.team, team) : undefined,
    notExists(
      db
        .select({ one: sql`1` })
        .from(standups)
        .where(and(eq(standups.userId, users.id), eq(standups.date, date))),
    ),
  );

  const [rows, [{ total }]] = await Promise.all([
    db
      .select(publicUser)
      .from(users)
      .where(where)
      .orderBy(asc(users.name), asc(users.id))
      .limit(NOT_POSTED_PAGE_SIZE + 1)
      .offset((page - 1) * NOT_POSTED_PAGE_SIZE),
    db.select({ total: count() }).from(users).where(where),
  ]);

  return { ...paginate(rows, NOT_POSTED_PAGE_SIZE), total };
}

// ---------------------------------------------------------------------------
// Blockers
// ---------------------------------------------------------------------------

const author = alias(users, "author");
const claimer = alias(users, "claimer");

export type BlockerFilters = {
  status: BlockerStatus;
  team?: string;
  tags: string[];
  q?: string;
};

/** Filters other than status, shared by the list and the per-tab counts. */
function blockerFilterSql({ team, tags, q }: Omit<BlockerFilters, "status">): SQL | undefined {
  const pattern = q ? `%${escapeLike(q)}%` : undefined;
  return and(
    team ? eq(author.team, team) : undefined,
    tags.length ? arrayContains(blockers.tags, tags) : undefined,
    pattern
      ? or(
          ilike(blockers.title, pattern),
          ilike(blockers.description, pattern),
          ilike(blockers.resolution, pattern),
        )
      : undefined,
  );
}

export async function listBlockers(filters: BlockerFilters & { page: number }) {
  const rows = await db
    .select({
      id: blockers.id,
      title: blockers.title,
      description: blockers.description,
      tags: blockers.tags,
      status: blockers.status,
      createdAt: blockers.createdAt,
      resolvedAt: blockers.resolvedAt,
      author: { id: author.id, name: author.name, email: author.email, image: author.image, team: author.team },
      claimer: { id: claimer.id, name: claimer.name, email: claimer.email, image: claimer.image },
    })
    .from(blockers)
    .innerJoin(author, eq(author.id, blockers.authorId))
    .leftJoin(claimer, eq(claimer.id, blockers.claimedById))
    .where(and(eq(blockers.status, filters.status), blockerFilterSql(filters)))
    .orderBy(desc(blockers.createdAt), desc(blockers.id))
    .limit(BLOCKERS_PAGE_SIZE + 1)
    .offset((filters.page - 1) * BLOCKERS_PAGE_SIZE);

  return paginate(rows, BLOCKERS_PAGE_SIZE);
}

export async function countBlockersByStatus(filters: Omit<BlockerFilters, "status">) {
  const rows = await db
    .select({ status: blockers.status, n: count() })
    .from(blockers)
    .innerJoin(author, eq(author.id, blockers.authorId))
    .where(blockerFilterSql(filters))
    .groupBy(blockers.status);
  const counts: Record<BlockerStatus, number> = { open: 0, claimed: 0, resolved: 0 };
  for (const r of rows) counts[r.status] = r.n;
  return counts;
}

/** Most used tags, for the filter chips. */
export async function popularTags(limit = 15): Promise<string[]> {
  const rows = await db.execute<{ tag: string }>(sql`
    select tag from ${blockers}, unnest(${blockers.tags}) as tag
    group by tag order by count(*) desc, tag asc limit ${limit}
  `);
  return Array.from(rows, (r) => r.tag);
}

export async function getBlocker(id: string) {
  const [row] = await db
    .select({
      blocker: blockers,
      author: publicUserOf(author),
      claimer: { id: claimer.id, name: claimer.name, email: claimer.email, image: claimer.image },
      standupDate: standups.date,
    })
    .from(blockers)
    .innerJoin(author, eq(author.id, blockers.authorId))
    .leftJoin(claimer, eq(claimer.id, blockers.claimedById))
    .leftJoin(standups, eq(standups.id, blockers.standupId))
    .where(eq(blockers.id, id))
    .limit(1);
  return row ?? null;
}

export async function listComments(blockerId: string) {
  return db
    .select({
      id: comments.id,
      body: comments.body,
      createdAt: comments.createdAt,
      author: publicUser,
    })
    .from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(eq(comments.blockerId, blockerId))
    .orderBy(asc(comments.createdAt), asc(comments.id))
    .limit(500);
}

function publicUserOf(u: typeof author) {
  return { id: u.id, name: u.name, email: u.email, image: u.image, team: u.team };
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export async function listUsers({ q, page }: { q?: string; page: number }) {
  const pattern = q ? `%${escapeLike(q)}%` : undefined;
  const rows = await db
    .select({ ...publicUser, role: users.role })
    .from(users)
    .where(pattern ? or(ilike(users.name, pattern), ilike(users.email, pattern), ilike(users.team, pattern)) : undefined)
    .orderBy(asc(users.name), asc(users.id))
    .limit(USERS_PAGE_SIZE + 1)
    .offset((page - 1) * USERS_PAGE_SIZE);
  return paginate(rows, USERS_PAGE_SIZE);
}
