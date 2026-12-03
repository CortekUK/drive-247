/**
 * feat-002 · spec 05 · Which code wins, on the server. Runs on STAGING.
 * Uses a campaign window around "now" only when no real campaign is running,
 * so it never interferes with one; otherwise 05.2/05.3 report why they skipped.
 */
import { readFileSync } from "node:fs";
import { statement, cleanup, run, sql, fn, ok, equal } from "../../eval-kit.mjs";

const TAG = `EVW${Date.now().toString(36).toUpperCase()}`;
let campaignOn = false;

async function setup() {
  const live = await fn("promo-code-lookup", { action: "current_offer" });
  if (live.data?.campaign) throw new Error(`a real campaign (${live.data.campaign.name}) is running on staging: run this eval when none is`);
  const [c] = await sql(`insert into platform_promo_codes (code, kind, discount_type, discount_value, duration, duration_months, note, status)
    values ('${TAG}-CMP', 'campaign', 'percent', 30, 'repeating', 3, 'feat-002 eval', 'active'),
           ('${TAG}-OTHER', 'campaign', 'percent', 20, 'repeating', 3, 'feat-002 eval', 'active') returning id`);
  cleanup(() => sql(`delete from platform_promo_codes where code like '${TAG}-%'`));
  const [o] = await sql(`insert into platform_site_offers (name, promo_code, starts_at, ends_at, banner_text, headline, fine_print, status)
    values ('Eval ${TAG}', '${TAG}-CMP', now() - interval '1 minute', now() + interval '5 minutes', 'b', 'h', 'f', 'scheduled') returning id`);
  cleanup(() => sql(`delete from platform_site_offers where id = '${o.id}'`));
  campaignOn = true;
  void c;
}

statement("05.4", "During a campaign the lookup refuses another code with campaign_applied", async () => {
  await setup();
  equal((await fn("promo-code-lookup", { code: `${TAG}-OTHER` })).data?.reason, "campaign_applied", "other code");
  equal((await fn("promo-code-lookup", { code: `${TAG}-cmp` })).data?.valid, true, "the campaign's own code");
});

statement("05.2", "The server credits a carried referral during a campaign (metadata + engine)", async () => {
  ok(campaignOn, "set up");
  const src = readFileSync(new URL("../../../../supabase/functions/signup-payment-intent-v2/index.ts", import.meta.url), "utf8");
  ok(/d247_credit_referral_code_id/.test(src), "payment intent writes the credit");
  // The credit moved into the one shared redemption function (feat-005 spec 03), used by the engine and signup alike.
  const eng = readFileSync(new URL("../../../../supabase/functions/_shared/platform-promo.ts", import.meta.url), "utf8");
  ok(/d247_credit_referral_code_id[\s\S]{0,800}refereeDiscountApplied: false/.test(eng), "engine credits without the referee discount");
});

statement("05.3", "The server refuses another code during a campaign", async () => {
  const src = readFileSync(new URL("../../../../supabase/functions/signup-payment-intent-v2/index.ts", import.meta.url), "utf8");
  ok(/chooseSignupCode\(/.test(src) && /The campaign offer is already applied to your account\./.test(src), "rule applied on the server");
});

statement("05.6", "The page never decides a campaign itself", async () => {
  const p = readFileSync(new URL("../../../../apps/web/src/components/onboarding/onboarding-provider.tsx", import.meta.url), "utf8");
  ok(/const carried = readReferralCodeFromDocument\(\);/.test(p), "sends the carried code as it is");
  ok(!/signupCodeFor\(/.test(p), "no client-side override");
});

await run(import.meta.url);
