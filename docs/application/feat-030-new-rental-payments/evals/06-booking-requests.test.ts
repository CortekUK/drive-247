// feat-030 · spec 06 · Booking requests on the website of a company on cash.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { takingCash, squareLinked } from "../../../../apps/portal/src/lib/payment-setup";
import { isStripeConnectUsable } from "../../../../apps/portal/src/lib/stripe-connect-status";
import {
  onCash, requestState, siteMayTouch, squareIsLinked, unsentHasRunOut, type CashFacts, type RequestFacts,
} from "../../../../supabase/functions/_shared/booking-request-rules";
import { linkHoldEndsMs } from "../../../../supabase/functions/_shared/split-payments-rules";

// The portal file has one import of its own, which this rule does not use.
vi.mock("@/lib/lean-areas", () => ({ isLeanTenant: () => true }));

const read = (p: string) => readFileSync(fileURLToPath(new URL(`../../../../${p}`, import.meta.url)), "utf8").replace(/\r\n/g, "\n");
const site = (p: string) => read(`apps/booking/src/northwind-site/${p}`);
const account = (p: string) => read(`apps/booking/src/app/(northwind-v2)/northwind-site-v2/portal-v2/${p}`);
const FN = read("supabase/functions/booking-requests/index.ts");
const RUN = read("supabase/functions/split-payments-run/index.ts");
const CREATE = read("apps/booking/src/app/api/booking/create/route.ts");
const FORM = site("site-v2/book-simple/pay-form.tsx");
const SCREEN = site("site-v2/book-simple/pay-screen.tsx");
const between = (s: string, from: string, to: string) => s.slice(s.indexOf(from), s.indexOf(to, s.indexOf(from)));

const SINCE = "2026-12-29T10:00:00Z";
const company = (more: CashFacts = {}): CashFacts => ({ cash_payments_since: SINCE, payment_provider: "stripe", ...more });
const request = (more: Partial<RequestFacts> = {}): RequestFacts => ({
  payWay: "person", madeByStaff: false, answerBy: SINCE, status: "Pending", approvalStatus: "pending", paymentStatus: "pending", ...more,
});
const HOUR = 3_600_000;

