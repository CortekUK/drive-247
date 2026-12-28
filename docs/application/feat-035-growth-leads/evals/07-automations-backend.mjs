// feat-035 Growth > Leads — Parts 2-4 backend (intake, the follow-up engine, the
// booking link). Proven with sql() because the save path, the trigger, the
// scheduler claim and the booking link are SECURITY DEFINER / service-side. The
// editor RPCs (growth_save_steps / growth_set_automation) and all live sending
// are gated on a logged-in admin or a third party, so they go to the QA report.
import { statement, cleanup, run, sql } from "../../eval-kit.mjs";
import { NW, resetBoard, stageId } from "./_growth.mjs";

const q = (s) => sql(s);
const one = async (s) => (await sql(s))[0];

await resetBoard();
cleanup(async () => {
  await q(`delete from public.growth_report_back where tenant_id = '${NW}'`);
  await q(`delete from public.growth_messages where tenant_id = '${NW}'`);
  await q(`delete from public.growth_stage_steps where tenant_id = '${NW}'`);
  await q(`update public.growth_leads set rental_id = null where tenant_id = '${NW}'`);
  await q(`delete from public.growth_lead_events where tenant_id = '${NW}'`);
  await q(`delete from public.growth_leads where tenant_id = '${NW}'`);
});

const newStage = await stageId("new");
const lostStage = await stageId("lost");
const bookedStage = await stageId("booked");

// ── Part 2 · intake (growth_intake_lead) ─────────────────────────────────
statement("07.1", "The same ad delivery twice is one card (external id)", async () => {
  await q(`delete from public.growth_leads where tenant_id='${NW}'`);
  const a = await one(`select (public.growth_intake_lead('${NW}','meta','Dup','+12145550111',null,'[]'::jsonb,'EXT-1')->>'outcome') o`);
  const b = await one(`select (public.growth_intake_lead('${NW}','meta','Dup','+12145550111',null,'[]'::jsonb,'EXT-1')->>'outcome') o`);
  const n = await one(`select count(*)::int c from public.growth_leads where tenant_id='${NW}'`);
  if (a.o !== "created") throw new Error(`first should be created, got ${a.o}`);
  if (b.o !== "duplicate_ignored") throw new Error(`second should be duplicate_ignored, got ${b.o}`);
  if (n.c !== 1) throw new Error(`expected 1 card, got ${n.c}`);
});

statement("07.2", "Two deliveries with the same phone are one card, marked asked again", async () => {
  await q(`delete from public.growth_leads where tenant_id='${NW}'`);
  await one(`select public.growth_intake_lead('${NW}','meta','Sam','+12145550222','sam@example.com')`);
  const b = await one(`select (public.growth_intake_lead('${NW}','google','Sam','2145550222',null)->>'outcome') o`);
  const row = await one(`select count(*)::int c, max(asked_again_count) aa from public.growth_leads where tenant_id='${NW}'`);
  if (b.o !== "asked_again") throw new Error(`expected asked_again, got ${b.o}`);
  if (row.c !== 1 || Number(row.aa) !== 1) throw new Error(`expected one card, asked_again_count 1; got c=${row.c} aa=${row.aa}`);
});

statement("07.3", "A lead that enquires again from Lost comes back to New", async () => {
  await q(`delete from public.growth_leads where tenant_id='${NW}'`);
  const id = (await one(`select (public.growth_intake_lead('${NW}','meta','Back','+12145550333',null)->>'id') id`)).id;
  await q(`update public.growth_leads set stage_id='${lostStage}' where id='${id}'`);
  await one(`select public.growth_intake_lead('${NW}','meta','Back','+12145550333',null)`);
  const s = await one(`select stage_id from public.growth_leads where id='${id}'`);
  if (s.stage_id !== newStage) throw new Error(`expected back in New, got ${s.stage_id}`);
});

statement("07.4", "A brand-new lead records an 'arrived' event", async () => {
  await q(`delete from public.growth_leads where tenant_id='${NW}'`);
  const id = (await one(`select (public.growth_intake_lead('${NW}','meta','Eve','+12145550444',null)->>'id') id`)).id;
  const e = await one(`select count(*)::int c from public.growth_lead_events where lead_id='${id}' and kind='arrived'`);
  if (e.c !== 1) throw new Error(`expected one arrived event, got ${e.c}`);
});

