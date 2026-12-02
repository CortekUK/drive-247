import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renewalStepsFor } from "../../../../supabase/functions/_shared/renewal-steps";

// Spec 01 · which renewal emails a company gets, and what the trial email says.
const STEPS = [
  { step_key: "renewal_3_days_before", send_if: "not_on_trial" },
  { step_key: "renewal_1_day_before", send_if: "not_on_trial" },
  { step_key: "trial_3_days_before_end", send_if: "on_trial" },
  { step_key: "trial_1_day_before_end", send_if: "on_trial" },
  { step_key: "old_unconditional", send_if: null },
];
const keys = (status: string | null) => renewalStepsFor(STEPS, status).map((s) => s.step_key);
const migration = readFileSync(join(__dirname, "../../../../supabase/migrations/20261201120000_trial_ending_reminder.sql"), "utf8");

describe("01 trial-ending reminder", () => {
  it("01.1 a company on its trial gets only the trial emails (and any unconditional step)", () => {
    expect(keys("trialing")).toEqual(["trial_3_days_before_end", "trial_1_day_before_end", "old_unconditional"]);
  });
  it("01.2 a paying company gets only the payment reminders", () => {
    expect(keys("active")).toEqual(["renewal_3_days_before", "renewal_1_day_before", "old_unconditional"]);
    expect(keys("past_due")).not.toContain("trial_3_days_before_end");
  });
  it("01.3 nobody gets both wordings for the same payment", () => {
    for (const st of ["trialing", "active", "past_due", null]) {
      const k = keys(st);
      expect(k.some((x) => x.startsWith("trial_")) && k.some((x) => x.startsWith("renewal_"))).toBe(false);
    }
  });
  it("01.4 the trial email names the end date, plan, price, and where to change plan or cancel", () => {
    for (const v of ["{{trial_end_date}}", "{{plan_name}}", "{{plan_amount}}", "{{billing_url}}", "change your plan or cancel"]) {
      expect(migration).toContain(v);
    }
  });
  it("01.5 three trial emails: 3, 2 and 1 days before the trial ends", () => {
    for (const k of ["trial_3_days_before_end", "trial_2_days_before_end", "trial_1_day_before_end"]) expect(migration).toContain(k);
  });
  it("01.7 a trial with no card (feat-021) gets none of the trial emails; a card on file changes nothing", () => {
    expect(renewalStepsFor(STEPS, "trialing", false)).toEqual([]);
    expect(renewalStepsFor(STEPS, "trialing", true).map((s) => s.step_key)).toEqual(keys("trialing"));
    expect(renewalStepsFor(STEPS, "active", false).map((s) => s.step_key)).toEqual(keys("active"));
  });
});
