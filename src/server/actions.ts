"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { blockers, comments, standups } from "@/db/schema";
import { todayIn } from "@/lib/dates";
import { isCrewStaff } from "@/lib/permissions";
import { findMembership, getCurrentUser } from "@/lib/session";
import {
  commentInput,
  firstError,
  resolveInput,
  standupInput,
  uuidSchema,
  type ActionResult,
  type SaveStandupResult,
} from "@/lib/validation";

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : undefined;
};

const NOT_MEMBER = { ok: false as const, error: "You're not a member of this crew." };
const SIGNED_OUT = { ok: false as const, error: "You're signed out. Sign in again and retry." };

/**
 * Every action re-reads the user and their membership of the crew named in the
 * form, so a crewId from the client is never trusted on its own.
 */
type Member =
  | { error: { ok: false; error: string } }
  | {
      user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
      crew: NonNullable<Awaited<ReturnType<typeof findMembership>>>["crew"];
      role: NonNullable<Awaited<ReturnType<typeof findMembership>>>["role"];
    };

async function member(formData: FormData): Promise<Member> {
  const user = await getCurrentUser();
  if (!user) return { error: SIGNED_OUT };
  const crewId = str(formData, "crewId") ?? "";
  const m = await findMembership(user.id, crewId);
  if (!m) return { error: NOT_MEMBER };
  return { user, crew: m.crew, role: m.role };
}

/** Everything under the crew re-renders on its next visit. */
function revalidateCrew(crewId: string) {
  revalidatePath(`/c/${crewId}`, "layout");
}

// ---------------------------------------------------------------------------
// Standups
// ---------------------------------------------------------------------------

/**
 * Create or update the signed-in member's standup for *today in the crew's timezone*.
 * The date is always computed on the server; the client cannot post for another day.
 * When "I'm blocked" is on, the standup's unresolved linked blocker is updated, or a
 * new one is created. Returns the date it saved under, which can differ from the date
 * the page was rendered with if the save lands after midnight in the crew's timezone.
 */
export async function saveStandup(_prev: SaveStandupResult, formData: FormData): Promise<SaveStandupResult> {
  const m = await member(formData);
  if ("error" in m) return m.error;
  const { user, crew } = m;
  const blocked = str(formData, "blocked") === "on";

  const parsed = standupInput.safeParse({
    blocked,
    yesterday: str(formData, "yesterday"),
    today: str(formData, "today"),
    blocker: blocked
      ? {
          title: str(formData, "blockerTitle"),
          description: str(formData, "blockerDescription"),
          tags: str(formData, "blockerTags"),
        }
      : undefined,
  });
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const input = parsed.data;
  const date = todayIn(crew.timezone);

  let createdBlocker = false;
  await db.transaction(async (tx) => {
    const [standup] = await tx
      .insert(standups)
      .values({ crewId: crew.id, userId: user.id, date, yesterday: input.yesterday, today: input.today })
      .onConflictDoUpdate({
        target: [standups.crewId, standups.userId, standups.date],
        set: { yesterday: input.yesterday, today: input.today, updatedAt: sql`now()` },
      })
      .returning({ id: standups.id });

    if (!input.blocked) return;

    const [existing] = await tx
      .select({ id: blockers.id })
      .from(blockers)
      .where(
        and(
          eq(blockers.crewId, crew.id),
          eq(blockers.standupId, standup.id),
          eq(blockers.authorId, user.id),
          ne(blockers.status, "resolved"),
        ),
      )
      .orderBy(desc(blockers.createdAt))
      .limit(1);

    const fields = {
      title: input.blocker.title,
      description: input.blocker.description,
      tags: input.blocker.tags,
    };
    if (existing) {
      await tx.update(blockers).set(fields).where(eq(blockers.id, existing.id));
    } else {
      await tx.insert(blockers).values({ ...fields, crewId: crew.id, authorId: user.id, standupId: standup.id });
      createdBlocker = true;
    }
  });

  revalidateCrew(crew.id);
  return {
    ok: true,
    message: createdBlocker ? "Standup saved and blocker posted." : "Standup saved.",
    date,
  };
}

// ---------------------------------------------------------------------------
// Blockers (every WHERE includes crew_id, so ids from other crews match nothing)
// ---------------------------------------------------------------------------

