import { describe, expect, it } from "vitest";
import { refundableParts, splitRefund } from "../../../../apps/portal/src/lib/refund-parts";
import { todayAt } from "../../../../apps/portal/src/lib/payment-day";

const charges = [
  { id: "rent", category: "Rental" },
  { id: "tax", category: "Tax" },
  { id: "fee", category: "Service Fee" },
  { id: "gps", category: "Extras" },
  { id: "xrent", category: "Extension Rental", extensionId: "x1" },
];
const pay = (id: string, amountCents: number, put: Record<string, number>, refundedCents = 0, depositAppliedCents = 0) => ({
  id,
  amountCents,
  refundedCents,
  depositAppliedCents,
  allocations: Object.entries(put).map(([chargeId, cents]) => ({ chargeId, amountCents: cents })),
});
const parts = (...args: Parameters<typeof refundableParts>) =>
  Object.fromEntries(refundableParts(...args).map((p) => [p.key, p.cents]));

describe("03 refunding a payment", () => {
  const whole = pay("a", 7450, { rent: 4500, tax: 450, fee: 2000, gps: 500 });

  it("03.1 #1 nothing refunded: every charge, and together the whole payment", () => {
    expect(parts(whole, [whole], charges, [])).toEqual({ Rental: 4500, "Service Fee": 2000, Extras: 500, Tax: 450 });
  });
  it("03.1 #2 a charge already refunded is not offered again", () => {
    const p = { ...whole, refundedCents: 4500 };
    expect(parts(p, [p], charges, [{ category: "Rental", amountCents: 4500 }])).toEqual({ "Service Fee": 2000, Extras: 500, Tax: 450 });
  });
  it("03.1 #3 part of a charge refunded: only the rest of it", () => {
    const p = { ...whole, refundedCents: 1000 };
    expect(parts(p, [p], charges, [{ category: "Rental", amountCents: 1000 }]).Rental).toBe(3500);
  });
  it("03.1 #4 two payments share a charge: each gives back only its own", () => {
    const a = pay("a", 6000, { rent: 3000, tax: 3000 }, 3000);
    const b = pay("b", 3000, { rent: 3000 });
    const refunds = [{ category: "Rental", amountCents: 3000 }];
    expect(parts(a, [a, b], charges, refunds)).toEqual({ Tax: 3000 });
    expect(parts(b, [a, b], charges, refunds)).toEqual({ Rental: 3000 });
  });
  it("03.1 #5 an extension's charge keeps its extension", () => {
    const p = pay("a", 11600, { xrent: 11600 });
    expect(refundableParts(p, [p], charges, [])).toEqual([
      { key: "Extension Rental|x1", category: "Extension Rental", extensionId: "x1", cents: 11600 },
    ]);
  });
  it("03.1 #6 money that settled no charge, or a fully refunded payment, offers nothing", () => {
    const spare = pay("a", 5000, {});
    expect(refundableParts(spare, [spare], charges, [])).toEqual([]);
    const gone = { ...whole, refundedCents: 7450 };
    expect(refundableParts(gone, [gone], charges, [])).toEqual([]);
  });
  it("03.1 #7 a deposit paid with the rental is its own part", () => {
    const p = pay("a", 14500, { rent: 4500 }, 0, 10000);
    expect(parts(p, [p], charges, [], 0)).toEqual({ "Security Deposit": 10000, Rental: 4500 });
    expect(parts({ ...p, refundedCents: 10000 }, [p], charges, [], 10000)).toEqual({ Rental: 4500 });
  });

  // The rows of the spec's Worked examples table: of $74.50 (45.00 / 20.00 / 5.00 / 4.50).
  const all = refundableParts(whole, [whole], charges, []);
  it.each([
    [1, 7450, [4500, 2000, 500, 450]],
    [2, 3725, [2250, 1000, 250, 225]],
    [3, 1000, [604, 269, 67, 60]],
    [4, 1, [1]],
    [5, 9999, [4500, 2000, 500, 450]],
    [6, 0, []],
  ])("03.2 #%i %i cents is split %j", (_row, cents, expected) => {
    const split = splitRefund(all, cents);
    expect(split.map((s) => s.cents)).toEqual(expected);
    expect(split.reduce((sum, s) => sum + s.cents, 0)).toBe(Math.min(cents, 7450));
  });
  it("03.2 the shares always add up and never pass their part", () => {
    for (let cents = 1; cents <= 7450; cents += 7) {
      const split = splitRefund(all, cents);
      expect(split.reduce((sum, s) => sum + s.cents, 0)).toBe(cents);
      for (const s of split) expect(s.cents).toBeLessThanOrEqual(all.find((p) => p.key === s.key)!.cents);
    }
  });

  it.each([
    ["America/Los_Angeles", "2026-12-29T04:00:00Z", "2026-12-28"],
    ["America/New_York", "2026-12-28T04:30:00Z", "2026-12-27"],
    ["America/New_York", "2026-12-28T17:00:00Z", "2026-12-28"],
    ["Asia/Karachi", "2026-12-28T20:00:00Z", "2026-12-29"],
    [null, "2026-12-28T17:00:00Z", "2026-12-28"],
  ])("03.7 today for a company in %s at %s is %s", (zone, now, day) => {
    const d = todayAt(zone, new Date(now));
    expect(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`).toBe(day);
  });
});
