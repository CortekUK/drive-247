/**
 * feat-005 · spec 01 · Referral edge cases (30 Nov 2026). Runs on STAGING.
 *
 * Code checks use promo-code-lookup with a test date after Black Friday
 * (staging only, `now`), so they hold on any day, campaign or not. Each test
 * company is made here and removed. At most a handful of lookups per run
 * (the lookup allows 30 per 10 minutes per address).
 */
import { statement, cleanup, run, sql, fn, signIn, LOGINS, equal, ok } from "../../eval-kit.mjs";

const TAG = `f5e${Date.now().toString(36)}`;
const AFTER_CAMPAIGNS = "2027-06-15T12:00:00Z";
let admin;

async function company(name, subStatus, paid = false) {
  const [t] = await sql(`insert into tenants (slug, company_name, status, tenant_type, contact_email, subscription_stripe_mode, subscription_account)
    values ('${TAG}-${name}', 'Eval ${TAG} ${name}', 'active', 'test', 'nobody+${TAG}-${name}@drive-247.invalid', 'test', 'uae') returning id`);
  let subRow = null;
  if (subStatus) {
    [subRow] = await sql(`insert into tenant_subscriptions (tenant_id, stripe_subscription_id, stripe_customer_id, status, stripe_account, amount, currency, plan_name)
      values ('${t.id}', 'sub_${TAG}_${name}', 'cus_${TAG}_${name}', '${subStatus}', 'uae', 12900, 'usd', 'Starter') returning id`);
    if (paid) await sql(`insert into tenant_subscription_invoices (tenant_id, subscription_id, stripe_invoice_id, status, amount_due, amount_paid, currency, billing_reason, paid_at)
      values ('${t.id}', '${subRow.id}', 'in_${TAG}_${name}', 'paid', 12900, 12900, 'usd', 'subscription_cycle', now())`);
  }
  cleanup(async () => {
    for (const q of [
      `delete from referral_events where tenant_id = '${t.id}'`,
      `delete from referrals where referred_tenant_id = '${t.id}' or referrer_tenant_id = '${t.id}'`,
      `delete from referral_tier_state where tenant_id = '${t.id}'`,
      `delete from referral_tiers where tenant_id = '${t.id}'`,
      `delete from tenant_referral_settings where tenant_id = '${t.id}'`,
      `delete from tenant_subscription_invoices where tenant_id = '${t.id}'`,
      `delete from tenant_subscriptions where tenant_id = '${t.id}'`,
      `delete from platform_promo_codes where owner_tenant_id = '${t.id}'`,
      `delete from tenants where id = '${t.id}'`,
    ]) await sql(q);
  });
  return { id: t.id, subRow: subRow?.id };
}

/** The operator's referral code, made through super admin as the portal would. */
async function codeOf(tenantId) {
  admin ??= await signIn(LOGINS.admin);
  const r = await fn("admin-promo-codes", { action: "get_tenant_referral", tenantId }, { as: admin });
  const c = r.data?.code?.code ?? r.data?.setup?.code?.code;
  if (c) return c;
  const g = await fn("admin-promo-codes", { action: "regenerate_code", tenantId }, { as: admin });
  return g.data?.code?.code;
}
const lookup = (code) => fn("promo-code-lookup", { code, planKey: "starter", now: AFTER_CAMPAIGNS });

statement("01.24", "Super admin gives an operator a new code: the old one is refused, the new one works", async () => {
  const R = await company("rot", "active");
  const oldCode = await codeOf(R.id);
  ok(!!oldCode, `has a code (${oldCode})`);
  const g = await fn("admin-promo-codes", { action: "regenerate_code", tenantId: R.id }, { as: admin });
  const newCode = g.data?.code?.code;
  ok(newCode && newCode !== oldCode, `a different code (${newCode})`);
  const o = await lookup(oldCode);
  equal(o.data?.valid, false, `old code refused (${JSON.stringify(o.data).slice(0, 80)})`);
  const n = await lookup(newCode);
  equal(n.data?.valid, true, `new code works (${JSON.stringify(n.data).slice(0, 80)})`);
});

statement("01.25", "A custom new-company discount for one operator is what its code gives", async () => {
  const R = await company("terms", "active");
  await codeOf(R.id);
  const u = await fn("admin-promo-codes", { action: "update_tenant_referral", tenantId: R.id, refereeDiscount: { terms: { discount_type: "percent", discount_value: 50, duration: "once" } } }, { as: admin });
  equal(u.status, 200, `custom terms saved (${JSON.stringify(u.data).slice(0, 120)})`);
  const code = u.data?.code?.code;
  const l = await lookup(code);
  equal([l.data?.valid, l.data?.discountText], [true, "50% off"], `the code gives 50% (${JSON.stringify(l.data).slice(0, 120)})`);
});

statement("01.26", "A code works while its owner is a customer (active, trial, payment due), is refused once it has ended, and works again when it comes back", async () => {
  // Decided 30 Nov 2026 (findings F14).
  const R = await company("life", "active");
  const code = await codeOf(R.id);
  const status = async (s) => { await sql(`update tenant_subscriptions set status = '${s}' where tenant_id = '${R.id}'`); return (await lookup(code)).data; };
  equal((await status("active"))?.valid, true, "active");
  equal((await status("trialing"))?.valid, true, "in its free trial");
  equal((await status("past_due"))?.valid, true, "payment due, inside the grace window");
  const ended = await status("canceled");
  equal([ended?.valid, ended?.reason], [false, "owner_not_subscribed"], "ended: refused with its own reason");
  equal((await status("active"))?.valid, true, "subscribed again: the same code works again");
});

statement("01.27", "A referred company that changes plan still counts", async () => {
  const R = await company("ref", "active");
  const B = await company("upg", "active", true);
  await sql(`insert into referrals (referrer_tenant_id, referred_tenant_id, referrer_name_snapshot, referred_name_snapshot, source, status, referee_discount_applied)
    values ('${R.id}', '${B.id}', 'Eval', 'Eval upg', 'manual', 'active', false)`);
  const standing = async () => {
    const r = await fn("admin-promo-codes", { action: "get_tenant_referral", tenantId: R.id }, { as: admin });
    return new Map((r.data?.referralsMade ?? []).map(x => [x.referred_tenant_id, x.standing])).get(B.id);
  };
  equal(await standing(), "counted", "counted on Starter");
  await sql(`update tenant_subscriptions set plan_name = 'Scale', amount = 34900 where tenant_id = '${B.id}'`);
  equal(await standing(), "counted", "still counted after moving to Scale");
});

await run(import.meta.url);
