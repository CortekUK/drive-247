/**
 * feat-021 · "Skip for now" on the card step: the pure rules.
 *
 * No imports, so Vitest runs this file as it is (docs/application/
 * feat-021-card-skip/evals) and the edge functions import the same copy.
 *
 * - When each "Add card" reminder email is due (day 1, 7, 12, 13).
 * - The words of each email (Neema's build spec, 2 Dec 2026).
 * - The offer line: JAN20, NEWYEAR20 or BF30, never two, nothing otherwise.
 */

export type ReminderDay = 1 | 7 | 12 | 13;
export const REMINDER_DAYS: readonly ReminderDay[] = [1, 7, 12, 13];

const DAY_MS = 86_400_000;

/** How late an email may still go out: a missed run catches up within a day, never later. */
export const REMINDER_GRACE_MS = DAY_MS;

/**
 * When each email is due, from the trial's start and end.
 *
 * For the usual 14-day trial that is days 1, 7, 12 and 13 after signup. Days
 * 12 and 13 are counted back from the END ("ends in 2 days", "closes
 * tomorrow"), and day 7 is the halfway point, so a longer trial (a grant) still
 * gets true words.
 */
export function reminderSchedule(trialStartMs: number, trialEndMs: number): { day: ReminderDay; dueMs: number }[] {
  const lengthMs = Math.max(0, trialEndMs - trialStartMs);
  const halfDays = Math.floor(lengthMs / DAY_MS / 2);
  return [
    { day: 1, dueMs: trialStartMs + DAY_MS },
    { day: 7, dueMs: trialStartMs + halfDays * DAY_MS },
    { day: 12, dueMs: trialEndMs - 2 * DAY_MS },
    { day: 13, dueMs: trialEndMs - DAY_MS },
  ];
}

/**
 * The email to send now, if any: due, not more than a day late, not already
 * sent, and the trial not over. One per run; a later one wins over an earlier
 * one that is also due (someone whose day 1 was missed gets day 7, not both).
 */
export function dueReminder(args: {
  nowMs: number;
  trialStartMs: number;
  trialEndMs: number;
  sent: ReadonlySet<number>;
}): ReminderDay | null {
  const { nowMs, trialStartMs, trialEndMs, sent } = args;
  if (!Number.isFinite(trialStartMs) || !Number.isFinite(trialEndMs) || nowMs >= trialEndMs) return null;
  let pick: ReminderDay | null = null;
  for (const { day, dueMs } of reminderSchedule(trialStartMs, trialEndMs)) {
    if (sent.has(day)) continue;
    if (nowMs >= dueMs && nowMs < dueMs + REMINDER_GRACE_MS && dueMs > trialStartMs) pick = day;
  }
  return pick;
}

/** Whole days left, rounded up ("7 days left" on day 7 of 14). */
export function daysLeft(nowMs: number, trialEndMs: number): number {
  return Math.max(0, Math.ceil((trialEndMs - nowMs) / DAY_MS));
}

/**
 * The offer line every email carries when a discount is on the subscription.
 * The code is the one Stripe holds (the subscription's `d247_promo_code`).
 */
export function offerLine(promoCode: string | null | undefined): string | null {
  const code = (promoCode ?? "").trim().toUpperCase();
  // feat-048: the January offer is earned by adding a card in the trial, so its line says that.
  if (code === "JAN20") return "Add a card during your trial to get our January offer: 20% off your first 3 months.";
  if (code === "NEWYEAR20") return "You're on our New Year offer: 20% off your first 3 months.";
  if (code === "BF30") return "You're on our Black Friday offer: 30% off your first 3 months.";
  return null;
}

/** "December 17", the trial end as the emails say it (US Eastern, where the customers are). */
export function emailDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" });
}

export interface ReminderWords {
  subject: string;
  /** Paragraphs, plain text; the sender escapes them. */
  paragraphs: string[];
  /** Numbered list (day 1 only). */
  steps?: string[];
}

/** The words of one email (Neema's spec, item 3). */
export function reminderWords(day: ReminderDay, v: {
  firstName: string;
  trialEndMs: number;
  nowMs: number;
  cars: number;
  promoCode?: string | null;
}): ReminderWords {
  const name = v.firstName.trim() || "there";
  const date = emailDate(v.trialEndMs);
  const offer = offerLine(v.promoCode);
  const withOffer = (p: string[]) => (offer ? [...p, offer] : p);

  switch (day) {
    case 1:
      return {
        subject: "Welcome to Drive247: 3 things to set up first",
        paragraphs: withOffer([
          `Hi ${name}, your Drive247 account is ready. To get your booking site live:`,
          `Your free trial runs until ${date}. Add a card any time before then to keep your account. No charge until ${date}.`,
        ]),
        steps: [
          "Add your cars.",
          "Connect your Stripe account so renters pay you directly.",
          "Preview your booking site.",
        ],
      };
    case 7: {
      const left = daysLeft(v.nowMs, v.trialEndMs);
      const sofar = v.cars > 0
        ? `So far you've added ${v.cars} ${v.cars === 1 ? "car" : "cars"}.`
        : "So far you've not added any cars yet.";
      return {
        subject: "You're halfway through your free trial",
        paragraphs: withOffer([
          `Hi ${name}, you have ${left} ${left === 1 ? "day" : "days"} left. ${sofar} Add a card to keep your account and booking site after ${date}. No charge until then.`,
        ]),
      };
    }
    case 12:
      return {
        subject: "Your free trial ends in 2 days",
        paragraphs: withOffer([
          `Hi ${name}, your trial ends on ${date}. Add a card now to keep your account, your cars and your booking site. You won't be charged until ${date}.`,
        ]),
      };
    case 13:
      return {
        subject: "Your Drive247 account closes tomorrow",
        paragraphs: withOffer([
          `Hi ${name}, your free trial ends tomorrow, ${date}. Without a card, your account and booking site close and your setup is lost. It takes a minute to add one.`,
        ]),
      };
  }
}

/** Where a card was added from (PostHog `card_added_later.source`). */
export const CARD_SOURCES = ["banner", "email_day1", "email_day7", "email_day12", "email_day13", "publish", "bryan", "billing"] as const;
export type CardSource = (typeof CARD_SOURCES)[number];

export function cardSourceOf(value: unknown): CardSource {
  return typeof value === "string" && (CARD_SOURCES as readonly string[]).includes(value) ? (value as CardSource) : "banner";
}

/**
 * Whether signup-provision may build a portal with no card: the person asked
 * to skip, the switch is on, and the subscription is a live trial (not
 * cancelled or expired). Anything else keeps today's rule (a card first).
 */
export function maySkipCard(args: { skipRequested: boolean; switchOn: boolean; subscriptionStatus: string | null | undefined }): boolean {
  return args.skipRequested && args.switchOn && args.subscriptionStatus === "trialing";
}
