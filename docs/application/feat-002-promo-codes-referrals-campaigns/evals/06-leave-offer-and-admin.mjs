/**
 * feat-002 · spec 06 · The leave offer and the super admin changes. Runs on STAGING.
 * Restores the leave offer code it found.
 */
import { statement, cleanup, run, sql, fn, signIn, LOGINS, equal, ok } from "../../eval-kit.mjs";

let admin;
const api = async (action, body = {}) => fn("admin-promo-codes", { action, ...body }, { as: admin ??= await signIn(LOGINS.admin) });

statement("06.1", "The leave offer code is a setting, WELCOME20 by default", async () => {
  const r = await api("get_program_settings");
  ok("leave_offer_code" in (r.data?.settings ?? {}), "returned");
  const [col] = await sql(`select column_default from information_schema.columns where table_name = 'referral_program_settings' and column_name = 'leave_offer_code'`);
  ok(/WELCOME20/.test(col?.column_default ?? ""), "default WELCOME20");
});

statement("06.6", "A leave offer code that is not an active code is refused", async () => {
  const [before] = await sql(`select leave_offer_code from referral_program_settings where id`);
  cleanup(() => sql(`update referral_program_settings set leave_offer_code = ${before?.leave_offer_code ? `'${before.leave_offer_code}'` : "null"} where id`));
  ok(/is not an active promo code/.test((await api("update_program_settings", { leaveOfferCode: "NOSUCHCODE99" })).data?.error ?? ""), "refused");
});

statement("06.3", "current_offer returns the leave code only when it is usable", async () => {
  const r = await fn("promo-code-lookup", { action: "current_offer" });
  if (r.data?.leaveOfferCode) ok(r.data.leaveOffer?.displayCode === r.data.leaveOfferCode, "offer matches the code");
  else equal(r.data?.leaveOffer ?? null, null, "no offer when no usable code");
});

statement("06.7", "The plan pick-list lists the plans on sale", async () => {
  const r = await api("list_signup_plans");
  ok(Array.isArray(r.data?.plans) && r.data.plans.length > 0, "plans");
  ok(r.data.plans.every(p => p.plan_key && p.name && Number.isInteger(p.amount_cents)), "key, name, price");
});

statement("06.8", "A sales agent cannot change campaigns or settings", async () => {
  const src = (await import("node:fs")).readFileSync(new URL("../../../../supabase/functions/admin-promo-codes/index.ts", import.meta.url), "utf8");
  const sales = src.match(/const SALES_ACTIONS = new Set\(\[([\s\S]*?)\]\)/)?.[1] ?? "";
  for (const a of ["save_site_offer", "stop_site_offer", "delete_site_offer", "update_program_settings"]) ok(!sales.includes(`"${a}"`), `${a} is super admin only`);
  ok(sales.includes(`"list_site_offers"`), "sales may read campaigns");
});

await run(import.meta.url);
