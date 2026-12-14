import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function initials(name: string | null | undefined, email?: string): string {
  const source = name?.trim() || email?.split("@")[0] || "?";
  const parts = source.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase() || "?";
}

/** Escape %, _ and \ so user input is matched literally inside ILIKE. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Build a query string from params, dropping empty values. */
export function buildQuery(params: Record<string, string | number | string[] | null | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    if (Array.isArray(value)) value.forEach((v) => sp.append(key, v));
    else sp.set(key, String(value));
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

/** Read a single search param value (first one if repeated). */
export function param(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Read a repeated search param as a list. */
export function paramList(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

/** Parse a 1-based ?page= value. */
export function pageParam(value: string | string[] | undefined): number {
  const n = Number.parseInt(param(value) ?? "1", 10);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 10_000) : 1;
}

/** "/c/<id>/feed" style links inside a crew. */
export function crewPath(crewId: string, path = "today"): string {
  return `/c/${crewId}/${path.replace(/^\//, "")}`;
}

/**
 * A post-sign-in destination that can only point inside this app: it must be a
 * relative path ("/join/ABCD2345"), never "//evil.com" or "https://…".
 */
export function safeRedirectPath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  return value;
}

/** Cookie holding the last opened crew id (a hint for "/", re-checked against membership). */
export const LAST_CREW_COOKIE = "crewhub-last-crew";

/** Request header set by proxy.ts with the crew page's path, for the sign-in redirect. */
export const PATH_HEADER = "x-crewhub-path";
