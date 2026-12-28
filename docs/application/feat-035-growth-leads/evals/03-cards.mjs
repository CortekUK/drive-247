// Spec 03 · Cards, moving them, arriving live.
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
    p_name: "Pat Card", p_phone: null, p_email: `pat+${Math.random().toString(36).slice(2)}@example.com`,
    p_source: "meta", ...over,
  });
  ok(typeof res.data === "string", `lead created (status ${res.status})`);
  return res.data;
}

statement("03.1", "Each lead is a card in exactly one stage (stage_id, not null); a new lead lands in New", async () => {
  await wipeLeads();
  const id = await makeLead();
  const [row] = await sql(`select stage_id from public.growth_leads where id = '${id}'`);
  ok(row.stage_id, "stage_id is set");
  equal(row.stage_id, await stageId("new"), "a new lead is in New");
});

statement("03.2", "A card's name falls back name → phone → email (the one place leadDisplayName lives)", async () => {
  const src = read("apps/portal/src/components/growth/use-growth-board.ts");
  const fn = src.slice(src.indexOf("function leadDisplayName"), src.indexOf("function leadDisplayName") + 320);
  ok(/name/.test(fn) && /phone/.test(fn) && /email/.test(fn), "all three fields considered");
  ok(fn.indexOf("name") < fn.indexOf("phone") && fn.indexOf("phone") < fn.indexOf("email"), "order is name, then phone, then email");
});

statement("03.3", "A card shows one source mark: Meta, Google or By hand", async () => {
  const marks = read("apps/portal/src/components/growth/brand-marks.tsx");
  ok(/meta/.test(marks) && /google/.test(marks) && /by_hand/.test(marks), "three sources in SourceMark");
});

statement("03.6", "Within a column cards order by most-recent activity; there is no manual order column", async () => {
  const cols = await sql(`select column_name from information_schema.columns where table_name = 'growth_leads' and table_schema = 'public'`);
  const names = cols.map((c) => c.column_name);
  ok(!names.includes("position") && !names.includes("sort_order") && !names.includes("card_order"), "no hand-order column on growth_leads");
  const src = read("apps/portal/src/components/growth/use-growth-board.ts");
  ok(/order\(\s*["']last_activity_at["']\s*,\s*\{\s*ascending:\s*false/.test(src.replace(/\s+/g, " ")) || /last_activity_at.*ascending: false/.test(src), "the query orders by last_activity_at desc");
});

statement("03.10", "A successful move writes a 'moved' event: from stage, to stage, and who moved it", async () => {
  await wipeLeads();
  const id = await makeLead();
  const to = await stageId("booked");
  const mv = await rpc("growth_move_lead", { p_lead: id, p_to_stage: to });
  ok(mv.status < 300, `move ok (status ${mv.status})`);
  const [row] = await sql(`select stage_id from public.growth_leads where id = '${id}'`);
  equal(row.stage_id, to, "the card is now in Booked");
  const [ev] = await sql(`select kind, detail, actor_app_user_id from public.growth_lead_events where lead_id = '${id}' and kind = 'moved' order by created_at desc limit 1`);
  ok(ev, "a 'moved' event was written");
  ok(ev.detail.from_stage_id && ev.detail.to_stage_id === to, "the event records from and to");
  ok(ev.actor_app_user_id, "the event records who moved it");
});

statement("03.16", "A look-only user (a visitor stands in) cannot move a card", async () => {
  await wipeLeads();
  const id = await makeLead();
  const from = (await sql(`select stage_id from public.growth_leads where id = '${id}'`))[0].stage_id;
  const res = await rpc("growth_move_lead", { p_lead: id, p_to_stage: await stageId("lost") }, "anon");
  ok(refused(res), `visitor's move refused (status ${res.status})`);
  const [row] = await sql(`select stage_id from public.growth_leads where id = '${id}'`);
  equal(row.stage_id, from, "the card did not move");
});

statement("03.18", "Two moves to different stages: the later write wins; both are recorded", async () => {
  await wipeLeads();
  const id = await makeLead();
  await rpc("growth_move_lead", { p_lead: id, p_to_stage: await stageId("booked") });
  await rpc("growth_move_lead", { p_lead: id, p_to_stage: await stageId("lost") });
  const [row] = await sql(`select stage_id from public.growth_leads where id = '${id}'`);
  equal(row.stage_id, await stageId("lost"), "the board holds the last stage written");
  const moves = await sql(`select count(*)::int c from public.growth_lead_events where lead_id = '${id}' and kind = 'moved'`);
  equal(moves[0].c, 2, "both moves are in the activity");
});

await run(import.meta.url);
