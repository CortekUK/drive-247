/**
 * The Turo fee calculator's math (/turo-fee-calculator, SEO list item 25). Pure functions only, so
 * the page, the client calculator and the tests all share one copy.
 *
 * Turo's US earnings plans, for trips booked on or after Jan 7, 2026 (checked on Turo's own help
 * pages, 8 Dec 2026; see TURO_SOURCES):
 *
 *   More peace of mind   host keeps 70%   damage responsibility $250
 *   Balanced             host keeps 80%   damage responsibility $1,500
 *   More earnings        host keeps 90%   damage responsibility $2,750
 *
 * The older five plans (60/75/80/85/90, before Jan 7, 2026) are no longer offered. A shared link
 * from somewhere else that carries one of their numbers snaps to the nearest current plan.
 *
 * Money is worked in whole cents and only rounded to dollars for display.
 *
 * Worked by hand, 5 cars x 18 days x $65 on Balanced (80%):
 *   trip revenue 5,850 · Turo's cut 1,170 · host keeps 4,680 a month
 *   a year: 70,200 · 14,040 · 56,160
 */

export interface TuroPlan {
  /** The host share in whole percent, also the value in the address (?plan=80). */
  id: 70 | 80 | 90;
  name: string;
  /** Share of the trip price the host keeps, 0..1. */
  hostShare: number;
  /** Damage responsibility per claim, in dollars. */
  damageResponsibility: number;
}

export const TURO_PLANS: readonly TuroPlan[] = [
  { id: 70, name: "More peace of mind", hostShare: 0.7, damageResponsibility: 250 },
  { id: 80, name: "Balanced", hostShare: 0.8, damageResponsibility: 1500 },
  { id: 90, name: "More earnings", hostShare: 0.9, damageResponsibility: 2750 },
];

/** Turo's own pages the plan figures come from. Check them again before the page is indexed. */
export const TURO_SOURCES = {
  plansInBrief: "https://help.turo.com/en_us/earnings-plans-in-brief-us-hosts-ryy_U4gE9",
  plansInDetail: "https://help.turo.com/en_us/earnings-plans-in-detail-us-hosts-ByMOIVxEc",
  hostShare: "https://help.turo.com/en_us/earnings-and-host-share-r1zDrNlNc",
  olderPlans: "https://support-resources.turo.com/protection/us-host-protection-plans-available-before-1726.pdf",
} as const;

export interface CalcInputs {
  cars: number;
  /** Average daily price in dollars (cents allowed). */
  price: number;
  /** Booked days per month, per car. */
  days: number;
  plan: TuroPlan["id"];
}

/** What the page opens with. Illustrative. */
export const DEFAULT_INPUTS: CalcInputs = { cars: 5, price: 65, days: 18, plan: 80 };

export const LIMITS = {
  cars: { min: 1, max: 500 },
  price: { min: 1, max: 5000 },
  days: { min: 0, max: 31 },
} as const;

