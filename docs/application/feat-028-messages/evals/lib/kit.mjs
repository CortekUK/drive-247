// feat-028: what the evals of this feature share. Staging only. Everything made here is removed.
import { readFileSync } from "node:fs";
import { sql, signIn, cleanup, STAGING_URL } from "../../../eval-kit.mjs";

const env = readFileSync(new URL("../../../../../.staging-credentials.local", import.meta.url), "utf8");
const cred = (k) => (env.match(new RegExp(`^${k}=(.*)$`, "m"))?.[1] ?? "").trim().replace(/^["']|["']$/g, "");
const SERVICE = cred("STAGING_SERVICE_ROLE_KEY");
const ADMIN = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };

export const TAG = `e028-${Date.now().toString(36)}`;
export const [{ id: NW, number: NUMBER }] = await sql(`select id, twilio_phone_number as number from tenants where slug = 'northwind'`);
export const [{ id: OTHER }] = await sql(`select id from tenants where slug <> 'northwind' order by created_at limit 1`);
const [{ webhook_token: TOKEN }] = await sql(`select webhook_token from telnyx_get_secrets('${NW}')`);

/** A US number that cannot belong to anyone (555-01xx), new for every call. */
let n = Math.floor(Math.random() * 600);
export const number = () => `+1${200 + (n++ % 700)}55501${String(Math.floor(Math.random() * 100)).padStart(2, "0")}`;

/** A customer with a chat. Everything written into that chat goes with them. */
export async function customer(phone, tenant = NW) {
  const [{ id }] = await sql(`insert into customers (tenant_id, type, name, phone) values ('${tenant}', 'Individual', '${TAG}', ${phone ? `'${phone}'` : "null"}) returning id`);
  cleanup(async () => {
    const chat = `(select id from chat_channels where customer_id = '${id}')`;
    await sql(`delete from notifications where tenant_id = '${tenant}' and metadata->>'customer_id' = '${id}'`);
    await sql(`delete from chat_channel_messages where channel_id in ${chat}`);
    await sql(`delete from chat_channels where customer_id = '${id}'`);
    await sql(`delete from customers where id = '${id}'`);
  });
  await sql(`insert into chat_channels (tenant_id, customer_id) values ('${tenant}', '${id}') on conflict do nothing`);
  const [{ id: chat }] = await sql(`select id from chat_channels where customer_id = '${id}'`);
  return { id, chat, phone };
}

/** Forget an unknown number's thread afterwards. */
export const forget = (phone) => cleanup(async () => {
  const t = `(select id from sms_unknown_threads where tenant_id = '${NW}' and phone_number = '${phone}')`;
  await sql(`delete from sms_unknown_messages where thread_id in ${t}`);
  await sql(`delete from sms_unknown_threads where tenant_id = '${NW}' and phone_number = '${phone}'`);
});

/** Telnyx calling our webhook. Returns the HTTP status. */
export async function telnyx(type, payload, token = TOKEN) {
  const r = await fetch(`${STAGING_URL}/functions/v1/telnyx-messaging-webhook?tid=${NW}&t=${token}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: { event_type: type, payload } }),
  });
  return r.status;
}
let m = 0;
/** A customer's text arriving. Returns its Telnyx id. */
export async function textIn(from, text, extra = {}, token) {
  const id = extra.id ?? `${TAG}-${m++}`;
  const status = await telnyx("message.received", { from: { phone_number: from }, to: [{ phone_number: NUMBER }], text, ...extra, id }, token);
  return { id, status };
}
export const inChat = (id) => sql(`select m.id, m.channel, m.sender_type, m.content, m.external_status, m.metadata, c.customer_id, c.tenant_id from chat_channel_messages m join chat_channels c on c.id = m.channel_id where m.external_id = '${id}'`);
export const inUnknown = (id) => sql(`select m.content, m.thread_id, t.phone_number from sms_unknown_messages m join sms_unknown_threads t on t.id = m.thread_id where m.external_id = '${id}'`);

async function login(kind) {
  const email = `${TAG}-${kind}-${m++}@drive-247.test`, password = `Ev-${crypto.randomUUID()}A1!`;
  const u = await (await fetch(`${STAGING_URL}/auth/v1/admin/users`, { method: "POST", headers: ADMIN, body: JSON.stringify({ email, password, email_confirm: true }) })).json();
  if (!u?.id) throw new Error(`could not make a ${kind} login`);
  cleanup(() => fetch(`${STAGING_URL}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: ADMIN }));
  return { uid: u.id, email, password };
}

/** A temporary staff login. `messages`: a manager's access to Messages (editor, viewer or none). */
export async function staff(role, { tenant = NW, messages, active = true } = {}) {
  const l = await login(role);
  const [{ id }] = await sql(`insert into app_users (auth_user_id, tenant_id, email, name, role, is_active) values ('${l.uid}', '${tenant}', '${l.email}', 'Eval ${role}', '${role}', ${active}) returning id`);
  cleanup(async () => {
    await sql(`delete from manager_permissions where app_user_id = '${id}'`);
    await sql(`delete from audit_logs where actor_id = '${id}'`);
    await sql(`delete from app_users where id = '${id}'`);
  });
  if (messages) await sql(`insert into manager_permissions (app_user_id, tab_key, access_level) values ('${id}', 'messages', '${messages}')`);
  return { id, token: await signIn(l) };
}

/** A temporary renter login for a customer. */
export async function renter(cust) {
  const l = await login("renter");
  await sql(`insert into customer_users (auth_user_id, customer_id, tenant_id, email_verified) values ('${l.uid}', '${cust.id}', '${NW}', true)`);
  cleanup(async () => {
    await sql(`delete from customer_notifications where customer_user_id in (select id from customer_users where auth_user_id = '${l.uid}')`);
    await sql(`delete from customer_users where auth_user_id = '${l.uid}'`);
  });
  return signIn(l);
}
cleanup(() => sql(`delete from sms_message_log where twilio_sid like '${TAG}%'`));
