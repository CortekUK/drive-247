// Spec 05 · Add a lead by hand, test leads, one card per person.
import { statement, cleanup, run, sql, equal, ok } from "../../eval-kit.mjs";
import { NW, head, rpc, resetBoard, wipeLeads, stageId } from "./_growth.mjs";

const refused = (res) => res.status >= 400;

await resetBoard();
cleanup(() => resetBoard());

statement("05.2", "At least one of phone or email is required; neither is refused, the name may be empty", async () => {
  await wipeLeads();
  const neither = await rpc("growth_upsert_lead", { p_name: null, p_phone: null, p_email: null, p_source: "by_hand" });
  ok(refused(neither), `a lead with neither phone nor email is refused (status ${neither.status})`);
  const noName = await rpc("growth_upsert_lead", { p_name: null, p_phone: null, p_email: "noname@example.com", p_source: "by_hand" });
  ok(typeof noName.data === "string", "a lead with an email but no name is allowed");
});

statement("05.3", "A by-hand lead lands in New, marked by_hand, with its entry method recorded", async () => {
  await wipeLeads();
  const res = await rpc("growth_upsert_lead", { p_name: "Walk In", p_phone: null, p_email: "walkin@example.com", p_source: "by_hand", p_entry_method: "walk_in" });
  const [row] = await sql(`select stage_id, source, entry_method from public.growth_leads where id = '${res.data}'`);
  equal(row.stage_id, await stageId("new"), "lands in New");
  equal(row.source, "by_hand", "marked by_hand");
  equal(row.entry_method, "walk_in", "entry method recorded");
});

statement("05.4", "The texts tick sets 'agreed to texts'; left off, it is not", async () => {
  await wipeLeads();
  const yes = await rpc("growth_upsert_lead", { p_name: "Yes", p_phone: null, p_email: "yes@example.com", p_source: "by_hand", p_texts_consent: true });
  const no = await rpc("growth_upsert_lead", { p_name: "No", p_phone: null, p_email: "no@example.com", p_source: "by_hand", p_texts_consent: false });
  equal((await sql(`select texts_consent from public.growth_leads where id = '${yes.data}'`))[0].texts_consent, true, "ticked");
  equal((await sql(`select texts_consent from public.growth_leads where id = '${no.data}'`))[0].texts_consent, false, "unticked");
});

statement("05.6", "Only an editor can add a lead; a look-only user (a visitor stands in) is refused", async () => {
  const res = await rpc("growth_upsert_lead", { p_name: "By visitor", p_phone: null, p_email: "visitor@example.com", p_source: "by_hand" }, "anon");
  ok(refused(res), `visitor's add refused (status ${res.status})`);
});

statement("05.9", "A test lead is marked Test and goes through the same save path (New, writes arrived)", async () => {
  await wipeLeads();
  const res = await rpc("growth_upsert_lead", { p_name: "Tester", p_phone: null, p_email: "tester@example.com", p_source: "by_hand", p_is_test: true });
  const [row] = await sql(`select is_test, stage_id from public.growth_leads where id = '${res.data}'`);
  equal(row.is_test, true, "marked Test");
  equal(row.stage_id, await stageId("new"), "still lands in New");
  const [ev] = await sql(`select kind from public.growth_lead_events where lead_id = '${res.data}' and kind = 'arrived'`);
  ok(ev, "an 'arrived' event was written");
});

statement("05.10", "A test lead is left out of the numbers", async () => {
  await wipeLeads();
  await rpc("growth_upsert_lead", { p_name: "Tester", p_phone: null, p_email: "t2@example.com", p_source: "by_hand", p_is_test: true });
  const [c] = await sql(`select public.growth_lead_counts('${NW}', now()) as j`);
  equal(c.j.new_leads, 0, "a test lead adds nothing to New leads");
});

