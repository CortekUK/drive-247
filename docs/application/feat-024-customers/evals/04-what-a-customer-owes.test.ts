// feat-024 · spec 04 · What a customer owes and has received, in cents.
// Every row of the spec's Worked examples table, worked by hand there.
import { describe, expect, it } from "vitest";
import { moneyArrived, owedCents, receivedCents, toCents } from "../../../../supabase/functions/_shared/customer-money-rules";

describe("04 what a customer owes", () => {
  // [row, charges remaining (cents), payments (cents), refunds (cents), owed, received]
  it.each([
    [1, [0], [30000], [], 0, 30000],
    [2, [15000], [], [], 15000, 0],
    [3, [2085, 3000], [], [], 5085, 0],
    [4, [0], [109946], [21857], 0, 88089],
    [5, [1], [], [], 1, 0],
    [6, [2000], [10000], [21857], 2000, -11857],
    [8, [1250000, 1250000], [], [], 2500000, 0],
  ])("04.2 #%i charges %j, payments %j, refunds %j: owed %i, received %i", (_row, charges, payments, refunds, owed, received) => {
    expect(owedCents(charges)).toBe(owed);
    expect(receivedCents(payments, refunds)).toBe(received);
    expect(Number.isInteger(owedCents(charges))).toBe(true);
  });

  it("04.1 #7 $10.005 stored becomes 1001 cents (half away from zero)", () => {
    expect(toCents(10.005)).toBe(1001);
    expect(owedCents([toCents(10.005)])).toBe(1001);
  });

  it.each([
    [0, 0], [0.01, 1], [218.57, 21857], [1099.46, 109946], [20.85, 2085], [-218.57, -21857], [0.125, 13],
  ])("04.1 #%# %d dollars is %i cents", (dollars, cents) => {
    expect(toCents(dollars)).toBe(cents);
  });

  it("04.2 #9 owed is never below zero", () => {
    expect(owedCents([-500])).toBe(0);
    expect(owedCents([])).toBe(0);
  });

  it("04.3 #1 received counts payments less refunds", () => {
    expect(receivedCents([10000, 5000], [2500])).toBe(12500);
  });

  it("04.4 #1 a refund never lowers what is owed", () => {
    // Refunds are not an input to owedCents at all: owed comes from charges only.
    expect(owedCents([5085])).toBe(5085);
    expect(owedCents.length).toBe(1);
  });

  it.each([
    ["Applied", "captured", true], ["Applied", null, true], ["Partial", "captured", true], ["Credit", "captured", true],
    ["Refunded", "captured", true], // arrived, then given back: the refund row takes it off
    ["Reversed", "expired", false], ["Reversed", "cancelled", false], ["Reversed", null, false],
    ["Pending", "requires_capture", false], ["Pending", "expired", false], ["Applied", "requires_capture", false], ["Failed", null, false],
  ])("04.11 #%# %s, capture %s: arrived %s", (status, capture, expected) => {
    expect(moneyArrived(status, capture)).toBe(expected);
  });

  it("04.11 #9 a hold that ran out is not money received", () => {
    const rows = [["Applied", "captured", 153.8], ["Reversed", "expired", 153.8]] as const;
    expect(receivedCents(rows.filter(([s, c]) => moneyArrived(s, c)).map(([, , a]) => toCents(a)))).toBe(15380);
    expect(owedCents([30860])).toBe(30860);
  });
});
