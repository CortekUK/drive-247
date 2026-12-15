// feat-028 · spec 02 · The reason the company name used to be lost, checked on the real table.
import { statement, run, sql, equal } from "../../eval-kit.mjs";

statement("02.2", "tenants has company_name and no email_from, so only company_name may be read", async () => {
  const rows = await sql(`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'tenants' and column_name in ('company_name', 'email_from')`);
  equal(rows.map((r) => r.column_name).join(), "company_name", "columns");
});

await run(import.meta.url);
