/**
 * feat-019 · spec 03 · Tracking, the ad link, and the card step inside the
 * Facebook app. What the page does is read from the shipped source; what a
 * person sees is on the QA report.
 */
import { readFileSync } from "node:fs";
import { statement, run, fn, equal, ok } from "../../eval-kit.mjs";

const source = (p) => readFileSync(new URL(`../../../../${p}`, import.meta.url), "utf8");
const PROVIDER = source("apps/web/src/components/onboarding/onboarding-provider.tsx");
const PANEL = source("apps/web/src/components/onboarding/open-in-browser-panel.tsx");

statement("03.1", "promo_code is sent on signup_opened, signup_account_created and signup_trial_started", async () => {
  for (const ev of ["signup_opened", "signup_account_created", "signup_trial_started"]) {
    ok(new RegExp(`captureSignup\\("${ev}", \\{[^}]*\\.\\.\\.promoCodeProps\\(\\)`).test(PROVIDER), `${ev} carries promo_code`);
  }
});

statement("03.2", "promo_code is the code the server applied (BF30 for someone keeping it), else the running campaign's", async () => {
  ok(/const code = appliedSignupCode \?\? lastKnownOffer\(\)\?\.campaign\?\.code \?\? readReferralCodeFromDocument\(\);/.test(PROVIDER), "order of preference");
  ok(/appliedSignupCode = res\.promo\?\.displayCode \?\? null;/.test(PROVIDER), "set from the card step's answer");
});

statement("03.3", "The ad link's UTMs stay on the page through ?signup=start (only `signup` and `fresh` are taken off)", async () => {
  const block = PROVIDER.slice(PROVIDER.indexOf('params.get("signup") === "start"'), PROVIDER.indexOf('params.get("signup") === "start"') + 700);
  ok(/params\.delete\("signup"\);/.test(block) && /params\.delete\(FRESH_START_PARAM\);/.test(block), "removes only its own markers");
  ok(!/utm_/.test(block) && /window\.history\.replaceState\([\s\S]*query/.test(block), "keeps the rest of the query, UTMs included");
});

statement("03.4", "The ad's ?promo=NEWYEAR20 is read like a code, and during the campaign it is the campaign's own code (never refused)", async () => {
  const page = source("apps/web/src/app/(marketing)/page.tsx");
  ok(/normalizeReferralCode\(params\.ref \?\? params\.promo\)/.test(page), "?promo= read");
  const r = await fn("promo-code-lookup", { code: "newyear20" });
  equal(r.data?.valid, true, "NEWYEAR20 looked up as valid during the campaign");
});

statement("03.5", "Inside the Facebook app, the card step offers \"Email me a link to finish in Safari or on your computer\"", async () => {
  ok(/Email me a link to finish in \{browser\} or on your computer/.test(PANEL), "the button (browser is Safari on iPhone, Chrome on Android)");
  ok(/await sendFinishLaterLink\(\)/.test(PANEL), "sends the 7-day finish-later link");
  ok(/captureSignup\("finish_later_requested", \{ surface: "in_app_browser"/.test(PANEL), "tracked");
  ok(/if \(!inAppBrowser \|\| platform === "other"\) return null;/.test(PANEL), "only inside an app's browser");
  // The link carries the running campaign's code, so it opens on the New Year price.
  ok(/const leaveCode = current\.campaign\?\.code \?\? current\.leaveOfferCode \?\? EXIT_OFFER_CODE;/.test(PROVIDER), "link carries NEWYEAR20");
});

await run(import.meta.url);
