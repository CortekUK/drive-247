// Subscription pausing — the rules and the Stripe calls, shared by
// `subscription-pause` (the tenant's request) and `subscription-pause-run`
// (the runner that starts and ends pauses on time).
//
// The rules are twins of apps/portal/src/lib/subscription-pause.ts, which the
// portal's Pause dialog uses to explain a date before it is sent. Keep them in
// step: this copy is the one that decides.
//
// HOW A PAUSE BILLS. Stripe `pause_collection` with behavior "void": the
// subscription stays active, invoices still come due on the usual day and are
// voided instead of charged, and Stripe lifts the pause by itself at
// `resumes_at`. The billing anchor never moves — a tenant billed on the 20th
// is billed on the 20th again after the pause (Rule 4).

import { readTenantOnV2ById } from "./lean-tenants.ts";
import {
  getSubscriptionStripeMode,
  getTenantSubscriptionAccount,
  getSubscriptionStripeClientForAccount,
} from "./subscription-stripe.ts";

export const PAUSE_MIN_MONTHS = 1;
export const PAUSE_MAX_MONTHS = 2;
/** Drive247 staff may book a longer pause at the owner's request (Ghulam, 4 Dec 2026). */
export const PAUSE_MAX_MONTHS_STAFF = 6;
/** No pause may start in the last N days before a bill. */
export const PAUSE_BLOCKED_LAST_DAYS = 10;

const DAY_MS = 86_400_000;

export const MSG_MONTHS = "Can only pause for minimum 1 month and max 2 months.";
export const MSG_MAX =
  "You can pause for at most 2 months. Your account switches back on automatically when the 2 months are up.";
export const msgLastDays = (days: number) =>
  `You can not pause right now, as your subscription fee has ${days} day${days === 1 ? "" : "s"} left.`;

/* ------------------------------------------------------------------------ */
/* Calendar days, in UTC                                                     */
/* ------------------------------------------------------------------------ */

const YMD = /^\d{4}-\d{2}-\d{2}$/;

export function parseYmd(ymd: string): Date | null {
  if (!YMD.test(ymd)) return null;
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null;
}

export function toYmd(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Same day N months later; the 31st becomes the month's last day when needed. */
export function addMonths(date: Date, months: number): Date {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + months;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(date.getUTCDate(), last), date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds()));
}

/** The first bill on or after `from`, stepping from a known bill date by the interval. */
export function nextBillOnOrAfter(knownBill: Date, interval: string, from: Date): Date {
  // Always counted from the known bill, never bill-to-bill, so a bill on the
  // 31st comes back to the 31st after a short month.
  const step = interval === "year" ? 12 : 1;
  let n = 0;
  while (addMonths(knownBill, n - step).getTime() >= from.getTime()) n -= step;
  while (addMonths(knownBill, n).getTime() < from.getTime()) n += step;
  return addMonths(knownBill, n);
}

/* ------------------------------------------------------------------------ */
/* The rules                                                                 */
/* ------------------------------------------------------------------------ */

export type PauseCheck =
  | { ok: true; months: number; startsAt: Date; endsAt: Date; startDate: string; endDate: string }
  | { ok: false; code: string; message: string };

/**
 * Rules 2, 3 and 5 for a requested pause:
 *   - it starts today or later (a day of slack either side of UTC midnight, so
 *     "today" means the tenant's today too);
 *   - it is exactly 1 or 2 calendar months long: 30 Oct → 30 Nov or 30 Dec
 *     (Rule 5), and never longer (Rule 2);
 *   - it does not start in the last 10 days before a bill (Rule 3).
 *
 * `knownBill` is any bill date of the subscription — the current period end.
 */
export function checkPause(args: {
  startDate: string;
  endDate: string;
  now: Date;
  knownBill: Date;
  interval: string;
  /** Longest pause in months: 2 for tenants (default), up to 6 for Drive247 staff. */
  maxMonths?: number;
}): PauseCheck {
  const maxMonths = Math.min(Math.max(args.maxMonths ?? PAUSE_MAX_MONTHS, 1), PAUSE_MAX_MONTHS_STAFF);
  const start = parseYmd(args.startDate);
  const end = parseYmd(args.endDate);
  if (!start || !end) return { ok: false, code: "bad_dates", message: "Pick a start and an end date." };
  if (end.getTime() <= start.getTime()) {
    return { ok: false, code: "bad_dates", message: "The end date must be after the start date." };
  }

  const todayUtc = new Date(Date.UTC(args.now.getUTCFullYear(), args.now.getUTCMonth(), args.now.getUTCDate()));
  if (start.getTime() < todayUtc.getTime() - DAY_MS) {
    return { ok: false, code: "in_past", message: "A pause can't start in the past." };
  }

  if (end.getTime() > addMonths(start, maxMonths).getTime()) {
    return {
      ok: false,
      code: "too_long",
      message: maxMonths === PAUSE_MAX_MONTHS ? MSG_MAX : `A pause can be at most ${maxMonths} months.`,
    };
  }
  let months: number | null = null;
  for (let m = 1; m <= maxMonths; m++) {
    if (toYmd(addMonths(start, m)) === args.endDate) months = m;
  }
  if (!months) {
    return {
      ok: false,
      code: "not_whole_months",
      message: maxMonths === PAUSE_MAX_MONTHS ? MSG_MONTHS : `A pause is a whole number of months, from 1 to ${maxMonths}.`,
    };
  }

  // A pause that starts today starts now; a later one at the start of its day.
  const startsAt = start.getTime() <= args.now.getTime() ? new Date(args.now) : start;
  const endsAt = end;

  const bill = nextBillOnOrAfter(args.knownBill, args.interval, startsAt);
  const daysLeft = Math.max(0, Math.ceil((bill.getTime() - startsAt.getTime()) / DAY_MS));
  if (daysLeft <= PAUSE_BLOCKED_LAST_DAYS) {
    return { ok: false, code: "last_days", message: msgLastDays(daysLeft) };
  }

  return { ok: true, months, startsAt, endsAt, startDate: args.startDate, endDate: args.endDate };
}

