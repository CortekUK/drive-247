// feat-030 spec 02 · taking a staff payment, proved on staging.
// Makes its own rental copies with their own charges; removes rentals, charges, payments and history it made.
import { statement, cleanup, run, sql, fn, STAGING_URL, equal, ok } from "../../eval-kit.mjs";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const TENANT = "6e5c544f-b374-451f-a662-360a634bff15"; // northwind
const SOURCE = "R-542a5a";                              // QA Demo Customer's rental, copied, never changed
const creds = Object.fromEntries(readFileSync(new URL("../../../../.staging-credentials.local", import.meta.url), "utf8")
  .split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
const admin = createClient(STAGING_URL, creds.STAGING_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = () => createClient(STAGING_URL, creds.STAGING_ANON_KEY, { auth: { persistSession: false } });

const tokens = {};
async function tokenFor(email) {
  if (tokens[email]) return tokens[email];
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const { data: s, error: e2 } = await anon().auth.verifyOtp({ token_hash: data.properties.hashed_token, type: "magiclink" });
  if (e2) throw e2;
  return (tokens[email] = s.session.access_token);
}
async function staff(role) {
  const [u] = await sql(`select email from app_users where tenant_id = '${TENANT}' and role = '${role}' and is_active is not false and email is not null order by created_at limit 1`);
  ok(u, `northwind has an active ${role}`);
  return tokenFor(u.email);
}

/** A copy of SOURCE owing the given charges (dollars), with its own history cleaned up after. */
let n = 0;
async function rentalOwing(charges, changes = {}) {
  const day = 1000 + (++n) * 3; // its own dates, far ahead, so it never overlaps another rental of the car
  const extra = Object.entries({ payment_status: "'pending'", status: "'Pending'", start_date: `(r.start_date + interval '${day} days')`, end_date: `(r.end_date + interval '${day} days')`, ...changes }).map(([k, v]) => `'${k}', ${v}`).join(", ");
  const [row] = await sql(`
    insert into rentals select (jsonb_populate_record(null::rentals, to_jsonb(r) || jsonb_build_object(
      'id', gen_random_uuid(), 'rental_number', 'R-QA30${n}', 'created_at', now(), 'updated_at', now(), ${extra}))).*
    from rentals r where r.rental_number = '${SOURCE}' returning id, customer_id, vehicle_id`);
  cleanup(async () => {
    await sql(`delete from ledger_entries where rental_id = '${row.id}'`);
    await sql(`delete from payment_applications where payment_id in (select id from payments where rental_id = '${row.id}')`).catch(() => {});
    await sql(`delete from payments where rental_id = '${row.id}'`);
    await sql(`delete from audit_logs where entity_id = '${row.id}'`);
    await sql(`delete from rentals where id = '${row.id}'`);
  });
  for (const [i, amount] of charges.entries()) {
    await sql(`insert into ledger_entries (customer_id, rental_id, vehicle_id, entry_date, type, category, amount, due_date, remaining_amount, tenant_id, reference)
      values ('${row.customer_id}', '${row.id}', '${row.vehicle_id}', current_date, 'Charge', 'Rental', ${amount}, current_date, ${amount}, '${TENANT}', 'eval-030 line ${i}')`);
  }
  return row.id;
}
const payments = (id) => sql(`select amount, method, status, booking_source, created_by from payments where rental_id = '${id}'`);

statement("02.1", "A caller who is not signed in is refused", async () => {
  const id = await rentalOwing([100]);
  const res = await fn("staff-rental-payment", { action: "record", rentalId: id, expectedCents: 10000, method: "Cash" });
  ok(res.status === 401, `answered ${res.status}`);
  equal((await payments(id)).length, 0, "payments written");
});

statement("02.2", "A signed-in renter who is not staff is refused with not_staff", async () => {
  const id = await rentalOwing([100]);
  const res = await fn("staff-rental-payment", { action: "record", rentalId: id, expectedCents: 10000, method: "Cash" }, { as: await tokenFor("hamza.shafique12123+r30@gmail.com") });
  equal(res.status, 403, "status");
  equal(res.data.code, "not_staff", "code");
  equal((await payments(id)).length, 0, "payments written");
});

statement("02.3", "View-only staff are refused and nothing is written", async () => {
  const id = await rentalOwing([100]);
  const res = await fn("staff-rental-payment", { action: "record", rentalId: id, expectedCents: 10000, method: "Cash" }, { as: await staff("viewer") });
  equal(res.status, 403, "status");
  equal(res.data.code, "view_only", "code");
  equal(res.data.error, "View-only staff cannot take payments.", "message");
  equal((await payments(id)).length, 0, "payments written");
});

statement("02.5", "A rental of another company is not found", async () => {
  const [other] = await sql(`select id from rentals where tenant_id <> '${TENANT}' limit 1`);
  ok(other, "staging has a rental of another company");
  const res = await fn("staff-rental-payment", { action: "record", rentalId: other.id, expectedCents: 100, method: "Cash" }, { as: await staff("head_admin") });
  equal(res.status, 404, "status");
  equal(res.data.code, "not_found", "code");
});

statement("02.6", "A cancelled rental is refused with not_open", async () => {
  const id = await rentalOwing([100], { status: "'Cancelled'" });
  const res = await fn("staff-rental-payment", { action: "record", rentalId: id, expectedCents: 10000, method: "Cash" }, { as: await staff("head_admin") });
  equal(res.status, 409, "status");
  equal(res.data.code, "not_open", "code");
});

statement("02.7", "A way of paying that is not Cash, Card or Bank Transfer is refused", async () => {
  const id = await rentalOwing([100]);
  const res = await fn("staff-rental-payment", { action: "record", rentalId: id, expectedCents: 10000, method: "Cheque" }, { as: await staff("head_admin") });
  equal(res.status, 400, "status");
  equal(res.data.code, "bad_method", "code");
  equal((await payments(id)).length, 0, "payments written");
});

statement("02.8", "A rental that owes nothing cannot be paid again", async () => {
  const id = await rentalOwing([0]);
  const res = await fn("staff-rental-payment", { action: "record", rentalId: id, expectedCents: 0, method: "Cash" }, { as: await staff("head_admin") });
  equal(res.status, 409, "status");
  equal(res.data.code, "already_paid", "code");
  equal((await payments(id)).length, 0, "payments written");
});

statement("02.9", "A changed price is refused and nothing is recorded", async () => {
  const id = await rentalOwing([116, 35, 35, 11.6, 20]);           // owes 21760 cents
  const res = await fn("staff-rental-payment", { action: "record", rentalId: id, expectedCents: 21360, method: "Cash" }, { as: await staff("head_admin") });
  equal(res.status, 409, "status");
  equal(res.data.code, "price_changed", "code");
  equal(res.data.error, "The price has changed. Nothing was recorded.", "message");
  equal((await payments(id)).length, 0, "payments written");
});

statement("02.10", "A good record writes one payment for what is owed, as chosen, by the staff member", async () => {
  const id = await rentalOwing([116, 35, 35, 11.6, 20]);
  const token = await staff("head_admin");
  const res = await fn("staff-rental-payment", { action: "record", rentalId: id, expectedCents: 21761, method: "Bank Transfer", note: "eval 030" }, { as: token });
  ok(res.status === 200, `answered ${res.status} ${JSON.stringify(res.data)}`);
  const rows = await payments(id);
  equal(rows.length, 1, "payments");
  equal(Number(rows[0].amount), 217.6, "amount");
  equal(rows[0].method, "Bank Transfer", "method");
  equal(rows[0].status, "Applied", "status");
  equal(rows[0].booking_source, "admin", "booking_source");
  const [me] = await sql(`select id from app_users where auth_user_id = (select id from auth.users where id = '${(await admin.auth.getUser(token)).data.user.id}')`);
  equal(rows[0].created_by, me.id, "created_by");
});

statement("02.11", "After a good record the rental owes 0 and is fulfilled", async () => {
  const id = await rentalOwing([50, 25.5]);
  const res = await fn("staff-rental-payment", { action: "record", rentalId: id, expectedCents: 7550, method: "Cash" }, { as: await staff("head_admin") });
  ok(res.status === 200, `answered ${res.status} ${JSON.stringify(res.data)}`);
  const [owed] = await sql(`select coalesce(sum(remaining_amount), 0)::numeric as left from ledger_entries where rental_id = '${id}' and type = 'Charge'`);
  equal(Number(owed.left), 0, "still owed");
  const [r] = await sql(`select payment_status from rentals where id = '${id}'`);
  equal(r.payment_status, "fulfilled", "payment_status");
});

statement("02.12", "A good record writes one history row with amount, method, note and who", async () => {
  const id = await rentalOwing([40]);
  await fn("staff-rental-payment", { action: "record", rentalId: id, expectedCents: 4000, method: "Card", note: "Receipt 1001" }, { as: await staff("head_admin") });
  const rows = await sql(`select details from audit_logs where entity_id = '${id}' and action = 'payment_created'`);
  equal(rows.length, 1, "history rows");
  equal(Number(rows[0].details.amount), 40, "amount");
  equal(rows[0].details.method, "Card", "method");
  equal(rows[0].details.note, "Receipt 1001", "note");
  ok(rows[0].details.by, "who");
});

statement("02.13", "Two presses at once leave exactly one payment", async () => {
  const id = await rentalOwing([60]);
  const token = await staff("head_admin");
  const body = { action: "record", rentalId: id, expectedCents: 6000, method: "Cash" };
  await Promise.all([fn("staff-rental-payment", body, { as: token }), fn("staff-rental-payment", body, { as: token })]);
  const rows = await sql(`select id, amount, status, created_at from payments where rental_id = '${id}'`);
  if (rows.length !== 1) console.log('        rows:', JSON.stringify(rows), JSON.stringify(await sql(`select type, amount, remaining_amount, payment_id from ledger_entries where rental_id = '${id}'`)));
  equal(rows.length, 1, "payments");
});

statement("02.14", "The note is cut to 200 characters", async () => {
  const id = await rentalOwing([30]);
  await fn("staff-rental-payment", { action: "record", rentalId: id, expectedCents: 3000, method: "Cash", note: "x".repeat(250) }, { as: await staff("head_admin") });
  const [row] = await sql(`select details from audit_logs where entity_id = '${id}' and action = 'payment_created'`);
  equal(row.details.note.length, 200, "note length");
});

statement("02.15", "A link for a customer with no email is refused and nothing is sent", async () => {
  const [cust] = await sql(`select id from customers where tenant_id = '${TENANT}' and (email is null or email = '') limit 1`);
  ok(cust, "northwind has a customer with no email");
  const id = await rentalOwing([80], { customer_id: `'${cust.id}'` });
  const res = await fn("staff-rental-payment", { action: "link", rentalId: id, expectedCents: 8000 }, { as: await staff("head_admin") });
  equal(res.status, 422, "status");
  equal(res.data.code, "no_email", "code");
  equal((await payments(id)).length, 0, "payments written");
});

await run(import.meta.url);
