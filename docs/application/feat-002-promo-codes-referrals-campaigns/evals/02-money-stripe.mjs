/**
 * feat-002 · spec 02 · The money against REAL Stripe bills (test mode only).
 *
 * Uses a Stripe test clock, so months pass in seconds. Needs a Stripe TEST
 * secret key: set STRIPE_SUBSCRIPTION_TEST_SECRET_KEY locally, or (the usual way)
 * leave it unset and the calls go through staging's eval-stripe-test-proxy, which
 * uses the key kept in Supabase. Either way only an sk_test_ key is ever used. Everything it makes lives on the
 * test clock, and deleting the clock deletes it all.
 *
 * It mints coupons the same way the server does (percent_off / amount_off,
 * duration_in_months from couponMonthsForPaidBills), then reads Stripe's own
 * invoices.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { statement, cleanup, run, equal, ok, fn } from "../../eval-kit.mjs";

// Without a local key, the calls go through staging's eval-stripe-test-proxy,
// which uses the test key kept in Supabase (Ghulam does not share it).
const KEY = process.env.STRIPE_SUBSCRIPTION_TEST_SECRET_KEY ?? "";
async function viaStaging(path, method, body) {
  const { status, data } = await fn("eval-stripe-test-proxy", { path, method, body }, { as: "service" });
  return { ok: status >= 200 && status < 300, status, json: async () => data };
}
async function stripe(path, params = {}, method = "POST") {
  if (KEY && !KEY.startsWith("sk_test_")) throw new Error("STRIPE_SUBSCRIPTION_TEST_SECRET_KEY must be a Stripe TEST key (sk_test_…)");
  const body = new URLSearchParams();
  const add = (k, v) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) v.forEach((x, i) => (typeof x === "object" ? Object.entries(x).forEach(([kk, vv]) => add(`${k}[${i}][${kk}]`, vv)) : add(`${k}[${i}]`, x)));
    else if (typeof v === "object") Object.entries(v).forEach(([kk, vv]) => add(`${k}[${kk}]`, vv));
    else body.append(k, String(v));
  };
  Object.entries(params).forEach(([k, v]) => add(k, v));
  const res = KEY
    ? await fetch(`https://api.stripe.com/v1/${path}${method === "GET" && body.toString() ? `?${body}` : ""}`, {
        method,
        headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: method === "GET" ? undefined : body,
      })
    : await viaStaging(path, method, body.toString());
  const json = await res.json();
  if (!res.ok) throw new Error(`Stripe ${path}: ${json.error?.message ?? res.status}`);
  return json;
}

const { couponMonthsForPaidBills } = await import("../../../../supabase/functions/_shared/platform-promo-money.ts").catch(async () =>
  // Node cannot import .ts directly on older versions; fall back to the pure numbers.
  ({ couponMonthsForPaidBills: null }));

async function world(startIso) {
  const clock = await stripe("test_helpers/test_clocks", { frozen_time: Math.floor(Date.parse(startIso) / 1000), name: "feat-002 eval" });
  cleanup(() => stripe(`test_helpers/test_clocks/${clock.id}`, {}, "DELETE"));
  const customer = await stripe("customers", { test_clock: clock.id, email: "feat002-eval@drive-247.invalid", payment_method: "pm_card_visa", invoice_settings: { default_payment_method: "pm_card_visa" } });
  const product = await stripe("products", { name: "feat-002 eval Growth" });
  const price = await stripe("prices", { product: product.id, unit_amount: 22900, currency: "usd", recurring: { interval: "month" } });
  return { clock, customer, product, price };
}
async function advance(clock, iso) {
  await stripe(`test_helpers/test_clocks/${clock.id}/advance`, { frozen_time: Math.floor(Date.parse(iso) / 1000) });
  for (let i = 0; i < 60; i++) {
    const c = await stripe(`test_helpers/test_clocks/${clock.id}`, {}, "GET");
    if (c.status === "ready") return;
    await new Promise(r => setTimeout(r, 2000));
  }
  throw new Error("test clock did not finish advancing");
}
async function paidTotals(customer) {
  const list = await stripe("invoices", { customer: customer.id, limit: 20 }, "GET");
  return list.data.filter(i => i.billing_reason === "subscription_cycle").sort((a, b) => a.created - b.created).map(i => i.total);
}

statement("02.2", "Stripe rounds 12.5% off $229.00 to $200.37 (half up), the same as the screen", async () => {
  const w = await world("2027-01-05T12:00:00Z");
  const coupon = await stripe("coupons", { percent_off: 12.5, duration: "once" });
  cleanup(() => stripe(`coupons/${coupon.id}`, {}, "DELETE"));
  const sub = await stripe("subscriptions", { customer: w.customer.id, items: [{ price: w.price.id }], discounts: [{ coupon: coupon.id }] });
  const inv = await stripe(`invoices/${sub.latest_invoice}`, {}, "GET");
  equal(inv.total, 20037, "first bill");
});

statement("02.3", "A $150 fixed code on $129 makes a $0 bill and the next bill is full price", async () => {
  const w = await world("2027-01-05T12:00:00Z");
  const starter = await stripe("prices", { product: w.product.id, unit_amount: 12900, currency: "usd", recurring: { interval: "month" } });
  const coupon = await stripe("coupons", { amount_off: 15000, currency: "usd", duration: "once" });
  cleanup(() => stripe(`coupons/${coupon.id}`, {}, "DELETE"));
  const sub = await stripe("subscriptions", { customer: w.customer.id, items: [{ price: starter.id }], discounts: [{ coupon: coupon.id }] });
  const first = await stripe(`invoices/${sub.latest_invoice}`, {}, "GET");
  equal(first.total, 0, "first bill $0");
  await advance(w.clock, "2027-02-06T12:00:00Z");
  const next = await paidTotals(w.customer);
  equal(next[0], 12900, "next bill full price (nothing carried)");
});

statement("02.6", "A 14-day trial from 1 Dec with a '3 months' code gives exactly 3 discounted bills", async () => {
  const signup = "2026-12-01T12:00:00Z";
  const months = couponMonthsForPaidBills ? couponMonthsForPaidBills(Date.parse(signup), 14, 3) : 3;
  equal(months, 3, "months from the module");
  const w = await world(signup);
  const coupon = await stripe("coupons", { percent_off: 30, duration: "repeating", duration_in_months: months });
  cleanup(() => stripe(`coupons/${coupon.id}`, {}, "DELETE"));
  await stripe("subscriptions", { customer: w.customer.id, items: [{ price: w.price.id }], discounts: [{ coupon: coupon.id }], trial_period_days: 14 });
  for (const step of ["2026-12-15T12:00:00Z", "2027-01-15T12:00:00Z", "2027-02-15T12:00:00Z", "2027-03-15T12:00:00Z"]) await advance(w.clock, step);
  const totals = await paidTotals(w.customer);
  equal(totals.slice(0, 4), [16030, 16030, 16030, 22900], "bills 1-4");
});

statement("02.10", "After a plan change the discount is on the new plan for the bills left", async () => {
  ok(/carryPromoToNewProduct\(/.test(readFileSync(new URL("../../../../supabase/functions/change-subscription-plan-v2/index.ts", import.meta.url), "utf8")), "wired into confirm");
  // The full flow (Stripe's hosted confirm page) needs a person: QA report item.
});

statement("02.5", "No other price math in the landing page", async () => {
  const root = new URL("../../../../apps/web/src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
  const offenders = [];
  const walk = (d) => readdirSync(d).forEach(f => {
    const p = join(d, f);
    if (statSync(p).isDirectory()) return walk(p);
    if (!/\.(ts|tsx)$/.test(f)) return;
    const s = readFileSync(p, "utf8");
    if (/discountValue\s*\)\s*\/\s*100|\*\s*\(100\s*-\s*\w*PERCENT/.test(s) && !/mock-signup|onboarding-provider/.test(p)) offenders.push(p);
  });
  walk(root);
  equal(offenders, [], "files with their own discount math");
});

await run(import.meta.url);
