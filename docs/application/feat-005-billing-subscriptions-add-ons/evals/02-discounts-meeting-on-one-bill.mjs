/**
 * feat-005 · spec 02 · Discounts meeting on one bill, on REAL Stripe test invoices.
 *
 * Every Stripe call goes through staging's eval-stripe-test-proxy, which holds
 * the test key in Supabase (only sk_test_ is ever used). Each case lives on its
 * own test clock; deleting the clock deletes its customer and subscription.
 * Coupons, prices and products are removed or archived by cleanup.
 */
import { readFileSync } from "node:fs";
import { statement, cleanup, run, fn, sql, signIn, LOGINS, equal, ok } from "../../eval-kit.mjs";

const TAG = `f005${Date.now().toString(36)}`;

async function stripe(path, params = {}, method = "POST") {
  const body = new URLSearchParams();
  const add = (k, v) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) v.forEach((x, i) => (typeof x === "object" ? Object.entries(x).forEach(([kk, vv]) => add(`${k}[${i}][${kk}]`, vv)) : add(`${k}[${i}]`, x)));
    else if (typeof v === "object") Object.entries(v).forEach(([kk, vv]) => add(`${k}[${kk}]`, vv));
    else body.append(k, String(v));
  };
  Object.entries(params).forEach(([k, v]) => add(k, v));
  const { status, data } = await fn("eval-stripe-test-proxy", { path, method, body: body.toString() }, { as: "service" });
  if (status >= 300) throw new Error(`Stripe ${path}: ${data?.error?.message ?? status}`);
  return data;
}

// One plan product and one add-on product for the whole run.
let plan, addOn;
async function catalog() {
  if (plan) return;
  const planProduct = await stripe("products", { name: `feat-005 eval plan ${TAG}` });
  cleanup(() => stripe(`products/${planProduct.id}`, { active: false }));
  const addOnProduct = await stripe("products", { name: `feat-005 eval add-on ${TAG}` });
  cleanup(() => stripe(`products/${addOnProduct.id}`, { active: false }));
  const price = (product, cents) => stripe("prices", { product, unit_amount: cents, currency: "usd", recurring: { interval: "month" } });
  plan = { product: planProduct.id, growth: (await price(planProduct.id, 22900)).id, starter: (await price(planProduct.id, 12900)).id, scale: (await price(planProduct.id, 34900)).id };
  addOn = { product: addOnProduct.id, price: (await price(addOnProduct.id, 2000)).id };
}

let n = 0;
/** A coupon on the plan product only, like every Drive247 coupon. `tier` gives it the reward's id prefix. */
async function coupon({ percent, dollars, tier = false, duration = "forever" }) {
  const id = `${tier ? "d247-ref-tier-" : "f005-"}${TAG}-${++n}`;
  const c = await stripe("coupons", {
    id,
    ...(percent !== undefined ? { percent_off: percent } : { amount_off: Math.round(dollars * 100), currency: "usd" }),
    duration,
    applies_to: { products: [plan.product] },
  });
  cleanup(() => stripe(`coupons/${c.id}`, {}, "DELETE"));
  return c.id;
}

/** A subscription billed today (no trial) with these discounts in this order; returns its first invoice. */
async function billWith(priceId, couponIds, { withAddOn = false } = {}) {
  await catalog();
  const clock = await stripe("test_helpers/test_clocks", { frozen_time: Math.floor(Date.parse("2027-01-05T12:00:00Z") / 1000), name: `feat-005 ${TAG}` });
  cleanup(() => stripe(`test_helpers/test_clocks/${clock.id}`, {}, "DELETE"));
  const customer = await stripe("customers", { test_clock: clock.id, email: `nobody+${TAG}@drive-247.invalid`, payment_method: "pm_card_visa", invoice_settings: { default_payment_method: "pm_card_visa" } });
  const items = [{ price: priceId }];
  if (withAddOn) items.push({ price: addOn.price });
  const sub = await stripe("subscriptions", { customer: customer.id, items, discounts: couponIds.map(c => ({ coupon: c })) });
  const invoice = await stripe(`invoices/${sub.latest_invoice}`, {}, "GET");
  return { sub, invoice };
}

