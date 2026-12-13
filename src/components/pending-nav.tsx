"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useTransition, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

type PendingNav = {
  isPending: boolean;
  navigate: (href: string, options?: { scroll?: boolean }) => void;
};

const PendingNavContext = createContext<PendingNav | null>(null);

/**
 * Runs in-page navigations (filters, tabs, search, dates, pagination) inside a
 * transition, so the current results stay on screen while the next ones load and
 * `isPending` can drive a subtle indicator instead of a full skeleton.
 */
export function PendingNavProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const navigate = useCallback(
    (href: string, { scroll = true }: { scroll?: boolean } = {}) => {
      startTransition(() => router.push(href, { scroll }));
    },
    [router],
  );
  const value = useMemo(() => ({ isPending, navigate }), [isPending, navigate]);
  return <PendingNavContext.Provider value={value}>{children}</PendingNavContext.Provider>;
}

export function usePendingNav() {
  return useContext(PendingNavContext);
}

/** A next/link that routes through the nearest <PendingNavProvider>, if any. */
export function PendingLink({ onNavigate, ...props }: ComponentProps<typeof Link>) {
  const nav = usePendingNav();
  return (
    <Link
      {...props}
      onNavigate={(e) => {
        onNavigate?.(e);
        if (!nav || typeof props.href !== "string") return;
        e.preventDefault();
        nav.navigate(props.href, { scroll: props.scroll !== false });
      }}
    />
  );
}

/**
 * Wraps the results. While a navigation is pending they dim slightly (after a
 * short delay, so fast responses don't flicker), and a thin bar runs along the
 * top of the viewport.
 */
export function PendingRegion({ children, className }: { children: React.ReactNode; className?: string }) {
  const isPending = usePendingNav()?.isPending ?? false;
  return (
    <>
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 overflow-hidden transition-opacity duration-200",
          isPending ? "opacity-100 delay-150" : "opacity-0",
        )}
      >
        <span className="sr-only">{isPending ? "Updating results…" : ""}</span>
        {isPending && <div className="bg-primary animate-pending-bar motion-reduce:animate-none h-full w-1/3 rounded-full" />}
      </div>
      <div
        aria-busy={isPending || undefined}
        className={cn(
          "transition-opacity duration-200",
          isPending && "opacity-60 delay-150 motion-reduce:opacity-80",
          className,
        )}
      >
        {children}
      </div>
    </>
  );
}
