// feat-021 · spec 03 · The banner and "Add card" in the portal.
import { describe, expect, it } from "vitest";
import { addCardWords, cardOnFilePhoneLine, cardSourceFromQuery, choosePayWords, hasWallet, needsCard, noCardBanner, noCardPhoneLine } from "../../../../apps/portal/src/lib/card-skip";
import { src } from "./_src";

const END = Date.parse("2026-12-17T12:00:00Z");
const TZ = "UTC";
const BANNER = src("apps/portal/src/components/banners/sources/no-card-trial-banner.tsx");
const BANNERS = src("apps/portal/src/components/banners/use-app-banners.ts");
const HOST = src("apps/portal/src/components/card-skip/add-card-host.tsx");
const LAYOUT = src("apps/portal/src/app/(dashboard)/layout.tsx");
const FN = src("supabase/functions/platform-card/index.ts");

const trial = (card: string | null, end = END) => ({ status: "trialing", card_last4: card, trial_end: new Date(end).toISOString() });

describe("03 the banner and Add card", () => {
  it.each([
    [1, "2026-12-03T12:00:00Z", "Your free trial ends on December 17 (14 days left). Add a card to keep your account and booking site.", false],
    [2, "2026-12-14T12:01:00Z", "Your account closes on December 17 (3 days left). Add a card to keep your account and booking site.", true],
    [3, "2026-12-16T13:00:00Z", "Your account closes on December 17 (1 day left). Add a card to keep your account and booking site.", true],
  ])("03.1 #%i now %s: %s", (_n, now, text, amber) => {
    const nowMs = Date.parse(now as string);
    expect(needsCard(trial(null), nowMs)).toBe(true);
    const b = noCardBanner(END, nowMs, TZ);
    expect(b.text).toBe(text);
    expect(b.closing).toBe(amber);
  });

  it("03.1 #4 the trial is over: no banner; #5 a card on file: no banner", () => {
    expect(needsCard(trial(null), Date.parse("2026-12-17T12:01:00Z"))).toBe(false);
    expect(needsCard(trial("4242"), Date.parse("2026-12-03T12:00:00Z"))).toBe(false);
    expect(needsCard({ status: "active", card_last4: null, trial_end: null }, Date.now())).toBe(false);
  });

  it("03.1 it cannot be dismissed, and Add card opens the form in place", () => {
    const banner = BANNER.slice(BANNER.indexOf("return ["));
    expect(banner).not.toMatch(/dismissal:\s*\{/);
    expect(banner).toContain('action: { label: "Add card", onClick: () => void openAddCard("banner") }');
  });

  it("03.2 amber in the last 3 days; the charge countdown stands down while it shows", () => {
    expect(BANNER).toContain('severity: closing ? "warning" : "info"');
    // v1: the banner row. v2: the strip at the top of the page. One of the two, never both.
    expect(BANNERS).toContain("const trialNotice = onV2 ? [] : noCard.length ? noCard : trial;");
    expect(src("apps/portal/src/components/banners/trial-top-strip.tsx")).toContain("const banners = noCard.length ? noCard : trial;");
  });

  it.each([
    [1, "2026-12-03T12:00:00Z", 20, "Trial ends Dec 17 · 20% off saved"],
    [2, "2026-12-14T12:01:00Z", 20, "Account closes Dec 17 · 20% off saved"],
    [3, "2026-12-03T12:00:00Z", null, "Trial ends Dec 17"],
  ])("03.10 #%i on a phone, now %s with %s off: %s", (_n, now, off, line) => {
    expect(noCardPhoneLine(END, Date.parse(now), off, TZ)).toBe(line);
  });

  it("03.10 the strip carries the phone line", () => {
    expect(BANNER).toContain("phoneLine: noCardPhoneLine(end, now, offer?.percent)");
  });

  it.each([
    [1, 14, "$103.20", false, "Trial ends Jan 5, then $103.20"],
    [2, 0, "$103.20", false, "Trial ends today, then $103.20"],
    [3, 14, null, false, "Trial ends Jan 5"],
    [4, 14, "$103.20", true, "Cancelled · access ends Jan 5"],
  ])("03.11 #%i with a card, %i days left, %s, cancelled %s: %s", (_n, daysLeft, price, cancelling, line) => {
    expect(cardOnFilePhoneLine({ endsOn: "Jan 5", daysLeft, price, cancelling })).toBe(line);
  });

  it("03.11 the countdown carries the phone line", () => {
    const countdown = src("apps/portal/src/components/banners/sources/trial-countdown-banner.tsx");
    expect(countdown).toContain("phoneLine: cardOnFilePhoneLine({ endsOn, daysLeft: left, price, cancelling })");
  });

  it("03.3 the same form as the signup: Payment Element with card, Apple Pay, Google Pay", () => {
    expect(HOST).toContain("<PaymentElement");
    // The card screen is the card fields alone; the wallets are on the first screen (03.13).
    expect(HOST).toMatch(/applePay: "never", googlePay: "never"/);
    expect(LAYOUT).toContain("<AddCardHost />");
    expect(FN).toContain("let clientSecret = setupClientSecretOf(sub);");
    expect(FN).toContain("paymentMethodDomains.create({ domain_name: host })");
  });

  it("03.4 the card becomes the default on the customer AND the subscription; no trial end is sent", () => {
    expect(FN).toContain("stripe.customers.update(customerId, { invoice_settings: { default_payment_method: pm } })");
    expect(FN).toMatch(/stripe\.subscriptions\.update\(sub\.id, \{\s*default_payment_method: pm,/);
    const finish = FN.slice(FN.indexOf('if (body.action === "finish")'));
    expect(finish).not.toMatch(/trial_end\s*:/);
    expect(finish).not.toMatch(/trial_period_days|proration_behavior/);
  });

  it("03.5 the discount is left as it is (no coupon or promotion is sent)", () => {
    const finish = FN.slice(FN.indexOf('if (body.action === "finish")'));
    expect(finish).not.toMatch(/coupon|discounts|promotion_code/);
  });

  it("03.13 the first screen: Google Pay, Apple Pay or a card, with its own heading", () => {
    expect(HOST).toContain('useState<"choose" | "card">("choose")');
    expect(HOST).toMatch(/googlePay: "always" as const, applePay: "always" as const/);
    expect(HOST).toContain('"Pay with card"');
    // Dollars on the wallet's sheet, not the Stripe account's own currency.
    expect(HOST).toMatch(/mode: "setup",\s+currency: "usd"/);
    expect(choosePayWords("banner", END, TZ)).toEqual({
      title: "Choose how to pay",
      line: "Save a way to pay to keep your account and booking site. No charge until December 17.",
    });
    expect(choosePayWords("publish", END, TZ).line).toBe("Save a way to pay and your booking site goes live. No charge until December 17.");
    expect(choosePayWords("banner", null).line).toContain("No charge until your trial ends.");
  });

  it("03.14 a device with no wallet gets the card fields at once", () => {
    expect(hasWallet({ applePay: false, googlePay: true })).toBe(true);
    expect(hasWallet({ applePay: true })).toBe(true);
    expect(hasWallet({ applePay: false, googlePay: false })).toBe(false);
    expect(hasWallet(undefined)).toBe(false);
    expect(HOST).toContain("else onNoWallet();");
    expect(HOST).toContain("onLoadError={onNoWallet}");
  });

  it("03.6 a declined card or failed 3-D Secure: Stripe's message on the form, nothing cancelled", () => {
    expect(HOST).toContain('setError(confirmError.message ?? "That card didn\'t go through. Try another card.")');
    expect(HOST).not.toMatch(/subscriptions\.cancel|action: "cancel"/);
  });

  it("03.7 only the company's admins (or a super admin); another customer's setup intent is refused", () => {
    expect(FN).toContain("authorizeTenantAccess(supabase, user.id, tenantId)");
    expect(FN).toContain('["head_admin", "admin"].includes(String(me?.role ?? ""))');
    expect(FN).toContain('return errorResponse("That card setup does not belong to this company", 403);');
  });

  it("03.8 ?addCard=1&src= opens the form and is taken off the address", () => {
    expect(HOST).toMatch(/params\.get\("addCard"\) !== "1"/);
    expect(HOST).toContain('params.delete("addCard");');
    expect(cardSourceFromQuery("email_day7")).toBe("email_day7");
    expect(cardSourceFromQuery("evil")).toBe("banner");
    expect(addCardWords("publish", END, TZ)).toEqual({ title: "Add a card to go live", line: "No charge until December 17." });
  });
});