/* ------------------------------------------------------------------------ */
/* Stripe                                                                    */
/* ------------------------------------------------------------------------ */

// deno-lint-ignore no-explicit-any
type Db = any;

interface SubLite {
  stripe_subscription_id: string | null;
  stripe_account: string | null;
}

// deno-lint-ignore no-explicit-any
async function stripeFor(db: Db, tenantId: string, sub: SubLite): Promise<any> {
  const mode = await getSubscriptionStripeMode(db, tenantId);
  const account = sub.stripe_account === "uae"
    ? "uae"
    : sub.stripe_account === "uk"
      ? "uk"
      : await getTenantSubscriptionAccount(db, tenantId);
  return getSubscriptionStripeClientForAccount(account, mode);
}

/**
 * Billing was switched back on in Stripe by hand (Resume payment collection),
 * so the pause booked here is over: close it, or the company stays "Paused"
 * in Super Admin and Pausing Accounts while Stripe bills it (Haris, 23 Dec
 * 2026). Only a pause whose Stripe pause was applied is closed; a scheduled
 * one, or one still being applied, has no Stripe pause to lose. The caller
 * passes Stripe's CURRENT pause_collection (a fresh retrieve, never an event
 * snapshot, which can arrive late and out of order). Nothing is charged for
 * the days used: whoever resumed in Stripe chose when billing restarts.
 */
export async function closePausesResumedInStripe(
  db: Db,
  stripeSubscriptionId: string,
  currentPauseCollection: unknown,
): Promise<number> {
  if (currentPauseCollection || !stripeSubscriptionId) return 0;
  const now = new Date().toISOString();
  const { data, error } = await db
    .from("tenant_subscription_pauses")
    .update({
      status: "ended",
      ended_at: now,
      updated_at: now,
      stripe_status: "resumed",
      stripe_error: "Billing was switched back on in Stripe by hand",
    })
    .eq("stripe_subscription_id", stripeSubscriptionId)
    .eq("status", "active")
    .eq("stripe_status", "applied")
    .select("id");
  if (error) throw error;
  return (data ?? []).length;
}

/** Pause collection until `endsAt`. Stripe resumes by itself at that moment. */
export async function stripePause(db: Db, tenantId: string, sub: SubLite, endsAt: Date): Promise<void> {
  if (!sub.stripe_subscription_id) throw new Error("No Stripe subscription");
  const stripe = await stripeFor(db, tenantId, sub);
  await stripe.subscriptions.update(sub.stripe_subscription_id, {
    pause_collection: { behavior: "void", resumes_at: Math.floor(endsAt.getTime() / 1000) },
  });
}

/** Collection back on (an empty value clears pause_collection). */
export async function stripeResume(db: Db, tenantId: string, sub: SubLite): Promise<void> {
  if (!sub.stripe_subscription_id) throw new Error("No Stripe subscription");
  const stripe = await stripeFor(db, tenantId, sub);
  await stripe.subscriptions.update(sub.stripe_subscription_id, { pause_collection: "" });
}

/* ------------------------------------------------------------------------ */
/* Days used after a pause (Ghulam, 3 Dec 2026)                              */
/* ------------------------------------------------------------------------ */
//
// "A pause must not void what was used." A bill that falls inside a pause is
// voided, but its period runs past the day the pause ends: the days from the
// resume to the next bill are used and were never paid. When the pause ends,
// those days are charged as one invoice: the voided bill's own total (plan,
// add-ons and discounts, as Stripe worked it out) × days used ÷ days in that
// period. Whole days; a part day counts as a day used. Rounded to the cent,
// half up.

