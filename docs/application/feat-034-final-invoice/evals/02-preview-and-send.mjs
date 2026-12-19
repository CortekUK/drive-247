import { randomUUID } from "node:crypto";
import { statement, cleanup, run, sql, fn, signIn, LOGINS, equal, ok } from "../../eval-kit.mjs";
import { makeCompany } from "./lib/company.mjs";

// The customer's address is Resend's own test inbox: nobody real is emailed.
let c, admin;
const call = (body, as = admin) => fn("send-final-invoice", body, { as });
const sentCount = async () => Number((await sql(`select count(*) n from audit_logs where tenant_id='${c.id.tenant}' and action='final_invoice_sent'`))[0].n);

statement("02.1", "Someone who is not signed in gets nothing", async () => {
  c = await makeCompany();
  cleanup(c.undo);
  admin = await signIn(c.users.head_admin);
  const r = await call({ action: "preview", rentalId: c.id.rental }, "anon");
  equal([r.status, r.data.code], [401, "signed_out"], "answer");
});
statement("02.2", "View-only staff, and a manager who may only view rentals, are refused", async () => {
  for (const role of ["viewer", "manager"]) {
    const r = await call({ action: "send", rentalId: c.id.rental }, await signIn(c.users[role]));
    equal([r.status, r.data.code], [403, "view_only"], role);
  }
});
statement("02.3", "Staff of another company are told the rental could not be found", async () => {
  const r = await call({ action: "preview", rentalId: c.id.rental }, await signIn(LOGINS.portal));
  equal([r.status, r.data.code], [404, "not_found"], "answer");
});
statement("02.4", "A rental that is not finished, or has no charges, has no final invoice", async () => {
  equal((await call({ action: "preview", rentalId: c.id.openRental })).data.code, "not_finished", "active rental");
  equal((await call({ action: "preview", rentalId: c.id.emptyRental })).data.code, "no_charges", "no charges");
});
statement("02.5", "The preview is the whole email, with every charge, payment and the balance, and sends nothing", async () => {
  const { status, data } = await call({ action: "preview", rentalId: c.id.rental });
  equal(status, 200, "status");
  equal([data.to, data.totalCents, data.balanceCents, data.lastSent], ["delivered@resend.dev", 250745, 176915, null], "figures");
  for (const part of ["Quinn Tester", "INV-QA-", "Extension, Oct 23, 2026 to Oct 30, 2026", "Fine: Toll (T-77)", "$72.45", "$2,507.45", "Paid: Cash, Oct 16, 2026", "$1,769.15"]) ok(data.html.includes(part), `the email does not say "${part}"`);
  ok(!/\{\{|@@/.test(data.html + data.subject), "an unfilled placeholder is left in the email");
  equal(await sentCount(), 0, "emails recorded");
});
statement("02.6", "The company's own wording is used, with the invoice where it says", async () => {
  await sql(`insert into email_templates (tenant_id, template_key, template_name, subject, template_content, is_active) values ('${c.id.tenant}', 'final_invoice', 'Final Invoice', 'Your bill {{rental_number}}', '<p>Before</p><p>{{invoice}}</p><p>After, you owe {{balance_due}}</p>', true)`);
  const { data } = await call({ action: "preview", rentalId: c.id.rental });
  equal(data.subject, `Your bill ${c.number(1)}`, "subject");
  const at = ["Before", "Fine: Toll", "After, you owe $1,769.15"].map((s) => data.html.indexOf(s));
  ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2], `wrong order: ${at}`);
});
statement("02.7", "If a charge changed since the preview, nothing is sent", async () => {
  const { data } = await call({ action: "preview", rentalId: c.id.rental });
  await sql(`begin; set local session_replication_role = replica; insert into ledger_entries (tenant_id, customer_id, rental_id, vehicle_id, entry_date, type, category, amount, remaining_amount) values ('${c.id.tenant}', '${c.id.customer}', '${c.id.rental}', '${c.id.vehicle}', '2026-10-30', 'Charge', 'Excess Mileage', 20, 20); commit;`);
  const r = await call({ action: "send", rentalId: c.id.rental, fingerprint: data.fingerprint, requestId: randomUUID() });
  equal([r.status, r.data.code, await sentCount()], [409, "changed", 0], "answer");
});
statement("02.8", "Sending emails the customer, is written in the history, and the next preview says when", async () => {
  const { data } = await call({ action: "preview", rentalId: c.id.rental });
  equal(data.balanceCents, 178915, "balance with the new charge");
  const r = await call({ action: "send", rentalId: c.id.rental, fingerprint: data.fingerprint, requestId: randomUUID() });
  equal([r.status, r.data.to], [200, "delivered@resend.dev"], "answer");
  const [log] = await sql(`select actor_id, entity_id, details from audit_logs where tenant_id='${c.id.tenant}' and action='final_invoice_sent'`);
  equal([log.actor_id, log.entity_id, log.details.balance_due], [c.users.head_admin.appId, c.id.rental, 1789.15], "history");
  ok((await call({ action: "preview", rentalId: c.id.rental })).data.lastSent?.to === "delivered@resend.dev", "the preview does not say it was sent");
});
statement("02.9", "A customer with no email address cannot be sent one", async () => {
  await sql(`begin; set local session_replication_role = replica; update customers set email = null where id='${c.id.customer}'; commit;`);
  const { data } = await call({ action: "preview", rentalId: c.id.rental });
  const r = await call({ action: "send", rentalId: c.id.rental, fingerprint: data.fingerprint, requestId: randomUUID() });
  equal([data.to, r.status, r.data.code], ["", 409, "no_email"], "answer");
});

await run(import.meta.url);
