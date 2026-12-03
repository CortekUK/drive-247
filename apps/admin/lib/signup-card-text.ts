/**
 * feat-021 · Bryan's signups list: who has no card, and how long they have.
 * Pure, so Vitest runs it (docs/application/feat-021-card-skip/evals).
 */

const DAY_MS = 86_400_000;

export interface CardRowFacts {
  signup_status: string | null;
  card_on_file: boolean | null;
  card_skipped: boolean | null;
  subscription_status: string | null;
  trial_end: string | null;
}

/** A portal on a live trial with no card: the "No card" badge. */
export function hasNoCard(r: CardRowFacts, nowMs: number): boolean {
  if (r.signup_status !== 'provisioned' || r.card_on_file !== false) return false;
  if (r.subscription_status !== 'trialing') return false;
  const end = Date.parse(r.trial_end ?? '');
  return Number.isFinite(end) && end > nowMs;
}

/** Whole days left in the trial, rounded up; null when there is no live trial. */
export function trialDaysLeftOf(r: CardRowFacts, nowMs: number): number | null {
  const end = Date.parse(r.trial_end ?? '');
  if (!Number.isFinite(end) || end <= nowMs) return null;
  return Math.ceil((end - nowMs) / DAY_MS);
}

/** "No card, trial ends in the next 3 days" (Bryan's filter). */
export function noCardEndingSoon(r: CardRowFacts, nowMs: number): boolean {
  if (!hasNoCard(r, nowMs)) return false;
  const end = Date.parse(r.trial_end ?? '');
  return end - nowMs <= 3 * DAY_MS;
}

/** "skipped" (pressed Skip, portal built) vs "left at card page" (left without pressing it). */
export function cardStageLabel(r: CardRowFacts): string | null {
  if (r.signup_status === 'provisioned' && r.card_on_file === false) {
    return r.card_skipped ? 'Skipped the card, portal live' : 'Portal live, no card';
  }
  if (r.signup_status === 'payment_pending') return 'Left at the card page';
  return null;
}
