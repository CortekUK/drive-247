// feat-024 · spec 08 · Every customer has an account.
// Emails go to Resend's own test inbox (delivered+...@resend.dev), never to a person.
// The staff logins used here are made for the run and removed with everything else.
import { randomBytes, randomUUID } from "node:crypto";
import { statement as state, run, sql, fn, signIn, equal, ok, cleanup } from "../../eval-kit.mjs";
import { temporaryPassword } from "../../../../supabase/functions/_shared/temporary-password.ts";

const RUN = randomBytes(4).toString("hex");
const [{ id: TENANT }] = await sql(`select id from public.tenants where slug = 'northwind'`);
const [{ id: OTHER }] = await sql(`select id from public.tenants where slug <> 'northwind' order by created_at limit 1`);
const address = (name) => `delivered+eval024-${RUN}-${name}@resend.dev`;

// Everything is found again by this run's own addresses, whatever the functions made.
cleanup(async () => {
  const mine = `like 'delivered+eval024-${RUN}-%'`;
  await sql(`delete from public.customer_users where customer_id in (select id from public.customers where email ${mine})
    or auth_user_id in (select id from auth.users where email ${mine})`);
  await sql(`delete from public.customer_registration_invites where customer_id in (select id from public.customers where email ${mine})`);
  await sql(`delete from public.app_users where email ${mine}`);
  await sql(`delete from public.customers where email ${mine} or name = 'Eval Eight ${RUN}'`);
  await sql(`delete from auth.users where email ${mine}`);
});

/** Each check has its own customers, so they all start at once: one after another takes minutes. */
function statement(id, text, check) {
  const running = check();
  running.catch(() => {}); // reported when the statement is read
  state(id, text, () => running);
}

