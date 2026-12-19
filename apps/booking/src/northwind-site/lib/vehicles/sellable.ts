/**
 * Whether a car has anything to sell online.
 *
 * It needs a price for at least one length it is offered for. A daily price covers
 * every length; a car priced only by the week or the month is sold for those
 * lengths (Flow Auto rents by the week only, 19 Dec 2026). A car with no price, or
 * with every length switched off, used to reach checkout at $0, so it stays hidden.
 *
 * Kept apart from availability-rules.ts on purpose: that file has a generated,
 * parity-checked twin used by Trax.
 */
export function isSellableOnline(vehicle: {
  dailyRent: number | string | null | undefined;
  weeklyRent: number | string | null | undefined;
  monthlyRent: number | string | null | undefined;
  availableDaily: boolean;
  availableWeekly: boolean;
  availableMonthly: boolean;
  certificatesExpired?: boolean;
}): boolean {
  const priced = (rent: number | string | null | undefined) => Number.isFinite(Number(rent)) && Number(rent) > 0;
  const anyLength = vehicle.availableDaily || vehicle.availableWeekly || vehicle.availableMonthly;
  return (
    vehicle.certificatesExpired !== true &&
    ((priced(vehicle.dailyRent) && anyLength) ||
      (priced(vehicle.weeklyRent) && vehicle.availableWeekly) ||
      (priced(vehicle.monthlyRent) && vehicle.availableMonthly))
  );
}

/** Today as yyyy-mm-dd in the customer's own calendar. */
function todayKey(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/**
 * True when the inspection or the registration date is set and already past.
 * The portal shows the same car "Off the road"; the booking site must agree.
 */
export function certificatesExpired(row: { mot_due_date?: string | null; tax_due_date?: string | null }, now = new Date()): boolean {
  const today = todayKey(now);
  const past = (d: string | null | undefined) => !!d && String(d).slice(0, 10) < today;
  return past(row.mot_due_date) || past(row.tax_due_date);
}
