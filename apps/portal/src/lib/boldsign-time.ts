/**
 * feat-024 05.1 · BoldSign sends times as Unix seconds (a number, or digits in a
 * string). Postgres refused the raw value ("date/time field value out of range").
 * Anything unreadable becomes `now`.
 */
export function boldsignTimeToIso(raw: string | number | null | undefined, now: Date = new Date()): string {
  const asNumber = typeof raw === 'number' ? raw : /^\d+$/.test(String(raw ?? '')) ? Number(raw) : NaN;
  const when = Number.isFinite(asNumber) ? new Date(asNumber * 1000) : new Date(String(raw ?? ''));
  return Number.isNaN(when.getTime()) ? now.toISOString() : when.toISOString();
}
