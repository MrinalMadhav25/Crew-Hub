import "server-only";
import { and, arrayContains, asc, count, desc, eq, ilike, inArray, isNotNull, notExists, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { blockers, comments, crewMembers, crews, standups, users, type BlockerStatus } from "@/db/schema";
import { escapeLike } from "@/lib/utils";

// Every query here is scoped by crew_id. Callers must have checked membership first
// (requireMembership / findMembership); these functions never trust a crewId alone.

export const FEED_PAGE_SIZE = 20;
export const NOT_POSTED_PAGE_SIZE = 50;
export const BLOCKERS_PAGE_SIZE = 20;

/** Paginate by fetching one extra row to know whether a next page exists (no COUNT needed). */
function paginate<T>(rows: T[], pageSize: number) {
  return { items: rows.slice(0, pageSize), hasNext: rows.length > pageSize };
}

// Membership rows joined for a person's team in the current crew. Left joins, because
// posts by people who have since left the crew still show.
const author = alias(users, "author");
const authorMember = alias(crewMembers, "author_member");
const claimer = alias(users, "claimer");
const commenter = alias(crewMembers, "commenter_member");

// A person as shown in lists, plus their team in this crew (null if they have left).
const memberPerson = { id: users.id, name: users.name, email: users.email, image: users.image, team: crewMembers.team };
const authorPerson = { id: author.id, name: author.name, email: author.email, image: author.image, team: authorMember.team };
const commenterPerson = { id: users.id, name: users.name, email: users.email, image: users.image, team: commenter.team };

// ---------------------------------------------------------------------------
// Crews
// ---------------------------------------------------------------------------

/** Crews the user belongs to, for the switcher and the "/" redirect. */
export async function listMyCrews(userId: string) {
  return db
    .select({ id: crews.id, name: crews.name, role: crewMembers.role })
    .from(crewMembers)
    .innerJoin(crews, eq(crews.id, crewMembers.crewId))
    .where(eq(crewMembers.userId, userId))
    .orderBy(asc(crews.name), asc(crews.id));
}

export async function getCrewByCode(code: string) {
  const [crew] = await db
    .select({ id: crews.id, name: crews.name, joinEnabled: crews.joinEnabled })
    .from(crews)
    .where(eq(crews.joinCode, code))
    .limit(1);
  return crew ?? null;
}

export async function listTeams(crewId: string): Promise<string[]> {
  const rows = await db
    .selectDistinct({ team: crewMembers.team })
    .from(crewMembers)
    .where(and(eq(crewMembers.crewId, crewId), isNotNull(crewMembers.team)))
    .orderBy(asc(crewMembers.team));
  return rows.map((r) => r.team!).filter(Boolean);
}

/** Everyone in the crew, owners first, for the settings page. */
export async function listMembers(crewId: string) {
  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      image: users.image,
      role: crewMembers.role,
      team: crewMembers.team,
      joinedAt: crewMembers.joinedAt,
    })
    .from(crewMembers)
    .innerJoin(users, eq(users.id, crewMembers.userId))
    .where(eq(crewMembers.crewId, crewId))
    .orderBy(
      sql`case ${crewMembers.role} when 'owner' then 0 when 'mentor' then 1 else 2 end`,
      asc(users.name),
      asc(users.id),
    )
    .limit(1000);
}

// ---------------------------------------------------------------------------
// Standups
// ---------------------------------------------------------------------------

export async function getStandupWithBlocker(crewId: string, userId: string, date: string) {
  const [standup] = await db
    .select()
    .from(standups)
    .where(and(eq(standups.crewId, crewId), eq(standups.userId, userId), eq(standups.date, date)))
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
    .where(and(eq(blockers.crewId, crewId), eq(blockers.standupId, standup.id)))
    .orderBy(desc(blockers.createdAt))
    .limit(1);
  return { standup, blocker: blocker ?? null };
}

export async function getFeed({ crewId, date, team, page }: { crewId: string; date: string; team?: string; page: number }) {
  const rows = await db
    .select({
      id: standups.id,
      yesterday: standups.yesterday,
      today: standups.today,
      createdAt: standups.createdAt,
      updatedAt: standups.updatedAt,
      user: memberPerson,
    })
    .from(standups)
    .innerJoin(users, eq(users.id, standups.userId))
    .leftJoin(crewMembers, and(eq(crewMembers.crewId, standups.crewId), eq(crewMembers.userId, standups.userId)))
    .where(and(eq(standups.crewId, crewId), eq(standups.date, date), team ? eq(crewMembers.team, team) : undefined))
    .orderBy(desc(standups.createdAt), desc(standups.id))
    .limit(FEED_PAGE_SIZE + 1)
    .offset((page - 1) * FEED_PAGE_SIZE);

  const { items, hasNext } = paginate(rows, FEED_PAGE_SIZE);

  const linked = items.length
    ? await db
        .select({ id: blockers.id, standupId: blockers.standupId, title: blockers.title, status: blockers.status })
        .from(blockers)
        .where(and(eq(blockers.crewId, crewId), inArray(blockers.standupId, items.map((s) => s.id))))
        .orderBy(desc(blockers.createdAt))
    : [];

  return {
    items: items.map((s) => ({ ...s, blockers: linked.filter((b) => b.standupId === s.id) })),
    hasNext,
  };
}

