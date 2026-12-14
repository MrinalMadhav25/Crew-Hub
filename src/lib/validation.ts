import { z } from "zod";
import { isOfferedTimeZone } from "@/lib/timezones";

export const MAX_TAGS = 5;

/** Accepts "react, Auth  ,react" and yields ["react", "auth"]. */
export const tagsField = z
  .string()
  .max(300)
  .optional()
  .transform((raw) => {
    const tags = (raw ?? "")
      .split(",")
      .map((t) => t.trim().toLowerCase().replace(/\s+/g, "-"))
      .filter(Boolean);
    return [...new Set(tags)];
  })
  .pipe(
    z
      .array(
        z
          .string()
          .max(24, "Tags can be at most 24 characters")
          .regex(/^[a-z0-9][a-z0-9.+#-]*$/, "Tags may only use letters, numbers, . + # -"),
      )
      .max(MAX_TAGS, `Use at most ${MAX_TAGS} tags`),
  );

const text = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be at most ${max} characters`);

export const blockerFields = z.object({
  title: text("Title", 140),
  description: text("Description", 4000),
  tags: tagsField,
});

export const standupInput = z.discriminatedUnion("blocked", [
  z.object({
    blocked: z.literal(false),
    yesterday: text("Yesterday", 4000),
    today: text("Today", 4000),
  }),
  z.object({
    blocked: z.literal(true),
    yesterday: text("Yesterday", 4000),
    today: text("Today", 4000),
    blocker: blockerFields,
  }),
]);

export const uuidSchema = z.uuid();

export const commentInput = z.object({
  blockerId: uuidSchema,
  body: text("Comment", 2000),
});

export const resolveInput = z.object({
  blockerId: uuidSchema,
  resolution: text("Resolution note", 4000),
});

export const crewIdSchema = z.uuid();

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const emailField = z
  .string({ error: "Email is required" })
  .trim()
  .toLowerCase()
  .min(1, "Email is required")
  .max(254, "Email is too long")
  .pipe(z.email("Enter a valid email address"));

export const PASSWORD_MIN = 8;

export const signUpInput = z.object({
  name: text("Name", 80),
  email: emailField,
  password: z
    .string({ error: "Password is required" })
    .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters`)
    .max(128, "Password must be at most 128 characters"),
});

/** Sign-in only checks shape; every failure shows the same generic message. */
export const signInInput = z.object({
  email: emailField,
  password: z.string().min(1).max(128),
});

// ---------------------------------------------------------------------------
// Crews
// ---------------------------------------------------------------------------

export const crewRoleSchema = z.enum(["owner", "mentor", "member"], { error: "Pick a valid role" });

export const crewInput = z.object({
  name: text("Crew name", 60),
  timezone: z.string().refine(isOfferedTimeZone, "Pick a timezone from the list"),
});

export const teamField = z
  .string()
  .trim()
  .max(40, "Team name must be at most 40 characters")
  .transform((t) => (t === "" ? null : t));

export const memberUpdateInput = z.object({
  userId: uuidSchema,
  role: crewRoleSchema,
  team: teamField,
});

/** First validation message, for showing next to a form. */
export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid input";
}

/** Result type shared by server actions and the forms that call them. */
export type ActionResult = { ok: true; message?: string } | { ok: false; error: string } | null;

/** saveStandup also reports the IST day ("YYYY-MM-DD") the standup was saved under. */
export type SaveStandupResult = { ok: true; message?: string; date: string } | { ok: false; error: string } | null;
