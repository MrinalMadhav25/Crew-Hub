"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { blockers, crewMembers, crews } from "@/db/schema";
import { JOIN_CODE_ALPHABET, JOIN_CODE_LENGTH, formatJoinCode, normalizeJoinCode } from "@/lib/join-code";
import { findMembership, getCurrentUser } from "@/lib/session";
import { crewPath } from "@/lib/utils";
import { crewInput, firstError, memberUpdateInput, uuidSchema, type ActionResult } from "@/lib/validation";
import { getCrewByCode } from "@/server/queries";

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : undefined;
};

const SIGNED_OUT = { ok: false as const, error: "You're signed out. Sign in again and retry." };
const NOT_MEMBER = { ok: false as const, error: "You're not a member of this crew." };
const OWNERS_ONLY = { ok: false as const, error: "Only crew owners can do that." };
const LAST_OWNER = "A crew needs at least one owner. Make someone else an owner first.";

/** Unique-constraint violation, whether or not drizzle wrapped the driver error. */
function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
}

/** 8 characters from the unambiguous alphabet, from a CSPRNG (randomInt has no modulo bias). */
function generateJoinCode(): string {
  let code = "";
  for (let i = 0; i < JOIN_CODE_LENGTH; i++) code += JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)];
  return code;
}

/** Retry `write(code)` with fresh codes when a code collides with an existing one. */
async function withFreshCode<T>(write: (code: string) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await write(generateJoinCode());
    } catch (e) {
      if (!isUniqueViolation(e) || attempt >= 5) throw e;
    }
  }
}

type Membership = NonNullable<Awaited<ReturnType<typeof findMembership>>>;
type Member =
  | { error: { ok: false; error: string } }
  | { user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>; crew: Membership["crew"]; role: Membership["role"] };

async function signedInMember(formData: FormData): Promise<Member> {
  const user = await getCurrentUser();
  if (!user) return { error: SIGNED_OUT };
  const m = await findMembership(user.id, str(formData, "crewId") ?? "");
  if (!m) return { error: NOT_MEMBER };
  return { user, crew: m.crew, role: m.role };
}

async function owner(formData: FormData): Promise<Member> {
  const m = await signedInMember(formData);
  if ("error" in m) return m;
  if (m.role !== "owner") return { error: OWNERS_ONLY };
  return m;
}

