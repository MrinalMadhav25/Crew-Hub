import NextAuth, { type DefaultSession } from "next-auth";
import Google from "next-auth/providers/google";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { adminEmails, isAllowedEmail } from "@/lib/auth-rules";

declare module "next-auth" {
  interface Session {
    user: {
      /** users.id in our database. */
      id: string;
    } & DefaultSession["user"];
  }
}

const allowedDomain = process.env.ALLOWED_EMAIL_DOMAIN?.trim().toLowerCase();

export const { handlers, auth, signIn, signOut } = NextAuth({
  // AUTH_SECRET, AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET are read from env automatically.
  providers: [
    Google({
      // Hint to Google's account chooser; the real check happens in signIn below.
      authorization: allowedDomain ? { params: { hd: allowedDomain } } : undefined,
    }),
  ],
  // JWT sessions: no sessions/accounts tables needed. Roles are always re-read
  // from the database on the server (see lib/session.ts), never from the token.
  session: { strategy: "jwt" },
  pages: { signIn: "/signin", error: "/signin" },
  callbacks: {
    async signIn({ profile }) {
      const email = profile?.email?.toLowerCase();
      if (!email || profile?.email_verified === false) return false;
      if (!isAllowedEmail(email)) return false;

      const role = adminEmails().has(email) ? "admin" : "intern";
      await db
        .insert(users)
        .values({
          email,
          name: profile?.name ?? null,
          image: typeof profile?.picture === "string" ? profile.picture : null,
          role,
        })
        .onConflictDoUpdate({
          target: users.email,
          // Keep profile details fresh; never touch role/team on later logins.
          set: {
            name: profile?.name ?? null,
            image: typeof profile?.picture === "string" ? profile.picture : null,
          },
        });
      return true;
    },

    async jwt({ token, profile }) {
      // `profile` is only present on the sign-in request.
      if (profile?.email) {
        const [row] = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, profile.email.toLowerCase()))
          .limit(1);
        if (row) token.uid = row.id;
      }
      return token;
    },

    async session({ session, token }) {
      if (typeof token.uid === "string") session.user.id = token.uid;
      return session;
    },
  },
});
