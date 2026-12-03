// feat-017 · The monthly "your results" email (Bryan's document, item 11). Pure rules, no imports, so
// Vitest runs every row (docs/application/feat-017-monthly-results/evals).
//
// "Money you kept" is the SAME figure as the portal's Insights receipt
// (apps/portal/src/app/(dashboard)/insights/_money-model.ts, receiptFor):
//   kept = tookIn − gaveBack − neverYours − spent  ≡  operating revenue − operating cost − refunds
// with the same buckets (Revenue side: Tax, Extension Tax and Security Deposit are pass-through, the
// rest earnings; Cost side: Acquisition and Disposal are fleet investment, the rest operating cost),
// the company's own category rules (insights_category_rules) and its single-entry corrections
// (insights_entry_adjustments: left out, or a corrected amount).

export type Bucket = "operating_revenue" | "non_revenue" | "operating_cost" | "capital_cost";
export type Rule = Bucket | "ignored";

const NON_REVENUE = new Set(["Tax", "Extension Tax", "Security Deposit"]);
const CAPITAL = new Set(["Acquisition", "Disposal"]);
const ALLOWED: Record<string, Rule[]> = {
  Revenue: ["operating_revenue", "non_revenue", "ignored"],
  Cost: ["operating_cost", "capital_cost", "ignored"],
};

export function classify(side: string | null, category: string | null, rules: Map<string, Rule>): Bucket | null {
  const rule = rules.get(`${side ?? ""}:${category ?? ""}`);
  if (rule && ALLOWED[side ?? ""]?.includes(rule)) return rule === "ignored" ? null : rule;
  if (side === "Revenue") return NON_REVENUE.has(category ?? "") ? "non_revenue" : "operating_revenue";
  if (side === "Cost") return CAPITAL.has(category ?? "") ? "capital_cost" : "operating_cost";
  return null;
}

const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

export interface Adjustment { excluded: boolean; amount: number | null }

/** The share a car-sharing marketplace typically keeps from the host's earnings, for the comparison. */
export const MARKETPLACE_SHARE = 0.25;

export function monthTotals(a: {
  entries: { id: string; side: string | null; category: string | null; amount: unknown }[];
  refunds: { id: string; refund_amount: unknown }[];
  rules: Map<string, Rule>;
  adjustments: Map<string, Adjustment>;
}) {
  let revenue = 0, passThrough = 0, spent = 0;
  for (const e of a.entries) {
    const adj = a.adjustments.get(e.id);
    if (adj?.excluded) continue;
    const amount = adj?.amount != null ? adj.amount : num(e.amount);
    const b = classify(e.side, e.category, a.rules);
    if (b === "operating_revenue") revenue += amount;
    else if (b === "non_revenue") passThrough += amount;
    else if (b === "operating_cost") spent += amount;
  }
  let gaveBack = 0;
  for (const r of a.refunds) {
    const adj = a.adjustments.get(r.id);
    if (adj?.excluded) continue;
    gaveBack += adj?.amount != null ? adj.amount : num(r.refund_amount);
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  const tookIn = revenue + passThrough;
  const kept = tookIn - gaveBack - passThrough - spent;
  return {
    tookIn: round(tookIn),
    revenue: round(revenue),
    gaveBack: round(gaveBack),
    spent: round(spent),
    kept: round(kept),
    /** What a marketplace keeping MARKETPLACE_SHARE of the earnings would have taken. */
    marketplaceFees: round(Math.max(0, revenue) * MARKETPLACE_SHARE),
  };
}

export interface SuggestionFacts {
  carsWithoutPhotos: number;
  sitePublished: boolean;
  stripeConnected: boolean;
  localPages: number;
  reviewLinkSet: boolean;
}

/** One suggestion, the most useful first. Null when there is nothing obvious to suggest. */
export function suggestion(f: SuggestionFacts): { text: string; path: string } | null {
  if (!f.stripeConnected) return { text: "Connect Stripe so renters can pay online when they book.", path: "/settings?tab=payments" };
  if (f.carsWithoutPhotos > 0) return { text: `Add photos to your ${f.carsWithoutPhotos} car${f.carsWithoutPhotos === 1 ? "" : "s"} without them. Cars with photos get far more bookings.`, path: "/vehicles" };
  if (!f.sitePublished) return { text: "Publish your booking website so renters can find you.", path: "/website" };
  if (f.localPages === 0) return { text: "Add a local page for the city you serve, so renters searching there find you on Google.", path: "/website?tab=settings" };
  if (!f.reviewLinkSet) return { text: "Add your Google review link so every renter is asked for a review.", path: "/website?tab=settings" };
  return null;
}

/** "November 2026" for the month that has just ended, from any date in the month after it. */
export function previousMonth(now: Date): { from: string; to: string; label: string } {
  const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { from: iso(first), to: iso(last), label: first.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) };
}
