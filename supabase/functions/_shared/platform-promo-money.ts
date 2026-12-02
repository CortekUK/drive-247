/**
 * feat-002 · The money and the deciding rules for Drive247's own subscription
 * discounts (promo codes, referrals, campaigns). ONE place.
 *
 * Pure: no imports, no Deno, no Stripe, no clock unless passed in. The edge
 * functions import it directly; the landing page (apps/web) imports this same
 * file through `@d247-promo/*`, so the price on the landing page, the price on
 * the card step and the coupon the server puts on the subscription come from
 * the same lines. It is never copied.
 *
 * Money is in CENTS (integers) everywhere in this file.
 */

export type MoneyDiscountType = "percent" | "fixed";

export interface MoneyDiscount {
  type: MoneyDiscountType;
  /** Percent (0–100] for "percent"; DOLLARS for "fixed" (as stored on a code). */
  value: number;
}

/**
 * The cents a single discount takes off `amountCents`.
 *
 * Percent: rounded to the nearest cent, half away from zero, which is how
 * Stripe rounds a percent_off discount on an invoice line (12.5% of $229.00 =
 * 2862.5 cents -> 2863 off -> $200.37). Fixed: never more than the amount, so a
 * bill can reach $0 but never go below it, and nothing carries over.
 */
export function discountOffCents(amountCents: number, d: MoneyDiscount): number {
  if (amountCents <= 0) return 0;
  if (d.type === "fixed") return Math.min(amountCents, Math.round(d.value * 100));
  const raw = (amountCents * d.value) / 100;
  return Math.min(amountCents, Math.round(raw + Number.EPSILON * Math.sign(raw)));
}

/**
 * A bill after several discounts, applied one after the other, each on what is
 * left (Stripe's order on a subscription). 30% then 30% on $229 = $112.21, not
 * 60% off. Never below zero.
 */
export function afterDiscountsCents(amountCents: number, discounts: MoneyDiscount[]): number {
  let left = amountCents;
  for (const d of discounts) left -= discountOffCents(left, d);
  return Math.max(0, left);
}

/** "$160.30", "$229", "$0". */
export function formatUsdCents(cents: number): string {
  const dollars = cents / 100;
  return `$${Number.isInteger(dollars) ? dollars : dollars.toFixed(2)}`;
}

// ───────────────────────────────────────────── discount length and trials ──

/** `ms` moved by whole calendar months, clamped to the month's last day (Jan 31 + 1 = Feb 28/29), in UTC. */
export function addMonthsUtc(ms: number, months: number): number {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(d.getUTCDate(), lastDay),
    d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());
}

/**
 * How many months a "repeating" coupon must last, counted FROM SIGNUP, so that
 * it covers exactly `paidBills` paid bills after a `trialDays` free trial.
 *
 * Stripe counts a repeating coupon's months from the moment it is put on the
 * subscription (signup), but the bills start when the trial ends. Bill k falls
 * at trialEnd + (k-1) months. The coupon lasting D months ends at
 * signup + D months, and must end AFTER bill `paidBills` and NO LATER than
 * bill `paidBills + 1`.
 *
 * The old rule (one extra month per whole 30 days of trial) is wrong for a 30
 * day trial starting 1 Dec: it gives 4 months, ending 1 Apr, which covers bills
 * on 31 Dec, 31 Jan, 28 Feb and 31 Mar, four bills. This counts calendar
 * months instead: D = paidBills - 1 + the smallest whole number of months
 * that reaches past the trial end.
 */
export function couponMonthsForPaidBills(signupMs: number, trialDays: number, paidBills: number): number {
  if (paidBills <= 0) return 0;
  if (trialDays <= 0) return paidBills;
  const trialEnd = signupMs + trialDays * 86_400_000;
  // The last discounted bill is bill `paidBills`, at trialEnd + (paidBills-1) months.
  const lastBill = addMonthsUtc(trialEnd, paidBills - 1);
  const nextBill = addMonthsUtc(trialEnd, paidBills);
  let d = paidBills;
  while (addMonthsUtc(signupMs, d) <= lastBill) d++;
  // Safety: never reach the bill after (cannot happen for trials under a year).
  if (addMonthsUtc(signupMs, d) > nextBill) d--;
  return d;
}

