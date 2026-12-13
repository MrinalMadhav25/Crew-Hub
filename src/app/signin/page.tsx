import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogIn, TriangleAlert } from "lucide-react";
import { auth, signIn } from "@/auth";
import { Wordmark } from "@/components/wordmark";
import { SubmitButton } from "@/components/form-bits";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  AccessDenied: "That account isn't allowed. Sign in with your organisation Google account.",
  Configuration: "Sign-in is misconfigured on the server. Ask an admin to check the environment variables.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await auth();
  if (session?.user?.id) redirect("/today");

  const { error } = await searchParams;
  const domain = process.env.ALLOWED_EMAIL_DOMAIN;
  const message = error ? (ERRORS[error] ?? "Sign-in failed. Please try again.") : null;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 p-4">
      <Wordmark className="text-lg" />
      <div className="bg-card w-full max-w-sm space-y-6 rounded-xl border p-6 shadow-sm">
        <div className="space-y-1.5 text-center">
          <h1 className="text-lg font-semibold tracking-tight">Welcome back</h1>
          <p className="text-muted-foreground text-sm">Daily standups and blockers for your cohort.</p>
        </div>
        {message && (
          <p
            role="alert"
            className="border-destructive/30 bg-destructive/10 text-destructive flex gap-2 rounded-lg border p-3 text-sm"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {message}
          </p>
        )}
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/today" });
          }}
        >
          <SubmitButton className="w-full" size="lg" pendingText="Redirecting…">
            <LogIn aria-hidden /> Continue with Google
          </SubmitButton>
        </form>
        {domain && <p className="type-meta text-center">Only @{domain} accounts can sign in.</p>}
      </div>
    </main>
  );
}
