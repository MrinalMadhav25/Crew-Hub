import Link from "next/link";
import { signOut } from "@/auth";
import { requireUser } from "@/lib/session";
import { NavLinks } from "@/components/nav-links";
import { UserMenu } from "@/components/user-menu";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  async function signOutAction() {
    "use server";
    await signOut({ redirectTo: "/signin" });
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-background/95 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-40 border-b backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-2 px-4">
          <Link href="/today" className="mr-1 hidden font-semibold sm:inline">
            Crew Hub
          </Link>
          <NavLinks />
          <div className="ml-auto">
            <UserMenu
              user={{ name: user.name, email: user.email, image: user.image, role: user.role, team: user.team }}
              signOutAction={signOutAction}
            />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