statement("05.12", "Normalisation: phone to digits with country code, email lower-cased and trimmed (every worked row)", async () => {
  const [p] = await sql(`select
    public.growth_normalise_phone('(214) 555-0101') a,
    public.growth_normalise_phone('+1 214-555-0101') b,
    public.growth_normalise_phone('214.555.0101') c,
    public.growth_normalise_phone('+44 20 7946 0958') d,
    public.growth_normalise_phone('') e,
    public.growth_normalise_email('  Jane@Example.com ') f,
    public.growth_normalise_email('JANE@EXAMPLE.COM') g,
    public.growth_normalise_email('') h`);
  equal(p.a, "12145550101", "(214) 555-0101");
  equal(p.b, "12145550101", "+1 214-555-0101");
  equal(p.c, "12145550101", "214.555.0101");
  equal(p.d, "442079460958", "+44 20 7946 0958");
  equal(p.e, null, "empty phone → null");
  equal(p.f, "jane@example.com", "trim + lower-case");
  equal(p.g, "jane@example.com", "upper-case → lower");
  equal(p.h, null, "empty email → null");
});

statement("05.13", "The same person coming in again makes no second card: one card, asked_again marked and evented", async () => {
  await wipeLeads();
  const first = await rpc("growth_upsert_lead", { p_name: "Repeat", p_phone: "(214) 555-7777", p_email: null, p_source: "meta" });
  const again = await rpc("growth_upsert_lead", { p_name: "Repeat", p_phone: "+1 214-555-7777", p_email: null, p_source: "meta" });
  equal(again.data, first.data, "the same card id comes back");
  const cnt = await sql(`select count(*)::int c from public.growth_leads where tenant_id = '${NW}'`);
  equal(cnt[0].c, 1, "still one card");
  const [row] = await sql(`select asked_again_count from public.growth_leads where id = '${first.data}'`);
  equal(row.asked_again_count, 1, "asked_again_count rose to 1");
  const [ev] = await sql(`select kind from public.growth_lead_events where lead_id = '${first.data}' and kind = 'asked_again'`);
  ok(ev, "an 'asked_again' event was written");
});

statement("05.14", "A matched card in Lost moves back to New; in any other stage it stays", async () => {
  await wipeLeads();
  const lost = await rpc("growth_upsert_lead", { p_name: "Lost then back", p_phone: null, p_email: "back@example.com", p_source: "meta" });
  await rpc("growth_mark_lost", { p_lead: lost.data, p_reason: "no_answer" });
  await rpc("growth_upsert_lead", { p_name: "Lost then back", p_phone: null, p_email: "back@example.com", p_source: "meta" });
  equal((await sql(`select stage_id from public.growth_leads where id = '${lost.data}'`))[0].stage_id, await stageId("new"), "a lost card returns to New");

  const booked = await rpc("growth_upsert_lead", { p_name: "Stays", p_phone: null, p_email: "stays@example.com", p_source: "meta" });
  await rpc("growth_move_lead", { p_lead: booked.data, p_to_stage: await stageId("booked") });
  await rpc("growth_upsert_lead", { p_name: "Stays", p_phone: null, p_email: "stays@example.com", p_source: "meta" });
  equal((await sql(`select stage_id from public.growth_leads where id = '${booked.data}'`))[0].stage_id, await stageId("booked"), "a booked card stays put");
});

statement("05.17", "Dedup is per tenant: a match is only ever found within the same tenant", async () => {
  await wipeLeads();
  const mine = await rpc("growth_upsert_lead", { p_name: "Shared", p_phone: null, p_email: "shared@example.com", p_source: "meta" });
  const [k] = await sql(`select public.growth_normalise_email('shared@example.com') as key`);
  const inNw = await sql(`select public.growth_find_duplicate('${NW}', null, '${k.key}') as dup`);
  equal(inNw[0].dup, mine.data, "within northwind the duplicate is found");
  const other = "22222222-2222-2222-2222-222222222222";
  const inOther = await sql(`select public.growth_find_duplicate('${other}', null, '${k.key}') as dup`);
  equal(inOther[0].dup, null, "another tenant finds no duplicate for the same email");
});

await run(import.meta.url);
