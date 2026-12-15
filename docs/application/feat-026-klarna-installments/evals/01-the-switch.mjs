// feat-026 · spec 01 · The klarna-switch function, on staging.
// Needs 20261212200000_tenants_klarna_enabled.sql applied and klarna-switch deployed there.
import { statement, cleanup, run, sql, fn, signIn, LOGINS, equal, ok } from "../../eval-kit.mjs";

const [northwind] = await sql("select id, klarna_enabled from public.tenants where slug = 'northwind'");
const [other] = await sql("select id from public.tenants where slug <> 'northwind' and status = 'active' limit 1");
const enabled = async () => (await sql(`select klarna_enabled from public.tenants where id = '${northwind.id}'`))[0].klarna_enabled;
const put = (on) => sql(`update public.tenants set klarna_enabled = ${on === true} where id = '${northwind.id}'`);
const ask = (as, action, tenantId = northwind.id) => fn("klarna-switch", { tenantId, action }, { as });

statement("01.2", "A visitor and another company's staff are refused", async () => {
  equal((await ask("anon", "status")).status, 401, "a visitor");
  const staff = await signIn(LOGINS.portal);
  equal((await ask(staff, "status", other.id)).status, 403, "reading another company");
  equal((await ask(staff, "on", other.id)).status, 403, "turning on another company");
});

statement("01.3", "An admin reads the status; a viewer reads it but cannot change it", async () => {
  const staff = await signIn(LOGINS.portal);
  const res = await ask(staff, "status");
  equal(res.status, 200, "status");
  equal(res.data.enabled, await enabled(), "the same as the database");
  const [me] = await sql(`select id, role from public.app_users where email = '${LOGINS.portal.email}' and tenant_id = '${northwind.id}'`);
  cleanup(() => sql(`update public.app_users set role = '${me.role}' where id = '${me.id}'`));
  await sql(`update public.app_users set role = 'viewer' where id = '${me.id}'`);
  equal((await ask(staff, "status")).status, 200, "a viewer may read");
  equal((await ask(staff, "on")).status, 403, "a viewer may not turn it on");
  equal((await ask(staff, "off")).status, 403, "a viewer may not turn it off");
  await sql(`update public.app_users set role = '${me.role}' where id = '${me.id}'`);
});

statement("01.4", "On saves only when Klarna is ready, and says why when it is not", async () => {
  const staff = await signIn(LOGINS.portal);
  cleanup(() => put(northwind.klarna_enabled));
  await put(false);
  const { data: before } = await ask(staff, "status");
  const res = await ask(staff, "on");
  equal(res.data.standing, before.standing, "the reason");
  equal(res.status, before.standing === "ready" ? 200 : 409, "status");
  equal(await enabled(), before.standing === "ready", "what was saved");
});

statement("01.5", "The reason is one of the four", async () => {
  const { data } = await ask(await signIn(LOGINS.portal), "status");
  ok(["ready", "no_stripe", "square", "not_available"].includes(data.standing), `standing is ${data.standing}`);
});

statement("01.7", "Off always works", async () => {
  cleanup(() => put(northwind.klarna_enabled));
  await put(true);
  equal((await ask(await signIn(LOGINS.portal), "off")).status, 200, "status");
  equal(await enabled(), false, "klarna_enabled");
});

statement("01.8", "A company that is not on the list does not exist for this function", async () => {
  equal((await ask(await signIn(LOGINS.admin), "status", other.id)).status, 404, "status");
});

const UAE = "acct_1UH3xPJ5gYWBVGvJ";
const US = "acct_1Tsk7wJp1ujfXLGx";
const move = (as, accountId, tenantId = northwind.id) => fn("stripe-test-account", { tenantId, action: "use", accountId }, { as });
const account = async () => (await sql(`select own_stripe_test_account_id as id from public.tenants where id = '${northwind.id}'`))[0].id;

statement("01.11", "Only a super admin, only Northwind, only the two accounts", async () => {
  const was = await account();
  const boss = await signIn(LOGINS.admin);
  equal((await move("anon", US)).status, 401, "a visitor");
  equal((await move(await signIn(LOGINS.portal), US)).status, 403, "the company's own admin");
  equal((await move(boss, US, other.id)).status, 404, "another company");
  equal((await move(boss, "acct_somebodyelse")).status, 400, "an account that is not listed");
  equal(await account(), was, "nothing changed");
});

statement("01.12", "Moving to UAE turns Klarna off, and both moves are logged", async () => {
  const was = await account();
  const since = new Date().toISOString();
  cleanup(() => sql(`update public.tenants set own_stripe_test_account_id = '${was}', klarna_enabled = ${northwind.klarna_enabled === true} where id = '${northwind.id}'`));
  const boss = await signIn(LOGINS.admin);
  equal((await move(boss, US)).status, 200, "to US");
  equal(await account(), US, "US saved");
  await put(true);
  equal((await move(boss, UAE)).status, 200, "to UAE");
  equal(await account(), UAE, "UAE saved");
  equal(await enabled(), false, "klarna_enabled");
  const logs = await sql(`select details->>'to' as to_account from public.audit_logs where action = 'super_admin_switch_stripe_test_account' and created_at >= '${since}'`);
  equal(logs.length, 2, "two log rows");
});

await run(import.meta.url);
