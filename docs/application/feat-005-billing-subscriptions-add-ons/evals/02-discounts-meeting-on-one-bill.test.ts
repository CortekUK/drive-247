/**
 * feat-005 · spec 02 · Discounts meeting on one bill. Every row of the spec's
 * Worked examples table, worked by hand first. Vitest runs the shipped module,
 * supabase/functions/_shared/platform-promo-money.ts. Spec 01's table too.
 */
import { describe, expect, it } from "vitest";
import { afterDiscountsCents, type MoneyDiscount } from "../../../../supabase/functions/_shared/platform-promo-money";

const pct = (value: number): MoneyDiscount => ({ type: "percent", value });
const usd = (value: number): MoneyDiscount => ({ type: "fixed", value });
const STARTER = 12900, GROWTH = 22900, SCALE = 34900;

describe("feat-005 spec 02 · the bill when discounts meet", () => {
  // [row, plan cents, discounts in list order (reward last), add-on cents, expected bill cents]
  it.each([
    [1, GROWTH, [pct(10)], 0, 20610],
    [2, GROWTH, [pct(30), pct(10)], 0, 14427],
    [3, STARTER, [pct(30), pct(20)], 0, 7224],
    [4, SCALE, [pct(30), pct(30)], 0, 17101],
    [5, GROWTH, [pct(30), usd(20), pct(10)], 0, 12627],
    [6, GROWTH, [pct(30), pct(10), pct(10)], 0, 12984],
    [7, GROWTH, [usd(20), pct(10)], 0, 18810],
    [8, GROWTH, [pct(10)], 2000, 22610],
    [9, STARTER, [usd(150), pct(10)], 0, 0],
    [10, STARTER, [usd(38.55), pct(10)], 0, 8140],
    [11, GROWTH, [pct(30), usd(20), pct(10), pct(20)], 0, 10102],
  ] as const)("02.2 #%i plan %i with these discounts comes to the bill", (_row, plan, discounts, addOn, expected) => {
    // M4 / 02.7: the discounts touch the plan line only; an add-on is billed in full.
    const bill = afterDiscountsCents(plan, discounts as MoneyDiscount[]) + addOn;
    expect(bill).toBe(expected);
    expect(Number.isInteger(bill)).toBe(true);
  });

  it("02.2 #7b the order matters: reward first would give a different bill", () => {
    expect(afterDiscountsCents(GROWTH, [pct(10), usd(20)])).toBe(18610);
    expect(afterDiscountsCents(GROWTH, [usd(20), pct(10)])).not.toBe(18610);
  });

  it("02.3 a half cent rounds up (904.5 -> 905)", () => {
    expect(afterDiscountsCents(9045, [pct(10)])).toBe(8140);
  });

  it("02.6 nothing goes below $0, and $0 stays $0", () => {
    expect(afterDiscountsCents(0, [pct(30), usd(20)])).toBe(0);
    expect(afterDiscountsCents(1, [usd(150)])).toBe(0);
  });
});

describe("feat-005 spec 01 · the reward alone", () => {
  it.each([
    [1, GROWTH, 10, 20610],
    [2, GROWTH, 20, 18320],
    [3, GROWTH, 30, 16030],
    [4, STARTER, 10, 11610],
    [5, SCALE, 30, 24430],
  ] as const)("01.1 #%i plan %i at the %i%% level", (_row, plan, level, expected) => {
    expect(afterDiscountsCents(plan, [pct(level)])).toBe(expected);
  });

  it("01.14 #6 saved so far: two bills at 10%, one at 20% on Growth = $91.60", () => {
    const saved = [10, 10, 20].reduce((s, l) => s + (GROWTH - afterDiscountsCents(GROWTH, [pct(l)])), 0);
    expect(saved).toBe(9160);
  });
});
