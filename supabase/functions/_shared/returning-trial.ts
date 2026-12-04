// A free trial for a company that comes back (Ghulam, 3 Dec 2026):
// "If it comes back after three months, yes: for me it is a new company."
//
// A company gets the plan's free trial only if it has never had a subscription,
// or its last one ended at least RETURN_TRIAL_GAP_DAYS ago. Sooner than that, it
// pays from day one. A checkout that was never finished (incomplete) is not a
// subscription the company had.
//
// Mirrored in apps/portal/src/lib/returning-trial.ts (the portal cannot import
// Deno source); keep the two the same.

import { readTenantOnV2ById } from "./lean-tenants.ts";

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

/** When a past subscription stopped, as best the row can say. */
export function endedAtOf(s: PastSubscription): number | null {
  for (const v of [s.ended_at, s.canceled_at, s.cancel_at, s.updated_at, s.created_at]) {
    const t = v ? new Date(v).getTime() : NaN;
    if (Number.isFinite(t)) return t;
  }
  return null;
}

/** May this company have a free trial now? Pure: rows in, yes or no out. */
export function trialAllowedOnReturn(rows: readonly PastSubscription[], now: Date = new Date()): boolean {
  const had = rows.filter((r) => !["incomplete", "incomplete_expired"].includes(String(r.status)));
  if (had.length === 0) return true;
  // A live one (active, trialing, past_due) means it never left: no new trial.
  if (had.some((r) => ["active", "trialing", "past_due", "paused"].includes(String(r.status)))) return false;
  const last = Math.max(...had.map((r) => endedAtOf(r) ?? 0));
  return now.getTime() - last >= RETURN_TRIAL_GAP_DAYS * DAY_MS;
}

/** The same answer, read from the database. A read error never grants a trial it should not. */
// deno-lint-ignore no-explicit-any
export async function returningTrialAllowed(supabase: any, tenantId: string, now: Date = new Date()): Promise<boolean> {
  // v2 companies only (Ghulam, 4 Dec 2026): a v1 company keeps the plan's trial
  // as before.
  if (!(await readTenantOnV2ById(supabase, tenantId))) return true;
  const { data, error } = await supabase
    .from("tenant_subscriptions")
    .select("status, ended_at, canceled_at, cancel_at, updated_at, created_at")
    .eq("tenant_id", tenantId);
  if (error) {
    console.error("[returning-trial] could not read past subscriptions:", error.message);
    return false;
  }
  return trialAllowedOnReturn(data ?? [], now);
}
