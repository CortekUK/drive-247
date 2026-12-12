// feat-026 · spec 04 · Nothing of our own installment plans is left in the code.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { stripRetiredPlaceholders } from "../../../../apps/portal/src/lib/unresolved-placeholders";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const GONE = [
  "activate-installment-plan", "create-installment-checkout", "create-upfront-checkout", "installment-pay-link", "mark-installment-paid",
  "pay-installment-early", "process-installment-payment", "refund-installment-payments", "send-installment-failed", "send-installment-receipt",
  "send-installment-reminders",
];

/** Lines that match, tracked or not, in the apps, the functions and shared. */
function search(pattern: string): string[] {
  try {
    const out = execFileSync("git", ["grep", "-niE", "--untracked", pattern, "--", "apps/**/*.ts", "apps/**/*.tsx", "supabase/functions/**/*.ts", "shared/**/*.ts", "shared/**/*.tsx"], {
      cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
    });
    return out.split("\n").filter(Boolean);
  } catch {
    return []; // git grep exits 1 when nothing matches
  }
}

// Searching every file takes a few seconds on a slow PC.
describe("04 our own installment plans are gone", { timeout: 60_000 }, () => {
  it("04.1 only Klarna, the generated types and one transcript say installment", () => {
    const left = search("instal?lment").filter(
      (line) =>
        !/klarna/i.test(line) &&
        !/integrations\/supabase\/types\.ts:/.test(line) &&
        !line.startsWith("apps/web/src/lib/strategy-call/confirmation-content.ts:"),
    );
    expect(left).toEqual([]);
    // The search itself works: it does find the Klarna card.
    expect(search("Installments with Klarna").length).toBeGreaterThan(0);
  });

  it("04.2 the 11 functions are gone and nothing calls them", () => {
    for (const name of GONE) expect(existsSync(`${ROOT}supabase/functions/${name}/index.ts`), name).toBe(false);
    expect(search(GONE.join("|"))).toEqual([]);
  });

  it("04.4 a retired placeholder prints nothing", () => {
    expect(stripRetiredPlaceholders("Before {{installment_schedule}} after")).not.toMatch(/instal|\{\{/i);
    expect(stripRetiredPlaceholders("Dear {{customer_name}}")).toBe("Dear {{customer_name}}");
    // The three places that make an agreement to sign drop whatever is left unfilled.
    for (const maker of ["apps/portal/src/app/api/esign/route.ts", "apps/booking/src/app/api/esign/route.ts", "supabase/functions/create-boldsign-document/index.ts"]) {
      const code = readFileSync(`${ROOT}${maker}`, "utf8");
      expect(code, maker).not.toMatch(/instal?lment/i);
      expect(code, maker).toMatch(/stripUnresolvedPlaceholders\(|\{\{2,3\}\\s\*\[a-zA-Z_\]|result\.replace\(\/\\\{\{2,3\}/);
    }
  });
});