const lineTotal = (invoice, priceId) => {
  const l = invoice.lines.data.find(x => (x.pricing?.price_details?.price ?? x.price?.id) === priceId);
  return l ? l.amount - (l.discount_amounts ?? []).reduce((s, d) => s + d.amount, 0) : null;
};

statement("02.5", "A signup promo (30%) and the referral reward on one subscription: plan − 30%, then − the level's percent of what is left (M8)", async () => {
  await catalog();
  const g = await billWith(plan.growth, [await coupon({ percent: 30 }), await coupon({ percent: 10, tier: true })]);
  equal(g.invoice.total, 14427, "Growth, BF30 then 10% (row 2)");
  const s = await billWith(plan.starter, [await coupon({ percent: 30 }), await coupon({ percent: 20, tier: true })]);
  equal(s.invoice.total, 7224, "Starter, BF30 then 20% (row 3)");
  const c = await billWith(plan.scale, [await coupon({ percent: 30 }), await coupon({ percent: 30, tier: true })]);
  equal(c.invoice.total, 17101, "Scale, BF30 then 30% (row 4)");
});

statement("02.8", "A Stripe invoice built from the same discounts equals the money module to the cent", async () => {
  await catalog();
  const r5 = await billWith(plan.growth, [await coupon({ percent: 30 }), await coupon({ dollars: 20, duration: "once" }), await coupon({ percent: 10, tier: true })]);
  equal(r5.invoice.total, 12627, "row 5: BF30, admin $20, reward 10%");
  const r6 = await billWith(plan.growth, [await coupon({ percent: 30 }), await coupon({ percent: 10, duration: "once" }), await coupon({ percent: 10, tier: true })]);
  equal(r6.invoice.total, 12984, "row 6: BF30, leave 10%, reward 10%");
  const r7 = await billWith(plan.growth, [await coupon({ dollars: 20, duration: "once" }), await coupon({ percent: 10, tier: true })]);
  equal(r7.invoice.total, 18810, "row 7: admin $20 then reward 10%");
  const r10 = await billWith(plan.starter, [await coupon({ dollars: 38.55, duration: "once" }), await coupon({ percent: 10, tier: true })]);
  equal(r10.invoice.total, 8140, "row 10: the half cent rounds up");
  const r11 = await billWith(plan.growth, [await coupon({ percent: 30 }), await coupon({ dollars: 20, duration: "once" }), await coupon({ percent: 10, duration: "once" }), await coupon({ percent: 20, tier: true })]);
  equal(r11.invoice.total, 10102, "row 11: four discounts");
});

statement("02.6", "A fixed discount larger than what is left makes the bill $0, never below", async () => {
  await catalog();
  const r = await billWith(plan.starter, [await coupon({ dollars: 150, duration: "once" }), await coupon({ percent: 10, tier: true })]);
  equal(r.invoice.total, 0, "row 9");
  ok((r.invoice.ending_balance ?? 0) === 0, "no credit carried to the next bill");
});

statement("02.7", "With an add-on on the bill, the reward and a plan-only promo touch the plan line only (M4)", async () => {
  await catalog();
  const r = await billWith(plan.growth, [await coupon({ percent: 10, tier: true })], { withAddOn: true });
  equal(r.invoice.total, 22610, "row 8 total");
  equal(lineTotal(r.invoice, addOn.price), 2000, "add-on line billed in full");
});

