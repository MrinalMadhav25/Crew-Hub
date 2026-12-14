import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { googleEnabled } from "@/auth";
import { getCurrentUser } from "@/lib/session";
import { buildQuery, safeRedirectPath } from "@/lib/utils";
import { AuthFrame, FormError, OrDivider } from "@/components/auth-frame";
import { GoogleButton, SignInForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Sign in" };

// Errors Auth.js (or our Google sign-in check) can send back here.
const ERRORS: Record<string, string> = {
  PasswordAccount: "This email uses password sign-in.",
  AccessDenied: "That Google account couldn't be used. Its email must be verified.",
  Configuration: "Sign-in is misconfigured on the server. Ask whoever runs Crew Hub to check the environment variables.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>;
}) {
  const { error, callbackUrl } = await searchParams;
  const next = safeRedirectPath(callbackUrl);
  // A session whose user no longer exists counts as signed out, so this can't loop.
  if (await getCurrentUser()) redirect(next);

  const message = error ? (ERRORS[error] ?? "Sign-in failed. Please try again.") : null;
  const signUpHref = `/signup${buildQuery({ callbackUrl: next === "/" ? undefined : next })}`;

  return (
    <AuthFrame
      title="Welcome back"
      description="Sign in to your crews."
      footer={
        <>
          New to Crew Hub?{" "}
          <Link href={signUpHref} className="text-foreground font-medium underline-offset-4 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {message && <FormError>{message}</FormError>}
      <SignInForm callbackUrl={next} />
      {googleEnabled && (
        <>
          <OrDivider />
          <GoogleButton callbackUrl={next} />
        </>
      )}
    </AuthFrame>
  );
}
