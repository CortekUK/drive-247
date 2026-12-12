import { describe, expect, it } from "vitest";
import { isSellableOnline } from "../../../../apps/booking/src/northwind-site/lib/vehicles/sellable";

// Spec 03's worked examples, in order: [row, daily rate, day, week, month, certificates expired, sellable].
describe("03 which cars the booking site can sell", () => {
  it.each([
    [1, 65, true, true, true, false, true],
    [2, 0, true, true, true, false, false],
    [3, null, true, false, false, false, false],
    [4, 65, false, false, false, false, false],
    [5, 65, false, false, true, false, true],
    [6, 65, true, true, true, true, false],
    [7, "65.00", true, false, false, false, true],
  ] as const)("03.1-03.4 #%i daily %s, day %s week %s month %s, expired %s → sellable %s", (_row, daily, d, w, m, expired, want) => {
    expect(isSellableOnline({ dailyRent: daily as never, availableDaily: d, availableWeekly: w, availableMonthly: m, certificatesExpired: expired })).toBe(want);
  });
});
