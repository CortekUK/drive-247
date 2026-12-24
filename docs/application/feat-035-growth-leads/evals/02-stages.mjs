// Spec 02 · Stages: the three job stages, add / rename / reorder / remove, limits.
import { statement, cleanup, run, sql, equal, ok } from "../../eval-kit.mjs";
import { NW, head, rpc, resetBoard, stages, stageId, insertLead } from "./_growth.mjs";

const refused = (res) => res.status >= 400;
const ok2xx = (res) => res.status >= 200 && res.status < 300;

await resetBoard();
cleanup(() => resetBoard());

statement("02.1", "A board, on first open, is seeded with five stages: New, Contacted, Interested, Booked, Lost", async () => {
  await sql(`delete from public.growth_lead_stages where tenant_id = '${NW}'`);
  const seed = await rpc("growth_seed_stages", { p_tenant: NW });
  ok(ok2xx(seed), `seed ran (status ${seed.status})`);
  const s = await stages();
  equal(s.map((x) => x.name), ["New", "Contacted", "Interested", "Booked", "Lost"], "the five names in order");
});

statement("02.2", "New is first (role new), Booked second-from-last (booked), Lost last (lost); the rest custom", async () => {
  const s = await stages();
  equal(s[0].role, "new", "first is new");
  equal(s[s.length - 2].role, "booked", "second-from-last is booked");
  equal(s[s.length - 1].role, "lost", "last is lost");
  equal([s[1].role, s[2].role], ["custom", "custom"], "Contacted and Interested are custom");
});

statement("02.3", "The three job stages cannot be removed", async () => {
  for (const role of ["new", "booked", "lost"]) {
    const id = await stageId(role);
    const res = await rpc("growth_remove_stage", { p_id: id });
    ok(refused(res), `removing the ${role} stage is refused (status ${res.status})`);
  }
  equal((await stages()).length, 5, "all five stages remain");
});

statement("02.4", "The three job stages cannot be moved (an order that displaces one is refused)", async () => {
  const s = await stages();
  const ids = s.map((x) => x.id);
  const bad = [ids[1], ids[0], ids[2], ids[3], ids[4]]; // New no longer first
  const res = await rpc("growth_set_stage_order", { p_ids: bad });
  ok(refused(res), `an order with New not first is refused (status ${res.status})`);
});

statement("02.5", "Any stage, job stages included, can be renamed; a renamed job stage keeps its job", async () => {
  const lost = await stageId("lost");
  const res = await rpc("growth_rename_stage", { p_id: lost, p_name: "Dead" });
  ok(ok2xx(res), `renamed Lost (status ${res.status})`);
  const [row] = await sql(`select name, role from public.growth_lead_stages where id = '${lost}'`);
  equal(row.name, "Dead", "name changed");
  equal(row.role, "lost", "role kept");
  await rpc("growth_rename_stage", { p_id: lost, p_name: "Lost" });
});

statement("02.6", "A new custom stage is added between New and Booked", async () => {
  const add = await rpc("growth_add_stage", { p_name: "Quoted" });
  ok(ok2xx(add), `added (status ${add.status})`);
  const s = await stages();
  const newPos = s.find((x) => x.role === "new").position;
  const bookedPos = s.find((x) => x.role === "booked").position;
  const quoted = s.find((x) => x.name === "Quoted");
  ok(quoted && quoted.role === "custom", "added stage is custom");
  ok(quoted.position > newPos && quoted.position < bookedPos, "sits strictly between New and Booked");
});

statement("02.7", "A custom stage can be renamed, reordered between New and Booked, and removed (data parts)", async () => {
  // rename a custom: it persists and keeps role 'custom'
  const s0 = await stages();
  const c = s0.find((x) => x.role === "custom");
  await rpc("growth_rename_stage", { p_id: c.id, p_name: "Reached out" });
  const [renamed] = await sql(`select name, role from public.growth_lead_stages where id = '${c.id}'`);
  equal([renamed.name, renamed.role], ["Reached out", "custom"], "renamed custom keeps its role");

  // reorder: swap the last two custom stages; the order persists and job stages stay bracketed
  const before = await stages();
  const ids = before.map((x) => x.id);
  const bookedIdx = before.findIndex((x) => x.role === "booked"); // customs sit at 1..bookedIdx-1
  const swapped = [...ids];
  [swapped[bookedIdx - 2], swapped[bookedIdx - 1]] = [swapped[bookedIdx - 1], swapped[bookedIdx - 2]];
  const res = await rpc("growth_set_stage_order", { p_ids: swapped });
  ok(ok2xx(res), `reorder accepted (status ${res.status})`);
  const after = await stages();
  equal(after.map((x) => x.id), swapped, "the new order persisted");
  equal([after[0].role, after[after.length - 2].role, after[after.length - 1].role], ["new", "booked", "lost"], "job stages stayed bracketed");

  // remove a custom
  const add = await rpc("growth_add_stage", { p_name: "To remove" });
  const rm = await rpc("growth_remove_stage", { p_id: add.data });
  ok(ok2xx(rm), "a custom stage can be removed");
  ok(!(await stages()).some((x) => x.name === "To remove"), "it is gone");
});

statement("02.14", "position is contiguous per tenant (0..n-1), display order follows it", async () => {
  const s = await stages();
  equal(s.map((x) => x.position), s.map((_, i) => i), "positions are 0..n-1 with no gaps");
});

