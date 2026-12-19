/**
 * feat-034 · What the Handover stage and the Add vehicle window say about money.
 *
 * Both used to state something that was not true: that excess mileage "has not
 * been charged" when saving the return reading had already added it, and that a
 * deposit hold is placed when the amount for the rental is zero.
 */

export interface DepositSettings {
  security_deposit_enabled?: boolean | null;
  deposit_charge_enabled?: boolean | null;
  deposit_mode?: string | null;
  global_deposit_amount?: number | string | null;
}

/** True when one company-wide amount applies, so a car's own figure is not used. */
export function depositIsCompanyWide(settings: DepositSettings | null | undefined): boolean {
  if (!settings) return false;
  return settings.deposit_charge_enabled === true || settings.deposit_mode !== "per_vehicle";
}

/**
 * The hold `place-deposit-hold` will try to place when the car goes out, in
 * cents; 0 when it will place none. Same order as that function: an auto-extend
 * rental, a charged deposit or deposits switched off mean no hold; then the
 * rental's own figure (an explicit 0 counts), then the company amount.
 */
export function expectedHoldCents(
  settings: DepositSettings | null | undefined,
  rental: { deposit_amount_override?: number | string | null; auto_extend_enabled?: boolean | null },
): number {
  if (!settings) return 0;
  if (rental.auto_extend_enabled) return 0;
  if (settings.deposit_charge_enabled === true || !settings.security_deposit_enabled) return 0;
  const own = rental.deposit_amount_override;
  const amount = Number(own !== null && own !== undefined ? own : settings.global_deposit_amount);
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : 0;
}

/**
 * Where an excess mileage amount stands. `undefined` charges means still
 * loading; an empty list means saving the reading did not add one.
 */
export function excessMileageState(
  charges: { remaining_amount: number | string | null }[] | undefined,
): "loading" | "not_added" | "owed" | "paid" {
  if (!charges) return "loading";
  if (charges.length === 0) return "not_added";
  return charges.some((c) => Math.round(Number(c.remaining_amount || 0) * 100) > 0) ? "owed" : "paid";
}