function blockerIdFrom(formData: FormData): string | null {
  const parsed = uuidSchema.safeParse(str(formData, "blockerId"));
  return parsed.success ? parsed.data : null;
}

async function currentStatus(crewId: string, id: string) {
  const [row] = await db
    .select({ status: blockers.status, claimedById: blockers.claimedById })
    .from(blockers)
    .where(and(eq(blockers.id, id), eq(blockers.crewId, crewId)))
    .limit(1);
  return row ?? null;
}

/**
 * Claim an open blocker. A single conditional UPDATE makes this race-free:
 * if two people click at once, only one UPDATE matches `status = 'open'`.
 */
export async function claimBlocker(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const m = await member(formData);
  if ("error" in m) return m.error;
  const id = blockerIdFrom(formData);
  if (!id) return { ok: false, error: "Invalid blocker." };

  const updated = await db
    .update(blockers)
    .set({ status: "claimed", claimedById: m.user.id })
    .where(and(eq(blockers.id, id), eq(blockers.crewId, m.crew.id), eq(blockers.status, "open")))
    .returning({ id: blockers.id });

  if (updated.length === 0) {
    const now = await currentStatus(m.crew.id, id);
    if (!now) return { ok: false, error: "This blocker no longer exists." };
    if (now.status === "claimed" && now.claimedById === m.user.id) return { ok: true, message: "You already claimed this." };
    if (now.status === "claimed") return { ok: false, error: "Someone else claimed this blocker just before you." };
    return { ok: false, error: "This blocker is already resolved." };
  }

  revalidateCrew(m.crew.id);
  return { ok: true, message: "Claimed. It's yours!" };
}

/** Release a claim. Only the current claimer can do this. */
export async function unclaimBlocker(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const m = await member(formData);
  if ("error" in m) return m.error;
  const id = blockerIdFrom(formData);
  if (!id) return { ok: false, error: "Invalid blocker." };

  const updated = await db
    .update(blockers)
    .set({ status: "open", claimedById: null })
    .where(
      and(
        eq(blockers.id, id),
        eq(blockers.crewId, m.crew.id),
        eq(blockers.status, "claimed"),
        eq(blockers.claimedById, m.user.id),
      ),
    )
    .returning({ id: blockers.id });

  if (updated.length === 0) {
    return { ok: false, error: "Only the person who claimed this blocker can unclaim it." };
  }

  revalidateCrew(m.crew.id);
  return { ok: true, message: "Unclaimed. It's open again." };
}

/** Resolve with a note. Allowed for the author, the claimer, mentors and owners. */
export async function resolveBlocker(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const m = await member(formData);
  if ("error" in m) return m.error;
  const parsed = resolveInput.safeParse({
    blockerId: str(formData, "blockerId"),
    resolution: str(formData, "resolution"),
  });
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { blockerId: id, resolution } = parsed.data;

  const updated = await db
    .update(blockers)
    .set({ status: "resolved", resolution, resolvedAt: sql`now()` })
    .where(
      and(
        eq(blockers.id, id),
        eq(blockers.crewId, m.crew.id),
        ne(blockers.status, "resolved"),
        // Permission check lives in the WHERE clause, so it's enforced atomically.
        isCrewStaff(m.role) ? undefined : or(eq(blockers.authorId, m.user.id), eq(blockers.claimedById, m.user.id)),
      ),
    )
    .returning({ id: blockers.id });

  if (updated.length === 0) {
    const now = await currentStatus(m.crew.id, id);
    if (!now) return { ok: false, error: "This blocker no longer exists." };
    if (now.status === "resolved") return { ok: false, error: "This blocker is already resolved." };
    return { ok: false, error: "Only the author, the claimer, a mentor or an owner can resolve this blocker." };
  }

  revalidateCrew(m.crew.id);
  return { ok: true, message: "Resolved. Nice work!" };
}

export async function addComment(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const m = await member(formData);
  if ("error" in m) return m.error;
  const parsed = commentInput.safeParse({
    blockerId: str(formData, "blockerId"),
    body: str(formData, "body"),
  });
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  const exists = await currentStatus(m.crew.id, parsed.data.blockerId);
  if (!exists) return { ok: false, error: "This blocker no longer exists." };

  await db.insert(comments).values({ blockerId: parsed.data.blockerId, authorId: m.user.id, body: parsed.data.body });
  revalidateCrew(m.crew.id);
  return { ok: true };
}
