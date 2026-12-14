// feat-027 · spec 01 · Nothing of pay as you go is left in the code, and the database step is in a safe order.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const read = (path: string) => readFileSync(ROOT + path, "utf8");
const GONE = [
  "accrue-payg-charges", "finalize-payg-rental", "sandbox-send-payg-reminders", "simulate-payg-timelapse",
  "send-payg-reminders", "send-payg-manual-reminder", "simulate-payg-days",
];

/** Lines that match, tracked or not. The same search as the brief's. */
function search(pattern: string): string[] {
  const globs = ["apps", "supabase/functions", "shared", "scripts"].flatMap((d) => ["ts", "tsx", "mjs", "js"].map((e) => `${d}/**/*.${e}`));
  try {
    return execFileSync("git", ["grep", "-niE", "--untracked", pattern, "--", ...globs], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
      .split("\n").filter(Boolean);
  } catch {
    return []; // git grep exits 1 when nothing matches
  }
}

describe("01 pay as you go is gone", { timeout: 60_000 }, () => {
  it("01.1 the search finds only the generated types", () => {
    const left = search("payg|pay[-_ ]?as[-_ ]?you[-_ ]?go").filter(
      (line) => !/integrations\/supabase\/types\.ts:/.test(line) && !line.startsWith("apps/web/src/lib/strategy-call/confirmation-content.ts:"),
    );
    expect(left).toEqual([]);
    // The search itself works.
    expect(search("auto_extend_enabled").length).toBeGreaterThan(0);
  });

  it("01.2 the 7 functions are gone, and the settings file does not list them", () => {
    for (const name of GONE) {
      expect(existsSync(`${ROOT}supabase/functions/${name}`), name).toBe(false);
      expect(read("supabase/config.toml")).not.toContain(name);
    }
  });

  it("01.4 the settings pages still wait for the real settings", () => {
    expect(read("apps/portal/src/hooks/use-rental-settings.ts")).toContain("_loadedFromDatabase");
    expect(read("apps/portal/src/components/settings-v2/settings-shell-state.ts")).toContain("_loadedFromDatabase");
  });

  it("01.8 and 01.9 the database step is in the safe order and leaves the money alone", () => {
    const sql = read("supabase/migrations/PENDING_20261214_remove_pay_as_you_go.sql.txt").replace(/--.*$/gm, "");
    const order = [
      "cron.unschedule", "DROP TRIGGER IF EXISTS auto_settle", "FUNCTION public.trigger_generate_rental_charges",
      "DROP FUNCTION IF EXISTS public.payg_settle_invoice", "DROP INDEX IF EXISTS public.ux_ledger_payg_charge_reference",
      "DROP TABLE IF EXISTS public.payg_reminder_log", "DROP TABLE IF EXISTS public.payg_accruals", "ALTER TABLE public.rentals",
      "ALTER TABLE public.tenants", "DELETE FROM public.agreement_templates",
    ].map((step) => sql.indexOf(step));
    expect(order.every((at) => at > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Outside the kept functions, no row of either money table is changed.
    const own = sql.replace(/CREATE OR REPLACE FUNCTION[\s\S]*?\$function\$[\s\S]*?\$function\$;/g, "");
    expect(own).not.toMatch(/(DELETE FROM|UPDATE|TRUNCATE)\s+(public\.)?(payments|ledger_entries)/i);
  });
});
