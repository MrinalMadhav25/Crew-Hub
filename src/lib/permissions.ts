import type { Blocker, CrewRole } from "@/db/schema";

/**
 * Per-crew permission rules. The UI uses these to decide which buttons to show;
 * the server actions enforce the same rules (inside the SQL WHERE clause where
 * it matters) so they hold even under concurrent requests.
 */
type BlockerRef = Pick<Blocker, "status" | "authorId" | "claimedById">;

/** Mentors and owners can resolve any blocker in their crew. */
export const isCrewStaff = (role: CrewRole) => role === "mentor" || role === "owner";

/** Crew settings: owners edit; mentors can read the members list; members get a 404. */
export const canManageCrew = (role: CrewRole) => role === "owner";
export const canViewMembers = (role: CrewRole) => role === "owner" || role === "mentor";

/** Any member can claim an open blocker. */
export const canClaim = (b: BlockerRef) => b.status === "open";

export const canUnclaim = (userId: string, b: BlockerRef) => b.status === "claimed" && b.claimedById === userId;

/** Author, claimer, mentor or owner. */
export const canResolve = (userId: string, role: CrewRole, b: BlockerRef) =>
  b.status !== "resolved" && (b.authorId === userId || b.claimedById === userId || isCrewStaff(role));
