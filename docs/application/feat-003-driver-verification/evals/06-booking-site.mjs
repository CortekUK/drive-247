// Spec 06.21 to 06.23 · The booking site's documents page starting the Didit check (Northwind only).
import { statement, run, equal, ok } from "../../eval-kit.mjs";
import { cleanup, fn, NW, q, sql, TAG } from "./lib/helpers.mjs";

const [{ id: OTHER }] = await sql(`select id from tenants where slug <> 'northwind' order by created_at limit 1`);

async function booking(tenant, name) {
  const [c] = await sql(`insert into customers (tenant_id, name, type, email) values (${q(tenant)}, ${q(name)}, 'Individual', ${q(`${TAG}-${Math.random().toString(36).slice(2, 8)}@drive-247.test`)}) returning id`);
  const [r] = await sql(`insert into rentals (tenant_id, customer_id, start_date, end_date, monthly_amount, status) values (${q(tenant)}, ${q(c.id)}, current_date + 3, current_date + 6, 0, 'Pending') returning id`);
  const token = `${crypto.randomUUID()}-${Date.now().toString(36)}`;
  await sql(`insert into booking_document_links (tenant_id, rental_id, token, expires_at) values (${q(tenant)}, ${q(r.id)}, ${q(token)}, now() + interval '7 days')`);
  cleanup(async () => {
    await sql(`delete from audit_logs where entity_id = ${q(c.id)}`);
    await sql(`delete from booking_document_links where rental_id = ${q(r.id)}`);
    await sql(`delete from rentals where id = ${q(r.id)}`);
    await sql(`delete from customers where id = ${q(c.id)}`);
  });
  return { customer: c.id, token };
}
const call = (token, action, origin) => fn("booking-documents-link", { token, ...(action ? { action } : {}) }, { headers: origin ? { Origin: origin } : {} });

statement("06.21", "open says the Didit check is on for Northwind and off for any other company", async () => {
  const nw = await booking(NW, "Booking On");
  const a = await call(nw.token);
  equal(a.data?.verificationV2?.enabled, true, "Northwind");
  const other = await booking(OTHER, "Booking Off");
  const b = await call(other.token);
  equal(b.data?.verificationV2?.enabled, false, "another company");
});

statement("06.22", "start-verification-v2 makes one standard-only check from the booking site and returns its link there", async () => {
  const nw = await booking(NW, "Booking Start");
  const s = await call(nw.token, "start-verification-v2", "https://northwind.ray1.drive-247.com");
  equal(s.status, 200, "started");
  ok(s.data.link.startsWith("https://northwind.ray1.drive-247.com/id/"), `link on the booking site (${s.data.link.split("/id/")[0]})`);
  const again = await call(nw.token, "start-verification-v2", "https://northwind.ray1.drive-247.com");
  equal(again.data.link, s.data.link, "a second press reuses the open check");
  const checks = await sql(`select k.service_key, s.started_by from verification_session_checks k join verification_sessions s on s.id = k.session_id where s.customer_id = ${q(nw.customer)}`);
  equal(checks.map((k) => `${k.service_key}:${k.started_by}`).join(","), "standard:null", "standard check only, no staff member");
  const other = await booking(OTHER, "Booking Refused");
  const r = await call(other.token, "start-verification-v2", "https://test.drive-247.com");
  equal(r.status, 403, "another company is refused");
});

statement("06.23", "The identity step is done when the check is Verified or Needs a look, and 'try again' when it Failed", async () => {
  const nw = await booking(NW, "Booking Status");
  await call(nw.token, "start-verification-v2", "https://northwind.ray1.drive-247.com");
  const [s] = await sql(`select id from verification_sessions where customer_id = ${q(nw.customer)}`);
  await sql(`update customers set licence_expiry_date = '2030-01-01' where id = ${q(nw.customer)}`); // a valid licence (spec 13.4)
  for (const [status, want] of [["verified", "submitted"], ["needs_review", "submitted"], ["failed", "rejected"]]) {
    await sql(`select verification_v2_set_customer_status(${q(nw.customer)}, ${q(s.id)}, ${q(status)})`);
    equal((await call(nw.token)).data?.identityStatus, want, `${status} on the page`);
  }
});

await run(import.meta.url);