statement("07.5", "A lead with neither phone nor email is refused", async () => {
  let threw = false;
  try { await one(`select public.growth_intake_lead('${NW}','meta','NoContact',null,null)`); }
  catch { threw = true; }
  if (!threw) throw new Error("expected a refusal");
});

// ── Part 3 · the follow-up engine (trigger + enqueue + claim + reply/opt-out) ─
async function seedStep({ stage = newStage, pos = 0, wait = 0, channel = "email", body = "Hi {{first_name}}" } = {}) {
  await q(`insert into public.growth_stage_steps (tenant_id, stage_id, position, wait_minutes, channel, body, enabled)
           values ('${NW}','${stage}',${pos},${wait},'${channel}','${body}',true)`);
  await q(`update public.growth_lead_stages set automations_on=true where id='${stage}'`);
}
async function freshLead({ consent = true } = {}) {
  await q(`delete from public.growth_leads where tenant_id='${NW}'`);
  await q(`delete from public.growth_messages where tenant_id='${NW}'`);
  const id = (await one(`select (public.growth_intake_lead('${NW}','meta','Lee','+1214555${Math.floor(Math.random()*9000+1000)}','lee${Date.now()}@example.com','[]'::jsonb,null,null,${consent})->>'id') id`)).id;
  return id;
}

statement("10.1", "Entering a column with automations on queues its steps", async () => {
  await q(`delete from public.growth_stage_steps where tenant_id='${NW}'`);
  await seedStep({ wait: 0 });
  const id = await freshLead();
  const m = await one(`select count(*)::int c, min(status) s from public.growth_messages where lead_id='${id}'`);
  if (m.c !== 1 || m.s !== "queued") throw new Error(`expected 1 queued, got c=${m.c} s=${m.s}`);
});

statement("10.2", "Steps are scheduled shortest wait first, from when the card entered", async () => {
  await q(`delete from public.growth_stage_steps where tenant_id='${NW}'`);
  await seedStep({ pos: 0, wait: 1440 });
  await seedStep({ pos: 1, wait: 0 });
  const id = await freshLead();
  const rows = await sql(`select scheduled_at from public.growth_messages where lead_id='${id}' order by scheduled_at`);
  if (rows.length !== 2) throw new Error(`expected 2, got ${rows.length}`);
  if (new Date(rows[0].scheduled_at) >= new Date(rows[1].scheduled_at)) throw new Error("not ordered shortest-first");
});

statement("10.3", "Moving a card to another column stops its queued follow-ups", async () => {
  await q(`delete from public.growth_stage_steps where tenant_id='${NW}'`);
  await seedStep({ wait: 60 });
  const id = await freshLead();
  await q(`update public.growth_leads set stage_id='${await stageId("custom")}' where id='${id}'`);
  const m = await one(`select status, reason from public.growth_messages where lead_id='${id}' order by created_at limit 1`);
  if (m.status !== "cancelled" || m.reason !== "moved") throw new Error(`expected cancelled/moved, got ${m.status}/${m.reason}`);
});

statement("10.4", "A text is not queued for someone who did not agree to texts", async () => {
  await q(`delete from public.growth_stage_steps where tenant_id='${NW}'`);
  await seedStep({ channel: "sms", body: "hi" });
  const id = await freshLead({ consent: false });
  const m = await one(`select count(*)::int c from public.growth_messages where lead_id='${id}' and channel='sms'`);
  if (m.c !== 0) throw new Error(`expected no sms queued, got ${m.c}`);
});

statement("10.5", "A reply stops the follow-ups and is recorded", async () => {
  await q(`delete from public.growth_stage_steps where tenant_id='${NW}'`);
  await seedStep({ wait: 120 });
  const id = await freshLead();
  await one(`select public.growth_mark_replied('${id}','email','thanks')`);
  const m = await one(`select status, reason from public.growth_messages where lead_id='${id}' order by created_at limit 1`);
  const ev = await one(`select count(*)::int c from public.growth_lead_events where lead_id='${id}' and kind='replied'`);
  const l = await one(`select last_reply_at from public.growth_leads where id='${id}'`);
  if (m.status !== "cancelled" || m.reason !== "replied") throw new Error(`expected cancelled/replied, got ${m.status}/${m.reason}`);
  if (ev.c !== 1) throw new Error("expected a replied event");
  if (!l.last_reply_at) throw new Error("expected last_reply_at set");
});

