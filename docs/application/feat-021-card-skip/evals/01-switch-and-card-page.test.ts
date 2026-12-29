// feat-021 · spec 01 · The switch and the card page (shipped source).
import { describe, expect, it } from "vitest";
import { src } from "./_src";
import { heroCardLine, trialLine } from "../../../../apps/web/src/lib/card-skip";

const MIGRATION = src("supabase/migrations/20261203120000_card_skip.sql");
const STEP = src("apps/web/src/components/onboarding/steps/payment-step.tsx");
const SCREEN = src("apps/web/src/components/onboarding/onboarding-screen.tsx");
const PROVIDER = src("apps/web/src/components/onboarding/onboarding-provider.tsx");
const SWITCH_WEB = src("apps/web/src/lib/card-skip.ts");
const ADMIN = src("apps/admin/components/admin/card-skip-switch.tsx");
const BUILD = src("apps/web/src/components/onboarding/provisioning-screen.tsx");

describe("01 the switch and the card page", () => {
  it("01.1 one switch, default off, read as on-if-any-row-is-on by an anon-callable function", () => {
    expect(MIGRATION).toMatch(/add column if not exists card_skip_enabled boolean not null default false/);
    expect(MIGRATION).toMatch(/select coalesce\(bool_or\(card_skip_enabled\), false\) from public\.admin_settings/);
    expect(MIGRATION).toMatch(/grant execute on function public\.card_skip_enabled\(\) to anon/);
    expect(ADMIN).toMatch(/\.update\(\{ card_skip_enabled: next/);
    expect(ADMIN).toMatch(/\.not\('id', 'is', null\)/);
  });

  it("01.2 off: no link (the step only gets onSkip while the switch is on)", () => {
    expect(SCREEN).toContain("onSkip={cardSkipEnabled ? () => void skipCard() : undefined}");
    expect(STEP).toContain('const canSkip = isTrial && typeof onSkip === "function";');
  });

  it("01.3 the link under the main button, which keeps its words", () => {
    expect(STEP).toContain("Skip for now, I'll add it later");
    expect(STEP).toContain('data-testid="skip-card"');
    expect(STEP).toContain("isTrial ? `Start my ${trialDays}-day free trial`");
    expect(STEP.indexOf('data-testid="skip-card"')).toBeGreaterThan(STEP.indexOf('<ColumnButton form="signup-payment-form"'));
  });

  it("01.4 above the form: No charge today. Your trial is free until [date]", () => {
    expect(STEP).toContain('data-testid="skip-trial-free-until"');
    expect(STEP).toMatch(/Your trial is free until \{formatFirstPayment\(trialEndDate\)\}\./);
  });

  it("01.5 Apple Pay and Google Pay in the form; the in-app browser panel stays", () => {
    expect(STEP).toMatch(/applePay: ?"auto"/);
    expect(STEP).toMatch(/googlePay: ?"auto"/);
    expect(SCREEN).toContain("topSlot={state.payment.paid ? null : <OpenInBrowserPanel />}");
  });

  it("01.6 after Skip: no leave popup, and the one loading screen carries on", () => {
    expect(SCREEN).toContain("covered: exitOffer !== null || !isOpen || planPickerOpen || cardSkipping");
    expect(SCREEN).toMatch(/!state\.payment\.promo && !cardSkipping;/);
    expect(PROVIDER).toMatch(/markCardSkipRequested\(\);[\s\S]{0,200}writeExitOfferSeen\(\);/);
    expect(SCREEN).toContain('<SignupWaitScreen label="Starting your free trial…" />');
    expect(BUILD).toContain("<SignupWaitScreen label={line} />");
  });

  it("01.7 the website asks at most once a minute and reads any failure as off", () => {
    expect(SWITCH_WEB).toContain("const MAX_AGE_MS = 60_000;");
    expect(SWITCH_WEB).toMatch(/if \(!res\.ok\) return false;/);
    expect(SWITCH_WEB).toMatch(/catch \{\s*return false;/);
  });
});

describe("01.8 the home page's top line", () => {
  it("01.8 on: no card required, the same as the prices", () => {
    expect(heroCardLine(14, true)).toBe("14 days free · No credit card required");
    expect(trialLine(14, true, "breakdown")).toContain("No card needed");
  });
  it("01.8 off: never says no card while the prices say a card is required", () => {
    expect(heroCardLine(14, false)).toBe("14 days free · Cancel anytime");
    expect(trialLine(14, false, "breakdown")).toContain("card required");
  });
  it("01.8 with no trial on offer, no days are promised", () => {
    expect(heroCardLine(0, true)).toBe("No credit card required");
    expect(heroCardLine(0, false)).toBe("Cancel anytime");
  });
  it("01.8 the page hands the switch to the top as well as the prices", () => {
    const page = src("apps/web/src/app/(marketing)/page.tsx");
    expect(page).toContain("<Hero trialDays={trialDays} cardSkip={cardSkip} />");
    expect(src("apps/web/src/components/sections/hero.tsx")).not.toContain("No credit card required");
  });
});
