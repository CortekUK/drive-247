// feat-030 · spec 04 · Payments are set up before the first rental.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { paymentChoices, squareLinked } from "../../../../apps/portal/src/lib/payment-setup";

const src = (p: string) => readFileSync(fileURLToPath(new URL(`../../../../apps/portal/src/${p}`, import.meta.url)), "utf8").replace(/\r\n/g, "\n");
const WINDOW = src("components/rentals/connect-stripe-required-dialog.tsx");
const GATE = src("hooks/use-rental-creation-gate.ts");
const RULE = src("lib/stripe-connect-status.ts");
const squareWorksIn = (country: string) => ["US", "GB", "CA"].includes(country.toUpperCase());

describe("04 payments first", () => {
  it("04.1 both companies are offered, Stripe first and recommended", () => {
    expect(paymentChoices({ payment_provider: "stripe" }, squareWorksIn)).toEqual(["stripe", "square"]);
    expect(WINDOW).toContain("Set up payments to add a rental");
    expect(WINDOW).toMatch(/id === "stripe" \? \([\s\S]{0,140}Recommended/);
    expect(WINDOW).not.toContain("Connect Stripe to create rentals</");
  });
  it("04.2 each opens its own setup", () => {
    const board = src("app/(dashboard)/integrations/integrations-board.tsx");
    expect(WINDOW).toContain('"/integrations?open=Stripe%20Connect"');
    expect(WINDOW).toContain('"/integrations?open=Square"');
    expect(board).toContain('name: "Stripe Connect"');
    expect(board).toContain('name: "Square"');
    expect(board).toContain('q.get("open")');
  });
  it("04.3 no Square when Stripe is locked in, or in a country Square does not work in", () => {
    expect(paymentChoices({ payment_provider: "stripe", payment_provider_locked_at: "2026-12-01" }, squareWorksIn)).toEqual(["stripe"]);
    expect(paymentChoices({ payment_provider: "stripe", country: "AE" }, squareWorksIn)).toEqual(["stripe"]);
    expect(paymentChoices({ payment_provider: "stripe", country: "US" }, squareWorksIn)).toEqual(["stripe", "square"]);
  });
  it("04.3 while the company is still being read, both show", () => {
    expect(paymentChoices(undefined, squareWorksIn)).toEqual(["stripe", "square"]);
  });
  it("04.4 a company that chose Square is offered only Square, and is stopped until it is connected", () => {
    expect(paymentChoices({ payment_provider: "square", payment_provider_locked_at: "2026-12-01" }, squareWorksIn)).toEqual(["square"]);
    expect(squareLinked([])).toBe(false);
    expect(RULE).toContain('if (tenant.payment_provider === "square") return tenant.square_connected === false;');
  });
  it("04.5 what counts as connected", () => {
    expect(squareLinked([{ status: "active", location_id: "L1" }])).toBe(true);
    expect(squareLinked([{ status: "expired", location_id: "L1" }])).toBe(true);
    expect(squareLinked([{ status: "revoked", location_id: "L1" }])).toBe(false);
    expect(squareLinked([{ status: "error", location_id: null }])).toBe(false);
    expect(squareLinked([{ status: "revoked", location_id: "L1" }, { status: "active", location_id: "L2" }])).toBe(true);
  });
  it("04.6 a failed read stops nobody", () => {
    expect(src("hooks/use-square-linked.ts")).toContain("if (error) throw error;");
    expect(GATE).toContain("square_connected: squareConnected");
  });
  it("04.7 New Rental itself asks", () => {
    expect(src("components/rentals-v2/new-rental/staff-new-rental.tsx")).toContain("if (blocked) return <ConnectStripeRequiredDialog open onDismiss={dismiss} />;");
  });
  it("04.9 only our own test company may skip", () => {
    expect(RULE).toContain("return tenantSlug === 'northwind';");
    expect(GATE).toContain("const canDismiss = lean && mayWaveRentalGate(tenantSlug);");
    expect(WINDOW).toContain("onDismiss && mayWaveRentalGate(tenantSlug)");
  });
  it("04.10 only the owner or an admin gets the choices", () => {
    expect(WINDOW).toContain("{mayConnect ? (\n          <div className=\"mt-6 grid gap-3\">");
    expect(WINDOW).toContain("Ask the account owner or an admin");
  });
});
