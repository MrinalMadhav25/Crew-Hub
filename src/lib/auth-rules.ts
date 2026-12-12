/** Pure helpers for sign-in rules driven by env vars. */

export function allowedEmailDomain(): string {
  const domain = process.env.ALLOWED_EMAIL_DOMAIN?.trim().toLowerCase().replace(/^@/, "");
  if (!domain) {
    throw new Error("ALLOWED_EMAIL_DOMAIN is not set; refusing all sign-ins.");
  }
  return domain;
}

export function isAllowedEmail(email: string): boolean {
  // Must end in "@domain" exactly: "x@evil-example.com" or "x@example.com.evil" don't pass.
  return email.toLowerCase().endsWith(`@${allowedEmailDomain()}`);
}

export function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}
