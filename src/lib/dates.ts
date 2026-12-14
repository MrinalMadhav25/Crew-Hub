/**
 * Standups are keyed by the calendar day in the crew's timezone, regardless of
 * where the server (UTC on Vercel) or the user's browser happens to be.
 * Dates are passed around as "YYYY-MM-DD" strings, matching Postgres DATE.
 */
export const DEFAULT_TIME_ZONE = "Asia/Kolkata";

const ymdFormatters = new Map<string, Intl.DateTimeFormat>();

/** Today's date in `timeZone` as YYYY-MM-DD. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  let f = ymdFormatters.get(timeZone);
  if (!f) {
    // en-CA formats as YYYY-MM-DD.
    f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    ymdFormatters.set(timeZone, f);
  }
  return f.format(now);
}

/** Short zone name for labels, e.g. "IST", "GMT+1", "PST". */
export function timeZoneLabel(timeZone: string, at: Date = new Date()): string {
  const part = new Intl.DateTimeFormat("en-IN", { timeZone, timeZoneName: "short" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName");
  return part?.value ?? timeZone;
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

/** "Fri, 12 Dec" for a YYYY-MM-DD string. */
export function formatDayShort(value: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${value}T00:00:00Z`));
}

/** "Fri, 12 Dec 2026, 4:05 pm IST" in `timeZone`: used for timestamp tooltips. */
export function formatFullDateTime(value: Date, timeZone: string): string {
  return `${new Intl.DateTimeFormat("en-IN", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(value)} ${timeZoneLabel(timeZone, value)}`;
}

/** Compact relative time: "just now", "5m ago", "3h ago", "2d ago", then "12 Dec" (in `timeZone`). */
export function formatRelative(value: Date, now: number, timeZone: string): string {
  const diff = Math.max(0, now - value.getTime());
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Intl.DateTimeFormat("en-IN", { timeZone, day: "numeric", month: "short" }).format(value);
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
