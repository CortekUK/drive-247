// feat-028 · spec 03 · Who may send. No text or email goes out: the allowed cases name a chat that does not exist.
import { statement, run, rest, fn, equal } from "../../eval-kit.mjs";
import { NW, OTHER, TAG, number, customer, staff, renter } from "./lib/kit.mjs";

const NONE = "00000000-0000-4000-8000-000000000000";
const inApp = async (who, chat, as = who.token) =>
  (await rest("chat_channel_messages", { method: "POST", as, body: { channel_id: chat, sender_type: "tenant", sender_id: who.id, content: TAG, channel: "in_app" } })).status < 300;
const ROLES = [
  ["viewer", {}, false], ["manager", {}, false], ["manager", { messages: "viewer" }, false],
  ["manager", { messages: "editor" }, true], ["ops", {}, true], ["admin", {}, true], ["head_admin", {}, true],
];
const people = [];
const everyone = async () => {
  if (!people.length) for (const [role, o, may] of ROLES) people.push({ name: `${role} ${o.messages ?? ""}`.trim(), may, ...(await staff(role, o)) });
  return people;
};

statement("03.1", "In-app: only ops, admins, head admins and managers with edit access to Messages can send", async () => {
  const c = await customer(number());
  for (const p of await everyone()) equal(await inApp(p, c.chat), p.may, p.name);
});

statement("03.2", "SMS and email: the same people, refused with a plain reason", async () => {
  for (const p of await everyone()) {
    for (const f of ["send-sms-message", "send-email-message", "send-conversation-message-v2"]) {
      const r = await fn(f, { channelId: NONE, customerId: NONE, tenantId: NW, content: "x", channel: "sms", to: "+12125550100" }, { as: p.token });
      equal(r.status, p.may ? 404 : 403, `${p.name}, ${f}`);
      if (!p.may) equal(r.data?.error, "Your role can read messages but not send them", "reason");
    }
  }
});

statement("03.3", "People who cannot send can still read the chat", async () => {
  const c = await customer(number());
  const [viewer] = await everyone();
  await inApp((await everyone()).find((p) => p.name === "admin"), c.chat);
  equal((await rest(`chat_channel_messages?channel_id=eq.${c.chat}&select=id`, { as: viewer.token })).data.length, 1, "messages a viewer reads");
});

statement("03.4", "Another company's staff, a deactivated member and a visitor can neither send nor read", async () => {
  const c = await customer(number());
  const [far, off] = [await staff("head_admin", { tenant: OTHER }), await staff("admin", { active: false })];
  for (const [name, who, as] of [["other company", far, far.token], ["deactivated", off, off.token], ["visitor", off, "anon"]]) {
    equal(await inApp(who, c.chat, as), false, `${name} sends`);
    const r = await rest(`chat_channel_messages?channel_id=eq.${c.chat}&select=id`, { as });
    equal(Array.isArray(r.data) ? r.data.length : 0, 0, `${name} reads`);
  }
});

statement("03.5", "A renter's in-app message reaches their own chat, and they cannot write in someone else's or as staff", async () => {
  const c = await customer(number()), other = await customer(number());
  const as = await renter(c);
  const write = async (chat, type) => (await rest("chat_channel_messages", { method: "POST", as, body: { channel_id: chat, sender_type: type, sender_id: c.id, content: TAG, channel: "in_app" } })).status < 300;
  equal(await write(c.chat, "customer"), true, "own chat");
  equal(await write(other.chat, "customer"), false, "another renter's chat");
  equal(await write(c.chat, "tenant"), false, "pretending to be staff");
});

await run(import.meta.url);
