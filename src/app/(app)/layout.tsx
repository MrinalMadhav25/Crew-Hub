import Link from "next/link";
import { signOut } from "@/auth";
import { requireUser } from "@/lib/session";
import { MobileTabBar, NavLinks } from "@/components/nav-links";
import { UserMenu } from "@/components/user-menu";
import { Wordmark } from "@/components/wordmark";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  async function signOutAction() {
    "use server";
    await signOut({ redirectTo: "/signin" });
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="bg-primary text-primary-foreground sr-only z-50 rounded-md px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="bg-background/85 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-40 border-b backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-4 px-4 sm:px-6">
          <Link href="/today" className="rounded-md" aria-label="Crew Hub home">
            <Wordmark />
          </Link>
          <NavLinks />
          <div className="ml-auto flex items-center">
            <UserMenu
              user={{ name: user.name, email: user.email, image: user.image, role: user.role, team: user.team }}
              signOutAction={signOutAction}
            />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-28 sm:px-6 sm:pt-10 sm:pb-16">
        {children}
      </main>
      <MobileTabBar />
    </div>
  );
}
