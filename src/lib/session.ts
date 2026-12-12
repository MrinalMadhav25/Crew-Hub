import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { users, type User } from "@/db/schema";

/**
 * The signed-in user, loaded fresh from the database (so role/team changes
 * apply immediately). Redirects to /signin when there is no valid session.
 * Deduplicated per request via React cache().
 */
export const requireUser = cache(async (): Promise<User> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) redirect("/signin");

  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!user) redirect("/signin");
  return user;
});

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/today");
  return user;
}
