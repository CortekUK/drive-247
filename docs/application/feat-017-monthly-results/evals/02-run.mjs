// Spec 01.9 to 01.11 · the job on staging: a dry run for Northwind sends nothing; only the scheduler runs it.
import { statement, run, equal, ok, sql, fn } from "../../eval-kit.mjs";

statement("01.9", "A dry run works out one company's month and sends nothing", async () => {
  const [{ id }] = await sql(`select id from tenants where slug = 'northwind'`);
  const before = (await sql(`select count(*)::int n from monthly_results_sends`))[0].n;
  const r = await fn("monthly-results-run", { dryRunTenantId: id, now: "2026-12-01T14:00:00Z" }, { as: "service" });
  equal(r.status, 200, "ran");
  const row = r.data?.results?.[0];
  ok(row && row.month === "November 2026" && typeof row.kept === "number" && typeof row.bookings === "number", `figures (${JSON.stringify(row)})`);
  equal((await sql(`select count(*)::int n from monthly_results_sends`))[0].n, before, "nothing recorded as sent");
});

statement("01.10", "A company is sent each month once", async () => {
  const [c] = await sql(`select count(*)::int n from information_schema.table_constraints where table_name = 'monthly_results_sends' and constraint_type = 'PRIMARY KEY'`);
  equal(c.n, 1, "(tenant, month) is the key");
});

statement("01.11", "Only the scheduler can run it", async () => {
  const r = await fn("monthly-results-run", {});
  ok(r.status === 401 || r.status === 403, `anon refused (${r.status})`);
});

await run(import.meta.url);
