/** Timezones offered when creating or editing a crew. Grouped roughly west to east. */
export const TIME_ZONES: { value: string; label: string }[] = [
  { value: "America/Los_Angeles", label: "Los Angeles (Pacific)" },
  { value: "America/Denver", label: "Denver (Mountain)" },
  { value: "America/Chicago", label: "Chicago (Central)" },
  { value: "America/New_York", label: "New York (Eastern)" },
  { value: "America/Sao_Paulo", label: "São Paulo" },
  { value: "UTC", label: "UTC" },
  { value: "Europe/London", label: "London" },
  { value: "Europe/Berlin", label: "Berlin / Paris / Amsterdam" },
  { value: "Africa/Lagos", label: "Lagos" },
  { value: "Africa/Nairobi", label: "Nairobi" },
  { value: "Asia/Dubai", label: "Dubai" },
  { value: "Asia/Karachi", label: "Karachi" },
  { value: "Asia/Kolkata", label: "India (IST)" },
  { value: "Asia/Dhaka", label: "Dhaka" },
  { value: "Asia/Jakarta", label: "Jakarta" },
  { value: "Asia/Singapore", label: "Singapore" },
  { value: "Asia/Shanghai", label: "Shanghai" },
  { value: "Asia/Tokyo", label: "Tokyo" },
  { value: "Australia/Sydney", label: "Sydney" },
  { value: "Pacific/Auckland", label: "Auckland" },
];

const VALUES = new Set(TIME_ZONES.map((t) => t.value));

export function isOfferedTimeZone(value: unknown): value is string {
  return typeof value === "string" && VALUES.has(value);
}

/** Label for a stored zone, falling back to the raw IANA name. */
export function timeZoneName(value: string): string {
  return TIME_ZONES.find((t) => t.value === value)?.label ?? value;
}
