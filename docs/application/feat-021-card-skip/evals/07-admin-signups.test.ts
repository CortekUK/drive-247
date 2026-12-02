// feat-021 · spec 07 · Bryan's signups list.
import { describe, expect, it } from "vitest";
import { cardStageLabel, hasNoCard, noCardEndingSoon, trialDaysLeftOf } from "../../../../apps/admin/lib/signup-card-text";
import { src } from "./_src";

const NOW = Date.parse("2026-12-14T12:00:00Z");
const TAB = src("apps/admin/components/admin/customer-management/signups-tab.tsx");
const MIGRATION = src("supabase/migrations/20261203120000_card_skip.sql");
const row = (status: string, card: boolean | null, skipped: boolean, end: string | null) => ({
  signup_status: status,
  card_on_file: card,
  card_skipped: skipped,
  subscription_status: end ? "trialing" : null,
  trial_end: end,
});

describe("07 Bryan's signups list", () => {
  // Worked examples: [#, row, badge?, days left, in the 3-day filter?, label]
  it.each([
    [1, row("provisioned", false, true, "2026-12-17T12:00:00Z"), true, 3, true, "Skipped the card, portal live"],
    [2, row("provisioned", false, true, "2026-12-20T12:00:00Z"), true, 6, false, "Skipped the card, portal live"],
    [3, row("provisioned", true, false, "2026-12-17T12:00:00Z"), false, 3, false, null],
    [4, row("payment_pending", null, false, null), false, null, false, "Left at the card page"],
    [5, row("provisioned", false, true, "2026-12-13T12:00:00Z"), false, null, false, "Skipped the card, portal live"],
  ])("07.2 #%i", (_n, r, badge, left, soon, label) => {
    expect(hasNoCard(r, NOW)).toBe(badge);
    expect(trialDaysLeftOf(r, NOW)).toBe(left);
    expect(noCardEndingSoon(r, NOW)).toBe(soon);
    expect(cardStageLabel(r)).toBe(label);
  });

  it("07.3 the status line says skipped or left at the card page", () => {
    expect(TAB).toContain("return { label: 'Left at the card page', cls:");
    expect(TAB).toContain("cardStageLabel(cardFacts(r)) ?? 'Portal live, no card'");
  });

  it("07.4 the filter, with its count, and the badge in the row", () => {
    expect(TAB).toContain("No card, trial ends in the next 3 days");
    expect(TAB).toContain("if (endingSoon && !noCardEndingSoon(cardFacts(r), Date.now())) return false;");
    expect(TAB).toContain('data-testid="no-card-badge"');
  });

  it("07.1 admin_signups returns card_on_file and card_skipped", () => {
    expect(MIGRATION).toMatch(/card_on_file boolean,\s*card_skipped boolean\s*\)/);
  });
});
