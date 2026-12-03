import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { shouldShowExitOffer, type ExitOfferGate } from "../../../../apps/web/src/components/onboarding/exit-offer";

// Spec 01 · where the leave offer may show.
const base: ExitOfferGate = { step: "payment", paid: false, promoApplied: false, busy: false, seenLocally: false, seenOnAccount: false, covered: false };
const root = join(__dirname, "../../../../apps/web/src");

describe("01 exit offer", () => {
  it("01.1 still shows on the card step, as before", () => {
    expect(shouldShowExitOffer(base)).toBe(true);
  });
  it("01.2 now also shows on the steps before the card: plan, account, verify", () => {
    for (const step of ["plan", "account", "verify"]) expect(shouldShowExitOffer({ ...base, step })).toBe(true);
  });
  it("01.3 never after the card step", () => {
    for (const step of ["provisioning", "done"]) expect(shouldShowExitOffer({ ...base, step })).toBe(false);
  });
  it("01.4 before the card: not when a code is already carried, and not during a campaign", () => {
    expect(shouldShowExitOffer({ ...base, step: "account", carriedCode: true })).toBe(false);
    expect(shouldShowExitOffer({ ...base, step: "account", campaign: true })).toBe(false);
  });
  it("01.5 once per visitor, anywhere: seen here or on the account hides it", () => {
    expect(shouldShowExitOffer({ ...base, step: "account", seenLocally: true })).toBe(false);
    expect(shouldShowExitOffer({ ...base, seenOnAccount: true })).toBe(false);
  });
  it("01.6 never with a code applied, or once paid", () => {
    expect(shouldShowExitOffer({ ...base, promoApplied: true })).toBe(false);
    expect(shouldShowExitOffer({ ...base, paid: true })).toBe(false);
  });
  it("01.7 accepting before the card keeps the code for the card step", () => {
    const screen = readFileSync(join(root, "components/onboarding/onboarding-screen.tsx"), "utf8");
    expect(screen).toMatch(/if \(state\.step !== "payment"\) \{[\s\S]{0,200}writeReferralCodeInDocument\(leaveOfferCode\)/);
  });
  it("01.8 the website offer uses the same code and the same seen mark, and tracks the page", () => {
    const site = readFileSync(join(root, "components/marketing/site-exit-offer.tsx"), "utf8");
    for (const s of ["EXIT_OFFER_CODE", "readExitOfferSeen()", "writeExitOfferSeen()", 'surface: "site"', "page: pathname"]) expect(site).toContain(s);
  });
  it("01.9 the old second 'Leave for now?' box is gone", () => {
    const screen = readFileSync(join(root, "components/onboarding/onboarding-screen.tsx"), "utf8");
    expect(/Keep going/.test(screen.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ""))).toBe(false);
  });
});
