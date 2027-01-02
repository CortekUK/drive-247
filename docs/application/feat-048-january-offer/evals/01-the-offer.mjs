/**
 * feat-048 · spec 01 · The January offer on STAGING.
 * Needs the migration 20270102120000_january_jan20.sql on staging. The one
 * signup it makes runs in Stripe TEST mode (staging's signup mode), reaches the
 * card step and stops there: no card, no charge.
 */
import { readFileSync } from "node:fs";
import { statement, cleanup, run, sql, fn, signIn, equal, ok, STAGING_URL } from "../../eval-kit.mjs";

const ROOT = new URL("../../../../", import.meta.url);
const source = (p) => readFileSync(new URL(p, ROOT), "utf8");
const END = "2027-02-01T04:59:59+00:00";
const BANNER = "January offer: 20% off your first 3 months. Ends Jan 31.";
const HEADLINE = "January offer: 20% off your first 3 months";
const FINE = "20% off your first 3 monthly payments when you add a card during your 14-day free trial. New accounts only. Sign up by Jan 31, 2027, 11:59pm ET.";

statement("01.1", "JAN20 is a campaign code: 20% off, 3 months, all plans, ending 31 Jan 11:59pm ET", async () => {
  const rows = await sql(`select code, kind, discount_type, discount_value::text v, duration, duration_months, max_redemptions,
    restrict_signup_plan_keys, status, expires_at from platform_promo_codes where upper(code) = 'JAN20'`);
  equal(rows.length, 1, "one code");
  const c = rows[0];
  equal([c.kind, c.discount_type, Number(c.v), c.duration, c.duration_months], ["campaign", "percent", 20, "repeating", 3], "terms");
  equal([c.max_redemptions, c.restrict_signup_plan_keys, c.status], [null, null, "active"], "no limit, every plan, active");
  equal(new Date(c.expires_at).toISOString(), new Date(END).toISOString(), "ends with the campaign");
});

statement("01.2", "The January campaign is scheduled from go-live to the same end, with its words, and never overlaps New Year", async () => {
  const rows = await sql(`select name, promo_code, starts_at, ends_at, banner_text, headline, fine_print, leave_offer_code, status
    from platform_site_offers where name = 'January 2027'`);
  equal(rows.length, 1, "one campaign");
  const o = rows[0];
  equal([o.promo_code, o.leave_offer_code, o.status], ["JAN20", "JAN20", "scheduled"], "code, leave code, status");
  equal(o.banner_text, BANNER, "banner");
  equal(o.headline, HEADLINE, "headline");
  equal(o.fine_print, FINE, "fine print");
  equal(new Date(o.ends_at).toISOString(), new Date(END).toISOString(), "end");
  ok(Date.parse(o.starts_at) >= Date.parse("2027-01-01T05:00:00Z"), "starts after New Year ended");
  const [ny] = await sql(`select ends_at from platform_site_offers where name = 'New Year 2026'`);
  ok(!ny || Date.parse(ny.ends_at) <= Date.parse(o.starts_at), "New Year was over before it started");
});

statement("01.5", "The site is told about it now, with its code, words and offer; the leave offer is JAN20", async () => {
  const r = await fn("promo-code-lookup", { action: "current_offer" });
  equal(r.status, 200, "status");
  const c = r.data?.campaign;
  ok(c, "a campaign is running");
  equal([c.code, c.name, c.bannerText, c.headline, c.finePrint], ["JAN20", "January 2027", BANNER, HEADLINE, FINE], "campaign");
  equal([c.offer?.discountType, c.offer?.discountValue, c.offer?.durationMonths, c.offer?.duration], ["percent", 20, 3, "repeating"], "offer");
  equal(r.data?.leaveOfferCode, "JAN20", "leave offer code");
});

statement("01.6", "A new signup's subscription gets JAN20 by itself: Growth is $183.20 on a 14-day trial, with the campaign's words", async () => {
  const tag = `evjan${Date.now().toString(36)}`;
  const email = `eval+${tag}@example.com`;
  const password = `Ev-${tag}-9x`;
  const service = source(".staging-credentials.local").match(/^STAGING_SERVICE_ROLE_KEY=(.+)$/m)?.[1]?.trim();
  ok(service, "staging service key is in .staging-credentials.local");
  const now = new Date().toISOString();
  const res = await fetch(`${STAGING_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: { apikey: service, Authorization: `Bearer ${service}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email, password, email_confirm: true,
      app_metadata: { d247_signup: { v: 1, status: "account_created", planId: "growth_2", fullName: "Eval January", email, mode: "test", createdAt: now, updatedAt: now } },
    }),
  });
  const user = await res.json();
  ok(res.ok && user.id, `the signup was made (${JSON.stringify(user).slice(0, 160)})`);
  cleanup(() => fetch(`${STAGING_URL}/auth/v1/admin/users/${user.id}`, { method: "DELETE", headers: { apikey: service, Authorization: `Bearer ${service}` } }));
  cleanup(() => sql(`delete from signup_attempts where auth_user_id = '${user.id}'`).catch(() => {}));

  // No code is sent: the server applies the running campaign's.
  const r = await fn("signup-payment-intent-v2", { planId: "growth_2" }, { as: await signIn({ email, password }) });
  equal(r.status, 200, `status (${JSON.stringify(r.data).slice(0, 160)})`);
  equal(r.data.promo?.displayCode, "JAN20", "code");
  equal([r.data.promo?.campaign?.headline, r.data.promo?.campaign?.finePrint], [HEADLINE, FINE], "the campaign's words travel with it");
  equal([r.data.intentType, r.data.trialDays, r.data.mode], ["setup", 14, "test"], "trial card step, test mode, nothing charged");
  equal(r.data.bill?.discountedBillCents, 18320, "first 3 bills");
});

