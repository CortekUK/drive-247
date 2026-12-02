/**
 * feat-019 · spec 02 · Which code a returning signup gets. The rule is
 * keepEarlierCode in supabase/functions/_shared/platform-promo-money.ts.
 */
import { describe, expect, it } from "vitest";
import {
  codeValueCents,
  keepEarlierCode,
  type CodeTerms,
  type KeptCode,
} from "../../../../supabase/functions/_shared/platform-promo-money";

const NOW = Date.parse("2026-12-05T12:00:00Z");
const DAY = 86_400_000;
const pct = (value: number, months: number | null = 3, duration: CodeTerms["duration"] = "repeating"): CodeTerms => ({
  discountType: "percent", discountValue: value, duration, durationMonths: months,
});
const BF30 = pct(30);
const NEWYEAR20 = pct(20);
const kept = (o: Partial<KeptCode> = {}): KeptCode => ({
  terms: BF30, trialEndsMs: NOW + 7 * DAY, awaitingCard: true, usable: true, ...o,
});

describe("02.7 what a code is worth on a plan", () => {
  const rows: Array<[string, number, CodeTerms, number]> = [
    ["BF30 on Growth: 3 x $68.70", 22900, BF30, 20610],
    ["NEWYEAR20 on Growth: 3 x $45.80", 22900, NEWYEAR20, 13740],
    ["NEWYEAR20 on Starter: 3 x $25.80", 12900, NEWYEAR20, 7740],
    ["NEWYEAR20 on Scale: 3 x $69.80", 34900, NEWYEAR20, 20940],
    ["50% once on Growth: 1 x $114.50", 22900, pct(50, null, "once"), 11450],
    ["10% forever on Growth: counted over 12 bills", 22900, pct(10, null, "forever"), 27480],
    ["$50 once on Starter", 12900, { discountType: "fixed", discountValue: 50, duration: "once", durationMonths: null }, 5000],
  ];
  for (const [what, amount, terms, cents] of rows) {
    it(`02.7 ${what}`, () => expect(codeValueCents(amount, terms)).toBe(cents));
  }
});

describe("02.2-02.6 the rule", () => {
  const rows: Array<[string, KeptCode | null, CodeTerms | null, boolean]> = [
    ["02.2 BF30 no-card signup during New Year keeps BF30", kept(), NEWYEAR20, true],
    ["02.2 ...after New Year too (no code now)", kept(), null, true],
    ["02.3 an earlier 10% code loses to NEWYEAR20", kept({ terms: pct(10) }), NEWYEAR20, false],
    ["02.3 a tie keeps what they have", kept({ terms: pct(20) }), NEWYEAR20, true],
    ["02.5 the trial has ended: today's code", kept({ trialEndsMs: NOW - 1 }), NEWYEAR20, false],
    ["02.5 ends exactly now: today's code", kept({ trialEndsMs: NOW }), NEWYEAR20, false],
    ["02.5 no trial end known: today's code", kept({ trialEndsMs: null }), NEWYEAR20, false],
    ["02.5 card already added: not this rule", kept({ awaitingCard: false }), NEWYEAR20, false],
    ["02.5 code switched off in super admin", kept({ usable: false }), NEWYEAR20, false],
    ["02.6 nothing earlier: today's code", null, NEWYEAR20, false],
  ];
  for (const [what, k, chosen, keep] of rows) {
    it(what, () => expect(keepEarlierCode(22900, k, chosen, NOW)).toBe(keep));
  }
  it("02.3 on every plan, 30% beats 20% and 10% loses to 20%", () => {
    for (const amount of [12900, 22900, 34900]) {
      expect(keepEarlierCode(amount, kept(), NEWYEAR20, NOW)).toBe(true);
      expect(keepEarlierCode(amount, kept({ terms: pct(10) }), NEWYEAR20, NOW)).toBe(false);
    }
  });
});
