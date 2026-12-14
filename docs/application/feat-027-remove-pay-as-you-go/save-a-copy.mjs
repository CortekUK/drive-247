// feat-027 · Save everything pay as you go before the database step drops it.
//   node docs/application/feat-027-remove-pay-as-you-go/save-a-copy.mjs <staging|prod> <folder outside git>
// Reads only. The files hold company data, so it refuses a folder inside the repo.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "../../environments/database/lib.mjs";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const [where, folder] = process.argv.slice(2);
if (!["staging", "prod"].includes(where) || !folder) throw new Error("Use: save-a-copy.mjs <staging|prod> <folder outside git>");
const out = resolve(folder);
const rel = relative(repo, out);
if (!rel.startsWith("..") && !isAbsolute(rel)) throw new Error("Pick a folder outside the repo: this is company data.");
const ref = where === "prod"
  ? "hviqoaokxvlancmftwuo"
  : readFileSync(join(repo, ".staging-credentials.local"), "utf8").match(/^STAGING_REF=(.+)$/m)[1].trim();

const columns = async (table) =>
  (await sql(ref, `select column_name from information_schema.columns where table_schema = 'public' and table_name = '${table}' and column_name ~ 'payg|pay_as_you_go' order by 1`))
    .map((row) => row.column_name).join(", ");
const what = {
  payg_accruals: "select * from payg_accruals",
  payg_reminder_log: "select * from payg_reminder_log",
  rentals: `select id, tenant_id, rental_number, status, ${await columns("rentals")} from rentals where is_pay_as_you_go`,
  tenants: `select id, slug, ${await columns("tenants")} from tenants`,
  agreement_templates: "select * from agreement_templates where template_category = 'payg'",
  email_templates: "select * from email_templates where template_key = 'payg_reminder'",
  setup_checklist_items: "select * from setup_checklist_items where item_key = 'payg'",
};
mkdirSync(out, { recursive: true });
for (const [name, query] of Object.entries(what)) {
  const rows = await sql(ref, query);
  writeFileSync(join(out, `${where}-${name}.json`), JSON.stringify(rows, null, 1));
  console.log(`${name}: ${rows.length} rows`);
}
console.log(`Saved in ${out}`);
