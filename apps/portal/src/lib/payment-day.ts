/**
 * Today on the company's own clock, as a calendar day (local noon, so formatting
 * it back never slips a day). Record Payment used to convert the time twice and
 * showed yesterday, or tomorrow, depending on where the staff member was.
 */
export function todayAt(timezone?: string | null, now: Date = new Date()): Date {
  const zone = timezone || "America/New_York";
  const text = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const [y, m, d] = text.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}