/** How many bills a D-month coupon from signup actually covers (for checking). */
export function paidBillsCovered(signupMs: number, trialDays: number, couponMonths: number, look = 24): number {
  const trialEnd = signupMs + Math.max(0, trialDays) * 86_400_000;
  const couponEnd = addMonthsUtc(signupMs, couponMonths);
  let n = 0;
  for (let k = 0; k < look; k++) {
    const bill = addMonthsUtc(trialEnd, k);
    if (bill < couponEnd) n++;
    else break;
  }
  return n;
}

// ─────────────────────────────────────────────────────── referral counting ──

/**
 * Does a referred company count toward its referrer's level right now?
 * (Decided by Ghulam, 27 Nov 2026: only once it has paid its first bill.)
 *
 *  - It must be live and past its trial: `active` or `past_due`.
 *  - It must have paid a bill: an invoice paid after the trial. A $0 bill at
 *    signup during the trial is not one; a renewal bill ("subscription_cycle")
 *    is one even when a 100% code makes it $0.
 */
export function referralCounts(
  subscriptionStatus: string | null | undefined,
  paidInvoices: Array<{ status: string; amount_paid: number; billing_reason: string | null }>,
): boolean {
  if (subscriptionStatus !== "active" && subscriptionStatus !== "past_due") return false;
  return paidInvoices.some(i =>
    i.status === "paid" && (i.amount_paid > 0 || i.billing_reason === "subscription_cycle"));
}

/** What the referrer's page says about one referred company. */
export type ReferralStanding = "counted" | "in_trial" | "not_counted";
export function referralStanding(
  subscriptionStatus: string | null | undefined,
  paidInvoices: Array<{ status: string; amount_paid: number; billing_reason: string | null }>,
): ReferralStanding {
  if (referralCounts(subscriptionStatus, paidInvoices)) return "counted";
  if (subscriptionStatus === "trialing") return "in_trial";
  return "not_counted";
}

// ───────────────────────────────────────────────── a new company, or back ──

/** Statuses that mean a subscription is still on (not a past one). */
const LIVE_SUBSCRIPTION = new Set(["active", "trialing", "past_due", "unpaid", "paused"]);
/** A declined card leaves these behind; they were never a subscription. */
const NOT_A_SUBSCRIPTION = new Set(["incomplete", "incomplete_expired"]);
/** How long a company must be away before it is new again (Ghulam, 29 Nov 2026). */
export const NEW_AGAIN_AFTER_MONTHS = 3;

export type NewCompany = "new" | "new_again" | "live" | "back_too_soon";

/**
 * Is this company new, for codes that are for new companies only (a referral,
 * or a code marked new-only)? Decided by Ghulam, 29 Nov 2026: "if somebody
 * comes after 3 months then they will be considered new, hence the referral
 * code will be applied."
 *
 *  - new           : never held a real subscription.
 *  - new_again     : none now, and the last one ended 3 calendar months ago or
 *                    more. Treated exactly as new; an old referral is closed.
 *  - live          : a subscription is still on. Not new.
 *  - back_too_soon : none now, but the last one ended under 3 months ago. Not
 *                    new: no new-company discount, and it keeps counting for
 *                    the company that first referred it.
 *
 * The 3 months run from the day the last subscription ended (`ended_at`, else
 * `canceled_at`, else the end of its last paid period).
 */
export function newCompanyStatus(
  subscriptions: Array<{ status: string; ended_at?: string | null; canceled_at?: string | null; current_period_end?: string | null }>,
  nowMs: number,
): NewCompany {
  const real = subscriptions.filter(s => !NOT_A_SUBSCRIPTION.has(s.status));
  if (real.length === 0) return "new";
  if (real.some(s => LIVE_SUBSCRIPTION.has(s.status))) return "live";
  const ends = real
    .map(s => Date.parse(s.ended_at ?? s.canceled_at ?? s.current_period_end ?? ""))
    .filter(ms => Number.isFinite(ms));
  // An ended subscription with no date at all: not provably 3 months ago.
  if (ends.length === 0) return "back_too_soon";
  const lastEnd = Math.max(...ends);
  return nowMs >= addMonthsUtc(lastEnd, NEW_AGAIN_AFTER_MONTHS) ? "new_again" : "back_too_soon";
}

