// feat-026 · spec 03 · How a Klarna payment is recorded, and which rentals ask for a card.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { klarnaPaidRentals, methodPaidWith, recordKlarnaCheckout } from "../../../../supabase/functions/_shared/klarna";
import { fakeDb } from "./fake-db";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const source = (p: string) => readFileSync(`${ROOT}${p}`, "utf8");
const stripeSays = (type: string) => ({
  paymentIntents: { retrieve: async () => ({ latest_charge: { payment_method_details: { type } } }) },
});

describe("03 after a Klarna payment", () => {
  it("03.1 the method is read from Stripe; anything but Klarna stays Card", async () => {
    expect(await methodPaidWith(stripeSays("klarna"), "pi_1")).toBe("Klarna");
    expect(await methodPaidWith(stripeSays("card"), "pi_1")).toBe("Card");
    expect(await methodPaidWith(stripeSays("link"), "pi_1")).toBe("Card");
    expect(await methodPaidWith(stripeSays("klarna"), null)).toBe("Card");
  });

  it("03.2 Stripe cannot be reached: recorded as Card, nothing thrown", async () => {
    const down = { paymentIntents: { retrieve: async () => { throw new Error("down"); } } };
    expect(await methodPaidWith(down, "pi_1")).toBe("Card");
  });

  it("03.3 a checkout page without Klarna is neither read nor written", async () => {
    const { db, log } = fakeDb({});
    await recordKlarnaCheckout(db, null, { id: "cs_1", payment_method_types: ["card"], payment_intent: "pi_1" });
    await recordKlarnaCheckout(db, stripeSays("card"), { id: "cs_1", payment_method_types: ["card", "klarna"], payment_intent: "pi_1" });
    expect(log).toEqual([]);
    await recordKlarnaCheckout(db, stripeSays("klarna"), { id: "cs_1", payment_method_types: ["card", "klarna"], payment_intent: { id: "pi_1" } });
    expect(log).toEqual(["payments", 'update {"method":"Klarna"}']);
  });

  it("03.4 every place that settles a checkout page records it", () => {
    for (const fn of ["stripe-webhook-live", "stripe-webhook-test", "process-pending-payment", "recover-pending-stripe-payments"]) {
      expect(source(`supabase/functions/${fn}/index.ts`), fn).toMatch(/await recordKlarnaCheckout\(/);
    }
  });

  it("03.5 a rental is listed once, and refunded money does not count", async () => {
    const { db, log } = fakeDb({ payments: { data: [{ rental_id: "a" }, { rental_id: "a" }, { rental_id: "b" }] } });
    expect(await klarnaPaidRentals(db, { tenantId: "t", customerId: "c" })).toEqual(["a", "b"]);
    const statuses = log.find((l) => l.startsWith("status in"))!;
    expect(statuses).toContain("Partial Refund");
    expect(statuses.split(" in ")[1].split(",")).not.toContain("Refunded");
  });
});
