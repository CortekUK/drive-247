// Spec 06 · Lost reasons, the quiet mark, the numbers.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { statement, cleanup, run, sql, equal, ok } from "../../eval-kit.mjs";
import { NW, head, rpc, resetBoard, wipeLeads, stageId } from "./_growth.mjs";

const read = (p) => readFileSync(join(process.cwd(), p), "utf8");
const refused = (res) => res.status >= 400;

await resetBoard();
cleanup(() => resetBoard());

// Bulk-insert n leads straight into a stage (server), within the 7-day window.
async function fill(stage, n, { offsetDays = 0, isTest = false } = {}) {
  if (n <= 0) return;
  const ts = offsetDays ? `now() - interval '${offsetDays} days'` : "now()";
  await sql(`insert into public.growth_leads (tenant_id, stage_id, source, is_test, created_at, last_activity_at, last_human_activity_at)
             select '${NW}', '${stage}', 'meta', ${isTest}, ${ts}, ${ts}, ${ts} from generate_series(1, ${n})`);
}
async function counts() {
  const [r] = await sql(`select public.growth_lead_counts('${NW}', now()) as j`);
  return r.j;
}

statement("06.2", "The reasons are a fixed list (Price, No car, No answer, Went elsewhere, Other); a bad reason is refused", async () => {
  await wipeLeads();
  const mk = async () => (await rpc("growth_upsert_lead", { p_name: "R", p_phone: null, p_email: `r${Math.random().toString(36).slice(2)}@e.com`, p_source: "meta" })).data;
  for (const reason of ["price", "no_car", "no_answer", "went_elsewhere", "other"]) {
    const id = await mk();
    const res = await rpc("growth_mark_lost", { p_lead: id, p_reason: reason, p_note: reason === "other" ? "a note" : null });
    ok(res.status < 300, `${reason} accepted (status ${res.status})`);
  }
  const bad = await rpc("growth_mark_lost", { p_lead: await mk(), p_reason: "changed_mind" });
  ok(refused(bad), `an unknown reason is refused (status ${bad.status})`);
});

statement("06.4", "Confirming sets the reason, moves to Lost, writes a 'lost' event; Other stores the note", async () => {
  await wipeLeads();
  const id = (await rpc("growth_upsert_lead", { p_name: "L", p_phone: null, p_email: "l@e.com", p_source: "meta" })).data;
  await rpc("growth_mark_lost", { p_lead: id, p_reason: "other", p_note: "found a cheaper deal" });
  const [row] = await sql(`select stage_id, lost_reason, lost_note from public.growth_leads where id = '${id}'`);
  equal(row.stage_id, await stageId("lost"), "moved to Lost");
  equal(row.lost_reason, "other", "reason stored");
  equal(row.lost_note, "found a cheaper deal", "Other's note stored");
  const [ev] = await sql(`select detail from public.growth_lead_events where lead_id = '${id}' and kind = 'lost'`);
  equal(ev.detail.reason, "other", "the 'lost' event carries the reason");
});

statement("06.5", "The reason feeds the Lost split in the numbers", async () => {
  await wipeLeads();
  const id = (await rpc("growth_upsert_lead", { p_name: "P", p_phone: null, p_email: "p@e.com", p_source: "meta" })).data;
  await rpc("growth_mark_lost", { p_lead: id, p_reason: "price" });
  const c = await counts();
  equal(c.lost, 1, "one lost");
  equal(c.lost_by_reason.price, 1, "the Lost split counts it under 'price'");
});

statement("06.6", "Only an editor can mark a lead lost; a look-only user (a visitor stands in) is refused", async () => {
  await wipeLeads();
  const id = (await rpc("growth_upsert_lead", { p_name: "V", p_phone: null, p_email: "v@e.com", p_source: "meta" })).data;
  const res = await rpc("growth_mark_lost", { p_lead: id, p_reason: "price" }, "anon");
  ok(refused(res), `visitor's mark-lost refused (status ${res.status})`);
  equal((await sql(`select stage_id from public.growth_leads where id = '${id}'`))[0].stage_id, await stageId("new"), "the card stayed in New");
});

