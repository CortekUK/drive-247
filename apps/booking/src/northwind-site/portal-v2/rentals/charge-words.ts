/**
 * What a renter reads for a charge or a cancellation (feat-044). The ledger's
 * own words are written for the office: "FINE-431ac54e-…", "26 excess miles
 * (daily tier…) × 0.35/mile", "Extension #1: 2026-11-24 to 2026-11-27".
 * Plain file, no imports: Vitest loads it as it is.
 */

const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const day = (iso: string) => DAY.format(new Date(`${iso}T00:00:00Z`));

export function chargeWords(category: string | null, reference: string | null, distance: string | null): string {
  const kind = (category ?? '').trim() || 'Charge';
  const words = (reference ?? '').trim();
  const part = kind === 'Extension Tax' ? ' · tax' : kind === 'Extension Service Fee' ? ' · service fee' : '';

  if (kind === 'Excess Mileage') {
    const over = words.match(/([\d,]+(?:\.\d+)?)\s+(?:excess\s+)?(?:miles?|km|kilomet(?:er|re)s?)\b/i)?.[1];
    return over ? `Extra mileage · ${over} ${distance ?? 'mi'} over` : 'Extra mileage';
  }
  // Codes that tie the charge to a record of ours: the kind of charge says it.
  if (words === '' || /^(FINE|COVER|ADJ|EXTRAS)[-:]/i.test(words)) return kind;
  const dates = words.match(/^Extension #\d+:\s*(\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2})$/);
  if (dates) return `Extra days · ${day(dates[1])} to ${day(dates[2])}${part}`;
  if (/^Auto-extend #\d+/i.test(words)) return `Extra days${part}`;
  return words + part;
}

/** The company's own reason, or null when what is saved is one of our codes ("rejected_by_admin"). */
export function cancelWords(reason: string | null | undefined): string | null {
  const words = (reason ?? '').trim();
  return words === '' || /^[a-z]+(_[a-z]+)+$/.test(words) ? null : words;
}
