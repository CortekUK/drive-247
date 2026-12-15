/**
 * DUPLICATED FILE, KEEP IN SYNC: apps/booking/src/lib/holiday-promo.ts and
 * apps/portal/src/lib/holiday-promo.ts must stay identical, or the customer and
 * the staff are quoted different discounts for the same code.
 *
 * A percentage promo code may carry a second, lower percentage for the days that
 * fall on the operator's holidays (promocodes.holiday_value):
 *   null = the same discount every day, 0 = no discount on holidays.
 */

export interface HolidayPromo {
  type: 'percentage' | 'fixed_amount';
  value: number;
  holidayValue?: number | null;
}

interface PricedDay {
  type: string;
  holidayName?: string;
  effectiveRate: number;
}

/** A day the operator set their own price for keeps type 'manual', so the name counts too. */
export const isHolidayDay = (day: Pick<PricedDay, 'type' | 'holidayName'>): boolean =>
  day.type === 'holiday' || !!day.holidayName;

/** The promocodes row's holiday percentage, or null when the code has none. */
export function readHolidayValue(
  row: { type?: string | null; holiday_value?: number | string | null } | null | undefined
): number | null {
  if (!row || row.type === 'value' || row.holiday_value == null || row.holiday_value === '') return null;
  const value = Number(row.holiday_value);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

/**
 * Money off `amount` for a percentage code. `days` are the trip's priced days; the
 * holiday share of their total decides how much of `amount` gets the holiday
 * percentage, so it still holds when `amount` is not exactly the days' sum.
 */
export function percentagePromoDiscount(amount: number, promo: HolidayPromo, days: PricedDay[]): number {
  const value = Number(promo.value) || 0;
  if (promo.holidayValue == null) return (amount * value) / 100;

  const total = days.reduce((sum, day) => sum + day.effectiveRate, 0);
  const holiday = days.reduce((sum, day) => sum + (isHolidayDay(day) ? day.effectiveRate : 0), 0);
  const holidayShare = total > 0 ? holiday / total : 0;
  const percent = value - (value - promo.holidayValue) * holidayShare;
  return Math.round(amount * percent) / 100;
}

/** "20% off", "20% off, 10% off on holidays" or "20% off, not on holidays". */
export function percentageOffLabel(promo: Pick<HolidayPromo, 'value' | 'holidayValue'>): string {
  if (promo.holidayValue == null || promo.holidayValue === Number(promo.value)) return `${promo.value}% off`;
  return promo.holidayValue === 0
    ? `${promo.value}% off, not on holidays`
    : `${promo.value}% off, ${promo.holidayValue}% off on holidays`;
}
