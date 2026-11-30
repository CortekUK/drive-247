// Round 1 and round 2 each fixed how long a coupon lasts after a trial
// (feat-001 spec 08.13, feat-002 suspicion 2). The server uses round 2's
// couponMonthsForPaidBills; feat-001's eval proves couponMonthsFor. This holds
// them to the same answer on every case feat-001 checks: trials of 0 to 27
// days (the cap, feat-001 08.19), every signup day of 2027 and 2028, 1 to 6
// discounted months. Signups are taken at noon UTC, as a day's signup.
import { describe, expect, it } from "vitest";
import { couponMonthsFor } from "../../../../supabase/functions/_shared/platform-promo-rules";
import { couponMonthsForPaidBills } from "../../../../supabase/functions/_shared/platform-promo-money";

describe("02.coupon round 1 and round 2 agree on the coupon's length", () => {
  it("02.12 #agree every trial 0-27 days, every signup day of 2027-2028, 1-6 months", () => {
    const misses: string[] = [];
    for (let t = Date.UTC(2027, 0, 1, 12); t < Date.UTC(2029, 0, 1); t += 86_400_000) {
      const iso = new Date(t).toISOString().slice(0, 10);
      for (let trial = 0; trial <= 27; trial++) {
        for (let months = 1; months <= 6; months++) {
          const r1 = couponMonthsFor(iso, trial, months);
          const r2 = couponMonthsForPaidBills(t, trial, months);
          if (r1 !== r2) misses.push(`${iso} +${trial}d ${months}m: round1 ${r1}, round2 ${r2}`);
        }
      }
    }
    expect(misses.slice(0, 10)).toEqual([]);
  });
});
