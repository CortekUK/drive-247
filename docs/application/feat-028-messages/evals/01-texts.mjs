// feat-028 · spec 01 · No text is lost. Telnyx is imitated; no real text is sent.
import { statement, run, sql, equal, ok, cleanup, STAGING_URL } from "../../eval-kit.mjs";
import { NW, OTHER, NUMBER, TAG, number, customer, forget, telnyx, textIn, inChat, inUnknown } from "./lib/kit.mjs";

statement("01.1", "A text from a customer's number lands in their chat, as SMS from the customer", async () => {
  const c = await customer(number());
  const { id, status } = await textIn(c.phone, "hello");
  equal(status, 200, "answer to Telnyx");
  const [r] = await inChat(id);
  equal([r?.customer_id, r?.channel, r?.sender_type, r?.content].join("|"), [c.id, "sms", "customer", "hello"].join("|"), "message");
});

statement("01.2", "A text from a number nobody knows goes to Unknown numbers, one thread per number", async () => {
  const phone = number(); forget(phone);
  const a = await textIn(phone, "one"), b = await textIn(phone, "two");
  const [ra] = await inUnknown(a.id), [rb] = await inUnknown(b.id);
  equal(ra?.phone_number, phone, "number");
  equal(rb?.thread_id, ra?.thread_id, "thread of the second text");
  equal((await inChat(a.id)).length, 0, "copies in a customer's chat");
});

statement("01.3", "After staff link a number to a customer, its next texts land in that customer's chat", async () => {
  const c = await customer(number()), phone = number(); forget(phone);
  await textIn(phone, "before");
  await sql(`update sms_unknown_threads set linked_customer_id = '${c.id}', linked_at = now() where tenant_id = '${NW}' and phone_number = '${phone}'`);
  const { id } = await textIn(phone, "after");
  equal((await inChat(id))[0]?.customer_id, c.id, "customer");
  equal((await inUnknown(id)).length, 0, "copies in the hidden thread");
});

statement("01.4", "A reply from a one-off number lands in the chat staff texted it from", async () => {
  const c = await customer(number()), phone = number(); forget(phone);
  await sql(`insert into chat_channel_messages (channel_id, sender_type, sender_id, content, channel, external_id, metadata) values ('${c.chat}', 'tenant', '${c.id}', 'x', 'sms', '${TAG}-oneoff', '{"sent_to":"${phone}"}')`);
  const { id } = await textIn(phone, "reply");
  equal((await inChat(id))[0]?.customer_id, c.id, "customer");
});

statement("01.5", "A number another company texted does not bring the reply into that company's chat", async () => {
  const c = await customer(number(), OTHER), phone = number(); forget(phone);
  await sql(`insert into chat_channel_messages (channel_id, sender_type, sender_id, content, channel, external_id, metadata) values ('${c.chat}', 'tenant', '${c.id}', 'x', 'sms', '${TAG}-other', '{"sent_to":"${phone}"}')`);
  const { id } = await textIn(phone, "reply");
  equal((await inChat(id)).length, 0, "copies in the other company");
  equal((await inUnknown(id)).length, 1, "in Northwind's unknown numbers");
});

statement("01.6", "Telnyx sending the same text twice adds it once", async () => {
  const c = await customer(number());
  const { id } = await textIn(c.phone, "once");
  await textIn(c.phone, "once", { id });
  equal((await inChat(id)).length, 1, "copies");
});

statement("01.7", "A delivery status only moves forward; a late 'sent' never undoes 'delivered' or 'failed'", async () => {
  const c = await customer(number());
  for (const [n, final, expected] of [["d", "delivered", "delivered"], ["f", "delivery_failed", "failed"]]) {
    const id = `${TAG}-st-${n}`;
    await sql(`insert into chat_channel_messages (channel_id, sender_type, sender_id, content, channel, external_id, external_status) values ('${c.chat}', 'tenant', '${c.id}', 'x', 'sms', '${id}', 'queued')`);
    await telnyx("message.sent", { id, to: [{ status: "sent" }] });
    equal((await inChat(id))[0].external_status, "sent", "after sent");
    await telnyx("message.finalized", { id, to: [{ status: final }], errors: n === "f" ? [{ code: "40300", title: "Blocked" }] : [] });
    await telnyx("message.sent", { id, to: [{ status: "sent" }] });
    equal((await inChat(id))[0].external_status, expected, `after ${final} and a late sent`);
  }
  const [log] = await sql(`select error_code from sms_message_log where twilio_sid = '${TAG}-st-f' and status = 'failed'`);
  equal(log?.error_code, "40300", "reason kept in the log");
});

statement("01.9", "A picture texted in is copied to private storage, and a visitor cannot open it", async () => {
  const c = await customer(number());
  const { id } = await textIn(c.phone, "", { media: [{ url: "https://northwind.portal.staging.drive-247.com/logo.png", content_type: "image/png" }] });
  let r; for (let i = 0; i < 15 && !r?.metadata?.attachments; i++) { await new Promise((x) => setTimeout(x, 1000)); [r] = await inChat(id); }
  const path = r?.metadata?.attachments?.[0]?.path;
  ok(path, "the picture is on the message");
  cleanup(() => fetch(`${STAGING_URL}/storage/v1/object/chat-attachments/${path}`, { method: "DELETE", headers: storageAdmin }));
  equal(r.content, "Sent a picture", "caption");
  ok(path.startsWith(`${NW}/`), "kept under the company's own folder");
  ok((await fetch(`${STAGING_URL}/storage/v1/object/public/chat-attachments/${path}`)).status >= 400, "a visitor is refused");
  ok((await fetch(`${STAGING_URL}/storage/v1/object/chat-attachments/${path}`, { headers: storageAdmin })).ok, "the server can open it");
});

statement("01.10", "A picture that cannot be loaded is marked as missing, never a blank message", async () => {
  const c = await customer(number());
  const { id } = await textIn(c.phone, "", { media: [{ url: "https://northwind.portal.staging.drive-247.com/no-such-picture.png", content_type: "image/png" }] });
  let r; for (let i = 0; i < 15 && !r?.metadata?.media_missing; i++) { await new Promise((x) => setTimeout(x, 1000)); [r] = await inChat(id); }
  equal(r?.metadata?.media_missing, 1, "missing files");
  equal(r?.content, "Sent a picture", "caption");
});

statement("01.11", "A wrong token is refused, and a text to a number that is not ours is ignored", async () => {
  const c = await customer(number());
  const bad = await textIn(c.phone, "forged", {}, "wrong");
  equal(bad.status, 403, "wrong token");
  const id = `${TAG}-notours`;
  await telnyx("message.received", { id, from: { phone_number: c.phone }, to: [{ phone_number: "+12125550100" }], text: "x" });
  equal((await inChat(bad.id)).length + (await inChat(id)).length + (await inUnknown(id)).length, 0, "messages written");
  ok(NUMBER, "Northwind has a number");
});

import { readFileSync } from "node:fs";
const key = readFileSync(new URL("../../../../.staging-credentials.local", import.meta.url), "utf8").match(/^STAGING_SERVICE_ROLE_KEY=(.*)$/m)[1].trim().replace(/^["']|["']$/g, "");
const storageAdmin = { apikey: key, Authorization: `Bearer ${key}` };
await run(import.meta.url);
