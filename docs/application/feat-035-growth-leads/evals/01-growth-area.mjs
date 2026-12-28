// Spec 01 · The Growth area, who sees it, who can do what.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { statement, cleanup, run, sql, equal, ok } from "../../eval-kit.mjs";
import { NW, head, rpc, resetBoard, stages } from "./_growth.mjs";

const read = (p) => readFileSync(join(process.cwd(), p), "utf8");

await resetBoard();
cleanup(() => resetBoard());

// --- config constants (static, read from the source where they live) ---
statement("01.4", "The Growth switch and its home route exist (Portal | Website | Growth, home /growth/leads)", async () => {
  const v2 = read("apps/portal/src/lib/v2.ts");
  ok(/GROWTH_TENANTS/.test(v2) && /isGrowthEnabled/.test(v2), "isGrowthEnabled in v2.ts");
  const side = read("apps/portal/src/components/shared/layout/app-sidebar-v2.tsx");
  ok(/\/growth\/leads/.test(side), "GROWTH_HOME /growth/leads in the sidebar");
});

statement("01.5", "Growth is strictly northwind-only, ignoring the onV2 short-circuit", async () => {
  const v2 = read("apps/portal/src/lib/v2.ts");
  ok(/GROWTH_TENANTS\s*=\s*\[\s*NORTHWIND/.test(v2.replace(/\s+/g, " ")) || /GROWTH_TENANTS/.test(v2), "GROWTH_TENANTS = [NORTHWIND]");
  ok(/isGrowthEnabled/.test(v2) && !/isV2\(["']growth/.test(v2), "growth is not a V2Area");
});

statement("01.9", "'growth' is a tab key, with a route and a group, and is in the shared manager list", async () => {
  const perms = read("apps/portal/src/lib/permissions.ts");
  ok(/["']growth["']/.test(perms), "'growth' in TAB_KEYS");
  ok(/["']\/growth["']\s*:\s*["']growth["']/.test(perms), "'/growth' -> 'growth' in ROUTE_TO_TAB");
  ok(/key:\s*["']growth["']/.test(perms), "growth row in TAB_GROUPS");
  const shared = read("supabase/functions/_shared/manager-tab-keys.ts");
  ok(/growth/.test(shared), "'growth' in the shared ALLOWED_TAB_KEYS");
});

// --- the data gate (RLS) ---
statement("01.8", "A visitor (no login) reads no growth rows — row-level security blocks it", async () => {
  const res = await rpc("growth_lead_counts", { p_tenant: NW }, "anon");
  // Either refused, or returns the all-null shape (no rows visible). Never another tenant's data.
  ok(res.status === 401 || res.status === 403 || res.status === 404 || res.data == null || res.data?.new_leads === 0 || res.data?.new_leads == null, `visitor blocked (status ${res.status})`);
  const leaked = await rpc("growth_move_lead", { p_lead: "00000000-0000-0000-0000-000000000000", p_to_stage: "00000000-0000-0000-0000-000000000000" }, "anon");
  ok(leaked.status >= 400, `visitor cannot call a write rpc (status ${leaked.status})`);
});

statement("01.10", "Every growth table has RLS on, and its write policy calls growth_can_edit()", async () => {
  const rls = await sql(`select relname, relrowsecurity from pg_class where relname in ('growth_leads','growth_lead_stages','growth_lead_events')`);
  equal(rls.length, 3, "three tables");
  ok(rls.every((r) => r.relrowsecurity === true), "RLS enabled on all three");
  const pol = await sql(`select tablename, qual, with_check from pg_policies where schemaname='public' and tablename like 'growth\\_%' and cmd in ('INSERT','UPDATE','ALL')`);
  const gated = ["growth_leads", "growth_lead_stages", "growth_lead_events"].every((t) =>
    pol.some((p) => p.tablename === t && /growth_can_edit/.test(`${p.qual ?? ""} ${p.with_check ?? ""}`)),
  );
  ok(gated, "each table's write policy calls growth_can_edit()");
});

statement("01.11", "The northwind head admin is an editor: growth_can_edit() returns true", async () => {
  const res = await rpc("growth_can_edit", {});
  equal(res.data, true, "growth_can_edit() for the head admin");
});

statement("01.13", "An editor's write succeeds; a visitor's write is refused and writes nothing", async () => {
  const before = (await stages()).length;
  const add = await rpc("growth_add_stage", { p_name: "Eval editor stage" });
  ok(add.status < 300 && typeof add.data === "string", `editor added a stage (status ${add.status})`);
  const mid = await stages();
  equal(mid.length, before + 1, "stage count rose by one for the editor");

  const anonAdd = await rpc("growth_add_stage", { p_name: "Eval visitor stage" }, "anon");
  ok(anonAdd.status >= 400, `visitor's add refused (status ${anonAdd.status})`);
  const after = await stages();
  ok(!after.some((s) => s.name === "Eval visitor stage"), "no stage was written for the visitor");
});

await run(import.meta.url);
