/**
 * feat-005 · spec 01 · The referral reward on the bill. Runs on STAGING.
 *
 * A referrer company gets a REAL Stripe test subscription (on a test clock, no
 * trial), its referred companies are staging rows, and the real referral-engine
 * is run for the referrer only. Then Stripe's own subscription and invoices are
 * read. Stripe calls go through staging's eval-stripe-test-proxy (sk_test_ only).
 * Everything made is removed: rows, the clock (with its customer and
 * subscription), products and prices.
 */
import { statement, cleanup, run, sql, fn, signIn, LOGINS, equal, ok } from "../../eval-kit.mjs";

const TAG = `f5r${Date.now().toString(36)}`;
const TIER = "d247-ref-tier-";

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

async function company(name, status, paid) {
  const [t] = await sql(`insert into tenants (slug, company_name, status, tenant_type, contact_email, subscription_stripe_mode, subscription_account)
    values ('${TAG}-${name}', 'Eval ${name}', 'active', 'test', 'nobody+${TAG}-${name}@drive-247.invalid', 'test', 'uae') returning id`);
  const [s] = await sql(`insert into tenant_subscriptions (tenant_id, stripe_subscription_id, stripe_customer_id, status, stripe_account, amount, currency)
    values ('${t.id}', 'sub_${TAG}_${name}', 'cus_${TAG}_${name}', '${status}', 'uae', 22900, 'usd') returning id`);
  if (paid) {
    await sql(`insert into tenant_subscription_invoices (tenant_id, subscription_id, stripe_invoice_id, status, amount_due, amount_paid, currency, billing_reason, paid_at)
      values ('${t.id}', '${s.id}', 'in_${TAG}_${name}', 'paid', 22900, 22900, 'usd', 'subscription_cycle', now())`);
  }
  cleanup(async () => {
    await sql(`delete from referral_savings where tenant_id = '${t.id}'`);
    await sql(`delete from tenant_referral_settings where tenant_id = '${t.id}'`);
    await sql(`delete from referrals where referred_tenant_id = '${t.id}' or referrer_tenant_id = '${t.id}'`);
    await sql(`delete from referral_tier_state where tenant_id = '${t.id}'`);
    await sql(`delete from tenant_subscription_invoices where tenant_id = '${t.id}'`);
    await sql(`delete from tenant_subscriptions where tenant_id = '${t.id}'`);
    await sql(`delete from referral_events where tenant_id = '${t.id}'`);
    await sql(`delete from referral_subscription_scans where tenant_id = '${t.id}'`);
    await sql(`delete from promo_code_redemptions where tenant_id = '${t.id}'`);
    await sql(`delete from platform_promo_codes where owner_tenant_id = '${t.id}'`);
    await sql(`delete from tenants where id = '${t.id}'`);
  });
  return { id: t.id, subRow: s.id };
}

async function refer(referrer, referred) {
  await sql(`insert into referrals (referrer_tenant_id, referred_tenant_id, referrer_name_snapshot, referred_name_snapshot, source, status, referee_discount_applied, attributed_at)
    values ('${referrer}', '${referred}', 'Eval referrer', 'Eval referred', 'manual', 'active', false, now() - interval '40 days')`);
}

let engineToken;
async function engine(tenantId) {
  engineToken ??= await signIn(LOGINS.admin);
  const r = await fn("referral-engine", { tenantId }, { as: engineToken });
  if (r.status !== 200 || (r.data?.errors ?? []).length) throw new Error(`engine: ${JSON.stringify(r.data).slice(0, 300)}`);
  return r.data;
}

async function discountsOf(subId) {
  const s = await stripe(`subscriptions/${subId}`, { "expand[]": "discounts" }, "GET");
  return (s.discounts ?? []).map(d => ({ id: d.id, coupon: d.coupon?.id ?? d.source?.coupon?.id ?? d.source?.coupon }));
}
const tiersOn = (list) => list.filter(d => d.coupon?.startsWith(TIER));

