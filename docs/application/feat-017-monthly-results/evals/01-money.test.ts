import { describe, expect, it } from "vitest";
import { classify, monthTotals, previousMonth, suggestion, type Rule } from "../../../../supabase/functions/_shared/monthly-results";

// Spec 01 · worked rows, by hand. Money in dollars.
const E = (id: string, side: string, category: string, amount: number) => ({ id, side, category, amount });
const none = new Map<string, Rule>();

describe("01 money you kept (the Insights figure)", () => {
  it("01.1 #1 rentals 1,000, tax 80, maintenance 200, refund 50: kept 750, marketplace 250", () => {
    const t = monthTotals({ entries: [E("a", "Revenue", "Rental", 1000), E("b", "Revenue", "Tax", 80), E("c", "Cost", "Maintenance", 200)], refunds: [{ id: "p", refund_amount: 50 }], rules: none, adjustments: new Map() });
    // tookIn 1,080 − gave back 50 − never yours 80 − spent 200 = 750
    expect(t).toMatchObject({ tookIn: 1080, revenue: 1000, gaveBack: 50, spent: 200, kept: 750, marketplaceFees: 250 });
  });
  it("01.2 #2 buying a car is fleet investment, not money spent", () => {
    const t = monthTotals({ entries: [E("a", "Revenue", "Rental", 500), E("b", "Cost", "Acquisition", 20000)], refunds: [], rules: none, adjustments: new Map() });
    expect(t.kept).toBe(500);
  });
  it("01.3 #3 the company's own rule moves a category (fees counted as pass-through)", () => {
    const rules = new Map<string, Rule>([["Revenue:Fees", "non_revenue"]]);
    const t = monthTotals({ entries: [E("a", "Revenue", "Rental", 300), E("b", "Revenue", "Fees", 40)], refunds: [], rules, adjustments: new Map() });
    expect([t.revenue, t.kept]).toEqual([300, 300]);
  });
  it("01.4 #4 a corrected amount and a left-out entry are respected", () => {
    const adjustments = new Map([["a", { excluded: false, amount: 250 }], ["b", { excluded: true, amount: null }], ["p", { excluded: true, amount: null }]]);
    const t = monthTotals({ entries: [E("a", "Revenue", "Rental", 400), E("b", "Cost", "Fuel", 90)], refunds: [{ id: "p", refund_amount: 30 }], rules: none, adjustments });
    expect([t.revenue, t.spent, t.gaveBack, t.kept]).toEqual([250, 0, 0, 250]);
  });
  it("01.5 #5 cents are kept to the cent", () => {
    const t = monthTotals({ entries: [E("a", "Revenue", "Rental", 99.99), E("b", "Cost", "Cleaning", 10.005)], refunds: [], rules: none, adjustments: new Map() });
    expect(t.kept).toBe(89.99);
    expect(t.marketplaceFees).toBe(25);
  });
  it("01.6 a rule that does not fit its side is ignored, as in Insights", () => {
    expect(classify("Revenue", "Rental", new Map([["Revenue:Rental", "operating_cost" as Rule]]))).toBe("operating_revenue");
    expect(classify("Revenue", "Rental", new Map([["Revenue:Rental", "ignored" as Rule]]))).toBeNull();
  });
});

describe("01 the suggestion and the month", () => {
  const all = { carsWithoutPhotos: 0, sitePublished: true, stripeConnected: true, localPages: 1, reviewLinkSet: true };
  it("01.7 the most useful thing first: Stripe, then photos, site, local page, review link", () => {
    expect(suggestion({ ...all, stripeConnected: false, carsWithoutPhotos: 2 })!.text).toMatch(/Connect Stripe/);
    expect(suggestion({ ...all, carsWithoutPhotos: 2 })!.text).toBe("Add photos to your 2 cars without them. Cars with photos get far more bookings.");
    expect(suggestion({ ...all, carsWithoutPhotos: 1 })!.text).toMatch(/your 1 car without them/);
    expect(suggestion({ ...all, localPages: 0 })!.text).toMatch(/local page/);
    expect(suggestion(all)).toBeNull();
  });
  it("01.8 on the 1st of December the email covers November", () => {
    expect(previousMonth(new Date("2026-12-01T14:00:00Z"))).toEqual({ from: "2026-11-01", to: "2026-11-30", label: "November 2026" });
    expect(previousMonth(new Date("2027-01-02T14:00:00Z")).label).toBe("December 2026");
  });
});
