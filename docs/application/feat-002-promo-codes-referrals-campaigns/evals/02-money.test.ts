/**
 * feat-002 · The money table (spec 02, brief §7). Every row worked out by hand
 * first; Vitest runs the shipped module, supabase/functions/_shared/platform-promo-money.ts.
 */
import { describe, expect, it } from "vitest";
import {
  afterDiscountsCents,
  chooseSignupCode,
  couponMonthsForPaidBills,
  paidBillsCovered,
  referralCounts,
  referralStanding,
  campaignState,
  overlappingCampaign,
  type MoneyDiscount,
} from "../../../../supabase/functions/_shared/platform-promo-money";
import { resolveTier, type ReferralTier } from "../../../../supabase/functions/_shared/platform-promo-rules";

const PLANS = { starter: 12900, growth: 22900, scale: 34900 } as const;
const pct = (value: number): MoneyDiscount => ({ type: "percent", value });
const fixed = (value: number): MoneyDiscount => ({ type: "fixed", value });

describe("7.1 one percent code", () => {
  const rows: Array<[string, number, number, number, number]> = [
    ["10%", 10, 11610, 20610, 31410],
    ["20% (WELCOME20, a referral)", 20, 10320, 18320, 27920],
    ["30% (BF30)", 30, 9030, 16030, 24430],
    ["50%", 50, 6450, 11450, 17450],
  ];
  for (const [name, p, s, g, sc] of rows) {
    it(`02.2 #${name}`, () => {
      expect(afterDiscountsCents(PLANS.starter, [pct(p)])).toBe(s);
      expect(afterDiscountsCents(PLANS.growth, [pct(p)])).toBe(g);
      expect(afterDiscountsCents(PLANS.scale, [pct(p)])).toBe(sc);
    });
  }
});

describe("7.2 the bills over time: Growth, BF30, 25 Nov 2026, 14-day trial", () => {
  const signup = Date.parse("2026-11-25T15:00:00Z");
  it("02.6 #the coupon runs 3 months and covers exactly 3 paid bills", () => {
    const months = couponMonthsForPaidBills(signup, 14, 3);
    expect(months).toBe(3);
    expect(paidBillsCovered(signup, 14, months)).toBe(3);
  });
  it("02.6 #bills 1-3 are $160.30, bill 4 is $229, saved $206.10", () => {
    const discounted = afterDiscountsCents(PLANS.growth, [pct(30)]);
    expect(discounted).toBe(16030);
    expect(3 * (PLANS.growth - discounted)).toBe(20610);
  });
});

describe("7.3 trial length and the number of discounted bills (a 3-month code)", () => {
  // Several signup days, because the answer depends on month lengths.
  const signups = ["2026-12-01T10:00:00Z", "2027-01-31T10:00:00Z", "2027-02-01T10:00:00Z", "2026-11-25T10:00:00Z", "2027-07-15T10:00:00Z"];
  for (const trial of [0, 14, 29, 30, 31, 45, 60]) {
    for (const s of signups) {
      it(`02.6 #trial ${trial} days, signup ${s.slice(0, 10)}: 3 paid bills`, () => {
        const signup = Date.parse(s);
        const months = couponMonthsForPaidBills(signup, trial, 3);
        expect(paidBillsCovered(signup, trial, months)).toBe(3);
      });
    }
  }
  it("02.6 #every signup trial (0 to 27 days) on every day of 2027-2028 gets 3 paid bills", () => {
    for (let t = Date.UTC(2027, 0, 1, 10); t < Date.UTC(2029, 0, 1); t += 86_400_000) {
      for (let trial = 0; trial <= 27; trial++) {
        expect(paidBillsCovered(t, trial, couponMonthsForPaidBills(t, trial, 3)), `${new Date(t).toISOString().slice(0, 10)} + ${trial}`).toBe(3);
      }
    }
  });
  it("02.6 #suspicion 2: the old rule gave a 30-day trial from 1 Dec four bills", () => {
    const signup = Date.parse("2026-12-01T10:00:00Z");
    expect(paidBillsCovered(signup, 30, 3 + Math.floor(30 / 30))).toBe(4);
    expect(couponMonthsForPaidBills(signup, 30, 3)).toBe(3);
  });
  it("02.7 #a 'once' code with a trial lands on the first paid bill only", () => {
    const signup = Date.parse("2026-12-01T10:00:00Z");
    expect(paidBillsCovered(signup, 14, couponMonthsForPaidBills(signup, 14, 1))).toBe(1);
  });
});

