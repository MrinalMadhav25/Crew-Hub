import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleOff, LinkIcon } from "lucide-react";
import { findMembership, getCurrentUser } from "@/lib/session";
import { formatJoinCode, normalizeJoinCode } from "@/lib/join-code";
import { buildQuery, crewPath } from "@/lib/utils";
import { getCrewByCode } from "@/server/queries";
import { Button } from "@/components/ui/button";
import { AuthFrame } from "@/components/auth-frame";
import { AccountPage } from "@/components/account-page";
import { JoinConfirmForm } from "@/components/crew-forms";
import { EmptyState } from "@/components/empty-state";

export const metadata: Metadata = { title: "Join a crew" };

/**
 * Invite link. Opening it never joins anyone (links get prefetched); joining is the
 * button's POST. Signed out: sign in or sign up, then come back here.
 */
export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = normalizeJoinCode(decodeURIComponent(raw));
  const crew = code ? await getCrewByCode(code) : null;
  const user = await getCurrentUser();

  if (!user) {
    const back = buildQuery({ callbackUrl: `/join/${code ? formatJoinCode(code) : raw}` });
    if (!crew) {
      return (
        <AuthFrame title="This invite link doesn't work" description="The code may have been changed. Ask for a new link.">
          <Button asChild className="w-full">
            <Link href="/">Go to Crew Hub</Link>
          </Button>
        </AuthFrame>
      );
    }
    return (
      <AuthFrame
        title={`Join ${crew.name}`}
        description={
          crew.joinEnabled
            ? "Sign in or create an account, and you'll come straight back here to join."
            : "This crew isn't accepting new members right now."
        }
      >
        <div className="grid gap-2">
          <Button asChild size="lg">
            <Link href={`/signup${back}`}>Create an account</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href={`/signin${back}`}>Sign in</Link>
          </Button>
        </div>
      </AuthFrame>
    );
  }

  if (crew && (await findMembership(user.id, crew.id))) redirect(crewPath(crew.id, "today"));

  return (
    <AccountPage user={user} title={crew ? `Join ${crew.name}` : "Join a crew"}>
      {!crew ? (
        <EmptyState
          icon={LinkIcon}
          title="This invite link doesn't work"
          description="The code may have been changed. Ask a crew owner for a new link, or enter a code."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/crews/join">Enter a code</Link>
            </Button>
          }
        />
      ) : !crew.joinEnabled ? (
        <EmptyState
          icon={CircleOff}
          title="Joining is turned off"
          description={`${crew.name} isn't accepting new members right now. Ask an owner to turn joining on.`}
        />
      ) : (
        <div className="space-y-4">
          <p className="text-muted-foreground text-sm">
            You&apos;ve been invited to <span className="text-foreground font-medium">{crew.name}</span>. You&apos;ll see its
            standups and blocker board, and can post your own.
          </p>
          <JoinConfirmForm code={code!} crewName={crew.name} />
        </div>
      )}
    </AccountPage>
  );
}
