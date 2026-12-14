import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { crewMembers, crews, users, type Crew, type CrewRole, type User } from "@/db/schema";
import { PATH_HEADER, safeRedirectPath } from "@/lib/utils";
import { crewIdSchema } from "@/lib/validation";

/**
 * The signed-in user, loaded fresh from the database, or null. A session whose
 * user row no longer exists counts as signed out. Deduplicated per request.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return user ?? null;
});

/** The signed-in user, or a redirect to /signin that comes back to the current crew page. */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    const back = safeRedirectPath((await headers()).get(PATH_HEADER), "");
    redirect(back ? `/signin?callbackUrl=${encodeURIComponent(back)}` : "/signin");
  }
  return user;
}

export type Membership = { user: User; crew: Crew; role: CrewRole; team: string | null };

/** The user's membership in `crewId`, or null. Never trust a crewId without this check. */
export async function findMembership(userId: string, crewId: string) {
  if (!crewIdSchema.safeParse(crewId).success) return null;
  const [row] = await db
    .select({ crew: crews, role: crewMembers.role, team: crewMembers.team })
    .from(crewMembers)
    .innerJoin(crews, eq(crews.id, crewMembers.crewId))
    .where(and(eq(crewMembers.crewId, crewId), eq(crewMembers.userId, userId)))
    .limit(1);
  return row ?? null;
}

/**
 * For pages under /c/[crewId]: the signed-in member, or 404 when the crew doesn't
 * exist or the user isn't in it (so other crews' existence isn't revealed).
 */
export const requireMembership = cache(async (crewId: string): Promise<Membership> => {
  const user = await requireUser();
  const m = await findMembership(user.id, crewId);
  if (!m) notFound();
  return { user, ...m };
});