describe("7.4 fixed-amount codes", () => {
  it("02.3 #$20 off once", () => {
    expect(afterDiscountsCents(PLANS.starter, [fixed(20)])).toBe(10900);
    expect(afterDiscountsCents(PLANS.growth, [fixed(20)])).toBe(20900);
    expect(afterDiscountsCents(PLANS.scale, [fixed(20)])).toBe(32900);
  });
  it("02.3 #$150 off once: Starter is $0, never negative (suspicion 8)", () => {
    expect(afterDiscountsCents(PLANS.starter, [fixed(150)])).toBe(0);
    expect(afterDiscountsCents(PLANS.growth, [fixed(150)])).toBe(7900);
    expect(afterDiscountsCents(PLANS.scale, [fixed(150)])).toBe(19900);
  });
});

describe("7.5 the referrer's reward, Growth, default tiers", () => {
  const tiers: ReferralTier[] = [
    { min_active_referrals: 1, discount_type: "percent", discount_value: 10 },
    { min_active_referrals: 3, discount_type: "percent", discount_value: 20 },
    { min_active_referrals: 5, discount_type: "percent", discount_value: 30 },
  ];
  const expected = [22900, 20610, 20610, 18320, 18320, 16030, 16030];
  expected.forEach((bill, n) => {
    it(`03.7 #${n} counted referrals -> ${bill / 100}`, () => {
      const tier = resolveTier(tiers, n);
      const discounts = tier ? [pct(tier.discount_value)] : [];
      expect(afterDiscountsCents(PLANS.growth, discounts)).toBe(bill);
    });
  });
  it("03.7 #'you have saved': three bills at 10% = $68.70", () => {
    expect(3 * (PLANS.growth - afterDiscountsCents(PLANS.growth, [pct(10)]))).toBe(6870);
  });
});

describe("referral counts only after the first paid bill (decided 27 Nov)", () => {
  const trialBill = { status: "paid", amount_paid: 0, billing_reason: "subscription_create" };
  const firstBill = { status: "paid", amount_paid: 16030, billing_reason: "subscription_cycle" };
  it("03.2 #in its trial: not counted, shown as in free trial", () => {
    expect(referralCounts("trialing", [trialBill])).toBe(false);
    expect(referralStanding("trialing", [trialBill])).toBe("in_trial");
  });
  it("03.1 #paid its first bill: counted", () => expect(referralCounts("active", [trialBill, firstBill])).toBe(true));
  it("03.6 #a 100% code: the $0 renewal bill still counts", () =>
    expect(referralCounts("active", [{ status: "paid", amount_paid: 0, billing_reason: "subscription_cycle" }])).toBe(true));
  it("03.3 #trial ended without paying (past_due, nothing paid): never counted", () =>
    expect(referralCounts("past_due", [trialBill, { status: "open", amount_paid: 0, billing_reason: "subscription_cycle" }])).toBe(false));
  it("03.4 #paid, then payment due: still counted", () => expect(referralCounts("past_due", [firstBill])).toBe(true));
  it("03.5 #cancelled or unpaid: stops", () => {
    expect(referralCounts("canceled", [firstBill])).toBe(false);
    expect(referralCounts("unpaid", [firstBill])).toBe(false);
  });
  it("03.7 #3 referrals, one still in trial -> 2 count -> 10%", () => {
    const counted = [referralCounts("active", [firstBill]), referralCounts("active", [firstBill]), referralCounts("trialing", [trialBill])].filter(Boolean).length;
    expect(counted).toBe(2);
  });
});

describe("7.6 two discounts on one subscription", () => {
  it("02.4 #joined with 20%, then the 10% tier", () => {
    expect(afterDiscountsCents(PLANS.starter, [pct(20), pct(10)])).toBe(9288);
    expect(afterDiscountsCents(PLANS.growth, [pct(20), pct(10)])).toBe(16488);
    expect(afterDiscountsCents(PLANS.scale, [pct(20), pct(10)])).toBe(25128);
  });
  it("02.4 #joined with BF30, then the 30% tier: $112.21, not 60% off", () => {
    expect(afterDiscountsCents(PLANS.starter, [pct(30), pct(30)])).toBe(6321);
    expect(afterDiscountsCents(PLANS.growth, [pct(30), pct(30)])).toBe(11221);
    expect(afterDiscountsCents(PLANS.scale, [pct(30), pct(30)])).toBe(17101);
  });
});

