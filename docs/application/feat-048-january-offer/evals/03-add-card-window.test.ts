/**
 * feat-048 · spec 03 · The portal's Add card window (the card step) says the
 * offer. Runs the shipped words.
 */
import { describe, expect, it } from "vitest";
import {
  addCardOfferLine,
  addCardWords,
  choosePayWords,
  noCardPhoneLine,
  savedDiscountText,
  savedPercentOff,
} from "../../../../apps/portal/src/lib/card-skip";

const NOW = Date.parse("2027-01-03T15:00:00Z");
const END = Date.parse("2027-01-16T15:00:00Z");
const TZ = "America/New_York";
// What a JAN20 signup's saved discount looks like (promo_code_redemptions).
const JAN20 = { discount_snapshot: { discount_type: "percent", discount_value: 20, duration_months: 3 }, discount_ends_at: "2027-04-16T15:00:00Z" };

describe("03.1 the discount saved at signup", () => {
  it("03.1 JAN20 -> 20% for 3 months", () => {
    expect(savedPercentOff(JAN20, NOW)).toEqual({ percent: 20, months: 3 });
  });
  it("03.1 no row, a fixed amount, a zero value and a discount that has run out give none", () => {
    expect(savedPercentOff(null, NOW)).toBe(null);
    expect(savedPercentOff(undefined, NOW)).toBe(null);
    expect(savedPercentOff({ discount_snapshot: null, discount_ends_at: null }, NOW)).toBe(null);
    expect(savedPercentOff({ discount_snapshot: { discount_type: "fixed", discount_value: 20, duration_months: 3 }, discount_ends_at: null }, NOW)).toBe(null);
    expect(savedPercentOff({ discount_snapshot: { discount_type: "percent", discount_value: 0, duration_months: 3 }, discount_ends_at: null }, NOW)).toBe(null);
    expect(savedPercentOff({ ...JAN20, discount_ends_at: "2027-01-03T14:59:59Z" }, NOW)).toBe(null);
  });
  it("03.1 a code with no months keeps its percent", () => {
    expect(savedPercentOff({ discount_snapshot: { discount_type: "percent", discount_value: 50 }, discount_ends_at: null }, NOW)).toEqual({ percent: 50, months: null });
  });
});

describe("03.2 the window's offer line", () => {
  it("03.2 20% for 3 months", () => {
    expect(addCardOfferLine({ percent: 20, months: 3 })).toBe("Add a card during your trial to get 20% off your first 3 months.");
  });
  it("03.2 another saved discount is said as it is", () => {
    expect(addCardOfferLine({ percent: 30, months: 3 })).toBe("Add a card during your trial to get 30% off your first 3 months.");
    expect(addCardOfferLine({ percent: 50, months: null })).toBe("Add a card during your trial to get 50% off.");
  });
  it("03.2 nothing saved -> no line", () => {
    expect(addCardOfferLine(null)).toBe(null);
    expect(addCardOfferLine(undefined)).toBe(null);
    expect(addCardOfferLine(savedPercentOff(null, NOW))).toBe(null);
  });
});

describe("03.4 the strip's own words are unchanged", () => {
  it("03.4 the sentence and the phone line", () => {
    const saved = savedPercentOff(JAN20, NOW)!;
    expect(savedDiscountText(saved)).toBe("Your 20% off for your first 3 months is saved.");
    expect(savedDiscountText({ percent: 50, months: null })).toBe("Your 50% off is saved.");
    expect(noCardPhoneLine(END, NOW, saved.percent, TZ)).toBe("Trial ends Jan 16 · 20% off saved");
  });
});

describe("03.5 the window's other words are unchanged", () => {
  it("03.5 choose how to pay, and add a card", () => {
    expect(choosePayWords("banner", END, TZ)).toEqual({
      title: "Choose how to pay",
      line: "Save a way to pay to keep your account and booking site. No charge until January 16.",
    });
    expect(addCardWords("banner", END, TZ)).toEqual({
      title: "Add a card",
      line: "Keep your account and booking site. No charge until January 16; your trial still ends then.",
    });
  });
});
