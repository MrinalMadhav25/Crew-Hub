/**
 * Join codes: 8 characters, shown as XXXX-XXXX, stored without the dash.
 * Generated codes use an alphabet with no look-alikes (no 0/O, 1/I/L). Lookups
 * accept any 8 letters or digits after uppercasing and dropping dashes/spaces,
 * so fixed codes such as the demo's DEMO-2026 still work.
 */
export const JOIN_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const JOIN_CODE_LENGTH = 8;

/** "abcd-efgh " -> "ABCDEFGH"; null if it can't be a code. */
export function normalizeJoinCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.toUpperCase().replace(/[\s-]/g, "");
  return /^[A-Z0-9]{8}$/.test(code) ? code : null;
}

/** "ABCDEFGH" -> "ABCD-EFGH". */
export function formatJoinCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