statement("02.4", "Admin one-off, leave offer and loyalty reward are inserted before the referral reward, keeping every other discount", async () => {
  const read = (p) => readFileSync(new URL(`../../../../supabase/functions/${p}`, import.meta.url), "utf8");
  for (const f of ["apply-subscription-discount-v2/index.ts", "accept-retention-offer/index.ts", "tenure-rewards-run/index.ts"]) {
    ok(/discounts:\s*\[\.\.\.others,\s*\{\s*coupon:\s*coupon\.id\s*\},\s*\.\.\.tiers\]/.test(read(f)), `${f} builds [...others, mine, ...tiers]`);
  }
});

statement("02.9", "A plan change with a promotion code keeps the referral reward and the running signup discount", async () => {
  // Through the real change-subscription-plan-v2 (fixed 30 Nov, feat-005 F1):
  // "session" with a code, the change Stripe's confirm page makes, then "confirm".
  await catalog();
  const promoCoupon = await coupon({ percent: 15, duration: "once" });
  const promo = await stripe("promotion_codes", { promotion: { type: "coupon", coupon: promoCoupon }, code: `F5${TAG}`.toUpperCase().slice(0, 20) });
  cleanup(() => stripe(`promotion_codes/${promo.id}`, { active: false }));
  const bf = await coupon({ percent: 30 });
  const tier = await coupon({ percent: 10, tier: true });
  const { sub } = await billWith(plan.growth, [bf, tier]);

  const [t] = await sql(`insert into tenants (slug, company_name, status, tenant_type, contact_email, subscription_stripe_mode, subscription_account)
    values ('${TAG}-plan', 'Eval plan change', 'active', 'test', 'nobody+${TAG}@drive-247.invalid', 'test', 'uae') returning id`);
  await sql(`insert into tenant_subscriptions (tenant_id, stripe_subscription_id, stripe_customer_id, status, stripe_account, amount, currency)
    values ('${t.id}', '${sub.id}', '${sub.customer}', 'active', 'uae', 22900, 'usd')`);
  cleanup(async () => {
    await sql(`delete from subscription_plans where tenant_id = '${t.id}'`);
    await sql(`delete from tenant_subscriptions where tenant_id = '${t.id}'`);
    await sql(`delete from tenants where id = '${t.id}'`);
  });
  const token = await signIn(LOGINS.admin);

  const s = await fn("change-subscription-plan-v2", { tenantId: t.id, action: "session", planKey: "scale_2", promoCode: promo.code, returnUrl: "https://example.invalid/back" }, { as: token });
  equal(s.status, 200, `session (${JSON.stringify(s.data).slice(0, 200)})`);
  const parked = await stripe(`subscriptions/${sub.id}`, { "expand[]": "discounts" }, "GET");
  equal(parked.metadata?.d247_pending_plan_promo, promo.id, "the code is parked, not sent to the page");
  equal(parked.discounts.length, 2, "nothing changed on the subscription yet");

  // What Stripe's confirm page does now: the price, and no discount list.
  await stripe(`subscriptions/${sub.id}`, { items: [{ id: sub.items.data[0].id, price: parked.metadata.d247_pending_plan_price }], proration_behavior: "none" });
  const c = await fn("change-subscription-plan-v2", { tenantId: t.id, action: "confirm", planKey: "scale_2" }, { as: token });
  equal([c.status, c.data?.changed, c.data?.promoAdded], [200, true, true], `confirm (${JSON.stringify(c.data).slice(0, 200)})`);

  const after = await stripe(`subscriptions/${sub.id}`, { "expand[]": "discounts" }, "GET");
  const kept = (after.discounts ?? []).map(d => d.coupon?.id ?? d.source?.coupon?.id ?? d.source?.coupon);
  ok(kept.includes(bf), `signup discount kept (on it now: ${kept.join(", ")})`);
  ok(kept.includes(promoCoupon), "the new code added");
  equal(kept[kept.length - 1], tier, "the referral reward kept, last");
  equal(after.metadata?.d247_pending_plan_promo ?? "", "", "the parked code is cleared");
});

await run(import.meta.url);