// ── the world: a referrer on Growth with a real Stripe subscription ──────────
let A, sub, clock, growth, scale, admin;
const referred = [];
async function world() {
  if (A) return;
  A = await company("referrer", "active", null);
  const planProduct = await stripe("products", { name: `feat-005 eval Growth ${TAG}` });
  cleanup(() => stripe(`products/${planProduct.id}`, { active: false }));
  const scaleProduct = await stripe("products", { name: `feat-005 eval Scale ${TAG}` });
  cleanup(() => stripe(`products/${scaleProduct.id}`, { active: false }));
  growth = await stripe("prices", { product: planProduct.id, unit_amount: 22900, currency: "usd", recurring: { interval: "month" } });
  scale = await stripe("prices", { product: scaleProduct.id, unit_amount: 34900, currency: "usd", recurring: { interval: "month" } });
  clock = await stripe("test_helpers/test_clocks", { frozen_time: Math.floor(Date.parse("2027-01-05T12:00:00Z") / 1000), name: `feat-005 ${TAG}` });
  cleanup(() => stripe(`test_helpers/test_clocks/${clock.id}`, {}, "DELETE"));
  const customer = await stripe("customers", { test_clock: clock.id, email: `nobody+${TAG}@drive-247.invalid`, payment_method: "pm_card_visa", invoice_settings: { default_payment_method: "pm_card_visa" } });
  // A discount that is not the reward, put on first: it must survive every run, in front.
  const adminCoupon = await stripe("coupons", { amount_off: 2000, currency: "usd", duration: "forever", applies_to: { products: [planProduct.id] } });
  cleanup(() => stripe(`coupons/${adminCoupon.id}`, {}, "DELETE"));
  admin = adminCoupon.id;
  sub = await stripe("subscriptions", { customer: customer.id, items: [{ price: growth.id }], discounts: [{ coupon: admin }] });
  await sql(`update tenant_subscriptions set stripe_subscription_id = '${sub.id}', stripe_customer_id = '${customer.id}' where tenant_id = '${A.id}'`);
  // So the engine does not treat the referrer's own subscription as a new redemption.
  await sql(`insert into referral_subscription_scans (stripe_subscription_id, tenant_id, scanned_at) values ('${sub.id}', '${A.id}', now()) on conflict do nothing`);
}
async function addCounted(k) {
  for (let i = 0; i < k; i++) {
    const c = await company(`paid${referred.length}`, "active", true);
    await refer(A.id, c.id);
    referred.push(c);
  }
}

statement("01.3", "A referrer at level 1 has exactly one tier discount, for its level and plan", async () => {
  await world();
  await addCounted(1);
  await engine(A.id);
  const t = tiersOn(await discountsOf(sub.id));
  equal(t.length, 1, "tier discounts");
  ok(t[0].coupon.startsWith(`${TIER}pct-10-`), `10% coupon (${t[0].coupon})`);
});

statement("01.2", "The reward coupon is forever, on the plan product only, and reused for the same level and plan", async () => {
  const [t] = tiersOn(await discountsOf(sub.id));
  const c = await stripe(`coupons/${t.coupon}`, { "expand[]": "applies_to" }, "GET");
  equal(c.duration, "forever", "duration");
  equal(c.percent_off, 10, "percent");
  equal(c.applies_to?.products ?? [], [growth.product], "applies to the plan product only");
  equal(c.metadata?.d247_kind, "referral_tier", "metadata");
  equal(t.coupon, `${TIER}pct-10-${growth.product}`, "deterministic id");
});

statement("01.7", "Every other discount is kept by id, in front; the reward is last", async () => {
  const list = await discountsOf(sub.id);
  equal(list.map(d => d.coupon), [admin, `${TIER}pct-10-${growth.product}`], "order");
});

statement("01.9", "A run where nothing changed makes no Stripe write", async () => {
  const before = (await discountsOf(sub.id)).map(d => d.id);
  const r = await engine(A.id);
  equal(r.stripeUpdates ?? 0, 0, "Stripe updates");
  equal((await discountsOf(sub.id)).map(d => d.id), before, "same discount ids");
});

statement("01.5", "Moving up a level replaces the reward in one update (10% -> 20%)", async () => {
  await addCounted(2); // 3 counted
  await engine(A.id);
  const t = tiersOn(await discountsOf(sub.id));
  equal(t.map(d => d.coupon), [`${TIER}pct-20-${growth.product}`], "only the 20% reward");
});

