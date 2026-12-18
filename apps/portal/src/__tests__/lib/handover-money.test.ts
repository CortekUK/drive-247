import { describe, expect, it } from "vitest";
import { depositIsCompanyWide, excessMileageState, expectedHoldCents } from "@/lib/handover-money";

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
