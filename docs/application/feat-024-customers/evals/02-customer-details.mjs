// feat-024 · spec 02 · The database's last line on a customer's details.
// Each check writes inside one block that always raises, so nothing is kept.
import { statement, run, sql, equal } from "../../eval-kit.mjs";

const [{ id: TENANT }] = await sql(`select id from public.tenants where slug = 'northwind'`);

/** Tries one insert or update on a fresh customer; returns "saved" or "refused". Always rolled back. */
async function tryWrite(stmt) {
  const q = `do $$ declare cust uuid; begin
    insert into public.customers (type, name, email, tenant_id)
      values ('Individual', 'Eval Twentyfour', 'eval024-'||gen_random_uuid()||'@example.invalid', '${TENANT}') returning id into cust;
    begin ${stmt}; raise exception 'RESULT:saved';
    exception when check_violation or not_null_violation then raise exception 'RESULT:refused'; end;
  end $$;`;
  try { await sql(q); } catch (e) {
    const m = String(e.message).match(/RESULT:(saved|refused)/);
    if (m) return m[1];
    throw e;
  }
  throw new Error("the block did not roll back");
}

statement("02.1", "The database refuses a customer name with no letter in it", async () => {
  for (const name of ["", "   ", "12345"]) {
    equal(await tryWrite(`update public.customers set name = '${name}' where id = cust`), "refused", `name "${name}"`);
  }
  equal(await tryWrite(`update public.customers set name = 'Ada Whitfield' where id = cust`), "saved", "a real name");
});

statement("02.4", "The database refuses a birth date before 1900", async () => {
  equal(await tryWrite(`update public.customers set date_of_birth = '0002-01-01' where id = cust`), "refused", "year 2");
  equal(await tryWrite(`update public.customers set date_of_birth = '1900-01-01' where id = cust`), "saved", "1 Jan 1900");
});

statement("02.5", "The database refuses a birth date in the future", async () => {
  equal(await tryWrite(`update public.customers set date_of_birth = current_date + 1 where id = cust`), "refused", "tomorrow");
  equal(await tryWrite(`update public.customers set date_of_birth = current_date - 365 * 30 where id = cust`), "saved", "30 years ago");
});

statement("02.6", "The database refuses Rejected without a reason", async () => {
  equal(await tryWrite(`update public.customers set status = 'Rejected', rejection_reason = null where id = cust`), "refused", "no reason");
  equal(await tryWrite(`update public.customers set status = 'Rejected', rejection_reason = '   ' where id = cust`), "refused", "spaces");
  equal(await tryWrite(`update public.customers set status = 'Rejected', rejection_reason = 'No licence held 12 months' where id = cust`), "saved", "with a reason");
});

statement("02.7", "Every document type the list offers saves", async () => {
  for (const type of ["Driver's License", "Insurance Certificate", "Social Security", "Address Proof", "ID Card/Passport", "Other"]) {
    const t = type.replace(/'/g, "''");
    equal(await tryWrite(`insert into public.customer_documents (customer_id, document_type, document_name, tenant_id) values (cust, '${t}', 'eval', '${TENANT}')`), "saved", type);
  }
});

statement("02.9", "Customer photos and documents are not in public buckets", async () => {
  const rows = await sql(`select id, public from storage.buckets where id in ('customer-photos','customer-documents','gig-driver-images') order by id`);
  equal(rows.map((b) => `${b.id}:${b.public}`), ["customer-documents:false", "customer-photos:false", "gig-driver-images:false"], "buckets");
});

await run(import.meta.url);