statement("01.12", "A level change shows on the next invoice", async () => {
  const preview = await stripe("invoices/create_preview", { subscription: sub.id });
  // $229 − $20 admin = $209; 20% of 20900 = 4180 → 16720.
  equal(preview.total, 16720, "next bill at 20% after the admin $20");
});

const rewardNow = async () => tiersOn(await discountsOf(sub.id)).map(d => d.coupon);

statement("01.16", "Every threshold on the real subscription: 3 → 20%, 4 → 20%, 5 → 30%, 6 → 30%", async () => {
  equal(await rewardNow(), [`${TIER}pct-20-${growth.product}`], "3 counted");
  await addCounted(1); await engine(A.id);
  equal(await rewardNow(), [`${TIER}pct-20-${growth.product}`], "4 counted stays 20%");
  await addCounted(1); await engine(A.id);
  equal(await rewardNow(), [`${TIER}pct-30-${growth.product}`], "5 counted -> 30%");
  await addCounted(1); await engine(A.id);
  equal(await rewardNow(), [`${TIER}pct-30-${growth.product}`], "6 counted stays 30%");
  cleanup(() => stripe(`coupons/${TIER}pct-30-${growth?.product}`, {}, "DELETE").catch(() => {}));
});

statement("01.18", "A level change leaves the referrer a notice and an email", async () => {
  const ev = await sql(`select count(*)::int n from referral_events where tenant_id = '${A.id}' and event_type = 'notified_referrer'`);
  ok(ev[0].n >= 3, `email sent for each change so far (${ev[0].n})`);
});

statement("01.20", "Switching referrals off for the operator takes the reward off on the next run; on again puts it back", async () => {
  await sql(`insert into tenant_referral_settings (tenant_id, referrals_enabled) values ('${A.id}', false) on conflict (tenant_id) do update set referrals_enabled = false`);
  await engine(A.id);
  equal(await rewardNow(), [], "no reward while switched off");
  ok((await discountsOf(sub.id)).some(d => d.coupon === admin), "the admin discount is untouched");
  await sql(`update tenant_referral_settings set referrals_enabled = true where tenant_id = '${A.id}'`);
  await engine(A.id);
  equal(await rewardNow(), [`${TIER}pct-30-${growth.product}`], "back at 30% (6 counted)");
});

statement("01.6", "Moving down a level, and to 0, works the same way (2 counted -> 10%)", async () => {
  for (const c of referred.slice(2)) await sql(`update tenant_subscriptions set status = 'canceled' where tenant_id = '${c.id}'`);
  await engine(A.id); // 2 counted -> 10%
  equal(tiersOn(await discountsOf(sub.id)).map(d => d.coupon), [`${TIER}pct-10-${growth.product}`], "back to 10%");
  for (const c of referred) await sql(`update tenant_subscriptions set status = 'canceled' where tenant_id = '${c.id}'`);
  await engine(A.id);
  const list = await discountsOf(sub.id);
  equal(tiersOn(list).length, 0, "no reward at level 0");
  equal(list.map(d => d.coupon), [admin], "the admin discount is still there");
});

statement("01.4", "A referrer at level 0 has no tier discount", async () => {
  equal(tiersOn(await discountsOf(sub.id)).length, 0, "tier discounts");
});

statement("01.8", "Two tier discounts on one subscription become one after a run", async () => {
  for (const c of referred.slice(0, 1)) await sql(`update tenant_subscriptions set status = 'active' where tenant_id = '${c.id}'`);
  const wrong = await stripe("coupons", { id: `${TIER}pct-20-${growth.product}-${TAG}`, percent_off: 20, duration: "forever", applies_to: { products: [growth.product] } });
  cleanup(() => stripe(`coupons/${wrong.id}`, {}, "DELETE"));
  await stripe(`subscriptions/${sub.id}`, { discounts: [{ coupon: admin }, { coupon: `${TIER}pct-10-${growth.product}` }, { coupon: wrong.id }] });
  // the admin coupon is re-added by coupon above; the run must leave one reward.
  await engine(A.id);
  const t = tiersOn(await discountsOf(sub.id));
  equal(t.map(d => d.coupon), [`${TIER}pct-10-${growth.product}`], "one reward, the right one");
});

