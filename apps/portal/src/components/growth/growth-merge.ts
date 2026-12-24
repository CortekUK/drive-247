// Growth > Leads — merge fields for follow-up messages (feat-035 Part 3).
// One place: the scheduler (growth-messages-run), the test send, and the portal
// composer preview all fill {{tokens}} the same way. Keep in step with the shared edge copy at
// portal copy at apps/portal/src/components/growth/growth-merge.ts.

export interface GrowthMergeField { token: string; label: string; }

export const GROWTH_MERGE_FIELDS: GrowthMergeField[] = [
  { token: 'first_name', label: 'First name' },
  { token: 'name', label: 'Full name' },
  { token: 'company', label: 'Company' },
  { token: 'booking_link', label: 'Booking link' },
];

export function firstNameOf(full: string | null | undefined): string {
  return (full ?? '').trim().split(/\s+/)[0] ?? '';
}

export interface GrowthMergeValues {
  name?: string | null;
  company?: string | null;
  bookingLink?: string | null;
}

export function growthMergeValues(v: GrowthMergeValues): Record<string, string> {
  return {
    first_name: firstNameOf(v.name) || 'there',
    name: (v.name ?? '').trim() || 'there',
    company: (v.company ?? '').trim() || 'us',
    booking_link: v.bookingLink ?? '',
  };
}

/** Replace {{token}} (any surrounding spaces) with the value; unknown tokens are left blank. */
export function growthFill(template: string, values: Record<string, string>): string {
  return (template ?? '').replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_m, t: string) => values[t.toLowerCase()] ?? '');
}

/** A text's cost: GSM-7 counts 160 / 153 per segment; anything non-GSM uses 70 / 67. */
export function smsSegments(text: string): { chars: number; segments: number } {
  const chars = (text ?? '').length;
  const gsm = /^[\x00-\x7F€£¥èéùìòçØøÅåÆæßÉ\n\r ]*$/.test(text ?? '');
  if (chars === 0) return { chars: 0, segments: 0 };
  const single = gsm ? 160 : 70;
  const multi = gsm ? 153 : 67;
  return { chars, segments: chars <= single ? 1 : Math.ceil(chars / multi) };
}
