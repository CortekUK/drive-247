// feat-024 · spec 07 · Blocking a customer from the list.
// Every check runs inside one database block that acts as a made-up member of staff and always
// ends by raising, so Postgres rolls everything back: nothing is left on staging.
import { statement, run, sql, equal, ok } from "../../eval-kit.mjs";

const [{ id: TENANT }] = await sql(`select id from public.tenants where slug = 'northwind'`);

/**
 * Runs `body` (plpgsql) as a made-up user with `role` in northwind (or in another company when
 * `elsewhere`), then rolls back. No role = a signed-in person who is not staff. `perm` = [tab, level]
 * gives a manager that one permission. Variables: cust (a fresh northwind customer with licence `lic`
 * and ID `idn`, already blocked when `blocked`), c (a row of customers), res jsonb, n int, r jsonb (the answer).
 */
async function asStaff(role, body, { elsewhere = false, blocked = false, perm = null } = {}) {
  const q = `do $$ declare uid uuid := gen_random_uuid(); t uuid := '${TENANT}'; home uuid := t; cust uuid; au uuid;
    lic text := 'EVAL-L-'||uid; idn text := 'EVAL-I-'||uid; c public.customers; res jsonb; n int; r jsonb := '{}';
  begin
    ${elsewhere ? "select id into home from public.tenants where id <> t limit 1;" : ""}
    insert into auth.users (id, email, aud, role) values (uid, 'eval024-'||uid||'@example.invalid', 'authenticated', 'authenticated');
    insert into public.customers (type, name, email, tenant_id, license_number, id_number)
      values ('Individual', 'Eval Seven', 'eval024-'||uid||'@example.invalid', t, lic, idn) returning id into cust;
    ${blocked ? "update public.customers set is_blocked = true, blocked_at = now(), blocked_reason = 'before' where id = cust;" : ""}
    ${role ? `insert into public.app_users (auth_user_id, email, role, tenant_id) values (uid, 'eval024-'||uid||'@example.invalid', '${role}', home) returning id into au;` : ""}
    ${perm ? `insert into public.manager_permissions (app_user_id, tab_key, access_level) values (au, '${perm[0]}', '${perm[1]}');` : ""}
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    ${body}
    raise exception 'RESULT:%', r;
  end $$;`;
  try { await sql(q); } catch (e) {
    const m = String(e.message).replace(/\\"/g, '"').match(/RESULT:(\{.*?\})/);
    if (m) return JSON.parse(m[1]);
    throw e;
  }
  throw new Error("the block did not roll back");
}

const BLOCK = `begin res := public.block_customer(cust, 'Returned the car damaged'); exception when others then res := jsonb_build_object('success', false, 'error', sqlerrm); end;`;
const UNBLOCK = `begin res := public.unblock_customer(cust); exception when others then res := jsonb_build_object('success', false, 'error', sqlerrm); end;`;
const READ = `execute 'reset role'; select * into c from public.customers where id = cust;
  select count(*) into n from public.blocked_identities where tenant_id = t and identity_number in (lic, idn) and is_active;
  r := r || jsonb_build_object('blocked', c.is_blocked, 'reason', c.blocked_reason, 'dated', c.blocked_at is not null, 'ids', n);`;

statement("07.1", "Blocking a customer marks them blocked, with the reason and the time", async () => {
  const r = await asStaff("admin", BLOCK + READ);
  equal(r.blocked, true, "blocked");
  equal(r.reason, "Returned the car damaged", "reason");
  equal(r.dated, true, "has a blocked time");
});

statement("07.2", "Blocking a customer adds their licence and ID number to the company's blocked IDs", async () => {
  const r = await asStaff("admin", BLOCK + READ);
  equal(r.ids, 2, "active blocked IDs");
});

statement("07.3", "Unblocking clears the block and its reason, and takes their licence and ID number off the blocked IDs", async () => {
  const r = await asStaff("admin", `${BLOCK} res := public.unblock_customer(cust); ${READ}`);
  equal(r.blocked, false, "blocked");
  ok(r.reason == null && r.dated === false, "reason and time cleared");
  equal(r.ids, 0, "active blocked IDs");
});

statement("07.4", "A viewer cannot block or unblock a customer, by any route", async () => {
  const a = await asStaff("viewer", BLOCK + READ);
  equal(a.blocked, false, "blocked by a viewer");
  const b = await asStaff("viewer", UNBLOCK + READ, { blocked: true });
  equal(b.blocked, true, "still blocked after a viewer tries to unblock");
});

statement("07.5", "Staff of another company cannot block or unblock this company's customer", async () => {
  const a = await asStaff("admin", BLOCK + READ, { elsewhere: true });
  equal(a.blocked, false, "blocked by another company");
  const b = await asStaff("admin", UNBLOCK + READ, { elsewhere: true, blocked: true });
  equal(b.blocked, true, "still blocked after another company tries to unblock");
});

statement("07.15", "A manager can block only with edit access to Customers or Blocked Customers", async () => {
  const cases = [[["blocked_customers", "editor"], true], [["customers", "editor"], true], [["blocked_customers", "viewer"], false], [["vehicles", "editor"], false], [null, false]];
  const got = await Promise.all(cases.map(([perm]) => asStaff("manager", BLOCK + READ, { perm })));
  cases.forEach(([perm, can], i) => equal(got[i].blocked, can, `blocked by a manager with ${perm ? perm.join(" ") : "no permission"}`));
});

statement("07.16", "Head admins, admins and ops can block; a signed-in person who is not staff cannot", async () => {
  const roles = [["head_admin", true], ["admin", true], ["ops", true], [null, false]];
  const got = await Promise.all(roles.map(([role]) => asStaff(role, BLOCK + READ)));
  roles.forEach(([role, can], i) => equal(got[i].blocked, can, `blocked by ${role ?? "someone who is not staff"}`));
});

await run(import.meta.url);