statement("01.13", "Each paid invoice since the first referral gets one referral_savings row with the reward's amount", async () => {
  // Move a month: Stripe makes and pays the renewal with the 10% reward on it.
  await stripe(`test_helpers/test_clocks/${clock.id}/advance`, { frozen_time: Math.floor(Date.parse("2027-02-06T12:00:00Z") / 1000) });
  for (let i = 0; i < 60; i++) {
    if ((await stripe(`test_helpers/test_clocks/${clock.id}`, {}, "GET")).status === "ready") break;
    await new Promise(r => setTimeout(r, 2000));
  }
  const list = await stripe("invoices", { subscription: sub.id, limit: 5 }, "GET");
  const renewal = list.data.find(i => i.billing_reason === "subscription_cycle" && i.status === "paid");
  ok(!!renewal, "Stripe paid a renewal");
  await sql(`insert into tenant_subscription_invoices (tenant_id, subscription_id, stripe_invoice_id, status, amount_due, amount_paid, currency, billing_reason, paid_at)
    values ('${A.id}', '${A.subRow}', '${renewal.id}', 'paid', ${renewal.amount_due}, ${renewal.amount_paid}, 'usd', 'subscription_cycle', now())
    on conflict (stripe_invoice_id) do nothing`); // staging's subscription-webhook usually writes it first
  const [mine] = await sql(`select tenant_id, status from tenant_subscription_invoices where stripe_invoice_id = '${renewal.id}'`);
  equal([mine?.tenant_id, mine?.status], [A.id, "paid"], "the paid renewal is on the referrer's invoices");
  await engine(A.id);
  await engine(A.id); // twice: still one row
  const rows = await sql(`select amount_off_cents from referral_savings where tenant_id = '${A.id}' and stripe_invoice_id = '${renewal.id}'`);
  equal(rows.length, 1, "one row for the invoice");
  // $229 − $20 = $209; 10% of 20900 = 2090.
  equal(rows[0].amount_off_cents, 2090, "the reward's line, in cents");
});

statement("01.10", "After a plan change the next run puts the reward for the new plan's product", async () => {
  const s = await stripe(`subscriptions/${sub.id}`, {}, "GET");
  await stripe(`subscriptions/${sub.id}`, { items: [{ id: s.items.data[0].id, price: scale.id }], proration_behavior: "none" });
  await engine(A.id);
  const t = tiersOn(await discountsOf(sub.id));
  equal(t.map(d => d.coupon), [`${TIER}pct-10-${scale.product}`], "the Scale reward, the Growth one gone");
  const extra = await stripe(`coupons/${TIER}pct-10-${scale.product}`, {}, "GET");
  cleanup(() => stripe(`coupons/${extra.id}`, {}, "DELETE"));
});

statement("01.23", "Custom reward levels for one operator are used instead of the default; resetting goes back", async () => {
  // A is on Scale now, with 1 counted referral (01.8, 01.10).
  const admin = await signIn(LOGINS.admin);
  cleanup(() => sql(`delete from referral_tiers where tenant_id = '${A.id}'`));
  const set = await fn("admin-promo-codes", { action: "update_tenant_referral", tenantId: A.id, tiers: [{ min_active_referrals: 1, discount_type: "percent", discount_value: 15 }] }, { as: admin });
  equal(set.status, 200, `custom levels saved (${JSON.stringify(set.data).slice(0, 120)})`);
  await engine(A.id);
  equal(await rewardNow(), [`${TIER}pct-15-${scale.product}`], "15% from the custom level");
  cleanup(() => stripe(`coupons/${TIER}pct-15-${scale.product}`, {}, "DELETE").catch(() => {}));
  await fn("admin-promo-codes", { action: "update_tenant_referral", tenantId: A.id, tiers: null }, { as: admin });
  await engine(A.id);
  equal(await rewardNow(), [`${TIER}pct-10-${scale.product}`], "back to the default 10%");
});

// The engine created these two shared reward coupons for our test products; remove them too.
cleanup(() => stripe(`coupons/${TIER}pct-10-${growth?.product}`, {}, "DELETE").catch(() => {}));
cleanup(() => stripe(`coupons/${TIER}pct-20-${growth?.product}`, {}, "DELETE").catch(() => {}));

await run(import.meta.url);
