/**
 * feat-009 · Customer health in three groups (Bryan's document, item 1).
 *
 * Pure rules: no React, no Supabase, so Vitest can run every row (evals/09-*.test.ts).
 *
 *   Fully operational   paying (subscription active, not trialing) and every setup item done
 *   Incomplete          paying or past the trial, but one or more setup items missing
 *   Trial stage         on the free trial (kept out of the health numbers)
 *
 * Health is a checklist, not a colour. Six items:
 *   site published · at least one car · Stripe connected · Bonzah submitted
 *   · a booking in the last 30 days · a login in the last 14 days
 * The first four are SETUP (they decide Incomplete); the last two are ACTIVITY.
 *
 * At risk (likely to cancel): within 7 days of the next payment with no booking in the last
 * 30 days, or no login for 14 days, or the last payment failed, or a cancellation is scheduled.
 */

export type Group = 'operational' | 'incomplete' | 'trial';

export const CHECK_KEYS = ['site', 'car', 'stripe', 'bonzah', 'booking', 'login'] as const;
export type CheckKey = (typeof CHECK_KEYS)[number];
export const SETUP_KEYS: readonly CheckKey[] = ['site', 'car', 'stripe', 'bonzah'];

export const CHECK_LABEL: Record<CheckKey, string> = {
  site: 'Site published',
  car: 'At least one car',
  stripe: 'Stripe connected',
  bonzah: 'Bonzah submitted',
  booking: 'Booking in the last 30 days',
  login: 'Login in the last 14 days',
};

/** What is missing, said the way Bryan would say it on a call. */
export const MISSING_LABEL: Record<CheckKey, string> = {
  site: 'Website not published',
  car: 'No cars added',
  stripe: 'Stripe not connected',
  bonzah: 'Bonzah form not sent',
  booking: 'No booking in 30 days',
  login: 'No login in 14 days',
};

export interface GroupInput {
  /** paymentState from score.ts: paid | trialing | cancelling | failed | none */
  payment: 'paid' | 'trialing' | 'cancelling' | 'failed' | 'none';
  sitePublished: boolean;
  carCount: number;
  stripeConnected: boolean;
  bonzahFormSent: boolean;
  /** Rental created_at values (ISO) in the window loaded, any order. */
  rentalDates: readonly string[];
  lastLoginAt: string | null;
  /** The next charge date (current_period_end of the live subscription), ISO, or null. */
  nextPaymentAt: string | null;
  now: Date;
}

export interface GroupResult {
  group: Group;
  checks: Record<CheckKey, boolean>;
  passed: number;            // 0..6
  missingSetup: CheckKey[];  // the setup items not done, in checklist order
  missing: CheckKey[];       // every item not done
  daysSinceLastRental: number | null;
  daysSinceLastLogin: number | null;
  /** Longest gap in days between consecutive rentals (and from the last rental to now), or null with no rentals. */
  longestGapDays: number | null;
  /** Average gap in days between consecutive rentals, or null with fewer than two. */
  averageGapDays: number | null;
  rentals30: number;
  rentals60: number;
  rentals90: number;
  atRisk: boolean;
  riskReasons: string[];
}

const DAY_MS = 86_400_000;

function daysSince(iso: string | null, now: Date): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / DAY_MS));
}

function daysUntil(iso: string | null, now: Date): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.ceil((t - now.getTime()) / DAY_MS);
}

export function groupTenant(i: GroupInput): GroupResult {
  const now = i.now.getTime();
  const times = i.rentalDates
    .map((d) => new Date(d).getTime())
    .filter((t) => !Number.isNaN(t) && t <= now)
    .sort((a, b) => a - b);
  const within = (days: number) => times.filter((t) => t >= now - days * DAY_MS).length;
  const rentals30 = within(30);
  const daysSinceLastLogin = daysSince(i.lastLoginAt, i.now);

  const checks: Record<CheckKey, boolean> = {
    site: i.sitePublished,
    car: i.carCount > 0,
    stripe: i.stripeConnected,
    bonzah: i.bonzahFormSent,
    booking: rentals30 > 0,
    login: daysSinceLastLogin !== null && daysSinceLastLogin <= 14,
  };
  const missing = CHECK_KEYS.filter((k) => !checks[k]);
  const missingSetup = SETUP_KEYS.filter((k) => !checks[k]);

  const group: Group = i.payment === 'trialing' ? 'trial' : missingSetup.length === 0 ? 'operational' : 'incomplete';

  const last = times.length ? times[times.length - 1] : null;
  const gaps: number[] = [];
  for (let k = 1; k < times.length; k++) gaps.push(Math.floor((times[k] - times[k - 1]) / DAY_MS));
  const sinceLast = last === null ? null : Math.floor((now - last) / DAY_MS);
  const longestGapDays = last === null ? null : Math.max(sinceLast ?? 0, ...gaps, 0);
  const averageGapDays = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null;

  const riskReasons: string[] = [];
  if (group !== 'trial') {
    const toPay = daysUntil(i.nextPaymentAt, i.now);
    if (toPay !== null && toPay >= 0 && toPay <= 7 && rentals30 === 0) riskReasons.push(`Pays in ${toPay} day${toPay === 1 ? '' : 's'} with no booking in 30 days`);
    if (!checks.login) riskReasons.push(daysSinceLastLogin === null ? 'No login on record' : `No login for ${daysSinceLastLogin} days`);
    if (i.payment === 'failed') riskReasons.push('Last payment failed');
    if (i.payment === 'cancelling') riskReasons.push('Cancellation scheduled');
  }

  return {
    group,
    checks,
    passed: CHECK_KEYS.length - missing.length,
    missingSetup,
    missing,
    daysSinceLastRental: sinceLast,
    daysSinceLastLogin,
    longestGapDays,
    averageGapDays,
    rentals30,
    rentals60: within(60),
    rentals90: within(90),
    atRisk: riskReasons.length > 0,
    riskReasons,
  };
}

/** 30/60/90-day numbers across a set of companies (the cards above the tabs). */
export function periodMetrics(rows: readonly GroupResult[]) {
  const sum = (f: (r: GroupResult) => number) => rows.reduce((a, r) => a + f(r), 0);
  const active = (days: number) => rows.filter((r) => (days === 30 ? r.rentals30 : days === 60 ? r.rentals60 : r.rentals90) > 0).length;
  return {
    bookings: { d30: sum((r) => r.rentals30), d60: sum((r) => r.rentals60), d90: sum((r) => r.rentals90) },
    companiesWithBookings: { d30: active(30), d60: active(60), d90: active(90) },
  };
}

/** Trial stage: days left on the trial, never negative. */
export function trialDaysLeft(trialEnd: string | null, now: Date): number | null {
  const d = daysUntil(trialEnd, now);
  return d === null ? null : Math.max(0, d);
}
