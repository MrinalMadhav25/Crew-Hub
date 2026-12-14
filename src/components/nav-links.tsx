"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleAlert, Newspaper, SquarePen } from "lucide-react";
import { cn, crewPath } from "@/lib/utils";

const LINKS = [
  { path: "today", label: "Today", icon: SquarePen },
  { path: "feed", label: "Feed", icon: Newspaper },
  { path: "blockers", label: "Blockers", icon: CircleAlert },
] as const;

const linksFor = (crewId: string) => LINKS.map((l) => ({ ...l, href: crewPath(crewId, l.path) }));

function useIsActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`);
}

/** Inline links in the top bar (sm and up). */
export function NavLinks({ crewId }: { crewId: string }) {
  const isActive = useIsActive();
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
      {linksFor(crewId).map(({ href, label }) => {
        const active = isActive(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              active ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Fixed bottom tab bar on small screens. */
export function MobileTabBar({ crewId }: { crewId: string }) {
  const isActive = useIsActive();
  return (
    <nav
      aria-label="Main"
      className="bg-background/90 supports-[backdrop-filter]:bg-background/75 fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
    >
      <ul className="grid h-16 grid-cols-3">
        {linksFor(crewId).map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-5" aria-hidden strokeWidth={active ? 2.25 : 1.75} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
