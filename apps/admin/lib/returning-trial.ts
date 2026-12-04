// A free trial for a company that comes back (Ghulam, 3 Dec 2026): only if it
// has never had a subscription, or its last one ended at least 90 days ago.
//
// Admin copy (the admin app cannot import the portal or Deno source). Mirror of
// supabase/functions/_shared/returning-trial.ts, which is what the
// server enforces at checkout and when a sales link is made. This copy only
// decides what the plan cards PROMISE; keep the two the same.

export const RETURN_TRIAL_GAP_DAYS = 90;
const DAY_MS = 86_400_000;

export interface PastSubscription {
  status: string;
  ended_at?: string | null;
  canceled_at?: string | null;
  cancel_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
}

export function endedAtOf(s: PastSubscription): number | null {
  for (const v of [s.ended_at, s.canceled_at, s.cancel_at, s.updated_at, s.created_at]) {
    const t = v ? new Date(v).getTime() : NaN;
    if (Number.isFinite(t)) return t;
  }
  return null;
}

export function trialAllowedOnReturn(rows: readonly PastSubscription[], now: Date = new Date()): boolean {
  const had = rows.filter((r) => !["incomplete", "incomplete_expired"].includes(String(r.status)));
  if (had.length === 0) return true;
  if (had.some((r) => ["active", "trialing", "past_due", "paused"].includes(String(r.status)))) return false;
  const last = Math.max(...had.map((r) => endedAtOf(r) ?? 0));
  return now.getTime() - last >= RETURN_TRIAL_GAP_DAYS * DAY_MS;
}
