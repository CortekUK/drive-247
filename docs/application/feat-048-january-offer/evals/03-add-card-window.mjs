/**
 * feat-048 · spec 03 · Where the offer line is wired into the portal's Add card
 * window. The words are proved in 03-add-card-window.test.ts; how the window
 * looks, and a real card on it, are the QA report's.
 */
import { readFileSync } from "node:fs";
import { statement, run, ok } from "../../eval-kit.mjs";

const source = (p) => readFileSync(new URL(`../../../../${p}`, import.meta.url), "utf8");
const host = source("apps/portal/src/components/card-skip/add-card-host.tsx");
const banner = source("apps/portal/src/components/banners/sources/no-card-trial-banner.tsx");
const reader = source("apps/portal/src/hooks/use-signup-discount.ts");

statement("03.3", "The Add card window shows the line on both screens, only on a live trial with no card and a saved discount", async () => {
  ok(/const offerLine = !start\?\.hasCard && needsCard\(subscription, Date\.now\(\)\) \? addCardOfferLine\(savedDiscount\) : null;/.test(host), "no card on file, a live trial, and the saved discount");
  ok(/\{offerLine && \(\s*<p [^>]*data-testid="add-card-offer">\s*\{offerLine\}\s*<\/p>\s*\)\}/.test(host), "the line is drawn when there is one");
  // It sits in the window's heading panel, which both screens share, right after the description.
  const panel = host.slice(host.indexOf("<Drive247Panel"), host.indexOf("</Drive247Panel>"));
  ok(panel.includes("{words.title}") && panel.includes("{words.line}") && panel.includes('data-testid="add-card-offer"'), "in the heading panel, under the title and the description");
  ok(panel.indexOf("{words.line}") < panel.indexOf('data-testid="add-card-offer"'), "after the description");
  ok(!/hidden=\{view !== "choose"\}[\s\S]*data-testid="add-card-offer"/.test(panel), "not tied to one of the two screens");
});

statement("03.4", "The strip and the window read the saved discount through one reader", async () => {
  ok(/const savedDiscount = useSignupDiscount\(\);/.test(host), "the window uses the reader");
  ok(/const saved = useSignupDiscount\(\);/.test(banner), "the strip uses the reader");
  ok(!/promo_code_redemptions/.test(host) && !/promo_code_redemptions/.test(banner), "neither reads the table itself");
  ok(/\.from\("promo_code_redemptions"\)/.test(reader) && /\.eq\("tenant_id", tenant!\.id\)/.test(reader) && /savedPercentOff\(saved, Date\.now\(\)\)/.test(reader), "the reader asks for this company's newest saved discount");
  ok(/phoneLine: noCardPhoneLine\(end, now, offer\?\.percent\)/.test(banner) && /savedDiscountText\(saved\)/.test(banner), "the strip's own words are the same functions as before");
});

statement("03.6", "Saving the card is unchanged: the window still only hands the saved card to platform-card", async () => {
  ok(/body: \{ action: "finish", tenantId, setupIntentId: setupIntent\.id, source \}/.test(host), "finish, with the setup intent");
  ok(!/coupon|promotion_code|discounts:/.test(host.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")), "the window sends no discount anywhere");
});

await run(import.meta.url);
