// feat-024 · spec 01 · Who can read and change a customer.
// Role checks run inside one database block that acts as a made-up user and always
// ends by raising, so Postgres rolls everything back: nothing is left on staging.
import { statement, run, sql, rest, equal, ok, cleanup, STAGING_URL } from "../../eval-kit.mjs";

const BOOKING = (process.env.EVAL_BOOKING_URL || "http://localhost:3000").replace(/\/+$/, "");
const [{ id: TENANT }] = await sql(`select id from public.tenants where slug = 'northwind'`);

/**
 * Runs `body` (plpgsql) as a temporary user, then rolls back. `body` adds keys to the
 * jsonb `r`. setup: 'viewer' | 'admin' | 'ops' | 'manager-view' | 'manager-edit' | 'renter'.
 * Variables available in body: uid, t (northwind), cust (a fresh customer), other (another
 * company's tenant id), n int, r jsonb.
 */
async function asUser(setup, body) {
  const staffRole = { viewer: "viewer", admin: "admin", ops: "ops", "manager-view": "manager", "manager-edit": "manager" }[setup];
  const perm = setup === "manager-view" ? "viewer" : setup === "manager-edit" ? "editor" : null;
  const q = `do $$ declare uid uuid := gen_random_uuid(); t uuid := '${TENANT}'; cust uuid; other uuid; app uuid; n int; r jsonb := '{}';
  begin
    select id into other from public.tenants where id <> t limit 1;
    insert into auth.users (id, email, aud, role) values (uid, 'eval024-'||uid||'@example.invalid', 'authenticated', 'authenticated');
    insert into public.customers (type, name, email, tenant_id) values ('Individual', 'Eval Twentyfour', 'eval024-'||uid||'@example.invalid', t) returning id into cust;
    ${staffRole ? `insert into public.app_users (auth_user_id, email, role, tenant_id) values (uid, 'eval024-'||uid||'@example.invalid', '${staffRole}', t) returning id into app;` : ""}
    ${perm ? `insert into public.manager_permissions (app_user_id, tab_key, access_level) values (app, 'customers', '${perm}');` : ""}
    ${setup === "renter" ? `insert into public.customer_users (auth_user_id, customer_id, tenant_id) values (uid, cust, t);` : ""}
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    ${body}
    execute 'reset role';
    raise exception 'RESULT:%', r;
  end $$;`;
  try { await sql(q); } catch (e) {
    const m = String(e.message).replace(/\\"/g, '"').match(/RESULT:(\{.*?\})/);
    if (m) return JSON.parse(m[1]);
    throw e;
  }
  throw new Error("the block did not roll back");
}

const updateOwn = `with u as (update public.customers set timezone = timezone where id = cust returning 1) select count(*) into n from u; r := r || jsonb_build_object('updated', n);`;

for (const [id, table] of [["01.1", "customers"], ["01.2", "rentals"], ["01.3", "payments"], ["01.4", "identity_verifications"]]) {
  statement(id, `A visitor with no login reads no rows from ${table}`, async () => {
    const res = await rest(`${table}?select=id&limit=5`);
    const rows = Array.isArray(res.data) ? res.data.length : 0;
    equal(rows, 0, `${table} rows returned to the public key (status ${res.status})`);
  });
}

statement("01.5", "A head admin reads their own company's customers and none of another company's", async () => {
  const r = await asUser("admin", `
    select count(*) into n from public.customers where tenant_id = t; r := r || jsonb_build_object('own', n);
    select count(*) into n from public.customers where tenant_id <> t; r := r || jsonb_build_object('other', n);`);
  ok(r.own > 0, `own company's customers visible (${r.own})`);
  equal(r.other, 0, "other companies' customers visible");
});

statement("01.6", "A signed-in renter reads their own customer row and no other renter's", async () => {
  const r = await asUser("renter", `
    select count(*) into n from public.customers where id = cust; r := r || jsonb_build_object('own', n);
    select count(*) into n from public.customers where id <> cust; r := r || jsonb_build_object('others', n);`);
  equal(r.own, 1, "own row");
  equal(r.others, 0, "other renters' rows");
});

statement("01.7", "A viewer cannot change a customer", async () => {
  const r = await asUser("viewer", updateOwn);
  equal(r.updated, 0, "rows the viewer changed");
});

statement("01.8", "A manager with view-only Customers access cannot change a customer", async () => {
  const r = await asUser("manager-view", updateOwn);
  equal(r.updated, 0, "rows the view-only manager changed");
});

statement("01.9", "Admin, ops and a manager with edit access can change a customer of their company", async () => {
  for (const who of ["admin", "ops", "manager-edit"]) {
    const r = await asUser(who, updateOwn);
    equal(r.updated, 1, `rows ${who} changed`);
  }
});

statement("01.10", "Deleting a customer with a rental is refused and the rental stays", async () => {
  const r = await asUser("admin", `
    execute 'reset role';
    insert into public.rentals (tenant_id, customer_id, start_date, monthly_amount, status) values (t, cust, current_date, 1, 'Pending');
    begin
      delete from public.customers where id = cust;
      r := r || jsonb_build_object('deleted', true);
    exception when foreign_key_violation then
      r := r || jsonb_build_object('deleted', false);
    end;
    select count(*) into n from public.rentals where customer_id = cust; r := r || jsonb_build_object('rentals_left', n);
    execute 'set local role authenticated';`);
  equal(r.deleted, false, "customer with a rental deleted");
  equal(r.rentals_left, 1, "rentals left");
});

statement("01.11", "Deleting a customer with no rentals works", async () => {
  const r = await asUser("admin", `
    execute 'reset role';
    delete from public.customers where id = cust;
    select count(*) into n from public.customers where id = cust; r := r || jsonb_build_object('left', n);
    execute 'set local role authenticated';`);
  equal(r.left, 0, "customer rows left");
});

async function view(body, token) {
  try {
    const res = await fetch(`${BOOKING}/api/esign/view`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, hasPdf: /documentBase64|%PDF/.test(text) };
  } catch (e) {
    throw new Error(`The booking app is not reachable at ${BOOKING} (set EVAL_BOOKING_URL): ${e.message}`);
  }
}

statement("01.12", "The agreement view refuses a request with no login", async () => {
  // Our own customer, rental and agreement row, removed afterwards. The document id is made up:
  // a refusal must come before any call to BoldSign.
  const [c] = await sql(`insert into public.customers (type, name, email, tenant_id)
    values ('Individual', 'Eval Twentyfour', 'eval024-'||gen_random_uuid()||'@example.invalid', '${TENANT}') returning id`);
  const [r] = await sql(`insert into public.rentals (tenant_id, customer_id, start_date, monthly_amount, status)
    values ('${TENANT}', '${c.id}', current_date, 1, 'Pending') returning id`);
  const [a] = await sql(`insert into public.rental_agreements (rental_id, tenant_id, agreement_type, document_id, document_status)
    values ('${r.id}', '${TENANT}', 'original', 'eval024-not-a-document', 'sent') returning id`);
  cleanup(() => sql(`delete from public.rental_agreements where id = '${a.id}'; delete from public.rentals where id = '${r.id}'; delete from public.customers where id = '${c.id}'`));
  const res = await view({ agreementId: a.id, rentalId: r.id });
  equal(res.status, 401, "status");
  equal(res.hasPdf, false, "document returned");
});

import { readFileSync } from "node:fs";
const CREDS = readFileSync(new URL("../../../../.staging-credentials.local", import.meta.url), "utf8");
const key = (n) => CREDS.match(new RegExp(`^${n}=(.+)$`, "m"))?.[1]?.trim();
const SERVICE = key("STAGING_SERVICE_ROLE_KEY");
const ANON_KEY = key("STAGING_ANON_KEY");
const AUTH = STAGING_URL + "/auth/v1";

/** A temporary renter with a login, a rental and an agreement row. Removed afterwards. */
async function makeRenter() {
  const email = `eval024-${crypto.randomUUID()}@example.invalid`;
  const password = `Eval-${crypto.randomUUID()}A1`;
  const made = await fetch(`${AUTH}/admin/users`, {
    method: "POST",
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, email_confirm: true }),
  }).then((r) => r.json());
  ok(made.id, "temporary renter login created");
  cleanup(() => fetch(`${AUTH}/admin/users/${made.id}`, { method: "DELETE", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } }));
  const [c] = await sql(`insert into public.customers (type, name, email, tenant_id) values ('Individual', 'Eval Twentyfour', '${email}', '${TENANT}') returning id`);
  await sql(`insert into public.customer_users (auth_user_id, customer_id, tenant_id) values ('${made.id}', '${c.id}', '${TENANT}')`);
  const [r] = await sql(`insert into public.rentals (tenant_id, customer_id, start_date, monthly_amount, status) values ('${TENANT}', '${c.id}', current_date, 1, 'Pending') returning id`);
  const [a] = await sql(`insert into public.rental_agreements (rental_id, tenant_id, agreement_type, document_id, document_status) values ('${r.id}', '${TENANT}', 'original', 'eval024-not-a-document', 'sent') returning id`);
  cleanup(() => sql(`delete from public.rental_agreements where id = '${a.id}'; delete from public.rentals where id = '${r.id}'; delete from public.customer_users where customer_id = '${c.id}'; delete from public.customers where id = '${c.id}'`));
  const session = await fetch(`${AUTH}/token?grant_type=password`, {
    method: "POST", headers: { apikey: ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }),
  }).then((x) => x.json());
  ok(session.access_token, "temporary renter signed in");
  return { token: session.access_token, rentalId: r.id, agreementId: a.id };
}

statement("01.13", "The agreement view refuses a renter asking for another renter's agreement", async () => {
  const mine = await makeRenter();
  const theirs = await makeRenter();
  for (const body of [{ agreementId: theirs.agreementId }, { rentalId: theirs.rentalId }, { rentalId: mine.rentalId, agreementId: theirs.agreementId }]) {
    const res = await view(body, mine.token);
    equal(res.status, 404, `status for ${JSON.stringify(body)}`);
    equal(res.hasPdf, false, "document returned");
  }
});

statement("01.14", "The agreement view lets the renter through to their own agreement", async () => {
  // The document id is made up, so BoldSign itself fails after the check (500). What matters is
  // that the ownership check let the renter past: not 401 and not 404.
  const mine = await makeRenter();
  const res = await view({ agreementId: mine.agreementId, rentalId: mine.rentalId }, mine.token);
  ok(res.status !== 401 && res.status !== 404, `own agreement passed the check (status ${res.status})`);
});

await run(import.meta.url);