statement("02.9", "A stage name is 1–30 chars after trimming; empty, whitespace, or over 30 is refused", async () => {
  equal(refused(await rpc("growth_add_stage", { p_name: "   " })), true, "whitespace refused");
  equal(refused(await rpc("growth_add_stage", { p_name: "x".repeat(31) })), true, "31 chars refused");
  const okAdd = await rpc("growth_add_stage", { p_name: "x".repeat(30) });
  ok(ok2xx(okAdd), "exactly 30 chars allowed");
  await rpc("growth_remove_stage", { p_id: okAdd.data });
});

statement("02.10", "Two stages in one tenant cannot share a name (trimmed, case-insensitive)", async () => {
  const base = await rpc("growth_add_stage", { p_name: "Follow up" });
  ok(ok2xx(base), "a base stage was added");
  const dup = await rpc("growth_add_stage", { p_name: "  FOLLOW UP " });
  ok(refused(dup), `a case/space variant of an existing name is refused (status ${dup.status})`);
  await rpc("growth_remove_stage", { p_id: base.data });
});

statement("02.11", "Removing a stage that holds no cards removes it", async () => {
  const add = await rpc("growth_add_stage", { p_name: "Temp empty" });
  const res = await rpc("growth_remove_stage", { p_id: add.data });
  ok(ok2xx(res), `removed (status ${res.status})`);
  ok(!(await stages()).some((s) => s.name === "Temp empty"), "the stage is gone");
});

statement("02.12", "Removing a stage with cards needs a destination; the cards move there, the stage goes", async () => {
  const add = await rpc("growth_add_stage", { p_name: "Holds cards" });
  const holds = add.data;
  const lead = await insertLead({ stage: holds, name: "Carded" });
  const noDest = await rpc("growth_remove_stage", { p_id: holds });
  ok(refused(noDest), `refused with no destination (status ${noDest.status})`);
  const newStage = await stageId("new");
  const ok2 = await rpc("growth_remove_stage", { p_id: holds, p_move_to: newStage });
  ok(ok2xx(ok2), `removed with a destination (status ${ok2.status})`);
  const [moved] = await sql(`select stage_id from public.growth_leads where id = '${lead}'`);
  equal(moved.stage_id, newStage, "the card moved to the chosen stage");
  ok(!(await stages()).some((s) => s.name === "Holds cards"), "the stage is gone");
});

statement("02.13", "Cards moved by a stage removal do not get a 'moved' event (no message trigger)", async () => {
  const add = await rpc("growth_add_stage", { p_name: "Transient" });
  const lead = await insertLead({ stage: add.data, name: "Mover" });
  await rpc("growth_remove_stage", { p_id: add.data, p_move_to: await stageId("new") });
  const evs = await sql(`select kind from public.growth_lead_events where lead_id = '${lead}'`);
  ok(!evs.some((e) => e.kind === "moved"), "the removal wrote no 'moved' event");
  await sql(`delete from public.growth_lead_events where lead_id = '${lead}'`);
  await sql(`delete from public.growth_leads where id = '${lead}'`);
});

statement("02.8", "A board has at most ten stages; the eleventh add is refused", async () => {
  // Board currently has 5. Add up to 10, then one more must fail.
  let n = (await stages()).length;
  const made = [];
  while (n < 10) {
    const r = await rpc("growth_add_stage", { p_name: `Cap ${n}` });
    ok(ok2xx(r), `add #${n} ok`);
    made.push(r.data);
    n++;
  }
  equal((await stages()).length, 10, "ten stages");
  const over = await rpc("growth_add_stage", { p_name: "Eleventh" });
  ok(refused(over), `the eleventh is refused (status ${over.status})`);
  for (const id of made) await rpc("growth_remove_stage", { p_id: id });
});

statement("02.16", "A look-only user (a visitor stands in) cannot add, rename or remove a stage", async () => {
  // The security property is the effect, not the status: a write policy of
  // `... AND growth_can_edit()` lets a visitor's UPDATE run but touch no row,
  // so the proof is that the board is unchanged after every attempt.
  const before = await stages();
  const lost = before.find((s) => s.role === "lost").id;
  const aCustom = before.find((s) => s.role === "custom").id;
  await rpc("growth_add_stage", { p_name: "By visitor" }, "anon");
  await rpc("growth_rename_stage", { p_id: lost, p_name: "Hacked" }, "anon");
  await rpc("growth_remove_stage", { p_id: aCustom }, "anon");
  const after = await stages();
  equal(after.map((s) => s.name), before.map((s) => s.name), "a visitor changed no name and added or removed nothing");
});

statement("02.17", "Seeding is idempotent: re-opening the board never creates a second set", async () => {
  const before = (await stages()).length;
  await rpc("growth_seed_stages", { p_tenant: NW });
  await rpc("growth_seed_stages", { p_tenant: NW });
  equal((await stages()).length, before, "no extra stages were seeded");
});

statement("02.18", "Seeding is gated to the caller's own tenant; another tenant's board is never seeded", async () => {
  const other = "11111111-1111-1111-1111-111111111111";
  await rpc("growth_seed_stages", { p_tenant: other });
  const cnt = await sql(`select count(*)::int c from public.growth_lead_stages where tenant_id = '${other}'`);
  equal(cnt[0].c, 0, "no stages were created for a tenant the caller does not own");
});

await run(import.meta.url);
