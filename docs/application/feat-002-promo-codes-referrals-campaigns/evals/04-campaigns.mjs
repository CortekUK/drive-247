/**
 * feat-002 · spec 04 · Campaigns. Runs on STAGING.
 * Needs the migration, admin-promo-codes and promo-code-lookup with feat-002.
 * Uses windows far in the future so it never meets a real campaign.
 */
import { existsSync } from "node:fs";
import { statement, cleanup, run, sql, fn, rest, signIn, LOGINS, equal, ok } from "../../eval-kit.mjs";

const TAG = `EVC${Date.now().toString(36).toUpperCase()}`;
const YEAR = 2091 + Math.floor(Math.random() * 5);
const at = (m, d, h = 0) => new Date(Date.UTC(YEAR, m - 1, d, h)).toISOString();
let admin;
const api = async (action, body = {}) => fn("admin-promo-codes", { action, ...body }, { as: admin ??= await signIn(LOGINS.admin) });

async function code(word) {
  const [row] = await sql(`insert into platform_promo_codes (code, kind, discount_type, discount_value, duration, duration_months, note, status)
    values ('${word}', 'campaign', 'percent', 30, 'repeating', 3, 'feat-002 eval', 'active') returning id`);
  cleanup(() => sql(`delete from platform_promo_codes where id = '${row.id}'`));
  return row.id;
}
const offer = (o) => ({
  name: `Eval ${TAG}`, promoCode: `${TAG}-A`, startsAt: at(3, 1), endsAt: at(3, 5),
  bannerText: "Eval banner", headline: "Eval headline", finePrint: "Eval small print", status: "scheduled", ...o,
});
async function save(o) {
  const r = await api("save_site_offer", { offer: offer(o) });
  if (r.data?.offer?.id) cleanup(() => sql(`delete from platform_site_offers where id = '${r.data.offer.id}'`));
  return r;
}

let first;
statement("04.2", "Saving refuses missing fields, end before start, and a code that is not a campaign code", async () => {
  await code(`${TAG}-A`);
  equal((await save({ name: "" })).data?.error, "Give the campaign a name.", "name");
  equal((await save({ endsAt: at(2, 1) })).data?.error, "The end must be after the start.", "window");
  equal((await save({ headline: "" })).data?.error, "Write the banner line, the headline and the small print.", "words");
  ok(/is not an active promo code/.test((await save({ promoCode: `${TAG}-NONE` })).data?.error ?? ""), "unknown code");
});

statement("04.3", "Overlaps are refused by name; touching windows and drafts are not", async () => {
  // Each campaign its own code: a code's end follows ITS campaign (04.5).
  await code(`${TAG}-B`); await code(`${TAG}-C`); await code(`${TAG}-D`);
  first = (await save({})).data?.offer;
  ok(first?.id, "first saved");
  ok(/overlaps "Eval /.test((await save({ name: `Eval ${TAG} 2`, promoCode: `${TAG}-B`, startsAt: at(3, 4), endsAt: at(3, 8) })).data?.error ?? ""), "overlap refused");
  ok((await save({ name: `Eval ${TAG} 3`, promoCode: `${TAG}-C`, startsAt: at(3, 5), endsAt: at(3, 8) })).data?.offer?.id, "touching allowed");
  ok((await save({ name: `Eval ${TAG} 4`, promoCode: `${TAG}-D`, startsAt: at(3, 2), endsAt: at(3, 3), status: "draft" })).data?.offer?.id, "draft allowed");
});

statement("04.4", "It runs from start (inclusive) to end (exclusive), only while scheduled", async () => {
  const cur = (now) => fn("promo-code-lookup", { action: "current_offer", now });
  equal((await cur(at(3, 1))).data?.campaign?.code, `${TAG}-A`, "at the start");
  equal((await cur(new Date(Date.parse(at(3, 1)) - 60_000).toISOString())).data?.campaign?.code ?? null, null, "a minute before");
  equal((await cur(at(3, 5))).data?.campaign?.code === `${TAG}-A`, false, "at the end");
});

statement("04.5", "Saving a scheduled campaign sets the code's expiry to its end", async () => {
  const [c] = await sql(`select expires_at from platform_promo_codes where code = '${TAG}-A' and status = 'active'`);
  equal(new Date(c.expires_at).toISOString(), at(3, 5), "expires_at");
});

statement("04.9", "current_offer honours a test clock on staging", async () => {
  equal((await fn("promo-code-lookup", { action: "current_offer", now: at(3, 2) })).data?.campaign?.name, `Eval ${TAG}`, "campaign found at the pretend time");
});

statement("04.6", "Stopping early marks it stopped and ends the code now", async () => {
  const r = await api("stop_site_offer", { id: first.id });
  equal(r.data?.success, true, "stopped");
  const [o] = await sql(`select status from platform_site_offers where id = '${first.id}'`);
  equal(o.status, "stopped", "status");
  const [c] = await sql(`select expires_at from platform_promo_codes where code = '${TAG}-A' and status = 'active'`);
  ok(Date.parse(c.expires_at) <= Date.now() + 5_000, "code ends now");
});

statement("04.7", "Only a draft can be deleted", async () => {
  await api("delete_site_offer", { id: first.id });
  const [o] = await sql(`select count(*)::int n from platform_site_offers where id = '${first.id}'`);
  equal(o.n, 1, "a stopped campaign stays");
});

statement("04.11", "The list shows state and signups", async () => {
  const r = await api("list_site_offers");
  const mine = (r.data?.offers ?? []).find(o => o.id === first.id);
  equal(mine?.state, "ended", "state");
  equal(typeof mine?.signups, "number", "signups");
});

statement("04.12", "Black Friday 2026 is the first campaign where BF30 exists", async () => {
  const [bf] = await sql(`select count(*)::int n from platform_promo_codes where code = 'BF30' and kind = 'campaign'`);
  const [o] = await sql(`select promo_code, starts_at, ends_at, status from platform_site_offers where name = 'Black Friday 2026'`);
  if (bf.n === 0) { equal(o ?? null, null, "no BF30, no row"); return; }
  equal(o.promo_code, "BF30", "code");
  equal(new Date(o.ends_at).toISOString(), "2026-12-01T04:59:59.000Z", "end");
});

statement("04.13", "The site contains no campaign of its own", async () => {
  ok(!existsSync(new URL("../../../../apps/web/src/lib/black-friday.ts", import.meta.url)), "black-friday.ts removed");
});

statement("04.14", "Drafts are not readable by visitors", async () => {
  const r = await rest(`platform_site_offers?select=id&status=eq.draft&name=like.Eval%20${TAG}*`);
  equal(r.data?.length ?? 0, 0, "no drafts for anon");
});

await run(import.meta.url);
