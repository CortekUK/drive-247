import { describe, expect, it } from "vitest";
import { depositIsCompanyWide, excessMileageState, expectedHoldCents, unlikelyMiles } from "@/lib/handover-money";

const on = { security_deposit_enabled: true, deposit_charge_enabled: false, deposit_mode: "global", global_deposit_amount: 150 };

describe("expectedHoldCents", () => {
  it.each([
    ["the company amount", on, {}, 15000],
    ["a company amount of 0", { ...on, global_deposit_amount: 0 }, {}, 0],
    ["the rental's own figure wins", on, { deposit_amount_override: "75.50" }, 7550],
    ["a rental figure of 0 means none", on, { deposit_amount_override: 0 }, 0],
    ["a charged deposit is not a hold", { ...on, deposit_charge_enabled: true }, {}, 0],
    ["deposits switched off", { ...on, security_deposit_enabled: false }, { deposit_amount_override: 50 }, 0],
    ["auto-extend rentals never get one", on, { auto_extend_enabled: true }, 0],
    ["settings not loaded", undefined, {}, 0],
  ])("%s", (_name, settings, rental, cents) => {
    expect(expectedHoldCents(settings, rental)).toBe(cents);
  });
});

describe("depositIsCompanyWide", () => {
  it.each([
    [on, true],
    [{ ...on, deposit_mode: null }, true],
    [{ ...on, deposit_mode: "per_vehicle" }, false],
    [{ ...on, deposit_mode: "per_vehicle", deposit_charge_enabled: true }, true],
    [undefined, false],
  ])("%j", (settings, expected) => {
    expect(depositIsCompanyWide(settings)).toBe(expected);
  });
});

describe("excessMileageState", () => {
  it.each([
    [undefined, "loading"],
    [[], "not_added"],
    [[{ remaining_amount: 25 }], "owed"],
    [[{ remaining_amount: "0.00" }], "paid"],
    [[{ remaining_amount: 0 }, { remaining_amount: 5 }], "owed"],
  ])("%j", (charges, expected) => {
    expect(excessMileageState(charges as any)).toBe(expected);
  });
});

describe('a return reading that cannot be right', () => {
  const back = (reading: number, out: number | null = 50_000, start = '2026-08-26', today = '2026-09-03T10:00:00Z') => unlikelyMiles(out, reading, start, today);
  it('asks about one extra digit', () => expect(back(512_000)).toBe(462_000));
  it('says nothing about a long but possible trip', () => expect(back(59_000)).toBeNull());
  it('counts the first day, so a one-day rental allows 1,000 miles', () => {
    expect(back(51_000, 50_000, '2026-09-03')).toBeNull();
    expect(back(51_001, 50_000, '2026-09-03')).toBe(1_001);
  });
  it('cannot judge without the reading on the way out', () => expect(back(512_000, null)).toBeNull());
});
