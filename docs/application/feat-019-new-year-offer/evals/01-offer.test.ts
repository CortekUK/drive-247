/**
 * feat-019 · spec 01 · The New Year offer's money and words. Every row worked
 * out by hand first (spec 01, worked examples). Runs the shipped modules.
 */
import { describe, expect, it } from "vitest";
import {
  afterDiscountsCents,
  couponMonthsForPaidBills,
  paidBillsCovered,
} from "../../../../supabase/functions/_shared/platform-promo-money";
import { campaignCardSmallPrint, campaignPopupWords } from "../../../../apps/web/src/lib/campaign";

const NEWYEAR20 = { type: "percent" as const, value: 20 };
const END = "2027-01-01T04:59:59Z";

describe("01.3 the prices for the first 3 months", () => {
  const rows: Array<[string, number, number]> = [
    ["Starter $129", 12900, 10320],
    ["Growth $229", 22900, 18320],
    ["Scale $349", 34900, 27920],
  ];
  for (const [plan, list, offer] of rows) {
    it(`01.3 ${plan} -> ${(offer / 100).toFixed(2)}`, () => {
      expect(afterDiscountsCents(list, [NEWYEAR20])).toBe(offer);
    });
  }
});

describe("01.4 the discount covers exactly the first 3 paid bills after the 14-day trial", () => {
  // Every signup day from go-live to the last day of the offer.
  const days: string[] = [];
  for (let d = Date.parse("2026-12-03T12:00:00Z"); d <= Date.parse("2026-12-31T23:00:00Z"); d += 86_400_000) {
    days.push(new Date(d).toISOString());
  }
  for (const day of days) {
    it(`01.4 signup ${day.slice(0, 10)}`, () => {
      const signup = Date.parse(day);
      const months = couponMonthsForPaidBills(signup, 14, 3);
      expect(paidBillsCovered(signup, 14, months)).toBe(3);
    });
  }
  it("01.4 worked example: Growth, signup 3 Dec -> bills 17 Dec, 17 Jan, 17 Feb at $183.20, 17 Mar $229", () => {
    const signup = Date.parse("2026-12-03T15:00:00Z");
    const months = couponMonthsForPaidBills(signup, 14, 3);
    expect(paidBillsCovered(signup, 14, months)).toBe(3);
    expect(afterDiscountsCents(22900, [NEWYEAR20])).toBe(18320);
    // Saved over the offer: 3 x $45.80 = $137.40.
    expect(3 * (22900 - 18320)).toBe(13740);
  });
});

describe("01.6 the leave popup's words come from the campaign", () => {
  const offer = {
    kind: "campaign" as const, displayCode: "NEWYEAR20", discountText: "20% off", durationText: "for 3 months",
    referrerName: null, duration: "repeating" as const, durationMonths: 3, discountType: "percent" as const,
    discountValue: 20, currency: "usd",
  };
  it("01.6 New Year 2026 -> New Year, 20% off your first 3 months, until Thu 31 Dec", () => {
    expect(campaignPopupWords({ name: "New Year 2026", endsAt: END, offer })).toEqual({
      label: "New Year", terms: "20% off your first 3 months", until: "Thu 31 Dec",
    });
  });
  it("01.6 Black Friday's own words still come out the same way", () => {
    expect(campaignPopupWords({
      name: "Black Friday 2026", endsAt: "2026-12-01T04:59:59Z",
      offer: { ...offer, displayCode: "BF30", discountValue: 30, discountText: "30% off" },
    })).toEqual({ label: "Black Friday", terms: "30% off your first 3 months", until: "Mon 30 Nov" });
  });
  it("01.6 no offer and no date are said plainly, never invented", () => {
    expect(campaignPopupWords({ name: "Spring", endsAt: "not a date", offer: null })).toEqual({
      label: "Spring", terms: "your offer", until: null,
    });
  });
});

describe("01.10 the plan cards say new accounts only and the end time in ET", () => {
  it("01.10 ends 2027-01-01T04:59:59Z -> Ends 31 Dec, 11:59pm ET", () => {
    expect(campaignCardSmallPrint("2027-01-01T04:59:59Z")).toBe("New accounts only. Ends 31 Dec, 11:59pm ET.");
  });
  it("01.10 an end on the minute still shows the last minute of the offer", () => {
    expect(campaignCardSmallPrint("2027-01-01T05:00:00Z")).toBe("New accounts only. Ends 31 Dec, 11:59pm ET.");
  });
  it("01.10 no end date: only the part that is known", () => {
    expect(campaignCardSmallPrint(null)).toBe("New accounts only.");
  });
});
