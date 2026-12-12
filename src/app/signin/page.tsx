import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth, signIn } from "@/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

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
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Crew Hub</CardTitle>
          <CardDescription>Daily standups and blockers for your cohort.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {message && (
            <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
              {message}
            </p>
          )}
          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/today" });
            }}
          >
            <Button type="submit" className="w-full">
              Continue with Google
            </Button>
          </form>
          {domain && (
            <p className="text-muted-foreground text-center text-xs">Only @{domain} accounts can sign in.</p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
