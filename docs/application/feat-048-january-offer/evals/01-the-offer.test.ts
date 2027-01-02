/**
 * feat-048 · spec 01 · The January offer's money and words. Every row worked
 * out by hand first (spec 01, worked examples). Runs the shipped modules.
 */
import { describe, expect, it } from "vitest";
import {
  addMonthsUtc,
  afterDiscountsCents,
  codeValueCents,
  couponMonthsForPaidBills,
  keepEarlierCode,
  paidBillsCovered,
} from "../../../../supabase/functions/_shared/platform-promo-money";
import { campaignCardSmallPrint, campaignPopupWords } from "../../../../apps/web/src/lib/campaign";

const JAN20 = { type: "percent" as const, value: 20 };
const TERMS = { discountType: "percent" as const, discountValue: 20, duration: "repeating" as const, durationMonths: 3 };
const END = "2027-02-01T04:59:59Z";
const DAY = 86_400_000;
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

describe("01.3 the prices for the first 3 months", () => {
  // Spec rows 1 to 3: list price in cents, the January price in cents.
  it.each([
    [1, "Starter $129", 12900, 10320],
    [2, "Growth $229", 22900, 18320],
    [3, "Scale $349", 34900, 27920],
  ])("01.3 #%i %s -> %i cents becomes %i", (_row, _plan, list, offer) => {
    const got = afterDiscountsCents(list, [JAN20]);
    expect(got).toBe(offer);
    expect(Number.isInteger(got)).toBe(true);
  });
  it("01.3 the edges: $0 stays $0, one cent is not pushed below zero", () => {
    expect(afterDiscountsCents(0, [JAN20])).toBe(0);
    expect(afterDiscountsCents(1, [JAN20])).toBeGreaterThanOrEqual(0);
    expect(afterDiscountsCents(1, [JAN20])).toBeLessThanOrEqual(1);
  });
});

describe("01.4 the discount covers exactly the first 3 paid bills after the 14-day trial", () => {
  // Every signup day of the offer, 2 Jan to 31 Jan, morning and late evening Eastern.
  for (let d = Date.parse("2027-01-02T12:00:00Z"); d <= Date.parse("2027-01-31T12:00:00Z"); d += DAY) {
    it(`01.4 signup ${day(d)}`, () => {
      for (const signup of [d, d + 15 * 3_600_000]) {
        const months = couponMonthsForPaidBills(signup, 14, 3);
        expect(paidBillsCovered(signup, 14, months)).toBe(3);
      }
    });
  }
  // Spec rows 4 to 6: the bills fall a month apart from the trial's end; the 4th is full price.
  it.each([
    [4, "2027-01-02T15:00:00Z", ["2027-01-16", "2027-02-16", "2027-03-16"], "2027-04-16"],
    [5, "2027-01-31T15:00:00Z", ["2027-02-14", "2027-03-14", "2027-04-14"], "2027-05-14"],
    // Row 6: the card is added on 20 Jan; the trial end is the signup's, so the bills are too.
    [6, "2027-01-10T15:00:00Z", ["2027-01-24", "2027-02-24", "2027-03-24"], "2027-04-24"],
  ])("01.4 #%i Growth, signup %s: three discounted bills a month apart, then the full price", (_row, signupIso, discounted, full) => {
    const signup = Date.parse(signupIso);
    const trialEnd = signup + 14 * DAY;
    const months = couponMonthsForPaidBills(signup, 14, 3);
    const couponEnd = addMonthsUtc(signup, months);
    expect([0, 1, 2].map((k) => day(addMonthsUtc(trialEnd, k)))).toEqual(discounted);
    expect(day(addMonthsUtc(trialEnd, 3))).toBe(full);
    // The coupon is still on at the 3rd bill and gone by the 4th.
    expect(addMonthsUtc(trialEnd, 2)).toBeLessThan(couponEnd);
    expect(addMonthsUtc(trialEnd, 3)).toBeGreaterThanOrEqual(couponEnd);
    expect(afterDiscountsCents(22900, [JAN20])).toBe(18320);
    // Saved over the offer: 3 x $45.80 = $137.40.
    expect(3 * (22900 - 18320)).toBe(13740);
  });
});

describe("01.7 the leave popup's words come from the campaign", () => {
  const offer = {
    kind: "campaign" as const, displayCode: "JAN20", discountText: "20% off", durationText: "for your first 3 months",
    referrerName: null, duration: "repeating" as const, durationMonths: 3, discountType: "percent" as const,
    discountValue: 20, currency: "usd",
  };
  it("01.7 January 2027 -> January, 20% off your first 3 months, until Sun, Jan 31", () => {
    expect(campaignPopupWords({ name: "January 2027", endsAt: END, offer })).toEqual({
      label: "January", terms: "20% off your first 3 months", until: "Sun, Jan 31",
    });
  });
});

describe("01.9 the last moment and the first moment after, in Eastern time", () => {
  const et = (iso: string) =>
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
  it("01.9 #8 1 Feb 04:59 UTC is 31 Jan 11:59pm ET: on", () => {
    expect(et("2027-02-01T04:59:00Z")).toBe("Jan 31, 11:59 PM");
    expect(Date.parse("2027-02-01T04:59:00Z")).toBeLessThan(Date.parse(END));
  });
  it("01.9 #9 1 Feb 05:00 UTC is 1 Feb 12:00am ET: off", () => {
    expect(et("2027-02-01T05:00:00Z")).toBe("Feb 1, 12:00 AM");
    expect(Date.parse("2027-02-01T05:00:00Z")).toBeGreaterThan(Date.parse(END));
  });
});

describe("01.11 the plan cards say new accounts only and the end time in ET", () => {
  it("01.11 ends 2027-02-01T04:59:59Z -> Ends Jan 31, 11:59pm ET", () => {
    expect(campaignCardSmallPrint(END)).toBe("New accounts only. Ends Jan 31, 11:59pm ET.");
  });
});

describe("01.12 someone already holding NEWYEAR20 keeps it: same worth, a tie keeps what they have", () => {
  const trialEndsMs = Date.parse("2027-01-12T00:00:00Z");
  const now = Date.parse("2027-01-03T00:00:00Z");
  it("01.12 #10 Growth: 3 x $45.80 = $137.40 either way, so NEWYEAR20 is kept", () => {
    expect(codeValueCents(22900, TERMS)).toBe(13740);
    expect(keepEarlierCode(22900, { terms: TERMS, trialEndsMs, awaitingCard: true, usable: true }, TERMS, now)).toBe(true);
  });
  it("01.12 once their trial has ended they get today's code instead", () => {
    expect(keepEarlierCode(22900, { terms: TERMS, trialEndsMs, awaitingCard: true, usable: true }, TERMS, trialEndsMs + 1)).toBe(false);
  });
});