statement("06.8", "Move, edit and note each set last_human_activity_at to now (a person did something)", async () => {
  await wipeLeads();
  for (const act of ["move", "edit", "note"]) {
    const id = (await rpc("growth_upsert_lead", { p_name: "H", p_phone: null, p_email: `h${act}@e.com`, p_source: "meta" })).data;
    const [b] = await sql(`select last_human_activity_at from public.growth_leads where id = '${id}'`);
    await new Promise((r) => setTimeout(r, 1100));
    if (act === "move") await rpc("growth_move_lead", { p_lead: id, p_to_stage: await stageId("booked") });
    if (act === "edit") await rpc("growth_edit_lead", { p_lead: id, p_name: "H2", p_phone: null, p_email: `h${act}@e.com` });
    if (act === "note") await rpc("growth_add_note", { p_lead: id, p_body: "did a thing" });
    const [a] = await sql(`select last_human_activity_at from public.growth_leads where id = '${id}'`);
    ok(new Date(a.last_human_activity_at) > new Date(b.last_human_activity_at), `${act} counts as human activity`);
  }
});

statement("06.9", "A card tracks human activity apart from any activity, so an automated touch can leave it quiet", async () => {
  const cols = (await sql(`select column_name from information_schema.columns where table_name='growth_leads' and table_schema='public'`)).map((c) => c.column_name);
  ok(cols.includes("last_activity_at") && cols.includes("last_human_activity_at"), "activity and human-activity are separate columns");
  const hook = read("apps/portal/src/components/growth/use-growth-board.ts");
  ok(/lastHumanActivityAt\s*\?\?\s*.*createdAt/.test(hook.replace(/\s+/g, " ")), "isQuiet uses last_human_activity_at");
});

statement("06.11", "The quiet clock is a rolling 48 hours (a duration, so the same in the company's time zone)", async () => {
  const src = read("apps/portal/src/components/growth/quiet-rule.ts");
  ok(/2 \* 24 \* 60 \* 60 \* 1000/.test(src), "the rule is a rolling 2 x 24h duration");
});

statement("06.13", "Booked rate = round(Booked ÷ New leads × 100), half up; '–' when New leads is 0 (every worked row)", async () => {
  const rows = [
    [20, 5, 3, 25],
    [3, 1, 0, 33],
    [7, 0, 2, 0],
    [0, 0, 0, null],
    [8, 1, 0, 13],
    [6, 5, 0, 83],
  ];
  const New = await stageId("new"), Booked = await stageId("booked"), Lost = await stageId("lost");
  for (const [total, booked, lost, rate] of rows) {
    await wipeLeads();
    await fill(New, total - booked - lost);
    await fill(Booked, booked);
    await fill(Lost, lost);
    const c = await counts();
    equal(c.new_leads, total, `row ${total}/${booked}/${lost}: New leads`);
    equal(c.booked, booked, `row ${total}/${booked}/${lost}: Booked`);
    equal(c.lost, lost, `row ${total}/${booked}/${lost}: Lost`);
    equal(c.booked_rate, rate, `row ${total}/${booked}/${lost}: booked rate (– shows as null)`);
  }
});

statement("06.14", "Hover splits: New/Booked by source; Lost by reason", async () => {
  await wipeLeads();
  const New = await stageId("new"), Booked = await stageId("booked");
  await fill(New, 2); // meta
  await sql(`insert into public.growth_leads (tenant_id, stage_id, source, created_at, last_activity_at, last_human_activity_at) values ('${NW}','${Booked}','google', now(), now(), now())`);
  const lid = (await rpc("growth_upsert_lead", { p_name: "By hand lost", p_phone: null, p_email: "bhl@e.com", p_source: "by_hand" })).data;
  await rpc("growth_mark_lost", { p_lead: lid, p_reason: "no_car" });
  const c = await counts();
  equal(c.new_by_source.meta, 2, "New split counts 2 from Meta");
  equal(c.booked_by_source.google, 1, "Booked split counts 1 from Google");
  equal(c.lost_by_reason.no_car, 1, "Lost split counts 1 under 'no_car'");
});

statement("06.15", "Test leads are never counted in any of the numbers", async () => {
  await wipeLeads();
  const New = await stageId("new"), Booked = await stageId("booked");
  await fill(New, 2, { isTest: false });
  await fill(Booked, 1, { isTest: false });
  await fill(New, 5, { isTest: true });
  await fill(Booked, 9, { isTest: true });
  const c = await counts();
  equal(c.new_leads, 3, "only the 3 real leads count");
  equal(c.booked, 1, "only the 1 real booked counts");
});

statement("06.16", "'The last 7 days' window: a lead that arrived 8 days ago is out; 6 days ago is in", async () => {
  await wipeLeads();
  const New = await stageId("new");
  await fill(New, 1, { offsetDays: 6 });
  await fill(New, 1, { offsetDays: 8 });
  const c = await counts();
  equal(c.new_leads, 1, "only the lead from inside the 7-day window counts");
});

await run(import.meta.url);