function revalidateCrew(crewId: string) {
  revalidatePath(`/c/${crewId}`, "layout");
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Lock the crew row so concurrent role changes/removals are serialised (last-owner rule). */
async function lockCrew(tx: Tx, crewId: string) {
  await tx.select({ id: crews.id }).from(crews).where(eq(crews.id, crewId)).for("update");
}

async function ownerCount(tx: Tx, crewId: string) {
  const [{ n }] = await tx
    .select({ n: count() })
    .from(crewMembers)
    .where(and(eq(crewMembers.crewId, crewId), eq(crewMembers.role, "owner")));
  return n;
}

/** Remove a membership and reopen that person's unresolved claims in the crew. Their posts stay. */
async function removeMembership(tx: Tx, crewId: string, userId: string) {
  await tx.delete(crewMembers).where(and(eq(crewMembers.crewId, crewId), eq(crewMembers.userId, userId)));
  await tx
    .update(blockers)
    .set({ status: "open", claimedById: null })
    .where(and(eq(blockers.crewId, crewId), eq(blockers.claimedById, userId), eq(blockers.status, "claimed")));
}

// ---------------------------------------------------------------------------
// Create / join / leave
// ---------------------------------------------------------------------------

export async function createCrew(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  const parsed = crewInput.safeParse({ name: str(formData, "name"), timezone: str(formData, "timezone") });
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  const crewId = await withFreshCode((joinCode) =>
    db.transaction(async (tx) => {
      const [crew] = await tx
        .insert(crews)
        .values({ name: parsed.data.name, timezone: parsed.data.timezone, joinCode, createdBy: user.id })
        .returning({ id: crews.id });
      await tx.insert(crewMembers).values({ crewId: crew.id, userId: user.id, role: "owner" });
      return crew.id;
    }),
  );

  revalidatePath("/", "layout");
  redirect(`${crewPath(crewId, "settings")}?created=1`);
}

/** Join by code (the "Join crew" page and the /join/[code] confirm button). */
export async function joinCrew(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  const code = normalizeJoinCode(str(formData, "code"));
  if (!code) return { ok: false, error: "That code doesn't look right. Codes are 8 letters and numbers, like ABCD-EF23." };

  const crew = await getCrewByCode(code);
  if (!crew) return { ok: false, error: "No crew uses that code. Check it with the person who invited you." };

  const existing = await findMembership(user.id, crew.id);
  if (!existing) {
    if (!crew.joinEnabled) {
      return { ok: false, error: `${crew.name} isn't accepting new members right now. Ask an owner to turn joining on.` };
    }
    await db.insert(crewMembers).values({ crewId: crew.id, userId: user.id, role: "member" }).onConflictDoNothing();
    revalidatePath("/", "layout");
  }
  redirect(crewPath(crew.id, "today"));
}

export async function leaveCrew(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const m = await signedInMember(formData);
  if ("error" in m) return m.error;

  const result = await db.transaction(async (tx) => {
    await lockCrew(tx, m.crew.id);
    const [fresh] = await tx
      .select({ role: crewMembers.role })
      .from(crewMembers)
      .where(and(eq(crewMembers.crewId, m.crew.id), eq(crewMembers.userId, m.user.id)))
      .limit(1);
    if (!fresh) return "gone" as const;
    if (fresh.role === "owner" && (await ownerCount(tx, m.crew.id)) <= 1) return "last-owner" as const;
    await removeMembership(tx, m.crew.id, m.user.id);
    return "left" as const;
  });

  if (result === "last-owner") {
    return { ok: false, error: "You're the last owner. Make someone else an owner before leaving." };
  }
  revalidatePath("/", "layout");
  redirect("/");
}

// ---------------------------------------------------------------------------
// Settings (owners only)
// ---------------------------------------------------------------------------

export async function updateCrew(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const m = await owner(formData);
  if ("error" in m) return m.error;
  const parsed = crewInput.safeParse({ name: str(formData, "name"), timezone: str(formData, "timezone") });
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  await db.update(crews).set({ name: parsed.data.name, timezone: parsed.data.timezone }).where(eq(crews.id, m.crew.id));
  revalidateCrew(m.crew.id);
  return { ok: true, message: "Crew updated" };
}

/** New join code; the old one stops working immediately. */
export async function regenerateJoinCode(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const m = await owner(formData);
  if ("error" in m) return m.error;

  const code = await withFreshCode(async (joinCode) => {
    await db.update(crews).set({ joinCode }).where(eq(crews.id, m.crew.id));
    return joinCode;
  });
  revalidateCrew(m.crew.id);
  return { ok: true, message: `New code ${formatJoinCode(code)}. The old code no longer works.` };
}

export async function setJoinEnabled(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const m = await owner(formData);
  if ("error" in m) return m.error;
  const enabled = str(formData, "enabled") === "on";

  await db.update(crews).set({ joinEnabled: enabled }).where(eq(crews.id, m.crew.id));
  revalidateCrew(m.crew.id);
  return { ok: true, message: enabled ? "Joining is on" : "Joining is off. Codes and invite links won't work." };
}

export async function updateMember(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const m = await owner(formData);
  if ("error" in m) return m.error;
  const parsed = memberUpdateInput.safeParse({
    userId: str(formData, "userId"),
    role: str(formData, "role"),
    team: str(formData, "team") ?? "",
  });
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { userId, role, team } = parsed.data;

  const result = await db.transaction(async (tx) => {
    await lockCrew(tx, m.crew.id);
    const [target] = await tx
      .select({ role: crewMembers.role })
      .from(crewMembers)
      .where(and(eq(crewMembers.crewId, m.crew.id), eq(crewMembers.userId, userId)))
      .limit(1);
    if (!target) return "missing" as const;
    if (target.role === "owner" && role !== "owner" && (await ownerCount(tx, m.crew.id)) <= 1) return "last-owner" as const;
    await tx
      .update(crewMembers)
      .set({ role, team })
      .where(and(eq(crewMembers.crewId, m.crew.id), eq(crewMembers.userId, userId)));
    return "ok" as const;
  });

  if (result === "missing") return { ok: false, error: "That person isn't in this crew any more." };
  if (result === "last-owner") return { ok: false, error: LAST_OWNER };
  revalidateCrew(m.crew.id);
  return { ok: true, message: "Saved" };
}

export async function removeMember(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const m = await owner(formData);
  if ("error" in m) return m.error;
  const parsedId = uuidSchema.safeParse(str(formData, "userId"));
  if (!parsedId.success) return { ok: false, error: "Invalid member." };
  const userId = parsedId.data;

  const result = await db.transaction(async (tx) => {
    await lockCrew(tx, m.crew.id);
    const [target] = await tx
      .select({ role: crewMembers.role })
      .from(crewMembers)
      .where(and(eq(crewMembers.crewId, m.crew.id), eq(crewMembers.userId, userId)))
      .limit(1);
    if (!target) return "missing" as const;
    if (target.role === "owner" && (await ownerCount(tx, m.crew.id)) <= 1) return "last-owner" as const;
    await removeMembership(tx, m.crew.id, userId);
    return "ok" as const;
  });

  if (result === "missing") return { ok: false, error: "That person isn't in this crew any more." };
  if (result === "last-owner") return { ok: false, error: LAST_OWNER };
  if (userId === m.user.id) {
    revalidatePath("/", "layout");
    redirect("/");
  }
  revalidateCrew(m.crew.id);
  return { ok: true, message: "Removed from the crew" };
}
