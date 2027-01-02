/**
 * feat-048 · spec 02 · "No card needed to start. Add one during your trial to
 * get 20% off." and the reminder emails' offer line. Runs the shipped modules.
 */
import { describe, expect, it } from "vitest";
import { campaignPercentOff, noCardOfferLine, trialLine } from "../../../../apps/web/src/lib/card-skip";
import { offerLine, reminderWords, REMINDER_DAYS } from "../../../../supabase/functions/_shared/card-skip";

const SENTENCE = "No card needed to start. Add one during your trial to get 20% off.";
const EMAIL_LINE = "Add a card during your trial to get our January offer: 20% off your first 3 months.";
const campaign = { name: "January 2027" };

describe("02.1 the percent is the running campaign's own", () => {
  it("02.1 a campaign's 20% offer -> 20", () => {
    expect(campaignPercentOff({ discountType: "percent", discountValue: 20, campaign })).toBe(20);
  });
  it("02.1 Black Friday's 30% would say 30", () => {
    expect(campaignPercentOff({ discountType: "percent", discountValue: 30, campaign })).toBe(30);
  });
  it("02.1 no offer, a referral link's offer, a fixed amount and a nonsense value give none", () => {
    expect(campaignPercentOff(null)).toBe(null);
    expect(campaignPercentOff(undefined)).toBe(null);
    expect(campaignPercentOff({ discountType: "percent", discountValue: 20 })).toBe(null);
    expect(campaignPercentOff({ discountType: "percent", discountValue: 20, campaign: null })).toBe(null);
    expect(campaignPercentOff({ discountType: "fixed", discountValue: 20, campaign })).toBe(null);
    expect(campaignPercentOff({ discountType: "percent", discountValue: 0, campaign })).toBe(null);
    expect(campaignPercentOff({ discountType: "percent", discountValue: 120, campaign })).toBe(null);
  });
});

describe("02.2 the sentence", () => {
  it("02.2 card skip on and 20% -> Neema's sentence, word for word", () => {
    expect(noCardOfferLine(true, 20)).toBe(SENTENCE);
  });
  it("02.2 another percent is said as it is", () => {
    expect(noCardOfferLine(true, 30)).toBe("No card needed to start. Add one during your trial to get 30% off.");
  });
  it("02.2 card skip off, or no percent -> nothing", () => {
    expect(noCardOfferLine(false, 20)).toBe(null);
    expect(noCardOfferLine(true, null)).toBe(null);
    expect(noCardOfferLine(true, 0)).toBe(null);
  });
});

describe("02.3 the plan cards' trial line", () => {
  it("02.3 card skip on with the January offer", () => {
    for (const spot of ["card", "breakdown", "shared"] as const) {
      expect(trialLine(14, true, spot, 20)).toBe(`14-day free trial. ${SENTENCE}`);
    }
  });
  it("02.3 card skip on with no offer: as before", () => {
    for (const spot of ["card", "breakdown", "shared"] as const) {
      expect(trialLine(14, true, spot)).toBe("14-day free trial. No card needed to start.");
      expect(trialLine(14, true, spot, null)).toBe("14-day free trial. No card needed to start.");
    }
  });
  it("02.3 card skip off: each spot's old words, whatever the offer", () => {
    expect(trialLine(14, false, "card", 20)).toBe("14-day free trial · card required, cancel anytime");
    expect(trialLine(14, false, "breakdown", 20)).toBe("14-day free trial, card required");
    expect(trialLine(14, false, "shared", 20)).toBe("14-day free trial on every plan. Card required, cancel anytime.");
  });
});

describe("02.8 the emails' offer line", () => {
  it("02.8 JAN20, in any case and spacing", () => {
    expect(offerLine("JAN20")).toBe(EMAIL_LINE);
    expect(offerLine(" jan20 ")).toBe(EMAIL_LINE);
  });
  it("02.8 the earlier offers keep their lines, and any other code has none", () => {
    expect(offerLine("NEWYEAR20")).toBe("You're on our New Year offer: 20% off your first 3 months.");
    expect(offerLine("BF30")).toBe("You're on our Black Friday offer: 30% off your first 3 months.");
    expect(offerLine("WELCOME20")).toBe(null);
    expect(offerLine(null)).toBe(null);
  });
});

describe("02.9 each of the four reminder emails carries it", () => {
  const trialEndMs = Date.parse("2027-01-16T15:00:00Z");
  const v = { firstName: "Sam", trialEndMs, nowMs: Date.parse("2027-01-09T15:00:00Z"), cars: 2 };
  for (const d of REMINDER_DAYS) {
    it(`02.9 day ${d}: last paragraph with JAN20, none without a code`, () => {
      const withCode = reminderWords(d, { ...v, promoCode: "JAN20" });
      const without = reminderWords(d, { ...v, promoCode: null });
      expect(withCode.paragraphs.at(-1)).toBe(EMAIL_LINE);
      expect(without.paragraphs).not.toContain(EMAIL_LINE);
      expect(withCode.paragraphs.length).toBe(without.paragraphs.length + 1);
      expect(withCode.subject).toBe(without.subject);
    });
  }
});
