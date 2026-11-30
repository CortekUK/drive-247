/**
 * feat-002 · spec 01 · Code rules and refusals. Runs on STAGING.
 * Needs the feat-002 migration applied to staging and promo-code-lookup deployed.
 */
import { statement, cleanup, run, sql, fn, equal, ok } from "../../eval-kit.mjs";

const TAG = `EVF2${Date.now().toString(36).toUpperCase()}`;
const code = (s) => `${TAG}-${s}`;

async function makeCode(word, extra = "") {
  const [row] = await sql(`insert into platform_promo_codes (code, kind, discount_type, discount_value, duration, duration_months, note, status ${extra ? "," + extra.split("=")[0] : ""})
    values ('${word}', 'campaign', 'percent', 20, 'repeating', 3, 'feat-002 eval', 'active' ${extra ? "," + extra.split("=").slice(1).join("=") : ""}) returning id`);
  cleanup(async () => {
    await sql(`delete from platform_promo_holds where code = '${word}'`);
    await sql(`delete from promo_code_redemptions where promo_code_id = '${row.id}'`);
    await sql(`delete from platform_promo_codes where id = '${row.id}'`);
  });
  return row.id;
}

// A moment with no campaign running (the test clock is honoured on staging only),
// so these statements are about the code itself, not about which code wins (spec 05).
const NO_CAMPAIGN = "2027-06-15T12:00:00Z";
const look = (c, planKey) => fn("promo-code-lookup", { code: c, now: NO_CAMPAIGN, ...(planKey ? { planKey } : {}) });

statement("01.1", "Typed input is trimmed and uppercased", async () => {
  await makeCode(code("OK"));
  const r = await look(`  ${code("OK").toLowerCase()}  `);
  equal(r.data?.valid, true, "valid");
  equal(r.data?.displayCode, code("OK"), "displayCode");
});

statement("01.2", "An unknown code is refused with not_found", async () => {
  equal((await look(code("NOPE"))).data?.reason, "not_found", "reason");
});

statement("01.3", "An expired code is refused with expired", async () => {
  await makeCode(code("OLD"), `expires_at='2020-01-01T00:00:00Z'`);
  equal((await look(code("OLD"))).data?.reason, "expired", "reason");
});

statement("01.4", "A switched-off code is refused with inactive", async () => {
  const id = await makeCode(code("OFF"));
  await sql(`update platform_promo_codes set status = 'inactive' where id = '${id}'`);
  equal((await look(code("OFF"))).data?.reason, "inactive", "reason");
});

statement("01.5", "A plan-limited code is refused on another plan", async () => {
  await makeCode(code("GROW"), `restrict_signup_plan_keys=array['growth']`);
  equal((await look(code("GROW"), "starter")).data?.reason, "plan_not_eligible", "starter");
  equal((await look(code("GROW"), "growth")).data?.valid, true, "growth");
});

statement("01.6", "A used-up code is refused with maxed_out", async () => {
  const id = await makeCode(code("ONE"), `max_redemptions=1`);
  const [t] = await sql(`select id from tenants where slug = 'northwind'`);
  await sql(`insert into promo_code_redemptions (promo_code_id, tenant_id, stripe_subscription_id, stripe_account, stripe_mode, discount_snapshot, redeemed_at)
    values ('${id}', '${t.id}', 'sub_eval_${TAG}', 'uae', 'test', '{}'::jsonb, now())`);
  equal((await look(code("ONE"))).data?.reason, "maxed_out", "reason");
});

statement("01.7", "Uses are counted across every version of a code", async () => {
  const oldId = await makeCode(code("VER"), `max_redemptions=1`);
  const [t] = await sql(`select id from tenants where slug = 'northwind'`);
  await sql(`insert into promo_code_redemptions (promo_code_id, tenant_id, stripe_subscription_id, stripe_account, stripe_mode, discount_snapshot, redeemed_at)
    values ('${oldId}', '${t.id}', 'sub_eval_v_${TAG}', 'uae', 'test', '{}'::jsonb, now())`);
  await sql(`update platform_promo_codes set status = 'superseded' where id = '${oldId}'`);
  await makeCode(code("VER"), `max_redemptions=1`);
  equal((await look(code("VER"))).data?.reason, "maxed_out", "new version still used up");
});

const hold = (word, user, max) =>
  sql(`select public.hold_platform_promo_use('${word}', 'campaign', '${user}', ${max}, 120) as ok`).then(r => r[0].ok);
const U1 = "00000000-0000-4000-8000-00000000f201";
const U2 = "00000000-0000-4000-8000-00000000f202";

statement("01.8", "Two card steps at once on a 1-use code: one held, one refused", async () => {
  await makeCode(code("RACE"), `max_redemptions=1`);
  const [a, b] = await Promise.all([hold(code("RACE"), U1, 1), hold(code("RACE"), U2, 1)]);
  equal([a, b].filter(Boolean).length, 1, "exactly one hold");
});

statement("01.9", "An expired hold no longer counts", async () => {
  await makeCode(code("LAPSE"), `max_redemptions=1`);
  ok(await hold(code("LAPSE"), U1, 1), "first hold");
  await sql(`update platform_promo_holds set held_until = now() - interval '1 minute' where code = '${code("LAPSE")}'`);
  ok(await hold(code("LAPSE"), U2, 1), "second person after the first hold lapsed");
});

statement("01.10", "The same person asking again is not counted twice", async () => {
  await makeCode(code("AGAIN"), `max_redemptions=1`);
  ok(await hold(code("AGAIN"), U1, 1), "first");
  ok(await hold(code("AGAIN"), U1, 1), "same person again");
  const [n] = await sql(`select count(*)::int n from platform_promo_holds where code = '${code("AGAIN")}'`);
  equal(n.n, 1, "one hold row");
});

statement("01.12", "The 31st lookup in 10 minutes is refused with rate_limited", async () => {
  const ip = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;
  let last;
  for (let i = 0; i < 31; i++) last = await fn("promo-code-lookup", { code: code("RL"), now: NO_CAMPAIGN }, { headers: { "x-forwarded-for": ip } });
  equal(last.data?.reason, "rate_limited", "31st");
});

await run(import.meta.url);
