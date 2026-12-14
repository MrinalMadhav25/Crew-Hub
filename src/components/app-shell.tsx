import Link from "next/link";
import type { CrewRole, User } from "@/db/schema";
import { signOutAction } from "@/server/auth-actions";
import { CrewSwitcher } from "@/components/crew-switcher";
import { MobileTabBar, NavLinks } from "@/components/nav-links";
import { UserMenu } from "@/components/user-menu";
import { Wordmark } from "@/components/wordmark";

type CrewItem = { id: string; name: string; role: CrewRole };

/**
 * Signed-in chrome. Inside a crew it shows the crew switcher, the section links and
 * the mobile bottom bar; on account pages (create/join crew) just the logo and menu.
 */
export function AppShell({
  user,
  crew,
  crews = [],
  children,
}: {
  user: Pick<User, "name" | "email" | "image">;
  crew?: CrewItem;
  crews?: CrewItem[];
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="bg-primary text-primary-foreground sr-only z-50 rounded-md px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="bg-background/85 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-40 border-b backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-2 px-4 sm:gap-4 sm:px-6">
          <Link href="/" className="shrink-0 rounded-md" aria-label="Crew Hub home">
            <Wordmark compact={Boolean(crew)} />
          </Link>
          {crew && (
            <>
              <span aria-hidden className="text-border -mx-1 hidden text-lg sm:inline">
                /
              </span>
              <CrewSwitcher current={crew} crews={crews} />
              <NavLinks crewId={crew.id} />
            </>
          )}
          <div className="ml-auto flex items-center">
            <UserMenu user={{ name: user.name, email: user.email, image: user.image }} signOutAction={signOutAction} />
          </div>
        </div>
      </header>
      <main
        id="main"
        className={`mx-auto w-full max-w-5xl flex-1 px-4 pt-6 sm:px-6 sm:pt-10 sm:pb-16 ${crew ? "pb-28" : "pb-16"}`}
      >
        {children}
      </main>
      {crew && <MobileTabBar crewId={crew.id} />}
    </div>
  );
}
