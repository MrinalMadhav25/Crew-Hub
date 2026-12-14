"use server";

import { AuthError } from "next-auth";
import { eq } from "drizzle-orm";
import { signIn, signOut, TooManyAttempts } from "@/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { hashPassword } from "@/lib/password";
import { safeRedirectPath } from "@/lib/utils";
import { firstError, signInInput, signUpInput, type ActionResult } from "@/lib/validation";

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : undefined;
};

const BAD_LOGIN = "Email or password is incorrect";
const TOO_MANY = "Too many attempts, try again later";

/** Email + password sign-in. Every failure shows the same message. */
export async function signInWithPassword(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const redirectTo = safeRedirectPath(str(formData, "callbackUrl"));
  const parsed = signInInput.safeParse({ email: str(formData, "email"), password: str(formData, "password") });
  if (!parsed.success) return { ok: false, error: BAD_LOGIN };

  try {
    await signIn("credentials", { ...parsed.data, redirectTo });
  } catch (error) {
    if (error instanceof TooManyAttempts) return { ok: false, error: TOO_MANY };
    if (error instanceof AuthError) {
      if (error.type === "CredentialsSignin") {
        return { ok: false, error: (error as { code?: string }).code === "rate_limited" ? TOO_MANY : BAD_LOGIN };
      }
      return { ok: false, error: "Sign-in failed. Please try again." };
    }
    throw error; // the redirect after a successful sign-in
  }
  return { ok: true };
}

export async function signUpWithPassword(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const redirectTo = safeRedirectPath(str(formData, "callbackUrl"));
  const parsed = signUpInput.safeParse({
    name: str(formData, "name"),
    email: str(formData, "email"),
    password: str(formData, "password"),
  });
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { name, email, password } = parsed.data;

  const existsMessage = async () => {
    const [existing] = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (!existing) return null;
    // No account linking across sign-in methods.
    return existing.passwordHash
      ? "An account with this email already exists. Sign in instead."
      : "This email uses Google sign-in.";
  };

  const taken = await existsMessage();
  if (taken) return { ok: false, error: taken };

  const passwordHash = await hashPassword(password);
  const inserted = await db
    .insert(users)
    .values({ email, name, passwordHash })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });
  if (inserted.length === 0) {
    // Someone registered this email between the check and the insert.
    return { ok: false, error: (await existsMessage()) ?? "Please try again." };
  }

  try {
    await signIn("credentials", { email, password, redirectTo });
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, error: "Your account was created, but signing in failed. Try signing in." };
    }
    throw error;
  }
  return { ok: true };
}

export async function signInWithGoogle(formData: FormData) {
  await signIn("google", { redirectTo: safeRedirectPath(str(formData, "callbackUrl")) });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/signin" });
}
