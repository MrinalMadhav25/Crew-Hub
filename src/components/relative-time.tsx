"use client";

import { useSyncExternalStore } from "react";
import { formatFullDateTime, formatRelative } from "@/lib/dates";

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

/** "3h ago", with the full IST timestamp on hover (title) and in the <time> element. */
export function RelativeTime({ date, className }: { date: Date | string; className?: string }) {
  const now = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const d = typeof date === "string" ? new Date(date) : date;
  return (
    <time dateTime={d.toISOString()} title={formatFullDateTime(d)} className={className} suppressHydrationWarning>
      {formatRelative(d, now)}
    </time>
  );
}
