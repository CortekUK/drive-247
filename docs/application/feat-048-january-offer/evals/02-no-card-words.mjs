/**
 * feat-048 · spec 02 · Where the sentence is wired in. The words themselves are
 * proved in 02-no-card-words.test.ts; how the pages look is the QA report's.
 */
import { readFileSync } from "node:fs";
import { statement, run, ok } from "../../eval-kit.mjs";

const source = (p) => readFileSync(new URL(`../../../../${p}`, import.meta.url), "utf8");
const home = source("apps/web/src/app/(marketing)/page.tsx");
const turo = source("apps/web/src/app/(marketing)/turo-alternative/page.tsx");

statement("02.4", "The homepage hero says the sentence only with card skip on and a campaign percent; otherwise its old words", async () => {
  ok(/<Hero trialDays=\{trialDays\} percentOff=\{cardSkip \? campaignPercentOff\(campaignOffer\) : null\} \/>/.test(home), "the page gives the hero the percent only while card skip is on");
  const hero = source("apps/web/src/components/sections/hero.tsx");
  ok(/\{percentOff \? \(/.test(hero), "the hero chooses by the percent");
  ok(/No card needed to start\.<\/span>/.test(hero) && /Add one during your trial to get \{percentOff\}% off\.<\/span>/.test(hero), "the two sentences, with the campaign's percent");
  ok(/days free · ` : ""\}No credit card required/.test(hero), "the old words are still there for when no offer runs");
});

statement("02.5", "The homepage plan cards' trial line is given the page's own offer", async () => {
  ok(/<PricingSection plans=\{plans\} offer=\{offer\} enterprise=\{enterprise\} detailed cardSkip=\{cardSkip\} \/>/.test(home), "the pricing section gets the offer and the switch");
  ok(/trialLine\(trialDays, cardSkip, "breakdown", campaignPercentOff\(offer\)\)/.test(source("apps/web/src/components/pricing/pricing-breakdown.tsx")), "the long cards");
  ok(/trialLine\(trialDays, cardSkip, "card", campaignPercentOff\(offer\)\)/.test(source("apps/web/src/components/pricing/plan-card.tsx")), "the short cards");
  ok(/trialLine\(sharedTrial, cardSkip, "shared", campaignPercentOff\(offer\)\)/.test(source("apps/web/src/components/sections/pricing.tsx")), "the line above the short cards");
});

statement("02.6", "The Turo page says it in its four places, and reads as before without it", async () => {
  ok(/const offerLine = noCardOfferLine\(cardSkip, campaignPercentOff\(offer\)\);/.test(turo), "one sentence for the page");
  ok(/const noCard = offerLine \? ` \$\{offerLine\}` : cardSkip \? " No card needed\." : "";/.test(turo), "else the old words, else nothing");
  ok(/<p className="terms">14-day free trial\.\{noCard\} Keep Turo running while you switch\.<\/p>/.test(turo), "under the hero buttons");
  ok(/<p>Name your site and add your cars\.\{noCard\}<\/p>/.test(turo), "step 1");
  ok(/<p className="small">14-day free trial\.\{noCard\} Turo fees: up to 30% per trip\.<\/p>/.test(turo), "the closing section");
  ok(/\{offerLine \?\? \(cardSkip \? "No card needed\. 0% commission\." : "0% commission\."\)\}/.test(turo), "the phone's sticky bar");
});

statement("02.7", "Both pages read the campaign and the switch on the server for each request", async () => {
  for (const [name, page] of [["homepage", home], ["Turo page", turo]]) {
    ok(/await connection\(\);/.test(page), `${name} renders per request`);
    ok(/fetchCampaignOffer\(testNow\)/.test(page) && /fetchCardSkipEnabled\(\)/.test(page), `${name} asks for the campaign and the switch`);
  }
  ok(/cache: "no-store"/.test(source("apps/web/src/lib/campaign.ts")) && /cache: "no-store"/.test(source("apps/web/src/lib/card-skip.ts")), "neither answer is cached by the server");
});

await run(import.meta.url);
