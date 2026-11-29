/**
 * feat-002 · spec 03 · When a referral counts. Runs on STAGING.
 * Needs referral-engine and tenant-referrals deployed with feat-002, and the seed
 * (staging-seed.sql) applied so tiers exist. Creates its own test companies and
 * removes them.
 */
import { readFileSync } from "node:fs";
import { statement, cleanup, run, sql, fn, signIn, LOGINS, equal, ok } from "../../eval-kit.mjs";

const TAG = `evf2${Date.now().toString(36)}`;

async function company(name, status, paid) {
  const [t] = await sql(`insert into tenants (slug, company_name, status, tenant_type, contact_email, subscription_stripe_mode, subscription_account)
    values ('${TAG}-${name}', 'Eval ${name}', 'active', 'test', 'nobody+${TAG}-${name}@drive-247.invalid', 'test', 'uae') returning id`);
  const [s] = await sql(`insert into tenant_subscriptions (tenant_id, stripe_subscription_id, stripe_customer_id, status, stripe_account, amount, currency)
    values ('${t.id}', 'sub_${TAG}_${name}', 'cus_${TAG}_${name}', '${status}', 'uae', 22900, 'usd') returning id`);
  if (paid) {
    await sql(`insert into tenant_subscription_invoices (tenant_id, subscription_id, stripe_invoice_id, status, amount_due, amount_paid, currency, billing_reason, paid_at)
      values ('${t.id}', '${s.id}', 'in_${TAG}_${name}', 'paid', ${paid.amount}, ${paid.amount}, 'usd', '${paid.reason}', now())`);
  }
  cleanup(async () => {
    await sql(`delete from referrals where referred_tenant_id = '${t.id}' or referrer_tenant_id = '${t.id}'`);
    await sql(`delete from referral_tier_state where tenant_id = '${t.id}'`);
    await sql(`delete from tenant_subscription_invoices where tenant_id = '${t.id}'`);
    await sql(`delete from tenant_subscriptions where tenant_id = '${t.id}'`);
    await sql(`delete from platform_promo_codes where owner_tenant_id = '${t.id}'`);
    // The engine logs events (e.g. "code_created") that hold the tenant row.
    await sql(`delete from referral_events where tenant_id = '${t.id}'`);
    await sql(`delete from referral_subscription_scans where tenant_id = '${t.id}'`);
    await sql(`delete from tenants where id = '${t.id}'`);
  });
  return t.id;
}

/** A Stripe TEST call through staging's eval-stripe-test-proxy (the key stays in Supabase). */
async function stripe(path, params = {}, method = "POST") {
  const body = new URLSearchParams();
  const add = (k, v) => (v && typeof v === "object" ? Object.entries(v).forEach(([kk, vv]) => add(`${k}[${kk}]`, vv)) : body.append(k, String(v)));
  Object.entries(params).forEach(([k, v]) => add(k, v));
  const { status, data } = await fn("eval-stripe-test-proxy", { path, method, body: body.toString() }, { as: "service" });
  if (status >= 300) throw new Error(`Stripe ${path}: ${data?.error?.message ?? status}`);
  return data;
}

/** The engine reads the referrer's subscription from Stripe, so give it a real test one (in trial: nothing is charged). */
async function realStripeSubscription(tenantId) {
  const product = await stripe("products", { name: `feat-002 eval ${TAG}` });
  cleanup(() => stripe(`products/${product.id}`, { active: false }));
  const price = await stripe("prices", { product: product.id, unit_amount: 22900, currency: "usd", recurring: { interval: "month" } });
  const customer = await stripe("customers", { email: `nobody+${TAG}@drive-247.invalid` });
  cleanup(() => stripe(`customers/${customer.id}`, {}, "DELETE"));
  const sub = await stripe("subscriptions", { customer: customer.id, items: { 0: { price: price.id } }, trial_period_days: 14 });
  await sql(`update tenant_subscriptions set stripe_subscription_id = '${sub.id}', stripe_customer_id = '${customer.id}' where tenant_id = '${tenantId}'`);
}

