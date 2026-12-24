// Proves spec 02 · Landing in the portal after the card.
//
// A full provision makes a company and a Stripe subscription, so the walk from
// the card into the portal is in the QA report. Here: the link is always made,
// and a link of that kind works once.
import { statement, run, ok, equal } from "../../eval-kit.mjs";
import { makeUser, magicLinkHash, useMagicLink, source } from "./lib/account.mjs";

statement("02.1", "signup-provision always returns a portal sign-in link (no switch)", async () => {
  const src = source("supabase/functions/signup-provision/index.ts");
  // A read of the switch, not the word: the code's own comment says it is gone.
  ok(!/Deno\.env\.get\(\s*["']SIGNUP_PORTAL_MAGICLINK/.test(src), "signup-provision still reads SIGNUP_PORTAL_MAGICLINK");
  ok(/generateLink\(\s*\{[\s\S]{0,80}type:\s*["']magiclink["']/.test(src), "signup-provision does not make a magic link");
});

statement("02.3", "The sign-in link works once", async () => {
  const u = await makeUser({ tag: "link", confirmed: true });
  const hash = await magicLinkHash(u.email);
  ok(hash, "no link was made");
  equal(await useMagicLink(hash), 200, "first use");
  ok((await useMagicLink(hash)) >= 400, "the link signed in a second time");
});

statement("02.16", "The portal opens before the site pages, emails, notices, labels and ad reports are done", async () => {
  const src = source("supabase/functions/signup-provision/index.ts").replace(/\r\n/g, "\n");
  const handedOver = src.indexOf('reach("site_published");');
  const reply = src.lastIndexOf("return jsonResponse({");
  ok(handedOver > 0 && reply > handedOver, "the hand-over comes before the reply");
  for (const job of ["recordDone", "seedBookingSite", "finishBilling", "reportTrial", "sendEmails"]) {
    ok(src.includes(`later(${job}());`), `${job} is finished after the reply`);
    ok(!src.includes(`await ${job}()`), `${job} is not waited for`);
  }
  ok(src.indexOf("await seedTenantCmsContent") === -1 || src.indexOf("const seedBookingSite") > handedOver, "site pages after the hand-over");
  const begin = source("supabase/functions/signup-begin/index.ts");
  for (const job of ["recordDone", "saveSource", "sendCode", "reportRegistration"]) {
    ok(begin.includes(`later(${job}());`), `signup-begin: ${job} is finished after the reply`);
  }
});

statement("02.17", "A trial under two minutes old keeps its end date; an older one starts again", async () => {
  const src = source("supabase/functions/signup-provision/index.ts");
  ok(/const TRIAL_JUST_STARTED_SEC = 120;/.test(src), "two minutes");
  ok(/if \(!meta\.trialRestartedAt && trialWaitedSec > TRIAL_JUST_STARTED_SEC\) \{\s*const newEnd = restartedTrialEnd\(subscription\);/.test(src), "only an older trial is moved");
});

statement("02.18", "The four signup calls run in the database's region", async () => {
  const api = source("apps/web/src/components/onboarding/onboarding-api.ts").replace(/\r\n/g, "\n");
  for (const name of ["signup-begin", "signup-begin-oauth", "signup-payment-intent-v2", "signup-provision"]) {
    const at = api.search(new RegExp(`callFunction<[^(]*\\(\\s*"${name}"`));
    ok(at > 0, `${name} is called`);
    ok(/nearDatabase: true/.test(api.slice(at, at + 500)), `${name} is not marked nearDatabase`);
  }
});

await run(import.meta.url);