/** Members (role "member" only) with no standup in this crew on `date`, optionally within one team. */
export async function getNotPosted({ crewId, date, team, page }: { crewId: string; date: string; team?: string; page: number }) {
  const where = and(
    eq(crewMembers.crewId, crewId),
    eq(crewMembers.role, "member"),
    team ? eq(crewMembers.team, team) : undefined,
    notExists(
      db
        .select({ one: sql`1` })
        .from(standups)
        .where(and(eq(standups.crewId, crewId), eq(standups.userId, crewMembers.userId), eq(standups.date, date))),
    ),
  );

  const [rows, [{ total }]] = await Promise.all([
    db
      .select(memberPerson)
      .from(crewMembers)
      .innerJoin(users, eq(users.id, crewMembers.userId))
      .where(where)
      .orderBy(asc(users.name), asc(users.id))
      .limit(NOT_POSTED_PAGE_SIZE + 1)
      .offset((page - 1) * NOT_POSTED_PAGE_SIZE),
    db.select({ total: count() }).from(crewMembers).where(where),
  ]);

  return { ...paginate(rows, NOT_POSTED_PAGE_SIZE), total };
}

// ---------------------------------------------------------------------------
// Blockers
// ---------------------------------------------------------------------------

export type BlockerFilters = {
  crewId: string;
  status: BlockerStatus;
  team?: string;
  tags: string[];
  q?: string;
};

/** Filters other than status, shared by the list and the per-tab counts. */
function blockerFilterSql({ crewId, team, tags, q }: Omit<BlockerFilters, "status">): SQL | undefined {
  const pattern = q ? `%${escapeLike(q)}%` : undefined;
  return and(
    eq(blockers.crewId, crewId),
    team ? eq(authorMember.team, team) : undefined,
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

const authorMemberJoin = and(eq(authorMember.crewId, blockers.crewId), eq(authorMember.userId, blockers.authorId));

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
      author: authorPerson,
      claimer: { id: claimer.id, name: claimer.name, email: claimer.email, image: claimer.image },
    })
    .from(blockers)
    .innerJoin(author, eq(author.id, blockers.authorId))
    .leftJoin(authorMember, authorMemberJoin)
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
    .leftJoin(authorMember, authorMemberJoin)
    .where(blockerFilterSql(filters))
    .groupBy(blockers.status);
  const counts: Record<BlockerStatus, number> = { open: 0, claimed: 0, resolved: 0 };
  for (const r of rows) counts[r.status] = r.n;
  return counts;
}

/** Most used tags in this crew, for the filter chips. */
export async function popularTags(crewId: string, limit = 15): Promise<string[]> {
  const rows = await db.execute<{ tag: string }>(sql`
    select tag from ${blockers}, unnest(${blockers.tags}) as tag
    where ${blockers.crewId} = ${crewId}
    group by tag order by count(*) desc, tag asc limit ${limit}
  `);
  return Array.from(rows, (r) => r.tag);
}

/** A blocker in this crew, or null (also for ids that belong to another crew). */
export async function getBlocker(crewId: string, id: string) {
  const [row] = await db
    .select({
      blocker: blockers,
      author: authorPerson,
      claimer: { id: claimer.id, name: claimer.name, email: claimer.email, image: claimer.image },
      standupDate: standups.date,
    })
    .from(blockers)
    .innerJoin(author, eq(author.id, blockers.authorId))
    .leftJoin(authorMember, authorMemberJoin)
    .leftJoin(claimer, eq(claimer.id, blockers.claimedById))
    .leftJoin(standups, eq(standups.id, blockers.standupId))
    .where(and(eq(blockers.id, id), eq(blockers.crewId, crewId)))
    .limit(1);
  return row ?? null;
}

export async function listComments(crewId: string, blockerId: string) {
  return db
    .select({
      id: comments.id,
      body: comments.body,
      createdAt: comments.createdAt,
      author: commenterPerson,
    })
    .from(comments)
    .innerJoin(blockers, and(eq(blockers.id, comments.blockerId), eq(blockers.crewId, crewId)))
    .innerJoin(users, eq(users.id, comments.authorId))
    .leftJoin(commenter, and(eq(commenter.crewId, crewId), eq(commenter.userId, comments.authorId)))
    .where(eq(comments.blockerId, blockerId))
    .orderBy(asc(comments.createdAt), asc(comments.id))
    .limit(500);
}
