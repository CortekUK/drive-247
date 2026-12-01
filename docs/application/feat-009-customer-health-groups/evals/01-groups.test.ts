import { describe, expect, it } from "vitest";
import { groupTenant, periodMetrics, trialDaysLeft, type GroupInput } from "../../../../apps/admin/lib/customer-health/groups";

// Spec 01 · worked examples. Today is 1 Dec 2026, 12:00 UTC.
const NOW = new Date("2026-12-01T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
const inDays = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();
const base: GroupInput = {
  payment: "paid", sitePublished: true, carCount: 3, stripeConnected: true, bonzahFormSent: true,
  rentalDates: [daysAgo(2)], lastLoginAt: daysAgo(0), nextPaymentAt: inDays(20), now: NOW,
};

describe("01 three groups", () => {
  it("01.1 #1 everything done: operational, 6/6, not at risk", () => {
    const r = groupTenant(base);
    expect([r.group, r.passed, r.atRisk]).toEqual(["operational", 6, false]);
  });

  it("01.1 #2 set up but quiet: operational, 4/6, at risk for the login", () => {
    const r = groupTenant({ ...base, rentalDates: [daysAgo(45)], lastLoginAt: daysAgo(20) });
    expect([r.group, r.passed]).toEqual(["operational", 4]);
    expect(r.riskReasons).toContain("No login for 20 days");
  });

  it("01.2/01.3 #3 missing setup: incomplete, with exactly what is missing", () => {
    const r = groupTenant({ ...base, sitePublished: false, bonzahFormSent: false });
    expect(r.group).toBe("incomplete");
    expect(r.missingSetup).toEqual(["site", "bonzah"]);
  });

  it("01.2 #4 trialing: trial stage, never at risk", () => {
    const r = groupTenant({ ...base, payment: "trialing", sitePublished: false, carCount: 0, stripeConnected: false, bonzahFormSent: false, rentalDates: [], lastLoginAt: null });
    expect([r.group, r.passed, r.atRisk]).toEqual(["trial", 0, false]);
  });

  it("01.5 #5 pays within 7 days with no booking in 30: at risk with the reason", () => {
    const r = groupTenant({ ...base, rentalDates: [daysAgo(40)], nextPaymentAt: inDays(5) });
    expect(r.riskReasons).toContain("Pays in 5 days with no booking in 30 days");
  });

  it("01.5 a failed payment and a scheduled cancellation are reasons too", () => {
    expect(groupTenant({ ...base, payment: "failed" }).riskReasons).toContain("Last payment failed");
    expect(groupTenant({ ...base, payment: "cancelling" }).riskReasons).toContain("Cancellation scheduled");
  });

  it("01.4 #6 gaps between rentals count the time since the last one", () => {
    const r = groupTenant({ ...base, rentalDates: ["2026-10-01T12:00:00Z", "2026-10-11T12:00:00Z", "2026-10-31T12:00:00Z"] });
    expect([r.daysSinceLastRental, r.longestGapDays, r.averageGapDays]).toEqual([31, 31, 15]);
  });

  it("01.4 no rentals: no last rental and no gaps", () => {
    const r = groupTenant({ ...base, rentalDates: [] });
    expect([r.daysSinceLastRental, r.longestGapDays, r.averageGapDays]).toEqual([null, null, null]);
  });

  it("01.4/01.6 rentals in 30, 60 and 90 days, and the cards' totals", () => {
    const a = groupTenant({ ...base, rentalDates: [daysAgo(5), daysAgo(45), daysAgo(80)] });
    expect([a.rentals30, a.rentals60, a.rentals90]).toEqual([1, 2, 3]);
    const b = groupTenant({ ...base, rentalDates: [daysAgo(70)] });
    const m = periodMetrics([a, b]);
    expect(m.bookings).toEqual({ d30: 1, d60: 2, d90: 4 });
    expect(m.companiesWithBookings).toEqual({ d30: 1, d60: 1, d90: 2 });
  });

  it("01.7 #7 days left is never negative", () => {
    expect(trialDaysLeft(daysAgo(1), NOW)).toBe(0);
    expect(trialDaysLeft(inDays(3), NOW)).toBe(3);
    expect(trialDaysLeft(null, NOW)).toBeNull();
  });
});
