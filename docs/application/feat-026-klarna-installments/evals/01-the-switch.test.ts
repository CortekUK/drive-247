// feat-026 · spec 01 · Who can offer Klarna.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { klarnaSwitchedOn, klarnaTakes } from "../../../../supabase/functions/_shared/klarna";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const source = (p: string) => readFileSync(`${ROOT}${p}`, "utf8").replace(/\r\n/g, "\n");
const ON = { slug: "northwind", payment_provider: "stripe", klarna_enabled: true };

describe("01 the switch", () => {
  it("01.1 only Northwind, only Stripe, only when on, and off by default", () => {
    expect(klarnaSwitchedOn(ON)).toBe(true);
    expect(klarnaSwitchedOn({ ...ON, payment_provider: null })).toBe(true);
    expect(klarnaSwitchedOn({ ...ON, klarna_enabled: false })).toBe(false);
    expect(klarnaSwitchedOn({ ...ON, klarna_enabled: null })).toBe(false);
    expect(klarnaSwitchedOn({ ...ON, slug: "another-company" })).toBe(false);
    expect(klarnaSwitchedOn({ ...ON, payment_provider: "square" })).toBe(false);
    expect(klarnaSwitchedOn(null)).toBe(false);
    expect(source("supabase/migrations/20261212200000_tenants_klarna_enabled.sql")).toMatch(/klarna_enabled boolean not null default false/i);
    // The portal's list of who sees the card is the server's list.
    const list = /KLARNA_SLUGS: readonly string\[\] = \[(.*?)\]/;
    const server = source("supabase/functions/_shared/klarna.ts").match(list)![1].replace(/["']/g, "");
    expect(source("apps/portal/src/app/(dashboard)/integrations/_panels/klarna.tsx").match(list)![1].replace(/["']/g, "")).toBe(server);
  });

  it("01.6 Klarna takes the currency of the country the account is in", () => {
    expect(klarnaTakes("US", "USD")).toBe(true);
    expect(klarnaTakes("US", "gbp")).toBe(false);
    expect(klarnaTakes("GB", "gbp")).toBe(true);
    expect(klarnaTakes("GB", "usd")).toBe(false);
    expect(klarnaTakes("AE", "usd")).toBe(false);
    expect(klarnaTakes(null, "usd")).toBe(false);
  });

  it("01.9 the card states the fee and gives the reason when it cannot be on", () => {
    const panel = source("apps/portal/src/app/(dashboard)/integrations/_panels/klarna.tsx");
    for (const words of [
      "Let customers split the cost. You get the full amount up front.",
      "Stripe charges 5.99% + $0.30 for each Klarna payment, instead of your normal card fee. Klarna decides which customers are approved.",
      "Connect Stripe first", "Klarna works with Stripe only", "Not available for your account yet",
    ]) expect(panel).toContain(words);
    const board = source("apps/portal/src/app/(dashboard)/integrations/integrations-board.tsx");
    expect(board.indexOf('domain: "klarna.com"')).toBeGreaterThan(board.indexOf('domain: "squareup.com"'));
  });
});