describe("7.7 rounding (to the nearest cent, half up)", () => {
  it("02.2 #12.5% off Growth: $28.625 -> $28.63 off -> $200.37", () => expect(afterDiscountsCents(PLANS.growth, [pct(12.5)])).toBe(20037));
  it("02.2 #15% off Starter: $19.35 off -> $109.65", () => expect(afterDiscountsCents(PLANS.starter, [pct(15)])).toBe(10965));
  it("02.2 #33% off Scale: $115.17 off -> $233.83", () => expect(afterDiscountsCents(PLANS.scale, [pct(33)])).toBe(23383));
});

describe("which code wins (decided 27 Nov)", () => {
  it("05.1 #campaign, nothing else -> campaign", () =>
    expect(chooseSignupCode({ campaignCode: "BF30", referralCode: null, linkCode: null, typedCode: null }))
      .toMatchObject({ ok: true, code: "BF30", creditReferralCode: null }));
  it("05.2 #campaign + referral link -> campaign, referrer still credited", () =>
    expect(chooseSignupCode({ campaignCode: "BF30", referralCode: "SUNSET-4821", linkCode: null, typedCode: null }))
      .toMatchObject({ ok: true, code: "BF30", creditReferralCode: "SUNSET-4821" }));
  it("05.3 #campaign + typed other code -> refused", () =>
    expect(chooseSignupCode({ campaignCode: "BF30", referralCode: null, linkCode: null, typedCode: "welcome20" }))
      .toMatchObject({ ok: false, reason: "campaign_applied", code: "BF30" }));
  it("05.3 #campaign + typing the campaign code itself is fine", () =>
    expect(chooseSignupCode({ campaignCode: "BF30", referralCode: null, linkCode: null, typedCode: " bf30 " })).toMatchObject({ ok: true, code: "BF30" }));
  // Ghulam, 29 Nov 2026: a referral link's code is read only.
  it("05.5 #no campaign, referral link, typed another -> refused: the referral is locked", () =>
    expect(chooseSignupCode({ campaignCode: null, referralCode: "SUNSET-4821", linkCode: null, typedCode: "WELCOME20" }))
      .toMatchObject({ ok: false, reason: "referral_locked", code: "SUNSET-4821", source: "referral_link" }));
  it("05.5 #no campaign, referral link, typing the referral code itself is fine", () =>
    expect(chooseSignupCode({ campaignCode: null, referralCode: "SUNSET-4821", linkCode: null, typedCode: " sunset-4821 " }))
      .toMatchObject({ ok: true, code: "SUNSET-4821", source: "referral_link" }));
  it("05.7 #campaign ended -> back to the carried referral", () =>
    expect(chooseSignupCode({ campaignCode: null, referralCode: "SUNSET-4821", linkCode: null, typedCode: null })).toMatchObject({ ok: true, code: "SUNSET-4821" }));
});

describe("campaign windows", () => {
  const bf = { id: "a", starts_at: "2026-11-24T00:00:00Z", ends_at: "2026-12-01T04:59:59Z", status: "scheduled" as const };
  it("04.4 #one minute before, during, one minute after", () => {
    expect(campaignState(bf, Date.parse("2026-11-23T23:59:00Z"))).toBe("scheduled");
    expect(campaignState(bf, Date.parse("2026-11-28T12:00:00Z"))).toBe("running");
    expect(campaignState(bf, Date.parse("2026-12-01T05:00:59Z"))).toBe("ended");
  });
  it("04.6 #stopped early is ended", () => expect(campaignState({ ...bf, status: "stopped" }, Date.parse("2026-11-28T12:00:00Z"))).toBe("ended"));
  it("04.3 #overlap refused, touching allowed, drafts never block", () => {
    expect(overlappingCampaign({ id: "b", starts_at: "2026-11-30T00:00:00Z", ends_at: "2026-12-05T00:00:00Z", status: "scheduled" }, [bf])).toBe(bf);
    expect(overlappingCampaign({ id: "b", starts_at: "2026-12-01T04:59:59Z", ends_at: "2026-12-05T00:00:00Z", status: "scheduled" }, [bf])).toBeNull();
    expect(overlappingCampaign({ id: "b", starts_at: "2026-11-30T00:00:00Z", ends_at: "2026-12-05T00:00:00Z", status: "draft" }, [bf])).toBeNull();
  });
});

