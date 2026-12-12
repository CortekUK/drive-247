// feat-026 · spec 02 · When a payment offers Klarna, and how a card is still saved.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { klarnaFitsPayment, klarnaOffered, paymentRules } from "../../../../supabase/functions/_shared/klarna";
import { fakeDb } from "./fake-db";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const source = (p: string) => readFileSync(`${ROOT}${p}`, "utf8").replace(/\r\n/g, "\n");
const ON = { slug: "northwind", payment_provider: "stripe", klarna_enabled: true };
const ask = { tenantId: "t", rentalId: "r", amount: 300 };
const owing = (amounts: number[], rental: object = {}) =>
  fakeDb({
    tenants: { data: ON },
    rentals: { data: { is_pay_as_you_go: false, auto_extend_enabled: false, ...rental } },
    ledger_entries: { data: amounts.map((remaining_amount) => ({ remaining_amount })) },
  }).db;

describe("02 which payments can use Klarna", () => {
  // The rows of the spec's Worked examples table, in order: owed, paying, offered.
  it.each([
    [1, 500, 500, true],
    [2, 500, 499.99, true],
    [3, 500, 499.98, false],
    [4, 500, 100, false],
    [5, 0, 0, false],
  ])("02.1 #%i owed %d, paying %d: %s", (_row, owedOnRental, amount, expected) => {
    expect(klarnaFitsPayment({ amount, owedOnRental })).toBe(expected);
  });

  it("02.2 the bill is read from the ledger, not from the caller", async () => {
    expect(await klarnaOffered(owing([250, 50]), ask)).toBe(true);
    expect(await klarnaOffered(owing([250, 50, 75]), ask)).toBe(false);
  });

  it("02.3 never for an extension, pay as you go or auto-extension", async () => {
    expect(await klarnaOffered(owing([300]), { ...ask, notForFullPayment: true })).toBe(false);
    expect(await klarnaOffered(owing([300], { is_pay_as_you_go: true }), ask)).toBe(false);
    expect(await klarnaOffered(owing([300], { auto_extend_enabled: true }), ask)).toBe(false);
    for (const fn of ["create-booking-payment-intent", "create-checkout-session"]) {
      expect(source(`supabase/functions/${fn}/index.ts`), fn).toMatch(/notForFullPayment: .*extensionId.*paygAccrualId/);
    }
  });

  it("02.4 a failed read means no Klarna, never a failed payment", async () => {
    const noColumn = fakeDb({ tenants: { data: null, error: { message: "column tenants.klarna_enabled does not exist" } } });
    expect(await klarnaOffered(noColumn.db, ask)).toBe(false);
    const noLedger = fakeDb({
      tenants: { data: ON },
      rentals: { data: { is_pay_as_you_go: false, auto_extend_enabled: false } },
      ledger_entries: { data: null, error: { message: "timeout" } },
    });
    expect(await klarnaOffered(noLedger.db, ask)).toBe(false);
  });

  it("02.5 Affirm and Afterpay are never shown; Klarna is not shown while off", () => {
    for (const on of [true, false]) {
      const { intent, elements } = paymentRules(on);
      for (const list of [intent.excluded_payment_method_types, elements.excludedPaymentMethodTypes as string[]]) {
        expect(list).toContain("affirm");
        expect(list).toContain("afterpay_clearpay");
        expect(list.includes("klarna")).toBe(!on);
      }
    }
  });

  it("02.6 off: the card is saved the way it always was", async () => {
    const { intent } = paymentRules(false);
    expect(intent.setup_future_usage).toBe("off_session");
    expect(intent).not.toHaveProperty("payment_method_options");
    // Another company costs one read, and nothing else is looked at.
    const { db, log } = fakeDb({ tenants: { data: { ...ON, slug: "another-company" } } });
    expect(await klarnaOffered(db, ask)).toBe(false);
    expect(log).toEqual(["tenants"]);
  });

  it("02.7 on: the card is still saved, Klarna is not asked to be", () => {
    const { intent } = paymentRules(true);
    expect(intent).not.toHaveProperty("setup_future_usage");
    expect(intent.payment_method_options.card).toEqual({ setup_future_usage: "off_session" });
    expect(intent.payment_method_options).not.toHaveProperty("klarna");
  });

  it("02.8 the form and the payment are set up by the same rules", () => {
    const { intent, elements } = paymentRules(true);
    expect(elements.paymentMethodOptions).toEqual(intent.payment_method_options);
    expect(elements.excludedPaymentMethodTypes).toEqual(intent.excluded_payment_method_types);
  });
});
