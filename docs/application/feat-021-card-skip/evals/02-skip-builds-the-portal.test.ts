// feat-021 · spec 02 · A skip builds the portal with no card.
import { describe, expect, it } from "vitest";
import { maySkipCard } from "../../../../supabase/functions/_shared/card-skip";
import { src } from "./_src";

const PROVISION = src("supabase/functions/signup-provision/index.ts");

describe("02 a skip builds the portal with no card", () => {
  // Worked examples: [#, skip asked (or saved), switch, Stripe status, card saved, built?]
  it.each([
    [1, true, true, "trialing", false, true],
    [2, true, false, "trialing", false, false],
    [3, false, true, "trialing", false, false],
    [4, true, true, "canceled", false, false],
    [6, true, true, "trialing", false, true],
  ])("02.1 #%i skip %s, switch %s, Stripe %s, card saved %s: built with no card %s", (_n, skip, on, status, _card, built) => {
    expect(maySkipCard({ skipRequested: skip as boolean, switchOn: on as boolean, subscriptionStatus: status as string })).toBe(built);
  });

  it("02.1 #5 a saved card wins: the gate only asks about a skip when the card is missing", () => {
    expect(PROVISION).toMatch(/if \(!isSecured\(subscription\) && \(body\.skipCard === true \|\| meta\.cardSkipped === true\)\)/);
    expect(PROVISION).toMatch(/if \(!isSecured\(subscription\) && !cardSkipped\) \{/);
    // No payment page since 20 Dec 2026 (Neema): every signup may start with no card.
    expect(PROVISION).toContain('switchOn: true');
  });

  it("02.2 the same trial subscription: nothing about the trial is changed by a skip", () => {
    const gate = PROVISION.slice(PROVISION.indexOf("let cardSkipped = false;"), PROVISION.indexOf("if (!isSecured(subscription) && !cardSkipped) {"));
    expect(gate.length).toBeGreaterThan(100);
    expect(gate).not.toMatch(/trial_end|subscriptions\.update|trial_period_days/);
  });

  it("02.3 the skip is saved on the account and on the Stripe subscription", () => {
    expect(PROVISION).toMatch(/cardSkipped: true,\s*cardSkippedAt: meta\.cardSkippedAt \?\? new Date\(\)\.toISOString\(\),\s*tracking: body\.tracking \?\? null,/);
    expect(PROVISION).toContain('...(cardSkipped ? { d247_card_skipped: "true" } : {}),');
  });

  it("02.4 the booking site starts on hold with a private preview token; never the canary's", () => {
    expect(PROVISION).toContain("...(cardSkipped ? { booking_site_held: true, booking_preview_token: previewToken } : {}),");
    expect(PROVISION).toMatch(/booking_site_held: _held,\s*booking_preview_token: _previewToken,\s*\.\.\.adoptRow/);
  });

  it("02.5 tenant_subscriptions as today: card fields only when there is a card", () => {
    expect(PROVISION).toContain("const card = await resolveCard(stripe, subscription);");
    expect(PROVISION).toMatch(/\.\.\.\(card\s*\?\s*\{\s*card_brand: card\.brand \?\? null,/);
  });

  it("02.6 the welcome email: add a card any time before the end; preview, not live", () => {
    expect(PROVISION).toContain("Add a card in your portal any time before then to keep your account and put your booking site live.");
    expect(PROVISION).toContain('"Preview your booking site"');
    expect(PROVISION).toContain("/?preview=${sitePreviewToken}");
  });

  it("02.7 the answer says cardSkipped and gives no StartTrial id", () => {
    expect(PROVISION).toContain("const trackStartTrial = trackMeta && !cardSkipped;");
    expect(PROVISION).toContain("startTrialEventId: trackStartTrial ? startTrialEventId(authUserId) : null,");
    expect(PROVISION).toMatch(/\n\s+cardSkipped,\n\s+\}\);/);
  });

  it("02.8 the discount is not touched by a skip", () => {
    const gate = PROVISION.slice(PROVISION.indexOf("let cardSkipped = false;"), PROVISION.indexOf("// 3. Brand palette"));
    expect(gate).not.toMatch(/coupon|discounts|promotion_code/);
  });
});