statement("10.6", "Opting out of email stops emails; a text would still go", async () => {
  await q(`delete from public.growth_stage_steps where tenant_id='${NW}'`);
  await seedStep({ pos: 0, wait: 30, channel: "email" });
  const id = await freshLead();
  await one(`select public.growth_opt_out('${id}','email')`);
  const l = await one(`select no_emails, no_texts from public.growth_leads where id='${id}'`);
  const m = await one(`select status from public.growth_messages where lead_id='${id}' and channel='email' order by created_at limit 1`);
  if (l.no_emails !== true || l.no_texts === true) throw new Error(`expected no_emails only, got ${JSON.stringify(l)}`);
  if (m.status !== "cancelled") throw new Error(`expected email cancelled, got ${m.status}`);
});

statement("10.7", "The scheduler claims only due messages (sets them 'sending')", async () => {
  await q(`delete from public.growth_stage_steps where tenant_id='${NW}'`);
  await seedStep({ pos: 0, wait: 0 });       // due now
  await seedStep({ pos: 1, wait: 60 });      // due in an hour
  await freshLead();
  const claimed = await sql(`select id, status from public.growth_claim_due_messages(now(), 50)`);
  if (claimed.length !== 1 || claimed[0].status !== "sending") throw new Error(`expected 1 claimed as sending, got ${claimed.length}`);
});

// ── Part 4 · the booking link (growth_link_booking + report-back) ─────────
const aRental = (await sql(`select id from public.rentals where tenant_id='${NW}' limit 1`))[0]?.id ?? null;

statement("13.1", "Linking a booking moves the card to Booked and links the rental", async () => {
  await q(`delete from public.growth_leads where tenant_id='${NW}'`);
  const id = (await one(`select (public.growth_intake_lead('${NW}','meta','Booker','+12145559001',null)->>'id') id`)).id;
  await one(`select public.growth_link_booking('${id}', ${aRental ? `'${aRental}'` : "null"})`);
  const l = await one(`select stage_id, rental_id from public.growth_leads where id='${id}'`);
  const ev = await one(`select count(*)::int c from public.growth_lead_events where lead_id='${id}' and kind='booked'`);
  if (l.stage_id !== bookedStage) throw new Error(`expected Booked, got ${l.stage_id}`);
  if (aRental && l.rental_id !== aRental) throw new Error("rental not linked");
  if (ev.c !== 1) throw new Error("expected a booked event");
});

statement("13.2", "A booked lead is recorded for report-back only when the source's Demo switch is on", async () => {
  if (!aRental) return; // report_back.rental_id FK needs a real rental; skip if northwind has none
  // demo OFF
  await q(`delete from public.growth_report_back where tenant_id='${NW}'`);
  await q(`insert into public.growth_sources (tenant_id, provider, status, demo_report_back) values ('${NW}','meta','connected',false)
           on conflict (tenant_id, provider) do update set demo_report_back=false`);
  await q(`delete from public.growth_leads where tenant_id='${NW}'`);
  const off = (await one(`select (public.growth_intake_lead('${NW}','meta','Off','+12145559002',null)->>'id') id`)).id;
  await one(`select public.growth_link_booking('${off}','${aRental}')`);
  let n = await one(`select count(*)::int c from public.growth_report_back where tenant_id='${NW}'`);
  if (n.c !== 0) throw new Error(`demo off should record nothing, got ${n.c}`);
  // demo ON
  await q(`update public.growth_sources set demo_report_back=true where tenant_id='${NW}' and provider='meta'`);
  await q(`delete from public.growth_leads where tenant_id='${NW}'`);
  const on = (await one(`select (public.growth_intake_lead('${NW}','meta','On','+12145559003',null)->>'id') id`)).id;
  await one(`select public.growth_link_booking('${on}','${aRental}')`);
  n = await one(`select count(*)::int c from public.growth_report_back where tenant_id='${NW}' and provider='meta'`);
  if (n.c !== 1) throw new Error(`demo on should record one, got ${n.c}`);
  await q(`delete from public.growth_sources where tenant_id='${NW}' and provider='meta'`);
});

await run(import.meta.url);
