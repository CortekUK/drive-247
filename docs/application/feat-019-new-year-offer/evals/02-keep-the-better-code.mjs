/**
 * feat-019 · spec 02 · Which code a returning signup gets, end to end on STAGING
 * (Stripe TEST mode: staging's SIGNUP_STRIPE_MODE is test, so no card is ever
 * charged). Needs the migration and signup-payment-intent-v2 with feat-019.
 *
 * To make a signup that already holds an earlier campaign's code (like the five
 * Black Friday signups), the New Year campaign is set aside for a few seconds
 * while an eval campaign runs, then put back exactly as it was. Cleanup puts it
 * back even when a check fails.
 */
import { readFileSync } from "node:fs";
import { statement, cleanup, run, sql, fn, signIn, equal, ok, STAGING_URL } from "../../eval-kit.mjs";

const TAG = `EVNY${Date.now().toString(36).toUpperCase()}`;
const PLAN = "growth_2"; // Growth, $229, 14-day trial (the plan on sale)
const ROOT = new URL("../../../../", import.meta.url);

function serviceKey() {
  const text = readFileSync(new URL(".staging-credentials.local", ROOT), "utf8");
  const m = text.match(/^STAGING_SERVICE_ROLE_KEY=(.+)$/m);
  if (!m) throw new Error("STAGING_SERVICE_ROLE_KEY missing");
  return m[1].trim();
}
const SERVICE = serviceKey();

/** A signup that has made its account and reached the card step (no card yet). */
async function newSignup(label) {
  const email = `eval+${TAG.toLowerCase()}-${label}@example.com`;
  const password = `Ev-${TAG}-${label}-9x`;
  const now = new Date().toISOString();
  const res = await fetch(`${STAGING_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email, password, email_confirm: true,
      app_metadata: { d247_signup: { v: 1, status: "account_created", planId: PLAN, fullName: `Eval ${label}`, email, mode: "test", createdAt: now, updatedAt: now } },
    }),
  });
  const body = await res.json();
  if (!res.ok || !body.id) throw new Error(`could not make the signup: ${JSON.stringify(body).slice(0, 200)}`);
  cleanup(() => fetch(`${STAGING_URL}/auth/v1/admin/users/${body.id}`, { method: "DELETE", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } }));
  cleanup(() => sql(`delete from signup_attempts where auth_user_id = '${body.id}'`).catch(() => {}));
  return { id: body.id, token: await signIn({ email, password }) };
}
const cardStep = (s, body = {}) => fn("signup-payment-intent-v2", { planId: PLAN, ...body }, { as: s.token });

/** Run `during` while an eval campaign with a `percent`% code is the running one. */
async function withEarlierCampaign(percent, during) {
  const code = `${TAG}-${percent}`;
  await sql(`insert into platform_promo_codes (code, kind, discount_type, discount_value, duration, duration_months, note, status)
    values ('${code}', 'campaign', 'percent', ${percent}, 'repeating', 3, 'feat-019 eval', 'active')`);
  cleanup(() => sql(`delete from platform_promo_code_stripe where promo_code_id in (select id from platform_promo_codes where code = '${code}');
    delete from platform_promo_holds where code = '${code}';
    delete from platform_promo_codes where code = '${code}'`));
  const [ny] = await sql(`select id, status from platform_site_offers where name = 'New Year 2026'`);
  ok(ny, "the New Year campaign is on staging");
  await sql(`update platform_site_offers set status = 'draft' where id = '${ny.id}'`);
  const restore = () => sql(`update platform_site_offers set status = '${ny.status}' where id = '${ny.id}'`);
  cleanup(restore);
  const [o] = await sql(`insert into platform_site_offers (name, promo_code, starts_at, ends_at, banner_text, headline, fine_print, status)
    values ('Eval ${code}', '${code}', now() - interval '1 minute', now() + interval '10 minutes', 'b', 'h', 'f', 'scheduled') returning id`);
  try {
    return await during(code);
  } finally {
    await sql(`delete from platform_site_offers where id = '${o.id}'`);
    await restore();
    // Like BF30 today: the earlier campaign is over and its code has expired.
    await sql(`update platform_promo_codes set expires_at = now() where code = '${code}'`);
  }
}

let fresh;
statement("02.1", "A new signup during New Year gets NEWYEAR20: $183.20 a month on Growth after the 14-day trial", async () => {
  fresh = await newSignup("fresh");
  const r = await cardStep(fresh);
  equal(r.status, 200, `status (${JSON.stringify(r.data).slice(0, 160)})`);
  equal(r.data.promo?.displayCode, "NEWYEAR20", "code");
  equal(r.data.promo?.campaign?.headline, "New Year offer: 20% off your first 3 months", "campaign words travel with it");
  equal([r.data.intentType, r.data.trialDays, r.data.mode], ["setup", 14, "test"], "trial card step, test mode");
  equal(r.data.bill?.discountedBillCents, 18320, "first 3 bills");
});

statement("02.2", "A signup still waiting for a card with a better earlier campaign code keeps it, on the same subscription, and its code is not swapped", async () => {
  const keeper = await newSignup("keeper");
  const first = await withEarlierCampaign(30, async (code) => {
    const r = await cardStep(keeper);
    equal(r.data?.promo?.displayCode, code, "got the earlier campaign's 30%");
    return r.data;
  });
  const again = await cardStep(keeper);
  equal(again.status, 200, `status (${JSON.stringify(again.data).slice(0, 160)})`);
  equal(again.data.promo?.displayCode, first.promo.displayCode, "kept the 30% code, not NEWYEAR20");
  equal(again.data.stripeSubscriptionId, first.stripeSubscriptionId, "same unfinished subscription");
  equal(again.data.bill?.discountedBillCents, 16030, "Growth at 30% off: $160.30");
  const typed = await cardStep(keeper, { promoCode: "NEWYEAR20" });
  equal(typed.data?.promo?.displayCode, first.promo.displayCode, "typing NEWYEAR20 (Bryan's link) does not swap it");
});

statement("02.3", "An earlier code worth less is replaced by NEWYEAR20, never both", async () => {
  const weaker = await newSignup("weaker");
  const first = await withEarlierCampaign(10, async (code) => {
    const r = await cardStep(weaker);
    equal(r.data?.promo?.displayCode, code, "got the earlier 10%");
    return r.data;
  });
  const again = await cardStep(weaker);
  equal(again.data.promo?.displayCode, "NEWYEAR20", "NEWYEAR20 now");
  ok(again.data.stripeSubscriptionId !== first.stripeSubscriptionId, "the old unfinished subscription was replaced (one discount only)");
  equal(again.data.bill?.discountedBillCents, 18320, "Growth at 20% off");
});

statement("02.4", "Bryan's link: a no-card trial with no code signs in and gets NEWYEAR20 once the card step opens", async () => {
  ok(fresh, "02.1 ran");
  // Same person coming back through drive-247.com/?signup=start&promo=NEWYEAR20.
  const back = await cardStep(fresh, { promoCode: "NEWYEAR20" });
  equal(back.data?.promo?.displayCode, "NEWYEAR20", "code");
  const src = readFileSync(new URL("apps/web/src/components/onboarding/onboarding-provider.tsx", ROOT), "utf8");
  ok(/params\.get\("signup"\) === "start"/.test(src), "?signup=start opens the signup");
});

await run(import.meta.url);