/** True for a company that may use a new-companies-only code. */
export function countsAsNewCompany(status: NewCompany): boolean {
  return status === "new" || status === "new_again";
}

// ──────────────────────────────────────────────────────── which code wins ──

export type CodeSource = "campaign" | "referral_link" | "promo_link" | "typed" | "leave_offer";

export interface CodeChoiceInput {
  /** The running campaign's code, if a campaign is running right now. */
  campaignCode: string | null;
  /** A referral code carried by a link (cookie), if any. */
  referralCode: string | null;
  /** A promo code carried by an ad link (`?promo=`), if any. */
  linkCode: string | null;
  /** What the person typed on the card step, if anything. */
  typedCode: string | null;
}

export type CodeChoice =
  | {
      ok: true;
      /** The code whose discount the new company gets (null: full price). */
      code: string | null;
      source: CodeSource | null;
      /** A referral to record for the referrer even though its discount is not used (row 2). */
      creditReferralCode: string | null;
    }
  | { ok: false; reason: "campaign_applied" | "referral_locked"; code: string | null; source: CodeSource | null; creditReferralCode: string | null };

/**
 * The decided rule (Ghulam, 27 Nov 2026). One discount per new account.
 *
 * | Campaign running, nothing else              | campaign code                                   |
 * | Campaign running, came by a referral link   | campaign discount; referrer still credited       |
 * | Campaign running, types another code        | refused: the campaign offer is already applied   |
 * | No campaign, referral link, then typed code | refused: the referral code is locked (29 Nov)     |
 * | Campaign ends on the card step              | the server re-decides; shown == charged           |
 *
 * Codes are compared uppercased and trimmed. A typed code equal to the one
 * already in play is not "another" code.
 */
export function chooseSignupCode(input: CodeChoiceInput): CodeChoice {
  const norm = (c: string | null | undefined) => (c ?? "").trim().toUpperCase() || null;
  const campaign = norm(input.campaignCode);
  const referral = norm(input.referralCode);
  const link = norm(input.linkCode);
  const typed = norm(input.typedCode);

  if (campaign) {
    const credit = referral && referral !== campaign ? referral : null;
    if (typed && typed !== campaign && typed !== referral) {
      return { ok: false, reason: "campaign_applied", code: campaign, source: "campaign", creditReferralCode: credit };
    }
    return { ok: true, code: campaign, source: "campaign", creditReferralCode: credit };
  }

  // Ghulam, 29 Nov 2026: "when somebody comes in through a referral link the
  // referral code is already there and it is read only." No other code can
  // replace it, so the referrer always keeps the credit. (Before: a typed code
  // replaced the referral once the person confirmed.)
  if (typed && referral && typed !== referral) {
    return { ok: false, reason: "referral_locked", code: referral, source: "referral_link", creditReferralCode: null };
  }
  if (typed) return { ok: true, code: typed, source: typed === referral ? "referral_link" : "typed", creditReferralCode: null };
  if (referral) return { ok: true, code: referral, source: "referral_link", creditReferralCode: null };
  if (link) return { ok: true, code: link, source: "promo_link", creditReferralCode: null };
  return { ok: true, code: null, source: null, creditReferralCode: null };
}

// ─────────────────────────────────────────── feat-019 · keep the better code ──

/** What a code takes off, as stored on `platform_promo_codes`. */
export interface CodeTerms {
  discountType: MoneyDiscountType;
  discountValue: number;
  duration: "once" | "repeating" | "forever";
  durationMonths: number | null;
}

/** A "forever" code is counted over a year of bills when two codes are compared. */
export const FOREVER_COMPARE_BILLS = 12;

/**
 * The money a code takes off this plan over the bills it covers: 20% for 3
 * months on Growth is 3 × $45.80 = $137.40. Used only to compare two codes.
 */
