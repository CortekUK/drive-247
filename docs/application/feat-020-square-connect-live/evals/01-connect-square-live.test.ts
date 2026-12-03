// feat-020 · spec 01 · New accounts connect Square live.
// The rule is pure (portal and edge-function copies); the wiring is read from the shipped source.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as portal from "../../../../apps/portal/src/lib/lean-areas";
import * as edge from "../../../../supabase/functions/_shared/lean-tenants";

const source = (p: string) => readFileSync(fileURLToPath(new URL(`../../../../${p}`, import.meta.url)), "utf8");
const PANEL = source("apps/portal/src/app/(dashboard)/integrations/_panels/square.tsx");
const CALLBACK = source("supabase/functions/square-oauth-callback/index.ts");

describe("01 new accounts connect Square live", () => {
  // Worked examples: [#, lean, square_mode, connection mode, usable, connect mode, mode after]
  const rows: [number, boolean, "test" | "live", "test" | "live", boolean, "test" | "live", "test" | "live"][] = [
    [1, true, "test", "live", true, "live", "live"],
    [2, true, "test", "live", false, "live", "test"],
    [3, true, "live", "live", true, "live", "live"],
    [4, false, "test", "test", true, "test", "test"],
    [5, false, "live", "live", true, "live", "live"],
    [6, true, "test", "test", true, "live", "test"],
  ];

  it.each(rows)("01.1 #%i lean %s, square_mode %s: Connect asks for the right mode", (_n, lean, tenantMode, _c, _u, connectMode) => {
    expect(portal.resolveSquareConnectModeForLean(tenantMode, lean)).toBe(connectMode);
    expect(edge.resolveSquareConnectModeForLean(tenantMode, lean)).toBe(connectMode);
  });

  it.each(rows)("01.2 #%i lean %s, square_mode %s, %s connection, usable %s: mode after", (_n, lean, tenantMode, connectedMode, usable, _cm, after) => {
    const set = edge.squareModeToSetAfterConnect({ lean, connectedMode, usable, tenantMode });
    expect(set ?? tenantMode).toBe(after);
  });

  it("01.3 not lean, sandbox, unusable or already live: nothing to set", () => {
    const f = edge.squareModeToSetAfterConnect;
    expect(f({ lean: false, connectedMode: "live", usable: true, tenantMode: "test" })).toBeNull();
    expect(f({ lean: true, connectedMode: "test", usable: true, tenantMode: "test" })).toBeNull();
    expect(f({ lean: true, connectedMode: "live", usable: false, tenantMode: "test" })).toBeNull();
    expect(f({ lean: true, connectedMode: "live", usable: true, tenantMode: "live" })).toBeNull();
    expect(f({ lean: true, connectedMode: "live", usable: true, tenantMode: null })).toBe("live");
  });

  it("01.4 the portal and edge-function copies agree on every input", () => {
    for (const lean of [true, false]) for (const m of ["test", "live", null, undefined, "junk"]) {
      expect(portal.resolveSquareConnectModeForLean(m, lean)).toBe(edge.resolveSquareConnectModeForLean(m, lean));
    }
    expect(portal.isLeanTenant("x", true)).toBe(edge.isLeanTenant("x", true));
    expect(portal.isLeanTenant("northwind")).toBe(edge.isLeanTenant("northwind"));
  });

  it("01.1 the Square panel connects with the lean rule", () => {
    expect(PANEL).toContain("useConnectSquare(tenant, resolveSquareConnectModeForLean(snapshot?.squareMode, hideModeUi))");
  });

  it("01.5 disconnect keeps the account's own mode", () => {
    expect(PANEL).toContain("const disconnect = useDisconnectSquare(tenant, mode);");
    expect(PANEL).toMatch(/const mode: SquareMode = snapshot\?\.squareMode \?\? "test";/);
  });

  it("01.2 the callback sets square_mode only after a usable connection is stored", () => {
    const stored = CALLBACK.indexOf('supabase.rpc("square_store_tokens"');
    const incomplete = CALLBACK.indexOf('return redirectBack(stateRow, "incomplete", unusableReason);');
    const step6 = CALLBACK.indexOf("squareModeToSetAfterConnect({");
    expect(stored).toBeGreaterThan(0);
    expect(incomplete).toBeGreaterThan(stored);
    expect(step6).toBeGreaterThan(incomplete);
    expect(CALLBACK).toContain('lean: isLeanTenant(t.slug ?? null, t.portal_experience === "v2")');
    expect(CALLBACK).toContain('.select("id, currency_code, slug, portal_experience, square_mode")');
    expect(CALLBACK).toContain(".update({ square_mode: setMode })");
  });

  it("01.6 a failed switch returns an error, never ok", () => {
    expect(CALLBACK).toContain('return redirectBack(stateRow, "error", "mode_not_set");');
  });
});
