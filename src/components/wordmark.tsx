import { cn } from "@/lib/utils";

/** `compact` hides the name below the sm breakpoint (the header also holds the crew switcher). */
export function Wordmark({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <span
        aria-hidden
        className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-md text-[0.6875rem] font-bold"
      >
        CH
      </span>
      <span className={compact ? "hidden sm:inline" : undefined}>Crew Hub</span>
    </span>
  );
}
