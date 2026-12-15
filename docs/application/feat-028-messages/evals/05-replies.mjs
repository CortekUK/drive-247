// feat-028 · spec 05 · Who reads unknown numbers, who gets reply suggestions, the next-action check, and the
// inbound email function's refusals. Nothing is sent to anyone.
import { statement, run, rest, fn, sql, cleanup, equal, ok } from "../../eval-kit.mjs";
import { NW, OTHER, TAG, number, customer, staff, renter } from "./lib/kit.mjs";

const NONE = "00000000-0000-4000-8000-000000000000";

statement("05.5", "The inbound email function refuses a request with no secret, the wrong one, or a forged Resend signature", async () => {
  const body = { from: "a@b.test", to: [`msg+${NONE}.00000000000000000000@reply.test`], subject: "x", text: TAG };
  for (const [what, headers] of [["no secret", {}], ["wrong secret", { "x-inbound-secret": "wrong" }],
    ["forged signature", { "svix-id": "x", "svix-timestamp": String(Math.floor(Date.now() / 1000)), "svix-signature": "v1,abc" }]]) {
    const r = await fetch(`${process.env.EVAL_STAGING_URL ?? "https://csjouxrkblpsoihyejel.supabase.co"}/functions/v1/messages-inbound-email`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
    equal(r.status, 401, what);
  }
  equal((await sql(`select count(*)::int n from chat_channel_messages where content = '${TAG}'`))[0].n, 0, "nothing saved");
});

statement("05.6", "Staff of the company read an unknown number's messages; another company's staff and a renter read nothing", async () => {
  const phone = number();
  const [{ id: thread }] = await sql(`insert into sms_unknown_threads (tenant_id, phone_number) values ('${NW}', '${phone}') returning id`);
  cleanup(async () => { await sql(`delete from sms_unknown_messages where thread_id = '${thread}'`); await sql(`delete from sms_unknown_threads where id = '${thread}'`); });
  await sql(`insert into sms_unknown_messages (thread_id, direction, channel, content) values ('${thread}', 'inbound', 'sms', '${TAG} hello')`);
  const read = async (as) => (await rest(`sms_unknown_messages?thread_id=eq.${thread}&select=content`, { as })).data ?? [];
  for (const role of ["viewer", "ops", "admin", "head_admin"]) equal((await read((await staff(role)).token)).length, 1, `${role} of the company`);
  equal((await read((await staff("head_admin", { tenant: OTHER })).token)).length, 0, "another company's head admin");
  equal((await read(await renter(await customer(number())))).length, 0, "a renter");
  equal((await read("anon")).length, 0, "no login");
});

statement("05.9", "Reply suggestions are refused to someone who may not send", async () => {
  const c = await customer(number());
  const r = await fn("trax-reply-suggest", { channelId: c.chat, mode: "in_app" }, { as: (await staff("viewer")).token });
  equal(r.status, 403, "viewer");
  equal(r.data?.error, "Your role can read messages but not send them", "reason");
  const m = await fn("trax-reply-suggest", { channelId: c.chat, mode: "in_app" }, { as: (await staff("manager", { messages: "viewer" })).token });
  equal(m.status, 403, "manager who can only read Messages");
});

statement("05.10", "Next-action suggestions need a staff login of the lead's company", async () => {
  const [{ id: lead }] = await sql(`insert into leads (tenant_id, full_name, email, phone, source, stage) values ('${NW}', '${TAG} lead', '${TAG}@drive-247.test', '+15555550199', 'admin_manual', 'new') returning id`);
  cleanup(() => sql(`delete from leads where id = '${lead}'`));
  const anon = await fn("ai-suggest-next-action", { leadId: lead }, { as: "anon" });
  equal(anon.status, 401, "no login");
  const other = await fn("ai-suggest-next-action", { leadId: lead }, { as: (await staff("head_admin", { tenant: OTHER })).token });
  equal(other.status, 404, "another company's head admin");
  ok(!JSON.stringify(other.data ?? {}).includes(TAG), "the lead's name is not given out");
});

await run(import.meta.url);
