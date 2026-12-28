/**
 * feat-005 · spec 03 · The signup records its code at once. Runs on STAGING.
 *
 * A signup cannot be driven without a browser (Stripe's card form), so the
 * behaviour is read from a REAL signup made on 30 Nov 2026 after the fix was
 * deployed: hamza.shafique12123+37 ("Hamza Fix Check", Growth, through Hamza Ref
 * Test's link, during Black Friday). The QA report repeats it by hand.
 */
import { readFileSync } from "node:fs";
import { statement, run, sql, equal, ok } from "../../eval-kit.mjs";

const read = (p) => readFileSync(new URL(`../../../../supabase/functions/${p}`, import.meta.url), "utf8");
const SLUG = "hamza-fix-check";

async function signup() {
  const [t] = await sql(`select t.id, s.created_at sub_at from tenants t join tenant_subscriptions s on s.tenant_id = t.id where t.slug = '${SLUG}'`);
  if (!t) throw new Error(`the 30 Nov signup ${SLUG} is not on staging`);
  return t;
}
const seconds = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 1000;

statement("03.1", "signup-provision records the code the subscription was created with within seconds of the signup", async () => {
  const t = await signup();
  const [r] = await sql(`select discount_snapshot->>'code' code, redeemed_at from promo_code_redemptions where tenant_id = '${t.id}'`);
  equal(r?.code, "BF30", "code recorded");
  ok(seconds(r.redeemed_at, t.sub_at) < 30, `recorded within seconds of the subscription (${seconds(r.redeemed_at, t.sub_at)}s), not at an engine run`);
});

statement("03.2", "It marks that subscription as scanned, so the engine skips it", async () => {
  const t = await signup();
  const [s] = await sql(`select found_promo_code_id is not null found, scanned_at from referral_subscription_scans where tenant_id = '${t.id}'`);
  ok(s?.found, "scanned, with the code found");
  ok(seconds(s.scanned_at, t.sub_at) < 30, "scanned during signup");
});

statement("03.3", "A referral link used during a campaign creates its referral at the same moment", async () => {
  const t = await signup();
  const [r] = await sql(`select a.slug referrer, r.source, r.created_at from referrals r join tenants a on a.id = r.referrer_tenant_id where r.referred_tenant_id = '${t.id}'`);
  equal([r?.referrer, r?.source], ["hamza-ref-test", "self_serve_checkout"], "referral");
  ok(seconds(r.created_at, t.sub_at) < 30, "created during signup");
});

statement("03.4", "If recording fails, the signup still succeeds (the call is non-fatal)", async () => {
  const src = read("signup-provision/index.ts");
  ok(/try\s*\{\s*await discoverRedemption\(/.test(src), "inside try");
  ok(/catch \(e\) \{\s*console\.warn\(`\$\{LOG\} could not record the signup code/.test(src), "caught and logged, not thrown");
});

statement("03.5", "The engine and the signup use one function, discoverRedemption, with no second copy", async () => {
  ok(/export async function discoverRedemption\(/.test(read("_shared/platform-promo.ts")), "exported from the shared module");
  for (const f of ["signup-provision/index.ts", "referral-engine/index.ts"]) {
    const src = read(f);
    ok(/discoverRedemption,?\s/.test(src) && src.includes("_shared/platform-promo.ts"), `${f} imports it`);
    ok(!/async function discoverRedemption\(/.test(src), `${f} has no copy of its own`);
  }
});

statement("03.6", "A signup with no code records nothing but is still marked scanned", async () => {
  // discoverRedemption writes the scan row whether or not it found a code.
  const src = read("_shared/platform-promo.ts");
  const body = src.slice(src.indexOf("export async function discoverRedemption("));
  ok(/referral_subscription_scans"\)\.upsert\(\{[\s\S]*found_promo_code_id: foundCodeId/.test(body), "scan row written with found_promo_code_id (null when none)");
  ok(/if \(foundCodeId\) \{/.test(body), "a redemption only when a code was found");
});

await run(import.meta.url);