statement("01.7", "The banner, the card step and the leave popup read the campaign; no offer's name is written into the site", async () => {
  const page = source("apps/web/src/app/(marketing)/page.tsx");
  ok(/<BlackFridayBanner text=\{campaign!\.bannerText\}/.test(page), "banner text comes from the campaign");
  const step = source("apps/web/src/components/onboarding/steps/payment-step.tsx");
  ok(/\{promo\.displayCode\.toUpperCase\(\)\} APPLIED/.test(step), "the card step names the code it was given");
  ok(/\{promo\.displayCode\.toUpperCase\(\)\}: \{campaign\.finePrint\}/.test(step), "fine print under the card step");
  ok(/offerMonthsText\(promo, plan\.amountCents\)/.test(step), "the price line says for how many months");
  ok(/campaignPopupWords\(currentOffer\.campaign\)/.test(source("apps/web/src/components/onboarding/onboarding-screen.tsx")), "popup gets the campaign's words");
  for (const f of ["apps/web/src/app/(marketing)/page.tsx", "apps/web/src/app/(marketing)/turo-alternative/page.tsx", "apps/web/src/components/onboarding/steps/payment-step.tsx", "apps/web/src/components/pricing/pricing-breakdown.tsx"]) {
    ok(!/["'`>][^"'`<\n]*\bJAN20\b/.test(source(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")), `${f} does not spell JAN20 itself`);
  }
});

statement("01.8", "The code is saved at the card step and kept by a skip; adding a card later sets the card and leaves the discount and the trial end alone", async () => {
  const intent = source("supabase/functions/signup-payment-intent-v2/index.ts");
  ok(/campaign = await loadRunningSiteOffer\(supabase\)/.test(intent), "the card step reads the running campaign");
  ok(/d247_promo_code: promo\.code, promo: promo\.code/.test(intent), "and stamps its code on the subscription");
  const card = source("supabase/functions/platform-card/index.ts");
  const finish = card.slice(card.indexOf("// ------------------------------------------------------------- start"));
  ok(finish.length > 500, "platform-card has its start and finish parts");
  ok(!/\bcoupon\b|\bdiscounts\b|promotion_code/.test(finish.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")), "platform-card never sends a coupon or a discount to Stripe");
  ok(!/trial_end\s*:/.test(finish.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")), "platform-card never sends a trial end to Stripe");
  ok(/default_payment_method/.test(finish), "it sets the card as the default");
  const skip = source("supabase/functions/_shared/card-skip.ts");
  ok(/args\.skipRequested && args\.switchOn && args\.subscriptionStatus === "trialing"/.test(skip), "a skip needs the switch and a live trial, and changes nothing on the subscription's code");
});

statement("01.13", "With Skip for now on, the signup has two screens and no card step: the portal is built with no card as soon as the trial is set up", async () => {
  ok(/const PROGRESS_LABELS = \["You", "Your business"\] as const;/.test(source("apps/web/src/components/onboarding/onboarding-screen.tsx")), "two screens: You, Your business");
  const provider = source("apps/web/src/components/onboarding/onboarding-provider.tsx");
  const auto = provider.slice(provider.indexOf("const autoSkippedRef = useRef(false);"));
  ok(auto.length > 200 && /if \(state\.step !== "payment" \|\| isMockSignup\(\)\) return;\s+if \(!state\.payment\.clientSecret \|\| state\.payment\.paid \|\| autoSkippedRef\.current\) return;\s+autoSkippedRef\.current = true;\s+void skipCard\(\);/.test(auto), "once the trial subscription is made, the signup skips the card by itself");
});

statement("01.9", "At midnight Eastern on 1 Feb it switches off by itself: no campaign, and the code is refused", async () => {
  const last = await fn("promo-code-lookup", { action: "current_offer", now: "2027-02-01T04:59:00Z" });
  equal(last.data?.campaign?.code, "JAN20", "11:59pm ET on 31 Jan: still on");
  const after = await fn("promo-code-lookup", { action: "current_offer", now: "2027-02-01T05:00:00Z" });
  equal(after.data?.campaign ?? null, null, "12:00am ET on 1 Feb: off");
  // The code itself carries the same end, so an old tab can't get it late.
  const [c] = await sql(`select expires_at <= '2027-02-01T05:00:00Z'::timestamptz as ends from platform_promo_codes where code = 'JAN20'`);
  equal(c.ends, true, "code ends by then");
});

statement("01.10", "The migration is safe to run twice", async () => {
  const [before] = await sql(`select starts_at from platform_site_offers where name = 'January 2027'`);
  await sql(source("supabase/migrations/20270102120000_january_jan20.sql"));
  const [n] = await sql(`select (select count(*) from platform_promo_codes where upper(code) = 'JAN20')::int codes,
    (select count(*) from platform_site_offers where name = 'January 2027')::int offers,
    (select starts_at from platform_site_offers where name = 'January 2027') starts_at`);
  equal([n.codes, n.offers], [1, 1], "one of each");
  equal(n.starts_at, before.starts_at, "the campaign's start did not move");
});

await run(import.meta.url);
