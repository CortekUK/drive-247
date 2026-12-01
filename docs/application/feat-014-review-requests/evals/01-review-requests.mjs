// Spec 01 · Review requests, end to end on staging with a throwaway test company. The renter's address
// is a .test one, so nothing is really sent; the claim row proves the rental was picked, once.
import { statement, run, equal, ok, sql, fn, cleanup } from "../../eval-kit.mjs";

const q = (v) => (v === null ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const tag = `rr-eval-${Date.now().toString(36)}`;

async function company(reviewUrl, enabled = true) {
  const [t] = await sql(`insert into tenants (slug, company_name, tenant_type, status, google_review_url, review_requests_enabled)
    values (${q(tag + "-" + Math.random().toString(36).slice(2, 6))}, 'Review Eval', 'test', 'active', ${q(reviewUrl)}, ${enabled}) returning id`);
  cleanup(async () => {
    await sql(`delete from rental_review_requests where tenant_id = ${q(t.id)}`);
    await sql(`delete from rentals where tenant_id = ${q(t.id)}`);
    await sql(`delete from customers where tenant_id = ${q(t.id)}`);
    await sql(`delete from tenants where id = ${q(t.id)}`);
  });
  return t.id;
}
async function rental(tenant, { status = "Closed", daysAgo = 0 } = {}) {
  const [c] = await sql(`insert into customers (tenant_id, name, type, email) values (${q(tenant)}, 'Rita Renter', 'Individual', ${q(`${tag}-${Math.random().toString(36).slice(2, 7)}@drive-247.test`)}) returning id`);
  const [r] = await sql(`insert into rentals (tenant_id, customer_id, start_date, end_date, monthly_amount, status)
    values (${q(tenant)}, ${q(c.id)}, current_date - ${daysAgo + 2}, current_date - ${daysAgo}, 0, ${q(status)}) returning id`);
  return r.id;
}
const runJob = () => fn("review-requests-run", {}, { as: "service" });
const claimed = async (id) => (await sql(`select count(*)::int as n from rental_review_requests where rental_id = ${q(id)}`))[0].n;

statement("01.1", "A returned rental at a company with a review link is picked once, and never twice", async () => {
  const t = await company("https://g.page/r/review-eval/review");
  const r = await rental(t);
  const a = await runJob();
  equal(a.status, 200, "first run");
  equal(await claimed(r), 1, "claimed once");
  await runJob();
  equal(await claimed(r), 1, "still once after a second run");
});

statement("01.2", "No request without a link, with requests switched off, for an open rental, or older than 3 days", async () => {
  const noLink = await rental(await company(null));
  const off = await rental(await company("https://g.page/r/off/review", false));
  const t = await company("https://g.page/r/review-eval-2/review");
  const open = await rental(t, { status: "Active" });
  const old = await rental(t, { daysAgo: 5 });
  await runJob();
  equal([await claimed(noLink), await claimed(off), await claimed(open), await claimed(old)].join(","), "0,0,0,0", "none picked");
});

statement("01.3", "A test address is never emailed", async () => {
  const t = await company("https://g.page/r/review-eval-3/review");
  const r = await rental(t);
  await runJob();
  const [row] = await sql(`select email_sent from rental_review_requests where rental_id = ${q(r)}`);
  ok(row && row.email_sent === false, "picked but not emailed");
});

statement("01.4", "Only the service role can run it", async () => {
  const res = await fn("review-requests-run", {});
  ok(res.status === 401 || res.status === 403, `anon refused (${res.status})`);
});

await run(import.meta.url);
