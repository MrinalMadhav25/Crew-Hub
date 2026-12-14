import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CircleAlert, Newspaper, Plus, Ticket, UsersRound } from "lucide-react";
import { getCurrentUser } from "@/lib/session";
import { LAST_CREW_COOKIE, crewPath } from "@/lib/utils";
import { listMyCrews } from "@/server/queries";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/app-shell";
import { JoinCrewForm } from "@/components/crew-forms";
import { Wordmark } from "@/components/wordmark";

export const metadata: Metadata = { title: { absolute: "Crew Hub" } };

/**
 * Signed out: landing page. Signed in with crews: the last used crew (cookie, re-checked
 * against membership) or the first one. Signed in with none: create or join.
 */
export default async function Home() {
  const user = await getCurrentUser();
  if (!user) return <Landing />;

  const crews = await listMyCrews(user.id);
  if (crews.length > 0) {
    const last = (await cookies()).get(LAST_CREW_COOKIE)?.value;
    const target = crews.find((c) => c.id === last) ?? crews[0];
    redirect(crewPath(target.id, "today"));
  }

  return (
    <AppShell user={user}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="space-y-1">
          <h1 className="type-page-title">Welcome{user.name ? `, ${user.name.split(" ")[0]}` : ""}</h1>
          <p className="text-muted-foreground text-sm">You&apos;re not in a crew yet. Start one, or join with a code.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <section className="bg-card flex flex-col gap-4 rounded-xl border p-4 shadow-xs sm:p-6" aria-labelledby="create-title">
            <div className="space-y-1">
              <h2 id="create-title" className="type-section-title flex items-center gap-2">
                <Plus className="text-primary size-4" aria-hidden /> Create a crew
              </h2>
              <p className="text-muted-foreground text-sm">
                For your cohort or team. You&apos;ll get a code and an invite link to share.
              </p>
            </div>
            <Button asChild className="mt-auto w-full sm:w-auto sm:self-start">
              <Link href="/crews/new">Create a crew</Link>
            </Button>
          </section>
          <section className="bg-card space-y-4 rounded-xl border p-4 shadow-xs sm:p-6" aria-labelledby="join-title">
            <h2 id="join-title" className="type-section-title flex items-center gap-2">
              <Ticket className="text-primary size-4" aria-hidden /> Join with a code
            </h2>
            <JoinCrewForm />
          </section>
        </div>
      </div>
    </AppShell>
  );
}

const FEATURES = [
  { icon: Newspaper, title: "Async standups", text: "Yesterday, today, blocked? Post in a minute and read the whole crew's day in one feed." },
  { icon: CircleAlert, title: "A blocker board", text: "Flag what's stuck. Anyone can claim it, and resolutions stay searchable for the next person." },
  { icon: UsersRound, title: "Crews with a code", text: "Create a crew for your cohort, share a code or link, and everyone's in." },
];

function Landing() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-14 w-full max-w-5xl items-center gap-2 px-4 sm:px-6">
        <Wordmark />
        <div className="ml-auto flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/signin">Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/signup">Sign up</Link>
          </Button>
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-12 px-4 py-12 sm:px-6">
        <div className="max-w-2xl space-y-5">
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
            Daily standups and a blocker board for your crew
          </h1>
          <p className="text-muted-foreground max-w-xl text-base text-pretty sm:text-lg">
            Crew Hub keeps interns and their mentors in sync without another meeting. Post async, see who&apos;s stuck, and
            unblock each other.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild size="lg">
              <Link href="/signup">Create an account</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/signin">Sign in</Link>
            </Button>
          </div>
        </div>
        <ul className="grid gap-4 sm:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="bg-card space-y-2 rounded-xl border p-4 shadow-xs">
              <Icon className="text-primary size-5" aria-hidden />
              <h2 className="type-section-title">{title}</h2>
              <p className="text-muted-foreground text-sm">{text}</p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
