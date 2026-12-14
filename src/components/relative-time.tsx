"use client";

import { useSyncExternalStore } from "react";
import { formatFullDateTime, formatRelative } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Hint } from "@/components/hint";
import { useCrewTimeZone } from "@/components/crew-context";

// One shared ticker for every <RelativeTime> on the page, updated each minute.
const MINUTE = 60_000;
let listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
let nowMinute = Math.floor(Date.now() / MINUTE) * MINUTE;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    timer = setInterval(() => {
      nowMinute = Math.floor(Date.now() / MINUTE) * MINUTE;
      listeners.forEach((l) => l());
    }, MINUTE / 2);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = undefined;
      listeners = new Set();
    }
  };
}
const getSnapshot = () => nowMinute;

/**
 * "3h ago", with the full timestamp (in the crew's timezone) in a tooltip on hover, keyboard focus
 * or tap. Don't place it inside a link (see <Hint>).
 */
export function RelativeTime({ date, className }: { date: Date | string; className?: string }) {
  const now = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const timeZone = useCrewTimeZone();
  const d = typeof date === "string" ? new Date(date) : date;
  return (
    <Hint content={formatFullDateTime(d, timeZone)}>
      <time
        dateTime={d.toISOString()}
        tabIndex={0}
        className={cn(
          "focus-ring cursor-default rounded-sm decoration-dotted underline-offset-2 hover:underline",
          className,
        )}
        suppressHydrationWarning
      >
        {formatRelative(d, now, timeZone)}
      </time>
    </Hint>
  );
}
