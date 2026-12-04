/**
 * Drive247 dates end at midnight US Eastern (Ghulam, 4 Dec 2026), the same as
 * campaigns ("Ends 31 Dec" = until 23:59:59 on 31 Dec in New York). Daylight
 * saving is handled: 23:59:59 EST is 04:59:59 UTC the next day, EDT 03:59:59.
 */

export const DRIVE247_TIME_ZONE = 'America/New_York';

/** Minutes New York is behind UTC at this instant (300 in winter, 240 in summer). */
function easternOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: DRIVE247_TIME_ZONE,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find(p => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((at.getTime() - asUtc) / 60000);
}

/** "2026-12-31" → the instant 23:59:59 on 31 Dec in New York, as an ISO string. */
export function easternEndOfDayIso(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const naive = Date.UTC(y, m - 1, d, 23, 59, 59);
  // The offset that applies at that New York evening (checked at the moment itself).
  const offset = easternOffsetMinutes(new Date(naive + 5 * 3600000));
  return new Date(naive + offset * 60000).toISOString();
}

/** An instant → its calendar day in New York, "YYYY-MM-DD" (for a date input). */
export function easternYmd(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: DRIVE247_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

/** An instant → "Dec 31, 2026" as the day reads in New York. */
export function easternDateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { timeZone: DRIVE247_TIME_ZONE, month: 'short', day: 'numeric', year: 'numeric' });
}
