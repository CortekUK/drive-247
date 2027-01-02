/**
 * feat-048 · spec 04 · The signup's card step says the offer. Runs the shipped words.
 */
import { describe, expect, it } from "vitest";
import { cardStepOfferLine } from "../../../../apps/web/src/lib/card-skip";

// What the server sends with a JAN20 signup's subscription (signup-payment-intent-v2 `promo`).
const CAMPAIGN = { name: "January 2027", headline: "", finePrint: "", bannerText: "", endsAt: "2027-02-01T04:59:59Z" };
const JAN20 = { kind: "campaign", discountType: "percent", discountValue: 20, duration: "repeating", durationMonths: 3, campaign: CAMPAIGN };

describe("04 the card step's offer sentence", () => {
  it("04.4 JAN20 reads: Add your card to get 20% off your first 3 months.", () => {
    expect(cardStepOfferLine(JAN20)).toBe("Add your card to get 20% off your first 3 months.");
  });

  it.each([
    ["30 percent for 6 months", { ...JAN20, discountValue: 30, durationMonths: 6 }, "Add your card to get 30% off your first 6 months."],
    ["one month", { ...JAN20, durationMonths: 1 }, "Add your card to get 20% off your first month."],
    ["a once-only discount", { ...JAN20, duration: "once", durationMonths: null }, "Add your card to get 20% off your first month."],
    ["a discount with no end", { ...JAN20, duration: "forever", durationMonths: null }, "Add your card to get 20% off."],
    ["a repeating discount with no month count", { ...JAN20, durationMonths: null }, "Add your card to get 20% off."],
  ])("04.4 %s", (_name, offer, expected) => {
    expect(cardStepOfferLine(offer)).toBe(expected);
  });

  it.each([
    ["no offer", null],
    ["nothing", undefined],
    ["a referral link's offer (not a campaign)", { ...JAN20, kind: "referral", campaign: null }],
    ["an offer with no campaign", { discountType: "percent", discountValue: 20, duration: "repeating", durationMonths: 3 }],
    ["a fixed amount off", { ...JAN20, discountType: "fixed", discountValue: 2000 }],
    ["zero percent", { ...JAN20, discountValue: 0 }],
    ["more than 100 percent", { ...JAN20, discountValue: 120 }],
  ])("04.4 none for %s", (_name, offer) => {
    expect(cardStepOfferLine(offer)).toBe(null);
  });

  it("04.5 the sentence never says now: the 20% is also there for a card added later in the trial", () => {
    for (const offer of [JAN20, { ...JAN20, durationMonths: 1 }, { ...JAN20, duration: "forever", durationMonths: null }]) {
      expect(cardStepOfferLine(offer)).not.toMatch(/\bnow\b|\btoday\b/i);
    }
  });
});
