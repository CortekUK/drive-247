import { describe, expect, it } from "vitest";
import { centsOwed, priceMatches, PAID_IN_PERSON_METHODS } from "../../../../supabase/functions/_shared/staff-payment-rules";

describe("01 what a rental owes, and whether the button still matches", () => {
  // Spec 01, first Worked examples table. Remaining amounts in dollars, owed in cents.
  it.each([
    [1, ["116.00", "35.00", "35.00", "11.60", "20.00"], 21760],
    [2, ["116.00", "35.00", "35.00", "11.60", "20.00", "20.00"], 23760],
    [3, [0, 0], 0],
    [4, [], 0],
    [5, [10.005], 1001],
    [6, [0.01], 1],
    [7, ["50.00", "-80.00"], 0],
    [8, [null, "12.50"], 1250],
    [9, ["12500.00"], 1250000],
  ])("01.2 #%i owed from %j is %i cents", (_row, remaining, expected) => {
    const owed = centsOwed(remaining as Array<number | string | null>);
    expect(owed).toBe(expected);
    expect(Number.isInteger(owed)).toBe(true);
  });

  it("01.1 each line is rounded to the cent before adding (0.004 + 0.004 owes 0, not 1)", () => {
    expect(centsOwed([0.004, 0.004])).toBe(0);
  });
  it("01.3 a missing remaining amount counts as 0", () => {
    expect(centsOwed([undefined, null, "5.00"])).toBe(500);
  });
  it("01.4 a rental never owes below 0", () => {
    expect(centsOwed(["-0.01"])).toBe(0);
  });

  // Spec 01, second Worked examples table.
  it.each([
    [1, 21760, 21760, true],
    [2, 21760, 21761, true],
    [3, 21760, 21759, true],
    [4, 21760, 21762, false],
    [5, 21760, 22160, false],
    [6, 21760, 21760.4, true],
    [7, 21760, "abc", false],
    [8, 0, 0, true],
  ])("01.5 #%i owed %i, button %s, matches %s", (_row, owed, button, expected) => {
    expect(priceMatches(owed as number, button)).toBe(expected);
  });

  it("01.6 two cents below is a mismatch too", () => {
    expect(priceMatches(21760, 21758)).toBe(false);
  });
  it("01.7 a missing or infinite amount is a mismatch", () => {
    expect(priceMatches(21760, undefined)).toBe(false);
    expect(priceMatches(21760, Infinity)).toBe(false);
  });
  it("01.8 paid in person takes exactly Cash, Card and Bank Transfer", () => {
    expect(PAID_IN_PERSON_METHODS).toEqual(["Cash", "Card", "Bank Transfer"]);
  });
});
