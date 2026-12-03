/**
 * feat-005 · spec 01 · Referrals that can only be wrong are refused (findings F3, F10).
 * Runs on STAGING through the real functions. Creates its own test companies and
 * claims, and removes them.
 */
import { statement, cleanup, run, sql, fn, signIn, LOGINS, equal, ok } from "../../eval-kit.mjs";

const TAG = `f5c${Date.now().toString(36)}`;

async function company(name) {
  const [t] = await sql(`insert into tenants (slug, company_name, status, tenant_type, contact_email, subscription_stripe_mode, subscription_account)
    values ('${TAG}-${name}', 'Eval ${TAG} ${name}', 'active', 'test', 'nobody+${TAG}-${name}@drive-247.invalid', 'test', 'uae') returning id`);
  cleanup(async () => {
    await sql(`delete from referral_events where tenant_id = '${t.id}'`);
    await sql(`delete from referrals where referred_tenant_id = '${t.id}' or referrer_tenant_id = '${t.id}'`);
    await sql(`delete from referral_tier_state where tenant_id = '${t.id}'`);
    await sql(`delete from platform_promo_codes where owner_tenant_id = '${t.id}'`);
    await sql(`delete from tenants where id = '${t.id}'`);
  });
  return t.id;
}
async function refer(a, b, bName) {
  await sql(`insert into referrals (referrer_tenant_id, referred_tenant_id, referrer_name_snapshot, referred_name_snapshot, source, status, referee_discount_applied)
    values ('${a}', '${b}', 'Eval referrer', '${bName}', 'manual', 'active', false)`);
}

statement("01.21", "The reverse of a live referral is refused, with a sentence", async () => {
  const A = await company("a"), B = await company("b");
  await refer(A, B, `Eval ${TAG} b`);
  const admin = await signIn(LOGINS.admin);
  const r = await fn("admin-promo-codes", { action: "attach_referral", referrerTenantId: B, referredTenantId: A }, { as: admin });
  ok(r.status >= 400, `refused (status ${r.status})`);
  ok(/other way round/.test(JSON.stringify(r.data)), `says why (${JSON.stringify(r.data).slice(0, 160)})`);
  const [n] = await sql(`select count(*)::int n from referrals where referrer_tenant_id = '${B}' and referred_tenant_id = '${A}'`);
  equal(n.n, 0, "no reverse referral row");
  const same = await fn("admin-promo-codes", { action: "attach_referral", referrerTenantId: A, referredTenantId: B }, { as: admin });
  ok(/already this referrer's referral/.test(JSON.stringify(same.data)), `the same pair says so (${JSON.stringify(same.data).slice(0, 120)})`);
});

statement("01.22", "Claims for yourself, for your own referral, or claimed twice are refused", async () => {
  const portal = await signIn(LOGINS.portal);
  const [nw] = await sql(`select id, company_name from tenants where slug = 'northwind'`);
  const mineId = await company("mine");
  await refer(nw.id, mineId, `Eval ${TAG} mine`);
  cleanup(() => sql(`delete from referral_claims where referrer_tenant_id = '${nw.id}' and claimed_business_name like 'Eval ${TAG}%'`));
  const claim = (businessName) => fn("tenant-referrals", { tenantId: nw.id, action: "claim", businessName }, { as: portal });

  const own = await claim(` ${nw.company_name.toUpperCase()} `);
  equal(own.status, 400, `own company (${JSON.stringify(own.data).slice(0, 100)})`);
  const already = await claim(`Eval ${TAG} mine`);
  equal(already.status, 409, "already my referral");
  const first = await claim(`Eval ${TAG} someone new`);
  equal(first.status, 200, "a new claim is fine");
  const twice = await claim(`eval ${TAG}  SOMEONE new`);
  equal(twice.status, 409, "the same claim again");
});

await run(import.meta.url);
