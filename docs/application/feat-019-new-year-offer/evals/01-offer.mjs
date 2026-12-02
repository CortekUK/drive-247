/**
 * feat-019 · spec 01 · The New Year offer on STAGING.
 * Needs the migration 20261202120000_new_year_newyear20.sql on staging.
 */
import { readFileSync } from "node:fs";
import { statement, run, sql, fn, equal, ok } from "../../eval-kit.mjs";

const source = (p) => readFileSync(new URL(`../../../../${p}`, import.meta.url), "utf8");
const END = "2027-01-01T04:59:59+00:00";

statement("01.1", "NEWYEAR20 is a campaign code: 20% off, 3 months, all plans, ending 31 Dec 11:59pm ET", async () => {
  const rows = await sql(`select code, kind, discount_type, discount_value::text v, duration, duration_months, max_redemptions,
    restrict_signup_plan_keys, status, expires_at from platform_promo_codes where upper(code) = 'NEWYEAR20'`);
  equal(rows.length, 1, "one code");
  const c = rows[0];
  equal([c.kind, c.discount_type, Number(c.v), c.duration, c.duration_months], ["campaign", "percent", 20, "repeating", 3], "terms");
  equal([c.max_redemptions, c.restrict_signup_plan_keys, c.status], [null, null, "active"], "no limit, every plan, active");
  equal(new Date(c.expires_at).toISOString(), new Date(END).toISOString(), "ends with the campaign");
});

statement("01.2", "The New Year campaign is scheduled from go-live to the same end, with the brief's words, and never overlaps Black Friday", async () => {
  const rows = await sql(`select name, promo_code, starts_at, ends_at, banner_text, headline, fine_print, leave_offer_code, status
    from platform_site_offers where name = 'New Year 2026'`);
  equal(rows.length, 1, "one campaign");
  const o = rows[0];
  equal([o.promo_code, o.leave_offer_code, o.status], ["NEWYEAR20", "NEWYEAR20", "scheduled"], "code, leave code, status");
  equal(o.banner_text, "New Year offer: 20% off your first 3 months. Ends 31 Dec.", "banner");
  equal(o.headline, "New Year offer: 20% off your first 3 months", "headline");
  equal(o.fine_print, "20% off your first 3 monthly payments after the 14-day free trial. New accounts only. Ends 31 Dec 2026, 11:59pm ET.", "fine print");
  equal(new Date(o.ends_at).toISOString(), new Date(END).toISOString(), "end");
  ok(Date.parse(o.starts_at) >= Date.parse("2026-12-01T05:00:00Z"), "starts after Black Friday ended");
});

statement("01.5", "The site is told about it now, with its code, words and offer; the leave offer is NEWYEAR20", async () => {
  const r = await fn("promo-code-lookup", { action: "current_offer" });
  equal(r.status, 200, "status");
  const c = r.data?.campaign;
  ok(c, "a campaign is running");
  equal([c.code, c.name, c.bannerText], ["NEWYEAR20", "New Year 2026", "New Year offer: 20% off your first 3 months. Ends 31 Dec."], "campaign");
  equal([c.offer?.discountValue, c.offer?.durationMonths, c.offer?.duration], [20, 3, "repeating"], "offer");
  equal(r.data?.leaveOfferCode, "NEWYEAR20", "leave offer code");
});

statement("01.7", "At midnight Eastern on 1 Jan it switches off by itself: no campaign, and the code is refused", async () => {
  const last = await fn("promo-code-lookup", { action: "current_offer", now: "2027-01-01T04:59:00Z" });
  equal(last.data?.campaign?.code, "NEWYEAR20", "11:59pm ET on 31 Dec: still on");
  const after = await fn("promo-code-lookup", { action: "current_offer", now: "2027-01-01T05:00:00Z" });
  equal(after.data?.campaign ?? null, null, "12:00am ET on 1 Jan: off");
  // The code itself carries the same end, so an old tab can't get it late.
  const [c] = await sql(`select expires_at <= '2027-01-01T05:00:00Z'::timestamptz as ends from platform_promo_codes where code = 'NEWYEAR20'`);
  equal(c.ends, true, "code ends by then");
});

statement("01.8", "The migration is safe to run twice", async () => {
  await sql(source("supabase/migrations/20261202120000_new_year_newyear20.sql"));
  const [n] = await sql(`select (select count(*) from platform_promo_codes where upper(code) = 'NEWYEAR20')::int codes,
    (select count(*) from platform_site_offers where name = 'New Year 2026')::int offers`);
  equal([n.codes, n.offers], [1, 1], "one of each");
});

statement("01.6", "The leave popup, the banner and the card step read the campaign; nothing says Black Friday", async () => {
  const panel = source("apps/web/src/components/onboarding/exit-offer-panel.tsx");
  ok(!/Black Friday price|until Monday|30% off your first 3 months, plus/.test(panel), "no Black Friday words left in the popup");
  ok(/campaignPopupWords\(currentOffer\.campaign\)/.test(source("apps/web/src/components/onboarding/onboarding-screen.tsx")), "popup gets the campaign's words");
  const page = source("apps/web/src/app/(marketing)/page.tsx");
  ok(/<BlackFridayBanner text=\{campaign!\.bannerText\}/.test(page), "banner text comes from the campaign");
  const step = source("apps/web/src/components/onboarding/steps/payment-step.tsx");
  ok(/data-testid="trial-offer-price"/.test(step) && /offerMonthsText\(promo, plan\.amountCents\)/.test(step), "card step says $229 -> $183.20/mo for 3 months, then $229");
  ok(/No charge today\./.test(step) && /Your first payment is on \$\{firstPayment\}/.test(step), "no charge today, first payment date");
  ok(/\{campaign!\.finePrint\}/.test(step), "fine print near the price");
});

statement("01.9", "The code goes on the Stripe customer and subscription as promo, with the phone number", async () => {
  const f = source("supabase/functions/signup-payment-intent-v2/index.ts");
  ok(/customers\.update\(stripeCustomerId, \{ metadata: \{ promo: promo\.code \} \}\)/.test(f), "customer promo");
  ok(/d247_promo_code: promo\.code, promo: promo\.code/.test(f), "subscription promo");
  ok(/stampStripeCustomer\(stripe, stripeCustomerId/.test(f), "attribution stamped");
  ok(/phone: metadata\.phone/.test(source("supabase/functions/_shared/signup-attribution.ts")), "phone in Stripe's Phone field");
});

await run(import.meta.url);
