// feat-030 · spec 05 · "I'll take cash for now".
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { takingCash } from "../../../../apps/portal/src/lib/payment-setup";

const read = (p: string) => readFileSync(fileURLToPath(new URL(`../../../../${p}`, import.meta.url)), "utf8").replace(/\r\n/g, "\n");
const portal = (p: string) => read(`apps/portal/src/${p}`);
const pay = (p: string) => read(`apps/booking/src/northwind-site/site-v2/book-simple/${p}`);
const WINDOW = portal("components/rentals/connect-stripe-required-dialog.tsx");
const GATE = portal("hooks/use-rental-creation-gate.ts");
const FORM = pay("pay-form.tsx");
const SCREEN = pay("pay-screen.tsx");
const TAKE = portal("components/shared/dialogs/add-payment-dialog.tsx");
const PLAN = portal("components/rentals-v2/rental-detail/split-plan.tsx");
const SQL = read("supabase/migrations/20261229120000_cash_payments.sql");

describe("05 cash for now", () => {
  it("05.1 the third choice sits with the other two, for people who may connect payments", () => {
    const choices = WINDOW.slice(WINDOW.indexOf("{mayConnect ? (\n"));
    expect(choices).toContain("I&apos;ll take cash for now");
    expect(WINDOW).toContain("if (cash && mayConnect) {");
  });
  it("05.2 it is saved before New Rental opens", () => {
    const go = WINDOW.slice(WINDOW.indexOf("const continueWithCash"));
    expect(go.indexOf(".update({ cash_payments_since })")).toBeGreaterThan(0);
    expect(go.indexOf("router.push(newRentalHref)")).toBeGreaterThan(go.indexOf("queryClient.setQueryData(gate"));
    expect(go).toContain("if (error || !data?.length)");
  });
  it("05.3 the database keeps the rule too", () => {
    expect(SQL).toContain("before update of cash_payments_since on public.tenants");
    expect(SQL).toContain("u.role in ('head_admin', 'admin')");
    expect(SQL).not.toMatch(/grant .* to anon/i);
  });
  it("05.4 it counts only while nothing is connected", () => {
    const since = "2026-12-29T10:00:00Z";
    expect(takingCash(since, true)).toBe(true);
    expect(takingCash(since, false)).toBe(false);
    expect(takingCash(null, true)).toBe(false);
    expect(takingCash(undefined, true)).toBe(false);
  });
  it("05.4 and 05.12 the gate is open for it, and it comes from the v2-only gate", () => {
    expect(GATE).toContain("blocked: cannotTakeCards && !cashOnly && !dismissed,");
    expect(GATE).toContain("takingCash(data?.cash_payments_since, cannotTakeCards)");
    expect(GATE).toContain("enabled: !!tenant?.id && lean,");
  });
  it("05.5 no card form, link or parts in New Rental", () => {
    expect(SCREEN).toContain("const noCard = staff ? staff.cashOnly === true : cashSite === true;");
    expect(SCREEN).toContain("enabled: !!tenant?.slug && !noCard &&");
    expect(SCREEN).toContain("const everyDays = noCard ? null :");
    expect(FORM).toContain('useState<PayWay>(cashOnly ? "person" : "card")');
    expect(FORM).toContain("{staff && !cashOnly ? <StaffSplitControl");
    expect(pay("staff-pay-choice.tsx")).toContain('[...PAID_WITH, { value: null, label: "Not paid yet" }]');
  });
  it("05.6 not paid yet records nothing, and is never a draft that leaving would cancel", () => {
    expect(FORM).toContain("const saveOnly = cashOnly && notPaidYet;");
    expect(FORM).toContain("if (!saveOnly) writeDraft(");
    expect(FORM).toMatch(/const done = saveOnly\s+\? \{ ok: true as const/);
    // The two jobs that cancel unpaid rentals look only at website cards and emailed links.
    expect(read("supabase/functions/split-payments-run/index.ts")).toContain(".eq('status', 'draft').eq('pay_way', 'link')");
  });
  it("05.7 recording it all later marks the rental paid", () => {
    expect(TAKE).toContain(".eq('status', 'draft').eq('pay_way', 'person')");
    expect(TAKE).toContain("await markPaidIfSettled(rentalId);");
  });
  it("05.8 only recording by hand", () => {
    expect(TAKE).toContain("{selectedCustomerId && !cashOnly && (");
    expect(portal("components/customers/collect-payment-dialog.tsx")).toMatch(/\{!cashOnly && <div className="grid/);
  });
  it("05.9 extra days are billed now, and no card is tried", () => {
    expect(PLAN).toContain("const takeable = !cashOnly && mayEdit");
    expect(PLAN).toContain("cashOnly ? all.map((p) => ({ ...p, chargeOn: today })) : all");
    expect(portal("components/rentals-v2/rental-detail/renewal-card.tsx")).toContain("!canWrite || cashOnly) return null;");
  });
  it("05.10 no hold is promised", () => {
    expect(portal("components/rentals-v2/rental-detail/stage-handover.tsx")).toContain("cashOnly ? 0 : expectedHoldCents(");
  });
  it("05.13 a deposit is not offered, because none can be recorded in cash", () => {
    const stage = portal("components/rentals-v2/rental-detail/stage-payments.tsx");
    const before = stage.slice(0, stage.indexOf('setRequest({ kind: "deposit-take" })'));
    expect(before.slice(before.lastIndexOf("{!"))).toContain("{!cashOnly && !closed");
  });
  it("05.14 the choice says the website sends requests", () => {
    const window = portal("components/rentals/connect-stripe-required-dialog.tsx");
    expect(window).toContain("Get booking requests from your website, and accept or decline each one");
    expect(window).not.toContain("Get paid bookings from your website");
  });
  it("05.11 the dashboard line names no payment company", () => {
    const strip = portal("components/dashboard-v2/stripe-connect-banner.tsx");
    expect(strip).toContain("You're taking cash for now. Want to take cards too?");
    expect(strip).toContain('cash ? "/integrations" : CONNECT_STRIPE_HREF');
  });
});
