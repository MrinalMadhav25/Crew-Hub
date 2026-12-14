import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { googleEnabled } from "@/auth";
import { getCurrentUser } from "@/lib/session";
import { buildQuery, safeRedirectPath } from "@/lib/utils";
import { AuthFrame, OrDivider } from "@/components/auth-frame";
import { GoogleButton, SignUpForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Create account" };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string }> }) {
  const { callbackUrl } = await searchParams;
  const next = safeRedirectPath(callbackUrl);
  if (await getCurrentUser()) redirect(next);

  const signInHref = `/signin${buildQuery({ callbackUrl: next === "/" ? undefined : next })}`;

  return (
    <AuthFrame
      title="Create your account"
      description="Post standups and unblock each other with your crew."
      footer={
        <>
          Already have an account?{" "}
          <Link href={signInHref} className="text-foreground font-medium underline-offset-4 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm callbackUrl={next} />
      {googleEnabled && (
        <>
          <OrDivider />
          <GoogleButton callbackUrl={next} />
        </>
      )}
    </AuthFrame>
  );
}
