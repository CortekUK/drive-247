import type { SignupPlan } from "@/lib/plans";

/**
 * The fee maths on /turo-alternative (Ghulam, 8 Dec 2026: "do the proper math about the
 * profitability"): one illustrative month for a small fleet, with every cost on both sides, so the
 * difference shown is what the host really keeps, not the fee alone.
 *
 *   Bookings          cars × days × daily rate, the same on both sides
 *   Marketplace fee   up to 30% (the brief's figure; always "up to")
 *   Card processing   about 3% on your own site (Stripe's standard US card rate is 2.9% + 30¢ per
 *                     payment); on a marketplace the renter pays the marketplace, so $0 to the host
 *   Drive247 plan     the cheapest live plan that covers the fleet, at its standard price
 *
 * Worked by hand, 5 cars × 20 days × $100, plan $129:
 *   bookings 10,000 · marketplace fee 3,000 · marketplace keeps 7,000
 *   card 300 · plan 129 · own site keeps 9,571
 *   more a month 2,571 · more a year 30,852
 */

export const EXAMPLE = { cars: 5, days: 20, rate: 100, feeRate: 0.3, cardRate: 0.03 } as const;

export interface FleetMath {
  cars: number;
  days: number;
  rate: number;
  bookings: number;
  marketplaceFee: number;
  marketplaceKeeps: number;
  card: number;
  plan: number;
  planBand: string;
  ownKeeps: number;
  moreAMonth: number;
  moreAYear: number;
}

/** The cheapest plan that takes `cars` cars; the cheapest plan of all if none does. */
export function planFor(cars: number, plans: readonly SignupPlan[]): SignupPlan | null {
  const fits = plans.filter((plan) => plan.maxVehicles >= cars);
  const pool = fits.length > 0 ? fits : plans;
  return pool.reduce<SignupPlan | null>((best, plan) => (!best || plan.amountCents < best.amountCents ? plan : best), null);
}

/** One month, in whole dollars. */
export function fleetMath(plans: readonly SignupPlan[]): FleetMath {
  const { cars, days, rate, feeRate, cardRate } = EXAMPLE;
  const plan = planFor(cars, plans);
  const bookings = cars * days * rate;
  const marketplaceFee = Math.round(bookings * feeRate);
  const card = Math.round(bookings * cardRate);
  const planPrice = plan ? Math.round(plan.amountCents / 100) : 0;
  const marketplaceKeeps = bookings - marketplaceFee;
  const ownKeeps = bookings - card - planPrice;
  const moreAMonth = ownKeeps - marketplaceKeeps;
  return {
    cars,
    days,
    rate,
    bookings,
    marketplaceFee,
    marketplaceKeeps,
    card,
    plan: planPrice,
    planBand: plan?.fleetBand ?? "",
    ownKeeps,
    moreAMonth,
    moreAYear: moreAMonth * 12,
  };
}

/** "$10,000"; a negative amount as "−$3,000" (a real minus sign). */
export function usd(amount: number): string {
  const text = `$${Math.abs(amount).toLocaleString("en-US")}`;
  return amount < 0 ? `−${text}` : text;
}

/** `part` as a share of `whole`, for a CSS width: "70%", "95.71%". */
export function pct(part: number, whole: number): string {
  if (!whole) return "0%";
  return `${Math.round((part / whole) * 10000) / 100}%`;
}
