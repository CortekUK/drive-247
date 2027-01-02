/**
 * feat-048 · spec 04 · The signup: the card step is back, and the first screen
 * says who it is for. Where it is wired in. The sentence itself is proved in
 * 04-signup-card-step.test.ts; how the screens look, a card typed into Stripe's
 * form, and the link pressed are the QA report's.
 */
import { readFileSync } from "node:fs";
import { statement, run, ok } from "../../eval-kit.mjs";

const source = (p) => readFileSync(new URL(`../../../../${p}`, import.meta.url), "utf8");
const lib = source("apps/web/src/lib/card-skip.ts");
const provider = source("apps/web/src/components/onboarding/onboarding-provider.tsx");
const screen = source("apps/web/src/components/onboarding/onboarding-screen.tsx");
const step = source("apps/web/src/components/onboarding/steps/payment-step.tsx");
const account = source("apps/web/src/components/onboarding/steps/account-step.tsx");

statement("04.1", "One place says whether the signup has a card step, and it says yes", async () => {
  ok(/export const CARD_STEP_AT_SIGNUP: boolean = true;/.test(lib), "CARD_STEP_AT_SIGNUP is true");
  ok(!/CARD_STEP_AT_SIGNUP\s*=/.test(provider) && !/CARD_STEP_AT_SIGNUP\s*=/.test(screen), "nothing else sets it");
});

statement("04.2", "After the business page the card step is the screen: no loader in its place, and no skip by itself", async () => {
  ok(/return !CARD_STEP_AT_SIGNUP && state\.step === "payment" && !state\.error && !isMockSignup\(\);/.test(provider), "the loader does not take the window while the card step is on");
  const auto = provider.slice(provider.indexOf("const autoSkippedRef = useRef(false);"));
  ok(auto.length > 200 && /if \(CARD_STEP_AT_SIGNUP \|\| state\.step !== "payment" \|\| isMockSignup\(\)\) return;/.test(auto), "the card is not skipped by itself while the card step is on");
  ok(/const cardPage = CARD_STEP_AT_SIGNUP \|\| isMockSignup\(\);/.test(screen), "the screen knows there is a card page");
  ok(/\{dialogStep === "payment" && !cardPage \? \(\s*<SignupWaitScreen label="Starting your free trial…" \/>\s*\) : dialogStep === "payment" \? \(\s*<PaymentStep/.test(screen), "the card step is drawn; the loader only without a card page");
  ok(/onSkip=\{cardSkipEnabled \? \(\) => void skipCard\(\) : undefined\}/.test(screen), "Skip is the person's own press");
});

statement("04.3", "Three step lines: You, Your business, Card; the card step is the last", async () => {
  ok(/CARD_STEP_AT_SIGNUP \? \["You", "Your business", "Card"\] : \["You", "Your business"\]/.test(screen), "three labels while the card step is on");
  ok(/dialogStep === "payment"\s+\? PROGRESS_LABELS\.length - 1/.test(screen), "the card step is the last line");
  ok(/\) : dialogStep === "payment" && !exitOffer && cardPage \? \(/.test(screen), "its step lines are drawn on the card page");
});

statement("04.6", "The sentence sits on a free-trial card step, under the trial line and above Skip for now", async () => {
  ok(/const offerLine = isTrial \? cardStepOfferLine\(promo\) : null;/.test(step), "only on a free trial, from the offer the server put on the subscription");
  ok(/\{offerLine && !\(choice && cardOpen\) && \(\s*<p [^>]*data-testid="card-step-offer">\s*\{offerLine\}\s*<\/p>/.test(step), "shown, but not on the in-app card form");
  const at = (needle) => step.indexOf(needle);
  ok(at('data-testid="trial-subline"') > 0 && at('data-testid="trial-subline"') < at('data-testid="card-step-offer"'), "under the trial line");
  ok(at('data-testid="card-step-offer"') < at('data-testid="skip-card"'), "above Skip for now");
  ok(at('data-testid="skip-card"') < at('data-testid="plan-line"'), "and Skip is above the plan and the card fields");
});

statement("04.7", "Skip for now shows on a free trial while the switch is on", async () => {
  ok(/const canSkip = isTrial && typeof onSkip === "function";/.test(step), "a free trial, and the shell offered it");
  ok(/\{canSkip && !choice && \(/.test(step) && /"Skip for now, add a card later"/.test(step), "the button and its words");
  ok(/void cardSkipEnabledInBrowser\(\)\.then\(\(on\) => \{\s*if \(live\) setCardSkipEnabled\(on\);/.test(provider), "the switch is read from super admin's setting");
});

statement("04.9", "The first screen's heading says what Drive247 is", async () => {
  ok(/title="Software to run your car rental business"/.test(account), "the new heading");
  ok(!/<ScreenHead title="Let's get you on the road"/.test(account), "the old heading is gone");
});

statement("04.10", "Under it, a line sends someone looking to rent a car to the Find a rental car page", async () => {
  ok(/Looking to rent a car\?\{" "\}\s*<a\s+href="\/find-a-car"[\s\S]{0,400}data-testid="signup-renter-link"[\s\S]{0,400}>\s*Find one here\s*<\/a>/.test(account), "the words and the link");
  ok(/\{ label: "Find a rental car", href: "\/find-a-car" \}/.test(source("apps/web/src/components/layout/footer.tsx")), "/find-a-car is the Find a rental car page");
});

statement("04.11", "Pressing the link closes the signup on the way out, and is counted", async () => {
  ok(/onClick=\{\(\) => \{\s*if \(!isMockSignup\(\)\) captureSignup\("signup_renter_link_clicked", undefined, \{ transport: "sendBeacon" \}\);\s*onRenterLeave\?\.\(\);\s*\}\}/.test(account), "the event, then the close");
  ok(/onRenterLeave=\{requestClose\}/.test(screen), "the close is the signup's own");
  ok(/\} else if \(!isOpen\) \{\s*window\.sessionStorage\.removeItem\(OPEN_PLAN_KEY\);/.test(provider), "a closed signup forgets it was open, so it does not reopen by itself");
  ok(/\| "signup_renter_link_clicked"/.test(source("apps/web/src/lib/analytics.ts")), "the event is a known signup event");
});

statement("04.13", "With the switch false the signup is as it was from 21 Dec to 2 Jan: the loader, and the card skipped by itself", async () => {
  const auto = provider.slice(provider.indexOf("const autoSkippedRef = useRef(false);"));
  ok(/if \(!state\.payment\.clientSecret \|\| state\.payment\.paid \|\| autoSkippedRef\.current\) return;\s+autoSkippedRef\.current = true;\s+void skipCard\(\);/.test(auto), "the automatic skip is still there behind the switch");
  ok(/const startingTrial = dialogStep === "payment" && !cardPage && !resolving && !exitOffer;/.test(screen), "and so is the loader");
});

await run(import.meta.url);
