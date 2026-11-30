// Spec 13 · verified once: the shared rule on the booking site's documents page (Northwind).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { statement, run, equal } from "../../eval-kit.mjs";
import { cleanup, fn, NW, q, ROOT, sql, TAG } from "./lib/helpers.mjs";

async function booking(name) {
  const [c] = await sql(`insert into customers (tenant_id, name, type, email) values (${q(NW)}, ${q(name)}, 'Individual', ${q(`${TAG}-${Math.random().toString(36).slice(2, 8)}@drive-247.test`)}) returning id`);
  const [r] = await sql(`insert into rentals (tenant_id, customer_id, start_date, end_date, monthly_amount, status) values (${q(NW)}, ${q(c.id)}, current_date + 3, current_date + 6, 0, 'Pending') returning id`);
  const token = `${crypto.randomUUID()}-${Date.now().toString(36)}`;
  await sql(`insert into booking_document_links (tenant_id, rental_id, token, expires_at) values (${q(NW)}, ${q(r.id)}, ${q(token)}, now() + interval '7 days')`);
  cleanup(async () => {
    await sql(`delete from audit_logs where entity_id = ${q(c.id)}`);
    await sql(`delete from booking_document_links where rental_id = ${q(r.id)}`);
    await sql(`delete from rentals where id = ${q(r.id)}`);
    await sql(`delete from customers where id = ${q(c.id)}`);
  });
  return { customer: c.id, token };
}
const open = async (token) => (await fn("booking-documents-link", { token })).data;
const set = (id, status, expiry) => sql(`update customers set verification_status = ${q(status)}, licence_expiry_date = ${expiry ? `${q(expiry)}::date` : "null"} where id = ${q(id)}`);

statement("13.3", "The portal's rule is a byte-for-byte copy of the server's", async () => {
  const a = readFileSync(join(ROOT, "supabase/functions/_shared/verification/standing.ts"), "utf8").replace(/\r\n/g, "\n");
  const b = readFileSync(join(ROOT, "apps/portal/src/lib/verification-v2/standing.ts"), "utf8").replace(/\r\n/g, "\n");
  equal(a === b, true, "same bytes");
});

statement("13.4", "Verified with a licence valid today skips the booking site's identity step", async () => {
  const b = await booking("Verified Valid");
  await set(b.customer, "verified", "2030-01-01");
  const d = await open(b.token);
  equal(`${d.verificationV2.standing}/${d.identityStatus}`, "verified/submitted", "standing and step");
});

statement("13.5", "An expired licence, or no expiry on file, asks for the check again", async () => {
  const b = await booking("Verified Expired");
  await set(b.customer, "verified", "2020-01-01");
  const d = await open(b.token);
  equal(`${d.verificationV2.standing}/${d.identityStatus}`, "licence_expired/null", "expired");
  await set(b.customer, "verified", null);
  const e = await open(b.token);
  equal(`${e.verificationV2.standing}/${e.identityStatus}`, "expiry_unknown/null", "no expiry");
});

statement("13.6", "Needs a look leaves the renter's part done", async () => {
  const b = await booking("Under Review");
  await set(b.customer, "needs_review", "2030-01-01");
  const d = await open(b.token);
  equal(`${d.verificationV2.standing}/${d.identityStatus}`, "under_review/submitted", "under review");
});

statement("13.7", "An old photo upload no longer counts for Northwind", async () => {
  const b = await booking("Old Upload");
  await sql(`update booking_document_links set identity_status = 'submitted' where token = ${q(b.token)}`);
  const d = await open(b.token);
  equal(`${d.verificationV2.standing}/${d.identityStatus}`, "not_verified/null", "old upload ignored");
});

await run(import.meta.url);