async function refer(referrer, referred) {
  await sql(`insert into referrals (referrer_tenant_id, referred_tenant_id, referrer_name_snapshot, referred_name_snapshot, source, status, referee_discount_applied)
    values ('${referrer}', '${referred}', 'Eval referrer', 'Eval referred', 'manual', 'active', false)`);
}

async function standingOf(referrer) {
  const token = await signIn(LOGINS.admin);
  const r = await fn("admin-promo-codes", { action: "get_tenant_referral", tenantId: referrer }, { as: token });
  return new Map((r.data?.referralsMade ?? []).map(x => [x.referred_tenant_id, x.standing]));
}

let A, paid, trial, unpaidAfterTrial, paidThenDue, cancelled, hundred;
statement("03.1", "A company counts only once it has paid a bill after its trial", async () => {
  A = await company("referrer", "active", { amount: 22900, reason: "subscription_cycle" });
  paid = await company("paid", "active", { amount: 22900, reason: "subscription_cycle" });
  await refer(A, paid);
  equal((await standingOf(A)).get(paid), "counted", "paid company");
});

statement("03.2", "A company in its free trial is 'in_trial', not counted", async () => {
  trial = await company("trial", "trialing", { amount: 0, reason: "subscription_create" });
  await refer(A, trial);
  equal((await standingOf(A)).get(trial), "in_trial", "trial company");
});

statement("03.3", "Trial ended without paying: not counted", async () => {
  unpaidAfterTrial = await company("nopay", "past_due", { amount: 0, reason: "subscription_create" });
  await refer(A, unpaidAfterTrial);
  equal((await standingOf(A)).get(unpaidAfterTrial), "not_counted", "past_due, nothing paid");
});

statement("03.4", "Paid, then payment due: still counted", async () => {
  paidThenDue = await company("due", "past_due", { amount: 22900, reason: "subscription_cycle" });
  await refer(A, paidThenDue);
  equal((await standingOf(A)).get(paidThenDue), "counted", "past_due after paying");
});

statement("03.5", "A cancelled company is not counted", async () => {
  cancelled = await company("gone", "canceled", { amount: 22900, reason: "subscription_cycle" });
  await refer(A, cancelled);
  equal((await standingOf(A)).get(cancelled), "not_counted", "cancelled");
});

statement("03.6", "A $0 renewal bill on a 100% code counts", async () => {
  hundred = await company("free", "active", { amount: 0, reason: "subscription_cycle" });
  await refer(A, hundred);
  equal((await standingOf(A)).get(hundred), "counted", "100% code");
});

statement("03.8", "The engine counts the same companies (3 counted -> 20% tier)", async () => {
  await realStripeSubscription(A);
  const token = await signIn(LOGINS.admin);
  const ran = await fn("referral-engine", { tenantId: A }, { as: token });
  const [st] = await sql(`select active_referrals, current_discount_value::float v from referral_tier_state where tenant_id = '${A}'`);
  equal(st?.active_referrals, 3, `counted: paid, paid-then-due, 100% (engine said ${JSON.stringify(ran.data).slice(0, 300)})`);
  equal(st?.v, 20, "tier");
});

statement("03.9", "Staging scope is decided by the project address only", async () => {
  const src = readFileSync(new URL("../../../../supabase/functions/_shared/platform-promo-rules.ts", import.meta.url), "utf8");
  ok(/export function includesTestTenants\(supabaseUrl: string\)/.test(src), "function exists");
  ok(/STAGING_PROJECT_REF = "csjouxrkblpsoihyejel"/.test(src), "pinned to the staging ref");
  ok(!/Deno\.env\.get\("INCLUDE_TEST|ALLOW_TEST_TENANTS/.test(src), "no setting can switch it");
});

statement("03.11", "Portal, admin and engine use one count", async () => {
  const read = (p) => readFileSync(new URL(`../../../../supabase/functions/${p}`, import.meta.url), "utf8");
  ok(/refereeStandings\(/.test(read("tenant-referrals/index.ts")), "tenant-referrals");
  ok(/refereeStandings\(/.test(read("admin-promo-codes/index.ts")), "admin-promo-codes");
  ok(/countedReferees\(/.test(read("_shared/platform-promo.ts")), "engine via computeReferrerStanding");
});

await run(import.meta.url);