/** A login with a password of its own. */
async function makeLogin(name, { used = false } = {}) {
  const password = randomBytes(18).toString("base64url");
  const [{ id }] = await sql(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at, last_sign_in_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', '${randomUUID()}', 'authenticated', 'authenticated', '${address(name)}',
      extensions.crypt('${password}', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(),
      ${used ? "now()" : "null"}, '', '', '', '') returning id`);
  await sql(`insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
    values ('${id}', '${id}', jsonb_build_object('sub', '${id}', 'email', '${address(name)}'), 'email', now(), now())`);
  return { id, password };
}

/** A token for a made-up member of staff. */
async function staff(role, tenant = TENANT) {
  const name = `${role}-${tenant === TENANT ? "own" : "other"}`;
  const { id, password } = await makeLogin(name);
  await sql(`insert into public.app_users (auth_user_id, email, role, tenant_id) values ('${id}', '${address(name)}', '${role}', '${tenant}')`);
  return signIn({ email: address(name), password });
}

async function customer(name, extra = {}) {
  const row = { type: "Individual", name: `Eval Eight ${RUN}`, email: name ? address(name) : null, tenant_id: TENANT, ...extra };
  const value = (v) => (v === null ? "null" : typeof v === "boolean" ? v : `'${v}'`);
  const [{ id }] = await sql(`insert into public.customers (${Object.keys(row)}) values (${Object.values(row).map(value)}) returning id`);
  return id;
}

/** What really landed for this customer. */
async function login(customerId) {
  const [row] = await sql(`select u.id, u.encrypted_password as hash, u.email_confirmed_at is not null as confirmed,
      (u.raw_user_meta_data->>'temporary_password') as temporary, (u.raw_app_meta_data->>'email_check') as email_check
    from public.customer_users c join auth.users u on u.id = c.auth_user_id where c.customer_id = '${customerId}'`);
  return row ?? null;
}

const ADMIN = await staff("admin");
const send = (customerId, as = ADMIN, extra = {}) => fn("customer-login", { action: "send", customerId, ...extra }, { as });

statement("08.1", "A customer staff add gets a linked login with a temporary password, their email confirmed and no code asked for", async () => {
  const id = await customer("added");
  const res = await send(id);
  equal(res.data, { sent: true, to: address("added") }, "answer");
  const row = await login(id);
  ok(row, "a login is linked");
  equal([row.temporary, row.confirmed, row.email_check], ["true", true, "false"], "temporary, confirmed, email check");
});

statement("08.2", "A customer from an invite link gets the same, marked as needing an email check", async () => {
  const [{ token }] = await sql(`insert into public.customer_registration_invites (tenant_id, created_by, expires_at)
    select '${TENANT}', id, now() + interval '1 hour' from public.app_users where email = '${address("admin-own")}' returning token`);
  const res = await fn("submit-customer-registration", { token, name: `Eval Eight ${RUN}`, email: address("invited"), phone: "+12025550147" });
  equal([res.data?.ok, res.data?.signInEmailed], [true, true], "registered, emailed");
  const row = await login(res.data.customerId);
  equal([row?.temporary, row?.confirmed, row?.email_check], ["true", true, "true"], "temporary, confirmed, email check");
  await send(res.data.customerId);
  equal((await login(res.data.customerId)).email_check, "true", "still waiting after staff send the details again");
});

statement("08.3", "The temporary password is never in an answer from the server or in the email log", async () => {
  const id = await customer("secret");
  const res = await send(id);
  equal(Object.keys(res.data).sort(), ["sent", "to"], "what the answer holds");
  const log = await sql(`select subject, error from public.email_send_log where recipient like '%${address("secret")}%'`);
  ok(log.length > 0, "the email is in the log");
  ok(!/[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}/.test(JSON.stringify(log)), "no password in the log");
});

statement("08.4", "Sending again gives a new temporary password only while the customer has not set their own", async () => {
  const id = await customer("again");
  await send(id);
  const first = await login(id);
  await send(id);
  const second = await login(id);
  ok(first.hash !== second.hash, "a new temporary password");
  await sql(`update auth.users set last_sign_in_at = now(), raw_user_meta_data = raw_user_meta_data || '{"temporary_password":false}' where id = '${second.id}'`);
  const res = await send(id);
  equal(res.data?.sent, true, "still emailed");
  equal((await login(id)).hash, second.hash, "their own password");
});

statement("08.5", "The password of a staff login is never changed, even when a customer has the same email", async () => {
  const { id: staffLogin } = await makeLogin("both");
  await sql(`insert into public.app_users (auth_user_id, email, role, tenant_id) values ('${staffLogin}', '${address("both")}', 'ops', '${OTHER}')`);
  const [before] = await sql(`select encrypted_password as hash from auth.users where id = '${staffLogin}'`);
  const id = await customer("both");
  equal((await send(id)).data?.sent, true, "emailed");
  const row = await login(id);
  equal([row.id, row.hash], [staffLogin, before.hash], "the same login and password");
});

statement("08.6", "A viewer, staff of another company and a visitor cannot send sign-in details", async () => {
  const id = await customer("refused");
  equal((await send(id, await staff("viewer"))).status, 403, "viewer");
  equal((await send(id, await staff("admin", OTHER))).status, 403, "another company");
  ok([401, 403].includes((await send(id, "anon")).status), "visitor");
  equal(await login(id), null, "login");
});

statement("08.7", "A customer with no email, or a blocked one, gets no login and no email", async () => {
  const none = await customer(null);
  equal((await send(none)).data, { sent: false, reason: "no_email" }, "no email");
  const blocked = await customer("blocked", { is_blocked: true });
  equal((await send(blocked)).data, { sent: false, reason: "blocked" }, "blocked");
  equal([await login(none), await login(blocked)], [null, null], "logins");
});

statement("08.8", "With onlyIfMissing, a customer who has a login gets nothing", async () => {
  const id = await customer("once");
  equal((await send(id, ADMIN, { onlyIfMissing: true })).data?.sent, true, "first time");
  equal((await send(id, ADMIN, { onlyIfMissing: true })).data, { sent: false, reason: "has_account" }, "second time");
});

statement("08.9", "The blocked email goes only to a customer blocked in the last ten minutes", async () => {
  const id = await customer("notice");
  const tell = async () => (await fn("customer-login", { action: "blocked", customerId: id }, { as: ADMIN })).data?.sent;
  equal(await tell(), false, "not blocked");
  await sql(`update public.customers set is_blocked = true, blocked_at = now() - interval '11 minutes' where id = '${id}'`);
  equal(await tell(), false, "blocked 11 minutes ago");
  await sql(`update public.customers set blocked_at = now() where id = '${id}'`);
  equal(await tell(), true, "just blocked");
});

statement("08.10", "A temporary password has at least 12 characters, letters and numbers, and no two are the same", async () => {
  const many = Array.from({ length: 500 }, temporaryPassword);
  ok(many.every((p) => p.length >= 12 && /[a-z]/i.test(p) && /[0-9]/.test(p)), "length, letters and numbers");
  equal(new Set(many).size, 500, "different ones");
});

await run(import.meta.url);