import { carryOverMonths, paidBillsCovered as covered } from "../../../../supabase/functions/_shared/platform-promo-money";
describe("suspicion 3: a plan change keeps the bills that are left", () => {
  it("02.10 #BF30 from 25 Nov, trial to 9 Dec; changes plan 20 Dec: 2 bills left (9 Jan, 9 Feb)", () => {
    const r = carryOverMonths(Date.parse("2026-12-20T10:00:00Z"), Date.parse("2027-01-09T15:00:00Z"), Date.parse("2027-02-25T15:00:00Z"));
    expect(r).toEqual({ bills: 2, months: 2 });
  });
  it("02.10 #changes plan after the last discounted bill: nothing to carry", () =>
    expect(carryOverMonths(Date.parse("2027-02-20T10:00:00Z"), Date.parse("2027-03-09T15:00:00Z"), Date.parse("2027-02-25T15:00:00Z"))).toEqual({ bills: 0, months: 0 }));
  it("02.10 #the new coupon covers exactly the bills left, for many dates", () => {
    for (const now of ["2026-12-01", "2026-12-31", "2027-01-30", "2027-01-31"]) {
      const nowMs = Date.parse(`${now}T10:00:00Z`);
      const next = Date.parse("2027-01-31T10:00:00Z") > nowMs ? Date.parse("2027-01-31T10:00:00Z") : Date.parse("2027-02-28T10:00:00Z");
      const end = Date.parse("2027-04-15T10:00:00Z");
      const r = carryOverMonths(nowMs, next, end);
      expect(covered(nowMs, (next - nowMs) / 86_400_000, r.months)).toBe(r.bills);
    }
  });
});

// Ghulam, 29 Nov 2026: "if somebody comes after 3 months then they will be
// considered new, hence the referral code will be applied." The 3 months run
// from the day the last subscription ended.
import { countsAsNewCompany, newCompanyStatus } from "../../../../supabase/functions/_shared/platform-promo-money";
describe("a returning company is new again after 3 months (decided 29 Nov)", () => {
  const at = (iso: string) => Date.parse(iso);
  const ended = (iso: string) => ({ status: "canceled", ended_at: iso });
  it("03.10 #never subscribed -> new", () => expect(newCompanyStatus([], at("2027-03-01T00:00:00Z"))).toBe("new"));
  it("03.10 #only a declined card's residue -> still new", () =>
    expect(newCompanyStatus([{ status: "incomplete_expired" }], at("2027-03-01T00:00:00Z"))).toBe("new"));
  it("03.10 #a live subscription -> not new", () =>
    expect(newCompanyStatus([{ status: "active" }], at("2027-03-01T00:00:00Z"))).toBe("live"));
  it("03.10 #ended 10 Jan, back 9 Apr (one day short of 3 months) -> back too soon", () =>
    expect(newCompanyStatus([ended("2027-01-10T12:00:00Z")], at("2027-04-09T12:00:00Z"))).toBe("back_too_soon"));
  it("03.10 #ended 10 Jan, back 10 Apr (exactly 3 months) -> new again", () =>
    expect(newCompanyStatus([ended("2027-01-10T12:00:00Z")], at("2027-04-10T12:00:00Z"))).toBe("new_again"));
  it("03.10 #ended 30 Nov, back 28 Feb (month-end: 3 months is 28 Feb) -> new again", () =>
    expect(newCompanyStatus([ended("2026-11-30T12:00:00Z")], at("2027-02-28T12:00:00Z"))).toBe("new_again"));
  it("03.10 #the LAST end counts: ended twice, the later one under 3 months ago -> back too soon", () =>
    expect(newCompanyStatus([ended("2026-06-01T00:00:00Z"), ended("2027-02-01T00:00:00Z")], at("2027-03-15T00:00:00Z"))).toBe("back_too_soon"));
  it("03.10 #canceled_at stands in when ended_at is missing", () =>
    expect(newCompanyStatus([{ status: "canceled", canceled_at: "2027-01-01T00:00:00Z" }], at("2027-04-02T00:00:00Z"))).toBe("new_again"));
  it("03.10 #an ended subscription with no date at all is not provably 3 months ago", () =>
    expect(newCompanyStatus([{ status: "canceled" }], at("2030-01-01T00:00:00Z"))).toBe("back_too_soon"));
  it("03.10 #only new and new_again may use a new-companies-only code", () => {
    expect(countsAsNewCompany("new")).toBe(true);
    expect(countsAsNewCompany("new_again")).toBe(true);
    expect(countsAsNewCompany("live")).toBe(false);
    expect(countsAsNewCompany("back_too_soon")).toBe(false);
  });
});
