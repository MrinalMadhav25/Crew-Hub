/**
 * Standups are keyed by the calendar day in India Standard Time, regardless of
 * where the server (UTC on Vercel) or the user's browser happens to be.
 * Dates are passed around as "YYYY-MM-DD" strings, matching Postgres DATE.
 */
export const APP_TIME_ZONE = "Asia/Kolkata";

const ymdFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date in IST as YYYY-MM-DD. */
export function istToday(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return ymdFormatter.format(now);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateString(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Pure calendar arithmetic on a YYYY-MM-DD string. */
export function addDays(value: string, days: number): string {
  const d = new Date(`${value}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Fri, 11 Dec 2026" for a YYYY-MM-DD string. */
export function formatDay(value: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00Z`));
}

/** "11 Dec, 4:05 pm" in IST for a timestamp. */
export function formatDateTime(value: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TIME_ZONE,
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
}

/** "Fri, 12 Dec" for a YYYY-MM-DD string. */
export function formatDayShort(value: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${value}T00:00:00Z`));
}

/** "Fri, 12 Dec 2026, 4:05 pm IST": used for hover titles. */
export function formatFullDateTime(value: Date): string {
  return `${new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(value)} IST`;
}

/** Compact relative time: "just now", "5m ago", "3h ago", "2d ago", then "12 Dec". */
export function formatRelative(value: Date, now: number): string {
  const diff = Math.max(0, now - value.getTime());
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Intl.DateTimeFormat("en-IN", { timeZone: APP_TIME_ZONE, day: "numeric", month: "short" }).format(value);
}

/** Compact duration such as "26h" or "3d". */
export function formatAge(value: Date, now: number): string {
  const hours = Math.floor(Math.max(0, now - value.getTime()) / 3_600_000);
  return hours < 48 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}

/** Saturday or Sunday for a YYYY-MM-DD calendar day. */
export function isWeekend(value: string): boolean {
  const day = new Date(`${value}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}