/** Card processing on your own site: about 3% (Stripe's standard US card rate is 2.9% + 30¢). */
export const CARD_RATE = 0.03;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** A number from user text, or null when it is not one. Accepts "65", "65.50", "$1,200". */
export function readNumber(text: string | null | undefined): number | null {
  if (text == null) return null;
  const clean = String(text).replace(/[$,\s]/g, "");
  if (clean === "" || !/^\d*\.?\d+$|^\d+\.$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

export function cleanCars(value: number | null): number {
  if (value == null) return DEFAULT_INPUTS.cars;
  return clamp(Math.round(value), LIMITS.cars.min, LIMITS.cars.max);
}

export function cleanPrice(value: number | null): number {
  if (value == null) return DEFAULT_INPUTS.price;
  return clamp(Math.round(value * 100) / 100, LIMITS.price.min, LIMITS.price.max);
}

export function cleanDays(value: number | null): number {
  if (value == null) return DEFAULT_INPUTS.days;
  return clamp(Math.round(value), LIMITS.days.min, LIMITS.days.max);
}

/** The current plan closest to `share` (a whole percent); ties go to the lower host share. */
export function nearestPlan(share: number | null): TuroPlan {
  const fallback = TURO_PLANS.find((p) => p.id === DEFAULT_INPUTS.plan) ?? TURO_PLANS[0];
  if (share == null || !Number.isFinite(share)) return fallback;
  return TURO_PLANS.reduce((best, plan) =>
    Math.abs(plan.id - share) < Math.abs(best.id - share) ? plan : best,
  );
}

export function planById(id: number): TuroPlan {
  return nearestPlan(id);
}

type QueryLike = string | URLSearchParams | Record<string, string | string[] | undefined>;

function getParam(query: QueryLike, key: string): string | null {
  if (typeof query === "string") return new URLSearchParams(query).get(key);
  if (query instanceof URLSearchParams) return query.get(key);
  const value = query[key];
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}

/** The calculator's inputs from an address (?cars=5&price=65&days=18&plan=80); defaults fill gaps. */
export function parseInputs(query: QueryLike): CalcInputs {
  return {
    cars: cleanCars(readNumber(getParam(query, "cars"))),
    price: cleanPrice(readNumber(getParam(query, "price"))),
    days: cleanDays(readNumber(getParam(query, "days"))),
    plan: nearestPlan(readNumber(getParam(query, "plan"))).id,
  };
}

/** The inputs as a query string, in a fixed order: "cars=5&price=65&days=18&plan=80". */
export function toQuery(inputs: CalcInputs): string {
  const params = new URLSearchParams();
  params.set("cars", String(inputs.cars));
  params.set("price", String(inputs.price));
  params.set("days", String(inputs.days));
  params.set("plan", String(inputs.plan));
  return params.toString();
}

export interface Split {
  /** Trip revenue before Turo's share, in cents. */
  revenue: number;
  /** Turo's share, in cents. */
  turoCut: number;
  /** What the host keeps, in cents. */
  hostKeeps: number;
}

/** One month and one year of trips on Turo, in cents. */
export function turoSplit(inputs: CalcInputs): { month: Split; year: Split; plan: TuroPlan } {
  const plan = planById(inputs.plan);
  const revenue = Math.round(inputs.cars * inputs.days * inputs.price * 100);
  const turoCut = Math.round(revenue * (1 - plan.hostShare));
  const month = { revenue, turoCut, hostKeeps: revenue - turoCut };
  const year = { revenue: revenue * 12, turoCut: turoCut * 12, hostKeeps: month.hostKeeps * 12 };
  return { month, year, plan };
}

/** A Drive247 plan as the calculator needs it (a slice of SignupPlan). */
export interface SubscriptionOption {
  amountCents: number;
  maxVehicles: number;
}

/**
 * The monthly subscription for a fleet of `cars`: the cheapest plan that takes that many cars.
 * When none does, the largest plan, flagged `fits: false` (bigger fleets are priced by hand).
 * Null when there are no plans to read.
 */
export function subscriptionFor(
  cars: number,
  plans: readonly SubscriptionOption[],
): { amountCents: number; fits: boolean } | null {
  if (plans.length === 0) return null;
  const fits = plans.filter((p) => p.maxVehicles >= cars);
  if (fits.length > 0) {
    const cheapest = fits.reduce((a, b) => (b.amountCents < a.amountCents ? b : a));
    return { amountCents: cheapest.amountCents, fits: true };
  }
  const largest = plans.reduce((a, b) => (b.maxVehicles > a.maxVehicles ? b : a));
  return { amountCents: largest.amountCents, fits: false };
}

export interface OwnSiteYear {
  /** Trip revenue for the year, in cents (the same as on Turo). */
  revenue: number;
  /** Card processing for the year, in cents. */
  card: number;
  /** Twelve months of the subscription, in cents. */
  subscription: number;
  /** What the host keeps on their own site, in cents. */
  keeps: number;
  /** keeps minus what the host keeps on Turo, in cents. Negative when Turo leaves more. */
  difference: number;
}

/**
 * A year on your own booking site at 0% commission: 100% of trip revenue, less card processing and
 * twelve months of the subscription, set against what Turo's plan leaves the host. Illustrative.
 */
export function ownSiteYear(inputs: CalcInputs, monthlySubscriptionCents: number): OwnSiteYear {
  const { month, year } = turoSplit(inputs);
  const card = Math.round(month.revenue * CARD_RATE) * 12;
  const subscription = Math.max(0, Math.round(monthlySubscriptionCents)) * 12;
  const keeps = year.revenue - card - subscription;
  return { revenue: year.revenue, card, subscription, keeps, difference: keeps - year.hostKeeps };
}

/** Cents as whole dollars: "$5,850"; negative as "−$1,200" (a real minus sign). */
export function dollars(cents: number): string {
  const whole = Math.round(Math.abs(cents) / 100);
  const text = `$${whole.toLocaleString("en-US")}`;
  return cents < 0 && whole !== 0 ? `−${text}` : text;
}

/** A share as a whole percent: 0.2 -> "20%". */
export function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}