export function codeValueCents(amountCents: number, t: CodeTerms): number {
  const bills = t.duration === "once" ? 1 : t.duration === "forever" ? FOREVER_COMPARE_BILLS : Math.max(1, t.durationMonths ?? 1);
  return discountOffCents(amountCents, { type: t.discountType, value: t.discountValue }) * bills;
}

/**
 * New Year brief (1 Dec 2026): someone who signed up during an earlier campaign
 * and has not added a card yet keeps that campaign's code until their trial
 * ends (the five Black Friday signups keep BF30), unless the code they would
 * get now is worth more. Never both. A tie keeps what they already have, so
 * their unfinished subscription is not replaced for nothing.
 */
export interface KeptCode {
  /** The campaign code on the unfinished signup's subscription. */
  terms: CodeTerms;
  /** That subscription's trial end (ms). */
  trialEndsMs: number | null;
  /** Still waiting for a card (not paid, not cancelled). */
  awaitingCard: boolean;
  /** The code row is a campaign code and not switched off. */
  usable: boolean;
}

export function keepEarlierCode(
  amountCents: number,
  kept: KeptCode | null,
  chosen: CodeTerms | null,
  nowMs: number,
): boolean {
  if (!kept || !kept.usable || !kept.awaitingCard) return false;
  if (kept.trialEndsMs == null || kept.trialEndsMs <= nowMs) return false;
  if (!chosen) return true;
  return codeValueCents(amountCents, kept.terms) >= codeValueCents(amountCents, chosen);
}

// ───────────────────────────────────────────────────────────── campaigns ──

export interface CampaignWindow {
  id: string;
  starts_at: string;
  ends_at: string;
  status: "draft" | "scheduled" | "stopped";
}

/** Is a campaign running at `nowMs`? A stopped or draft one never is. Start inclusive, end exclusive. */
export function campaignRunningAt(c: CampaignWindow, nowMs: number): boolean {
  if (c.status !== "scheduled") return false;
  return nowMs >= Date.parse(c.starts_at) && nowMs < Date.parse(c.ends_at);
}

/** What the campaign list shows: Draft, Scheduled, Running, Ended (or stopped early). */
export function campaignState(c: CampaignWindow, nowMs: number): "draft" | "scheduled" | "running" | "ended" {
  if (c.status === "draft") return "draft";
  if (c.status === "stopped") return "ended";
  if (nowMs < Date.parse(c.starts_at)) return "scheduled";
  if (nowMs < Date.parse(c.ends_at)) return "running";
  return "ended";
}

/** The other scheduled campaign this one would overlap, or null. Drafts never block. */
export function overlappingCampaign<T extends CampaignWindow>(candidate: CampaignWindow, others: T[]): T | null {
  if (candidate.status === "draft") return null;
  const s = Date.parse(candidate.starts_at);
  const e = Date.parse(candidate.ends_at);
  for (const o of others) {
    if (o.id === candidate.id || o.status !== "scheduled") continue;
    if (s < Date.parse(o.ends_at) && Date.parse(o.starts_at) < e) return o;
  }
  return null;
}

// ──────────────────────────────────────────── a plan change mid-discount ──

/**
 * feat-002 (suspicion 3): the discounted bills still to come when a company
 * changes plan, and how many months a NEW coupon (put on at `nowMs`) must run
 * to cover exactly those bills.
 *
 * `nextBillMs` is the next renewal; `discountEndMs` is when the old coupon
 * stops. Bills fall at nextBill + k months; those before the end are owed.
 */
export function carryOverMonths(nowMs: number, nextBillMs: number, discountEndMs: number): { bills: number; months: number } {
  let bills = 0;
  while (bills < 120 && addMonthsUtc(nextBillMs, bills) < discountEndMs) bills++;
  if (bills === 0) return { bills: 0, months: 0 };
  const lastBill = addMonthsUtc(nextBillMs, bills - 1);
  let months = 1;
  while (addMonthsUtc(nowMs, months) <= lastBill) months++;
  return { bills, months };
}
