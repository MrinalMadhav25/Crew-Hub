import type { Blocker, User } from "@/db/schema";

/**
 * Permission rules for blocker actions. The UI uses these to decide which
 * buttons to show; the server actions enforce the same rules inside the SQL
 * WHERE clause so they hold even under concurrent requests.
 */
type BlockerRef = Pick<Blocker, "status" | "authorId" | "claimedById">;
type Actor = Pick<User, "id" | "role">;

export const isStaff = (user: Actor) => user.role === "mentor" || user.role === "admin";

export const canClaim = (_user: Actor, b: BlockerRef) => b.status === "open";

export const canUnclaim = (user: Actor, b: BlockerRef) =>
  b.status === "claimed" && b.claimedById === user.id;

export const canResolve = (user: Actor, b: BlockerRef) =>
  b.status !== "resolved" &&
  (b.authorId === user.id || b.claimedById === user.id || isStaff(user));
