import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { and, count, desc, eq, gt, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts, users } from "@/db/schema";
import { checkPassword } from "@/lib/password";
import { signInInput } from "@/lib/validation";

declare module "next-auth" {
  interface Session {
    user: {
      /** users.id in our database. */
      id: string;
    } & DefaultSession["user"];
  }
}

/** Google is optional: the provider (and its button) only exist when both env vars are set. */
export const googleEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

export const MAX_FAILED_ATTEMPTS = 10;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

/** Thrown from authorize() when an email is locked out; surfaces as error.code. */
export class TooManyAttempts extends CredentialsSignin {
  code = "rate_limited";
}

/** Failed attempts for `email` in the last 15 minutes, counting only those after its latest success. */
async function recentFailures(email: string): Promise<number> {
  const since = new Date(Date.now() - LOCKOUT_WINDOW_MS);
  const [lastSuccess] = await db
    .select({ at: loginAttempts.attemptedAt })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.email, email), eq(loginAttempts.success, true), gt(loginAttempts.attemptedAt, since)))
    .orderBy(desc(loginAttempts.attemptedAt))
    .limit(1);
  const [{ n }] = await db
    .select({ n: count() })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.email, email),
        eq(loginAttempts.success, false),
        gt(loginAttempts.attemptedAt, lastSuccess?.at ?? since),
      ),
    );
  return n;
}

async function recordAttempt(email: string, success: boolean) {
  await db.insert(loginAttempts).values({ email, success });
  // Keep the table small: occasionally drop rows nobody will count again.
  if (Math.random() < 0.02) {
    await db.delete(loginAttempts).where(lt(loginAttempts.attemptedAt, sql`now() - interval '1 day'`));
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // AUTH_SECRET (and AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET when set) are read from env.
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = signInInput.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        const [user] = await db
          .select({ id: users.id, email: users.email, name: users.name, image: users.image, passwordHash: users.passwordHash })
          .from(users)
          .where(eq(users.email, email))
          .limit(1);

        if ((await recentFailures(email)) >= MAX_FAILED_ATTEMPTS) {
          // Same work as a normal attempt, so a lockout can't be told apart by timing.
          await checkPassword(null, password);
          throw new TooManyAttempts();
        }

        // Unknown emails and Google-only accounts verify a dummy hash and fail.
        const ok = await checkPassword(user?.passwordHash, password);
        await recordAttempt(email, ok);
        if (!ok || !user) return null;
        return { id: user.id, email: user.email, name: user.name, image: user.image };
      },
    }),
    ...(googleEnabled ? [Google] : []),
  ],
  // JWT sessions: no sessions/accounts tables. The user row is always re-read from
  // the database on the server (see lib/session.ts); a missing row means signed out.
  session: { strategy: "jwt" },
  pages: { signIn: "/signin", error: "/signin" },
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return true;

      const email = profile?.email?.trim().toLowerCase();
      if (!email || profile?.email_verified === false) return false;
      const name = profile?.name ?? null;
      const image = typeof profile?.picture === "string" ? profile.picture : null;

      const [existing] = await db
        .select({ id: users.id, passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      // No account linking: a password account can't be entered with Google.
      if (existing?.passwordHash) return "/signin?error=PasswordAccount";

      if (existing) {
        await db.update(users).set({ name, image }).where(eq(users.id, existing.id));
      } else {
        // A concurrent password sign-up could win the race; then this insert is a no-op
        // and the jwt callback below finds the password account and refuses the session.
        await db.insert(users).values({ email, name, image }).onConflictDoNothing({ target: users.email });
      }
      return true;
    },

    async jwt({ token, user, account, profile }) {
      if (account?.provider === "credentials" && user?.id) {
        token.uid = user.id;
      } else if (account?.provider === "google" && profile?.email) {
        const [row] = await db
          .select({ id: users.id, passwordHash: users.passwordHash })
          .from(users)
          .where(eq(users.email, profile.email.trim().toLowerCase()))
          .limit(1);
        token.uid = row && !row.passwordHash ? row.id : undefined;
      }
      return token;
    },

    async session({ session, token }) {
      if (typeof token.uid === "string") session.user.id = token.uid;
      return session;
    },
  },
});
