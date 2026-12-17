// feat-029 · the rentals fixes found in the 16 Dec staging test, proved on staging.
// Makes its own rental copy, invite and session; removes them all.
import { statement, cleanup, run, sql, fn, signIn, LOGINS, equal, ok, STAGING_URL } from "../../eval-kit.mjs";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const TENANT = "6e5c544f-b374-451f-a662-360a634bff15"; // northwind
const RENTER = "hamza.shafique12123+r1@gmail.com";     // Test Renter One, has a login
const creds = Object.fromEntries(readFileSync(new URL("../../../../.staging-credentials.local", import.meta.url), "utf8")
  .split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
const admin = createClient(STAGING_URL, creds.STAGING_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = () => createClient(STAGING_URL, creds.STAGING_ANON_KEY, { auth: { persistSession: false } });

/** A copy of a paid test rental of Test Renter One, with the given changes. */
async function copyRental(number, changes) {
  const extra = Object.entries(changes).map(([k, v]) => `'${k}', ${v}`).join(", ");
  const [row] = await sql(`
    insert into rentals select (jsonb_populate_record(null::rentals, to_jsonb(r) || jsonb_build_object(
      'id', gen_random_uuid(), 'rental_number', '${number}', 'created_at', now(), 'updated_at', now(), ${extra}))).*
    from rentals r where r.rental_number = 'R-a6ce31' returning id`);
  cleanup(() => sql(`delete from rentals where id = '${row.id}'`));
  return row.id;
}

/** A real signed-in session for Test Renter One, made with the admin API (no email sent). */
async function renterToken() { return tokenFor(RENTER); }
async function tokenFor(email) {
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const { data: s, error: e2 } = await anon().auth.verifyOtp({ token_hash: data.properties.hashed_token, type: "magiclink" });
  if (e2) throw e2;
  return s.session.access_token;
}

statement("01.1", "A renter cannot add extras once the rental has started", async () => {
  const id = await copyRental("R-QA0291", { start_date: "'2025-01-10'", end_date: "'2025-01-11'", status: "'Pending'" });
  const res = await fetch(`${STAGING_URL}/functions/v1/simple-booking`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: creds.STAGING_ANON_KEY, Authorization: `Bearer ${await renterToken()}` },
    body: JSON.stringify({ action: "add-extras", tenant_id: TENANT, rental_id: id, extras: [] }),
  });
  const body = await res.json();
  equal(res.status, 409, "status");
  equal(body.code, "started", "refusal code");
});

statement("01.2", "A staff cancel saves the staff reason and clears the renter's cancel request", async () => {
  const id = await copyRental("R-QA0292", { start_date: "'2027-03-01'", end_date: "'2027-03-02'", cancellation_requested: "true", cancellation_reason: "'renter reason'" });
  const [boss] = await sql(`select email from app_users where tenant_id = '${TENANT}' and role = 'head_admin' and is_active is not false order by created_at limit 1`);
  const token = await tokenFor(boss.email);
  const res = await fn("cancel-rental-refund", { rentalId: id, refundType: "none", reason: "staff reason QA", tenantId: TENANT }, { as: token });
  ok(res.status === 200, `cancel answered ${res.status} ${JSON.stringify(res.data)}`);
  const [r] = await sql(`select status, cancellation_reason, cancellation_requested from rentals where id = '${id}'`);
  equal(r.status, "Cancelled", "status");
  equal(r.cancellation_reason, "staff reason QA", "reason");
  equal(r.cancellation_requested, false, "cancel request flag");
});

statement("01.3", "A customer who signs up through a staff invite gets a login linked to them", async () => {
  const email = `hamza.shafique12123+qa029inv${Date.now() % 100000}@gmail.com`;
  const [staff] = await sql(`select id from app_users where tenant_id = '${TENANT}' limit 1`);
  const [inv] = await sql(`insert into customer_registration_invites (tenant_id, created_by, expires_at) values ('${TENANT}', '${staff.id}', now() + interval '1 day') returning id, token`);
  cleanup(async () => {
    const [c] = await sql(`select id from customers where tenant_id = '${TENANT}' and email = '${email}'`);
    const links = c ? await sql(`select auth_user_id from customer_users where customer_id = '${c.id}'`) : [];
    if (c) await sql(`delete from customer_users where customer_id = '${c.id}'; update customer_registration_invites set customer_id = null where id = '${inv.id}'; delete from customers where id = '${c.id}'`);
    for (const l of links) await admin.auth.admin.deleteUser(l.auth_user_id);
    await sql(`delete from customer_registration_invites where id = '${inv.id}'`);
  });
  const res = await fn("submit-customer-registration", { token: inv.token, name: "QA Invite Renter", email, phone: "+15555550123" });
  ok(res.status === 200, `registration answered ${res.status} ${JSON.stringify(res.data)}`);
  const rows = await sql(`select cu.auth_user_id from customer_users cu join customers c on c.id = cu.customer_id where c.email = '${email}' and cu.tenant_id = '${TENANT}'`);
  equal(rows.length, 1, "login links");
});

await run(import.meta.url);