/** Cents for the days used after the pause. Pure: the math lives here only. */
export function daysUsedAfterPauseCents(args: {
  billTotalCents: number;
  periodStart: Date;
  periodEnd: Date;
  resumeAt: Date;
}): { cents: number; daysUsed: number; periodDays: number } {
  const periodDays = Math.round((args.periodEnd.getTime() - args.periodStart.getTime()) / DAY_MS);
  const from = Math.max(args.resumeAt.getTime(), args.periodStart.getTime());
  const daysUsed = Math.max(0, Math.min(periodDays, Math.ceil((args.periodEnd.getTime() - from) / DAY_MS)));
  if (periodDays <= 0 || daysUsed <= 0 || !(args.billTotalCents > 0)) return { cents: 0, daysUsed, periodDays };
  const cents = Math.round((args.billTotalCents * daysUsed) / periodDays);
  return { cents, daysUsed, periodDays };
}

const fmtDay = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * Charge the days used after a pause, once. Finds the bill Stripe voided
 * during the pause and bills its used part on the saved card. Safe to call
 * twice: a second call finds the invoice it already made (metadata) and stops.
 * Returns what it did, for the pause row's notes; never throws on "nothing to do".
 */
export async function chargeDaysUsedAfterPause(
  db: Db,
  tenantId: string,
  sub: SubLite,
  pause: { id: string; starts_at: string },
  resumeAt: Date,
): Promise<string> {
  if (!sub.stripe_subscription_id) return "no subscription";
  // v2 companies only (Ghulam, 4 Dec 2026): a v1 company's pause ends as it
  // always did, with nothing charged for the days after it.
  if (!(await readTenantOnV2ById(db, tenantId))) return "v1 company: not charged";
  const stripe = await stripeFor(db, tenantId, sub);
  const subscription = await stripe.subscriptions.retrieve(sub.stripe_subscription_id);
  const customer = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;

  const startedAt = Math.floor(new Date(pause.starts_at).getTime() / 1000) - 60;
  // By customer: the catch-up invoice is not attached to the subscription
  // (Stripe will not take `subscription` together with leaving other pending
  // items out), and the webhook finds the company by its customer anyway.
  const invoices = await stripe.invoices.list({ customer, created: { gte: startedAt }, limit: 50 });
  if (invoices.data.some((i: any) => i.metadata?.d247_pause_catchup === pause.id)) return "already charged";

  const subOf = (i: any) => i.parent?.subscription_details?.subscription ?? i.subscription ?? null;
  // The bill voided by the pause whose period reaches past the resume.
  const voided = invoices.data.find((i: any) => {
    if (i.status !== "void" || i.metadata?.d247_pause_catchup) return false;
    if (subOf(i) !== sub.stripe_subscription_id) return false;
    const line = i.lines?.data?.find((l: any) => l.period?.end);
    return line && line.period.end * 1000 > resumeAt.getTime();
  });
  if (!voided) return "no voided bill";
  const line = voided.lines.data.find((l: any) => l.period?.end);
  const periodStart = new Date(line.period.start * 1000);
  const periodEnd = new Date(line.period.end * 1000);
  const { cents, daysUsed, periodDays } = daysUsedAfterPauseCents({
    billTotalCents: voided.total,
    periodStart,
    periodEnd,
    resumeAt,
  });
  if (cents <= 0) return "nothing used";

  const pm = typeof subscription.default_payment_method === "string"
    ? subscription.default_payment_method
    : subscription.default_payment_method?.id;
  const invoice = await stripe.invoices.create(
    {
      customer,
      collection_method: "charge_automatically",
      auto_advance: true,
      pending_invoice_items_behavior: "exclude",
      ...(pm ? { default_payment_method: pm } : {}),
      description: `Days used after your pause: ${fmtDay(resumeAt)} to ${fmtDay(periodEnd)}`,
      metadata: { d247_pause_catchup: pause.id, tenant_id: tenantId, voided_invoice: voided.id },
    },
    { idempotencyKey: `pause-catchup-invoice-${pause.id}` },
  );
  await stripe.invoiceItems.create(
    {
      customer,
      invoice: invoice.id,
      amount: cents,
      currency: voided.currency,
      description: `${daysUsed} of ${periodDays} days used after your pause (${fmtDay(resumeAt)} to ${fmtDay(periodEnd)})`,
      metadata: { d247_pause_catchup: pause.id },
    },
    { idempotencyKey: `pause-catchup-item-${pause.id}` },
  );
  const final = await stripe.invoices.finalizeInvoice(invoice.id);
  try {
    if (final.status === "open") await stripe.invoices.pay(final.id);
  } catch (e) {
    // A declined card leaves the invoice open; dunning picks it up like any bill.
    return `charged ${cents} cents (${daysUsed}/${periodDays} days), payment failed: ${errText(e)}`;
  }
  return `charged ${cents} cents (${daysUsed}/${periodDays} days) on ${final.id}`;
}

export function errText(e: unknown): string {
  return ((e as { message?: string })?.message ?? String(e)).slice(0, 300);
}
