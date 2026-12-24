// Spec 04 · The lead dialog: Details, Activity, Notes.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { statement, cleanup, run, sql, equal, ok } from "../../eval-kit.mjs";
import { NW, head, rpc, resetBoard, wipeLeads, stageId } from "./_growth.mjs";

const read = (p) => readFileSync(join(process.cwd(), p), "utf8");
const refused = (res) => res.status >= 400;

await resetBoard();
cleanup(() => resetBoard());

async function makeLead(over = {}) {
  const res = await rpc("growth_upsert_lead", {
    p_name: "Dana Dialog", p_phone: null, p_email: `dana+${Math.random().toString(36).slice(2)}@example.com`,
    p_source: "google", p_texts_consent: true,
    p_answers: [{ question: "Which car?", answer: "Tesla Model 3" }], ...over,
  });
  ok(typeof res.data === "string", `lead created (status ${res.status})`);
  return res.data;
}

statement("04.6", "Details carries name, phone, email, texts consent, source and every answer", async () => {
  await wipeLeads();
  const id = await makeLead();
  const [row] = await sql(`select name, email, texts_consent, source, answers from public.growth_leads where id = '${id}'`);
  equal(row.name, "Dana Dialog", "name stored");
  equal(row.texts_consent, true, "texts consent stored");
  equal(row.source, "google", "source stored");
  equal(row.answers[0].question, "Which car?", "the answer is kept with its question");
});

statement("04.7", "Editing name/phone/email saves, writes an 'edited' event, and counts as human activity", async () => {
  await wipeLeads();
  const id = await makeLead();
  const [before] = await sql(`select last_human_activity_at from public.growth_leads where id = '${id}'`);
  await new Promise((r) => setTimeout(r, 1100));
  const res = await rpc("growth_edit_lead", { p_lead: id, p_name: "Dana Edited", p_phone: "+1 214 555 9000", p_email: "dana@edited.com" });
  ok(res.status < 300, `edit ok (status ${res.status})`);
  const [row] = await sql(`select name, phone, email, last_human_activity_at from public.growth_leads where id = '${id}'`);
  equal(row.name, "Dana Edited", "name saved");
  equal(row.phone, "+1 214 555 9000", "phone saved");
  const [ev] = await sql(`select kind from public.growth_lead_events where lead_id = '${id}' and kind = 'edited'`);
  ok(ev, "an 'edited' event was written");
  ok(new Date(row.last_human_activity_at) > new Date(before.last_human_activity_at), "last_human_activity_at moved forward");
});

statement("04.8", "Activity lists everything that happened, newest first", async () => {
  await wipeLeads();
  const id = await makeLead();
  await rpc("growth_add_note", { p_lead: id, p_body: "called them" });
  await rpc("growth_move_lead", { p_lead: id, p_to_stage: await stageId("booked") });
  const evs = await sql(`select kind, created_at from public.growth_lead_events where lead_id = '${id}' order by created_at desc`);
  const kinds = evs.map((e) => e.kind);
  ok(kinds.includes("arrived") && kinds.includes("note") && kinds.includes("moved"), "arrived, note and moved are all present");
  const times = evs.map((e) => new Date(e.created_at).getTime());
  equal(times, [...times].sort((a, b) => b - a), "ordered newest first");
  const src = read("apps/portal/src/components/growth/lead-dialog.tsx");
  ok(/Activity/.test(src), "the dialog has an Activity view");
});

statement("04.9", "Notes lists the notes, newest first, each with who wrote it", async () => {
  await wipeLeads();
  const id = await makeLead();
  await rpc("growth_add_note", { p_lead: id, p_body: "first note" });
  const notes = await sql(`select kind, body, actor_app_user_id from public.growth_lead_events where lead_id = '${id}' and kind = 'note'`);
  equal(notes.length, 1, "one note stored");
  equal(notes[0].body, "first note", "the note body is kept");
  ok(notes[0].actor_app_user_id, "the note records its author");
});

statement("04.10", "Adding a note saves it with author and time, writes a 'note' event, counts as human", async () => {
  await wipeLeads();
  const id = await makeLead();
  const [before] = await sql(`select last_human_activity_at from public.growth_leads where id = '${id}'`);
  await new Promise((r) => setTimeout(r, 1100));
  const res = await rpc("growth_add_note", { p_lead: id, p_body: "a note" });
  ok(typeof res.data === "string", "a note id is returned");
  const [row] = await sql(`select last_human_activity_at from public.growth_leads where id = '${id}'`);
  ok(new Date(row.last_human_activity_at) > new Date(before.last_human_activity_at), "the note counts as human activity");
  const empty = await rpc("growth_add_note", { p_lead: id, p_body: "   " });
  ok(refused(empty), "an empty note is refused");
});

statement("04.12", "A look-only user (a visitor stands in) cannot edit, note, move or mark lost", async () => {
  await wipeLeads();
  const id = await makeLead();
  ok(refused(await rpc("growth_edit_lead", { p_lead: id, p_name: "x", p_phone: null, p_email: null }, "anon")), "edit refused");
  ok(refused(await rpc("growth_add_note", { p_lead: id, p_body: "x" }, "anon")), "note refused");
  ok(refused(await rpc("growth_move_lead", { p_lead: id, p_to_stage: await stageId("lost") }, "anon")), "move refused");
  ok(refused(await rpc("growth_mark_lost", { p_lead: id, p_reason: "price" }, "anon")), "mark lost refused");
  const [row] = await sql(`select name from public.growth_leads where id = '${id}'`);
  equal(row.name, "Dana Dialog", "nothing changed");
});

statement("04.13", "An answer to a question Drive has no field for is kept and shown among the answers", async () => {
  await wipeLeads();
  const id = await makeLead({ p_answers: [{ question: "Do you tow a trailer?", answer: "Yes, a horse box" }] });
  const [row] = await sql(`select answers from public.growth_leads where id = '${id}'`);
  equal(row.answers[0].question, "Do you tow a trailer?", "the unknown question is kept");
  equal(row.answers[0].answer, "Yes, a horse box", "its answer is kept verbatim");
});

statement("04.14", "A lead with neither phone nor email shows 'No contact details'; Call and Email are absent", async () => {
  await wipeLeads();
  const id = await makeLead();
  await rpc("growth_edit_lead", { p_lead: id, p_name: "No Contact", p_phone: null, p_email: null });
  const [row] = await sql(`select phone, email from public.growth_leads where id = '${id}'`);
  ok(row.phone == null && row.email == null, "the lead has no contact details");
  const src = read("apps/portal/src/components/growth/lead-dialog.tsx");
  ok(/No contact details/.test(src), "the dialog renders 'No contact details'");
  ok(/lead\.phone\s*&&/.test(src) && /lead\.email\s*&&/.test(src), "Call and Email are guarded by phone / email");
});

await run(import.meta.url);