describe("06 booking requests", () => {
  it("06.1 on cash only when chosen, with nothing connected", () => {
    expect(onCash(company())).toBe(true);
    expect(onCash(company({ cash_payments_since: null }))).toBe(false);
    expect(onCash(null)).toBe(false);
    expect(onCash(company({ own_stripe_account_id: "acct_1" }))).toBe(false);
    expect(onCash(company({ own_stripe_test_account_id: "acct_1" }))).toBe(false);
    expect(onCash(company({ stripe_onboarding_complete: true, stripe_account_status: "active" }))).toBe(false);
    expect(onCash(company({ stripe_onboarding_complete: true, stripe_account_status: "restricted" }))).toBe(true);
    expect(onCash(company({ payment_provider: "square" }), false)).toBe(true);
    expect(onCash(company({ payment_provider: "square" }), true)).toBe(false);
    expect(onCash(company({ payment_provider: "square" }), undefined)).toBe(false);
  });
  it("06.1 the website and the portal give the same answer for every company", () => {
    for (const own of [null, "acct_1"]) for (const test of [null, "acct_2"]) for (const done of [true, false, null]) for (const status of ["active", "pending", null]) for (const since of [SINCE, null]) {
      const c = { cash_payments_since: since, payment_provider: "stripe", own_stripe_account_id: own, own_stripe_test_account_id: test, stripe_onboarding_complete: done, stripe_account_status: status };
      expect(onCash(c)).toBe(takingCash(since, !isStripeConnectUsable(c as never)));
    }
    for (const rows of [[], [{ status: "active", location_id: "L1" }], [{ status: "revoked", location_id: "L1" }], [{ status: "active", location_id: null }]]) {
      expect(squareIsLinked(rows)).toBe(squareLinked(rows));
    }
  });
  it("06.1 the server decides, and a visitor only hears yes or no", () => {
    expect(CREATE).toContain("const cash = params.simple === true && (await companyOnCash(db, tenant.id));");
    expect(CREATE).toContain('cash !== (asked === "person")');
    expect(read("apps/booking/src/app/api/booking/cash/route.ts")).toContain("return json({ cash: await companyOnCash(serverDb(), tenant.id) });");
    expect(read("supabase/migrations/20261229120000_cash_payments.sql")).not.toMatch(/grant .* to anon/i);
  });
  it("06.2 no card step, and card companies keep theirs", () => {
    expect(SCREEN).toContain("const everyDays = noCard ? null :");
    expect(SCREEN).toContain("if (noCard) return <PayForm card={staff ? NO_CARD : REQUEST} {...form} />;");
    expect(SCREEN).toContain("return setup.data.provider === \"square\" ? <SquarePay");
    expect(FORM).toContain('request ? (busy ? "Sending…" : "Send request") : !byCard');
  });
  it("06.3 the code is asked for with the booking's own token", () => {
    expect(CREATE).toContain("result.booking.requestToken = await requestToken(");
    expect(FORM).toContain("token: request ? prepared.requestToken : null,");
  });
  it("06.4 sent once, by the signed-in owner, after the code", () => {
    const send = between(FN, "if (state === 'over') return OVER();\n      if (state !== 'unsent')", "staff only");
    expect(send).toContain(".is('hold_expires_at', null)");
    expect(send.indexOf("if (!sent?.length) return")).toBeLessThan(send.indexOf("await tellCompany("));
    expect(FN.indexOf("rpc('v2_is_renter_of'")).toBeLessThan(FN.indexOf("await stateOf(sb, rentalId);\n      const ctx"));
    expect(site("site-v2/book-simple/simple-booking-page.tsx")).toContain("{paid.confirmed && paid.request ? (");
  });
  it("06.5 24 hours, or pickup when that is sooner", () => {
    const now = Date.parse("2026-12-29T10:00:00Z");
    expect(linkHoldEndsMs(now, now + 72 * HOUR)).toBe(now + 24 * HOUR);
    expect(linkHoldEndsMs(now, now + 3 * HOUR)).toBe(now + 3 * HOUR);
    expect(FN).toContain("linkHoldEndsMs(now, zonedMs(ctx.rental.start_date, ctx.rental.pickup_time, ctx.timeZone))");
  });
  it("06.6 who may answer", () => {
    expect(FN).toContain("if (staff.role === 'viewer') return");
    expect(FN).toContain("if (perm?.access_level !== 'editor') return");
    expect(FN).toContain("staff!.is_super_admin !== true && staff!.tenant_id !== ctx.tenant.id)) return NOT_FOUND();");
    expect(read("apps/portal/src/components/rentals-v2/rental-detail/booking-request-bar.tsx")).toContain("{sent && !readOnly ? (");
  });
  it("06.7 accepting approves and records no payment", () => {
    const accept = between(FN, "if (action === 'accept')", "const note =");
    expect(accept).toContain("{ approval_status: 'approved' }");
    expect(FN).not.toMatch(/payment_status: |from\('payments'\)\s*\.(insert|update|upsert|delete)/);
  });
  it("06.8 and 06.9 declining and taking back cancel the rental, which frees the car", () => {
    expect(FN).toContain("{ status: 'Cancelled', approval_status: 'rejected', cancellation_reason: note || 'rejected_by_admin' }");
    expect(FN).toContain("{ status: 'Cancelled', cancellation_reason: 'You took this request back' }");
  });
  it("06.10 an answer only lands while it still waits, and mail follows it", () => {
    const guard = ".eq('status', 'Pending').eq('approval_status', 'pending').eq('payment_status', 'pending').select('id')";
    expect(between(FN, "async function settle", "const at =")).toContain(guard);
    expect(between(RUN, "async function requests", "4: keep it, or return it")).toContain(guard);
    expect(FN.match(/if \(!\(await settle\(/g)).toHaveLength(3);
  });
  it("06.10 what a request is, at every point of its life", () => {
    expect(requestState(request({ answerBy: null }))).toBe("unsent");
    expect(requestState(request())).toBe("waiting");
    expect(requestState(request({ approvalStatus: "approved" }))).toBe("accepted");
    expect(requestState(request({ paymentStatus: "fulfilled" }))).toBe("accepted");
    expect(requestState(request({ status: "Cancelled", approvalStatus: "rejected" }))).toBe("over");
    expect(requestState(request({ madeByStaff: true }))).toBeNull();
    expect(requestState(request({ payWay: "card" }))).toBeNull();
    expect(requestState(request({ payWay: null }))).toBeNull();
  });
  it("06.11 the hourly job declines it and tells both", () => {
    expect(RUN).toContain("['requests', requests]");
    const job = between(RUN, "async function requests", "4: keep it, or return it");
    expect(job).toContain("cancellation_reason: 'The company did not answer in time'");
    expect(job).toContain("await tellCompany(");
    expect(job).toContain("await emailCustomer(");
    expect(job).toContain("if (run.dryRun)");
  });
  it("06.12 an email nobody proves holds the car for 30 minutes", () => {
    const made = Date.parse("2026-12-29T10:00:00Z");
    expect(unsentHasRunOut(made, made + 29 * 60_000)).toBe(false);
    expect(unsentHasRunOut(made, made + 30 * 60_000)).toBe(true);
    expect(between(RUN, "async function requests", "4: keep it, or return it")).toContain("if (!sent) continue;");
  });
  it("06.13 a new price does not turn a sent request into an unsent one", () => {
    expect(requestState(request({ answerBy: null, repriced: true }))).toBe("waiting");
    expect(RUN).toContain("const sent = plan.hold_expires_at !== null || repriced;");
  });
  it("06.17 money taken ends taking back, declining and running out, but not accepting", () => {
    const back = between(FN, "if (action === 'withdraw')", "if (state !== 'unsent')");
    expect(back.indexOf("if (await moneyTaken(sb, rentalId)) return refuse(")).toBeGreaterThan(-1);
    expect(back.indexOf("moneyTaken(")).toBeLessThan(back.indexOf("await settle("));
    const staff = FN.slice(FN.indexOf("staff only ─"));
    const accept = between(staff, "if (action === 'accept')", "state: 'accepted'");
    expect(accept).not.toContain("moneyTaken(");
    expect(staff.indexOf("moneyTaken(")).toBeGreaterThan(staff.indexOf("state: 'accepted'"));
    expect(staff.indexOf("moneyTaken(")).toBeLessThan(staff.indexOf("approval_status: 'rejected'"));
    expect(between(RUN, "async function requests", "4: keep it, or return it")).toContain(".in('status', MONEY_TAKEN).limit(1)");
  });
  it("06.18 coming back after the car was let go offers a new start, not a held car", () => {
    const code = between(site("site-v2/book-simple/after-pay.tsx"), "export function CodeScreen(", "export function RequestScreen(");
    expect(code.match(/if \(paid\.request && result\.code === "not_found"\) setGone\(true\);/g)).toHaveLength(2);
    expect(code.indexOf("if (gone)")).toBeGreaterThan(-1);
    expect(code.indexOf("if (gone)")).toBeLessThan(code.indexOf("Your car is held for now"));
    expect(site("site-v2/book-simple/simple-booking-page.tsx").match(/onAgain=\{chooseAgain\}/g)).toHaveLength(2);
  });
  it("06.19 a waiting request is in the dashboard's Requests box", () => {
    const box = between(read("apps/portal/src/hooks/use-customer-requests.ts"), "const cashRequests = useQuery(", "const bookingRequests");
    for (const rule of [".eq('tenant_id', tenant!.id)", ".eq('pay_way', 'person')", ".is('created_by', null)", ".or('hold_expires_at.not.is.null,status.eq.void')", ".eq('rentals.approval_status', 'pending')", "href: `/rentals/"]) expect(box).toContain(rule);
    expect(read("apps/portal/src/hooks/use-customer-requests.ts")).toContain("...(cashRequests.data ?? [])");
  });
  it("06.14 the website leaves real bookings alone", () => {
    const facts = (r: RequestFacts) => siteMayTouch(r);
    expect(facts(request({ answerBy: null }))).toBe(true);
    expect(facts(request({ payWay: "card", answerBy: null }))).toBe(true);
    expect(facts(request())).toBe(false);
    expect(facts(request({ answerBy: null, repriced: true }))).toBe(false);
    expect(facts(request({ answerBy: null, approvalStatus: "approved" }))).toBe(false);
    expect(facts(request({ answerBy: null, madeByStaff: true }))).toBe(false);
    expect(read("apps/booking/src/app/api/booking/result/route.ts").match(/!\(await siteMayLetGo\(db, rentalId\)\)/g)).toHaveLength(2);
    expect(site("lib/booking/create-booking.ts")).toContain("if (person.data && !siteMayTouch({");
  });
  it("06.15 the account names who to pay and opens no card page", () => {
    expect(site("portal-v2/pay/pay-provider.tsx")).toContain("Pay {payDirect} directly");
    expect(site("portal-v2/alert-bar.tsx")).toContain("('payRentalId' in action && payDirect !== null)) return null;");
    expect(account("rentals/[id]/booking-steps-card.tsx")).toContain("!(status.paid || (cash && status.approved))) return null;");
    for (const p of ["rentals/[id]/page.tsx", "messages/message-composer.tsx"]) expect(account(p)).toContain("lifecycle={shownLifecycle(rental)}");
  });
  it("06.16 the hourly job tries no card and sends no payment page for a company on cash", () => {
    const collect = between(RUN, "async function collect(", "chargeCardOnFile(");
    const cash = between(collect, "if (await companyOnCash(", "// Claim this try");
    expect(cash).toContain(".is('link_sent_at', null)");
    expect(cash).not.toMatch(/payAddress|chargeCard/);
    expect(cash.trimEnd().endsWith("return;\n  }")).toBe(true);
  });
});
