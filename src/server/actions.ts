"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { blockers, comments, standups, users } from "@/db/schema";
import { istToday } from "@/lib/dates";
import { isStaff } from "@/lib/permissions";
import { requireUser } from "@/lib/session";
import {
  commentInput,
  firstError,
  resolveInput,
  standupInput,
  userAdminInput,
  uuidSchema,
  type ActionResult,
  type SaveStandupResult,
} from "@/lib/validation";

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : undefined;
};

// ---------------------------------------------------------------------------
// Standups
// ---------------------------------------------------------------------------

/**
 * Create or update the signed-in user's standup for *today in IST*. The date
 * is always computed on the server; the client cannot post for another day.
 * When "I'm blocked" is on, the standup's unresolved linked blocker is updated,
 * or a new one is created. Returns the IST date it saved under, which can differ
 * from the date the page was rendered with if the save lands after midnight IST.
 */
export async function saveStandup(_prev: SaveStandupResult, formData: FormData): Promise<SaveStandupResult> {
  const user = await requireUser();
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
  const date = istToday();

  let createdBlocker = false;
  await db.transaction(async (tx) => {
    const [standup] = await tx
      .insert(standups)
      .values({ userId: user.id, date, yesterday: input.yesterday, today: input.today })
      .onConflictDoUpdate({
        target: [standups.userId, standups.date],
        set: { yesterday: input.yesterday, today: input.today, updatedAt: sql`now()` },
      })
      .returning({ id: standups.id });

    if (!input.blocked) return;

    const [existing] = await tx
      .select({ id: blockers.id })
      .from(blockers)
      .where(
        and(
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
      await tx.insert(blockers).values({ ...fields, authorId: user.id, standupId: standup.id });
      createdBlocker = true;
    }
  });

  revalidatePath("/today");
  revalidatePath("/feed");
  revalidatePath("/blockers");
  return {
    ok: true,
    message: createdBlocker ? "Standup saved and blocker posted." : "Standup saved.",
    date,
  };
}

// ---------------------------------------------------------------------------
// Blockers
// ---------------------------------------------------------------------------

function blockerIdFrom(formData: FormData): string | null {
  const parsed = uuidSchema.safeParse(str(formData, "blockerId"));
  return parsed.success ? parsed.data : null;
}

function revalidateBlocker(id: string) {
  revalidatePath(`/blockers/${id}`);
  revalidatePath("/blockers");
  revalidatePath("/feed");
}

async function currentStatus(id: string) {
  const [row] = await db
    .select({ status: blockers.status, claimedById: blockers.claimedById })
    .from(blockers)
    .where(eq(blockers.id, id))
    .limit(1);
  return row ?? null;
}

/**
 * Claim an open blocker. A single conditional UPDATE makes this race-free:
 * if two people click at once, only one UPDATE matches `status = 'open'`.
 */
export async function claimBlocker(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = blockerIdFrom(formData);
  if (!id) return { ok: false, error: "Invalid blocker." };

  const updated = await db
    .update(blockers)
    .set({ status: "claimed", claimedById: user.id })
    .where(and(eq(blockers.id, id), eq(blockers.status, "open")))
    .returning({ id: blockers.id });

  if (updated.length === 0) {
    const now = await currentStatus(id);
    if (!now) return { ok: false, error: "This blocker no longer exists." };
    if (now.status === "claimed" && now.claimedById === user.id) return { ok: true, message: "You already claimed this." };
    if (now.status === "claimed") return { ok: false, error: "Someone else claimed this blocker just before you." };
    return { ok: false, error: "This blocker is already resolved." };
  }

  revalidateBlocker(id);
  return { ok: true, message: "Claimed. It's yours!" };
}

/** Release a claim. Only the current claimer can do this. */
export async function unclaimBlocker(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = blockerIdFrom(formData);
  if (!id) return { ok: false, error: "Invalid blocker." };

  const updated = await db
    .update(blockers)
    .set({ status: "open", claimedById: null })
    .where(and(eq(blockers.id, id), eq(blockers.status, "claimed"), eq(blockers.claimedById, user.id)))
    .returning({ id: blockers.id });

  if (updated.length === 0) {
    return { ok: false, error: "Only the person who claimed this blocker can unclaim it." };
  }

  revalidateBlocker(id);
  return { ok: true, message: "Unclaimed. It's open again." };
}

/** Resolve with a note. Allowed for the author, the claimer, mentors and admins. */
export async function resolveBlocker(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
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
        ne(blockers.status, "resolved"),
        // Permission check lives in the WHERE clause, so it's enforced atomically.
        isStaff(user) ? undefined : or(eq(blockers.authorId, user.id), eq(blockers.claimedById, user.id)),
      ),
    )
    .returning({ id: blockers.id });

  if (updated.length === 0) {
    const now = await currentStatus(id);
    if (!now) return { ok: false, error: "This blocker no longer exists." };
    if (now.status === "resolved") return { ok: false, error: "This blocker is already resolved." };
    return { ok: false, error: "Only the author, the claimer, or a mentor can resolve this blocker." };
  }

  revalidateBlocker(id);
  return { ok: true, message: "Resolved. Nice work!" };
}

export async function addComment(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = commentInput.safeParse({
    blockerId: str(formData, "blockerId"),
    body: str(formData, "body"),
  });
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  const exists = await currentStatus(parsed.data.blockerId);
  if (!exists) return { ok: false, error: "This blocker no longer exists." };

  await db.insert(comments).values({ blockerId: parsed.data.blockerId, authorId: user.id, body: parsed.data.body });
  revalidatePath(`/blockers/${parsed.data.blockerId}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export async function updateUser(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const actor = await requireUser();
  if (actor.role !== "admin") return { ok: false, error: "Only admins can change people." };

  const parsed = userAdminInput.safeParse({
    userId: str(formData, "userId"),
    role: str(formData, "role"),
    team: str(formData, "team") ?? "",
  });
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { userId, role, team } = parsed.data;

  if (userId === actor.id && role !== "admin") {
    return { ok: false, error: "You can't remove your own admin role." };
  }

  const updated = await db.update(users).set({ role, team }).where(eq(users.id, userId)).returning({ id: users.id });
  if (updated.length === 0) return { ok: false, error: "User not found." };

  revalidatePath("/admin");
  revalidatePath("/feed");
  return { ok: true, message: "Saved" };
}
