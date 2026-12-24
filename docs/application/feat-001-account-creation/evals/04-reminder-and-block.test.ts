// Proves spec 04 · the 72-hour rule (Worked examples) and who sees the window.
// The rule lives in one place: apps/portal/src/lib/signup-verify.ts.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as rule from "../../../../apps/portal/src/lib/signup-verify";
import * as gate from "../../../../apps/portal/src/lib/verify-account-gate";

const fn = (name: string) => {
  const f = (rule as Record<string, unknown>)[name];
  if (typeof f !== "function") throw new Error(`${name} is not in apps/portal/src/lib/signup-verify.ts yet`);
  return f as (...a: unknown[]) => unknown;
};

describe("04 the reminder and the 3-day block", () => {
  // Rows of spec 04's Worked examples, worked by hand. UTC.
  it.each([
    [1, "2026-11-26T10:00:00Z", "2026-11-29T09:59:00Z", false],
    [2, "2026-11-26T10:00:00Z", "2026-11-29T10:00:00Z", true],
    [3, "2026-11-28T23:30:00Z", "2026-12-01T23:30:00Z", true],
  ])("04.4 #%i created %s, now %s, blocked %s", (_row, created, now, expected) => {
    expect(fn("isSignupVerifyOverdue")(new Date(created as string), new Date(now as string))).toBe(expected);
  });

  it("04.4 #4 one second before the 72 hours is not blocked", () => {
    expect(fn("isSignupVerifyOverdue")(new Date("2026-11-26T10:00:00Z"), new Date("2026-11-29T09:59:59Z"))).toBe(false);
  });

  it("04.7 #1 nobody with no pending flag sees the window", () => {
    expect(fn("needsSignupVerify")({ app_metadata: {} })).toBe(false);
    expect(fn("needsSignupVerify")({ app_metadata: { provider: "google" } })).toBe(false);
  });

  it("04.4 #bad a missing or broken signup date never blocks", () => {
    expect(fn("isSignupVerifyOverdue")("not a date", new Date("2030-01-01T00:00:00Z"))).toBe(false);
  });

  it("04.7 #2 a pending flag shows the window", () => {
    expect(fn("needsSignupVerify")({ app_metadata: { d247_signup_email_pending: true } })).toBe(true);
    expect(fn("needsSignupVerify")({ app_metadata: { d247_signup_password_pending: true } })).toBe(true);
  });
});

// 04.1, 04.2 · the window comes with the first save, and the save waits for it (Ghulam, 24 Dec 2026).
const src = (p: string) => readFileSync(fileURLToPath(new URL(`../../../../apps/portal/src/${p}`, import.meta.url)), "utf8");
const owes = { app_metadata: { d247_signup_password_pending: true } };

describe("04 a save waits for the window", () => {
  it("04.1 #1 someone with nothing to confirm saves at once, and no window opens", async () => {
    const stop = gate.subscribeAccountGate(() => undefined);
    await expect(gate.confirmAccountFirst({ app_metadata: {} }, "vehicle")).resolves.toBe(true);
    expect(gate.readAccountGate()).toBeNull();
    stop();
  });

  it("04.1 #2 someone who still owes the code or the password gets the window, and the save waits", async () => {
    const stop = gate.subscribeAccountGate(() => undefined);
    let answer: boolean | null = null;
    const save = gate.confirmAccountFirst(owes, "vehicle").then((ok) => (answer = ok));
    expect(gate.readAccountGate()?.what).toBe("vehicle");
    await Promise.resolve();
    expect(answer).toBeNull();
    gate.readAccountGate()!.finish(true);
    await save;
    expect(answer).toBe(true);
    expect(gate.readAccountGate()).toBeNull();
    stop();
  });

  it("04.2 #1 closing the window answers no, and the next save asks again", async () => {
    const stop = gate.subscribeAccountGate(() => undefined);
    const first = gate.confirmAccountFirst(owes, "customer");
    gate.readAccountGate()!.finish(false);
    await expect(first).resolves.toBe(false);
    const second = gate.confirmAccountFirst(owes, "customer");
    expect(gate.readAccountGate()?.what).toBe("customer");
    gate.readAccountGate()!.finish(true);
    await expect(second).resolves.toBe(true);
    stop();
  });

  it("04.2 #2 a page without the window never leaves a save hanging", async () => {
    await expect(gate.confirmAccountFirst(owes, "vehicle")).resolves.toBe(true);
  });

  it.each([
    ["components/vehicles-v2/add-vehicle-dialog-v2.tsx", '"vehicle"', '.from("vehicles")\n          .insert('],
    ["components/customers-v2/customer-form-dialog-v2.tsx", '"customer"', '.from("customers").insert('],
    ["components/customers/customer-csv-import-dialog.tsx", '"customers"', "importer.mutateAsync("],
  ])("04.1 #3 %s asks before it writes", (file, what, write) => {
    const s = src(file).replace(/\r\n/g, "\n");
    const ask = s.indexOf(`if (!(await confirmAccountFirst(useAuthStore.getState().user, ${what}))) return;`);
    expect(ask).toBeGreaterThan(-1);
    expect(s.indexOf(write)).toBeGreaterThan(ask);
  });
});

describe("04.5 after the deadline it can't be closed", () => {
  const dialog = src("components/onboarding/verify-account-dialog-v2.tsx");
  it("04.5 no cross and no Esc once overdue; it opens by itself only then", () => {
    expect(dialog).toContain("const mustFinish = overdue;");
    expect(dialog).toContain("showCloseButton={!mustFinish}");
    expect(dialog).toContain("onEscapeKeyDown={(e) => mustFinish && e.preventDefault()}");
    expect(dialog).toContain("const byItself = overdue && !ahead && tourSettled;");
    expect(dialog).toContain("const open = pending && (!!gate || byItself);");
  });
});
