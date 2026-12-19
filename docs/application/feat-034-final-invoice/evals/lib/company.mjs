// A small v1 company on staging with one finished, twice-extended rental (spec 01, row 2).
// Rows go in with triggers off, so nobody is notified. undo() removes all of it.
import { randomUUID } from "node:crypto";
import { rest, sql } from "../../../eval-kit.mjs";

export async function makeCompany({ email = "delivered@resend.dev" } = {}) {
  const id = Object.fromEntries(["tenant", "customer", "vehicle", "rental", "openRental", "emptyRental", "e1", "e2", "fine", "p1", "p2", "l1", "l2", "l3", "l4"].map((k) => [k, randomUUID()]));
  const slug = `qa-final-invoice-${id.tenant.slice(0, 6)}`;
  // Rental numbers are unique across every company.
  const number = (n) => `R-qa${id.tenant.slice(0, 6)}${n}`;
  const password = `Qa-${randomUUID()}`;
  const users = {};
  const undo = async () => {
    const t = `'${id.tenant}'`;
    await sql(`begin; set local session_replication_role = replica;
      delete from audit_logs where tenant_id = ${t}; delete from manager_permissions where app_user_id in (select id from app_users where tenant_id = ${t});
      delete from policy_acceptances where tenant_id = ${t}; delete from app_users where tenant_id = ${t};
      delete from email_templates where tenant_id = ${t}; delete from payment_applications where tenant_id = ${t}; delete from ledger_entries where tenant_id = ${t};
      delete from payments where tenant_id = ${t}; delete from fines where tenant_id = ${t}; delete from invoices where tenant_id = ${t}; delete from rental_extensions where tenant_id = ${t};
      delete from rentals where tenant_id = ${t}; delete from vehicles where tenant_id = ${t}; delete from customers where tenant_id = ${t};
      delete from tenant_subscriptions where tenant_id = ${t}; delete from tenants where id = ${t}; commit;`);
    for (const u of Object.values(users)) await rest(`../../auth/v1/admin/users/${u.authId}`, { method: "DELETE", as: "service" });
  };
  try {
    const charge = (cid, rental, day, category, amount, owed, ext = null, ref = null) =>
      `('${cid}', '${id.tenant}', '${id.customer}', '${rental}', '${id.vehicle}', '${day}', '${day}', 'Charge', '${category}', ${amount}, ${owed}, ${ext ? `'${ext}'` : "null"}, ${ref ? `'${ref}'` : "null"})`;
    const applied = (pay, cid, amount) => `('${id.tenant}', '${pay}', '${cid}', ${amount})`;
    await sql(`begin; set local session_replication_role = replica;
      insert into tenants (id, slug, company_name, contact_email, contact_phone, portal_experience, currency_code, timezone, status) values ('${id.tenant}', '${slug}', 'QA Final Invoice', 'owner@example.com', '+1 555 0100', 'v1', 'USD', 'America/New_York', 'active');
      insert into tenant_subscriptions (tenant_id, stripe_subscription_id, stripe_customer_id, status, current_period_end) values ('${id.tenant}', 'sub_qa_${slug}', 'cus_qa_${slug}', 'active', now() + interval '30 days');
      insert into customers (id, tenant_id, type, name, email) values ('${id.customer}', '${id.tenant}', 'Individual', 'Quinn Tester', '${email}');
      insert into vehicles (id, tenant_id, reg, make, model) values ('${id.vehicle}', '${id.tenant}', 'QA-${id.tenant.slice(0, 5)}', 'Toyota', 'Corolla');
      insert into rentals (id, tenant_id, customer_id, vehicle_id, rental_number, start_date, end_date, monthly_amount, rental_period_type, status, approval_status, payment_status) values
        ('${id.rental}', '${id.tenant}', '${id.customer}', '${id.vehicle}', '${number(1)}', '2026-10-09', '2026-10-30', 345, 'Weekly', 'Closed', 'approved', 'fulfilled'),
        ('${id.openRental}', '${id.tenant}', '${id.customer}', '${id.vehicle}', '${number(2)}', '2026-11-09', '2026-11-16', 345, 'Weekly', 'Active', 'approved', 'fulfilled'),
        ('${id.emptyRental}', '${id.tenant}', '${id.customer}', '${id.vehicle}', '${number(3)}', '2026-09-01', '2026-09-08', 345, 'Weekly', 'Closed', 'approved', 'fulfilled');
      insert into rental_extensions (id, rental_id, tenant_id, sequence_number, status, previous_end_date, new_end_date, extension_days, rental_amount, tax_amount) values
        ('${id.e1}', '${id.rental}', '${id.tenant}', 1, 'paid', '2026-10-16', '2026-10-23', 7, 345, 24.15), ('${id.e2}', '${id.rental}', '${id.tenant}', 2, 'approved', '2026-10-23', '2026-10-30', 7, 345, 24.15);
      insert into fines (id, tenant_id, rental_id, customer_id, vehicle_id, type, reference_no, issue_date, due_date, amount, status) values ('${id.fine}', '${id.tenant}', '${id.rental}', '${id.customer}', '${id.vehicle}', 'Toll', 'T-77', '2026-10-28', '2026-11-28', 1400, 'Open');
      insert into ledger_entries (id, tenant_id, customer_id, rental_id, vehicle_id, entry_date, due_date, type, category, amount, remaining_amount, extension_id, reference) values
        ${[charge(id.l1, id.rental, "2026-10-09", "Rental", 345, 0), charge(id.l2, id.rental, "2026-10-09", "Tax", 24.15, 0),
    charge(id.l3, id.rental, "2026-10-16", "Extension Rental", 345, 0, id.e1), charge(id.l4, id.rental, "2026-10-16", "Extension Tax", 24.15, 0, id.e1),
    charge(randomUUID(), id.rental, "2026-10-23", "Extension Rental", 345, 345, id.e2), charge(randomUUID(), id.rental, "2026-10-23", "Extension Tax", 24.15, 24.15, id.e2),
    charge(randomUUID(), id.rental, "2026-10-28", "Fine", 1400, 1400, null, `FINE-${id.fine}`), charge(randomUUID(), id.openRental, "2026-11-09", "Rental", 345, 345)].join(",\n        ")};
      insert into payments (id, tenant_id, customer_id, rental_id, vehicle_id, amount, remaining_amount, payment_date, method, payment_type, status, verification_status) values
        ('${id.p1}', '${id.tenant}', '${id.customer}', '${id.rental}', '${id.vehicle}', 369.15, 0, '2026-10-09', 'Card', 'Payment', 'Applied', 'approved'),
        ('${id.p2}', '${id.tenant}', '${id.customer}', '${id.rental}', '${id.vehicle}', 369.15, 0, '2026-10-16', 'Cash', 'Payment', 'Applied', 'approved');
      insert into payment_applications (tenant_id, payment_id, charge_entry_id, amount_applied) values ${[applied(id.p1, id.l1, 345), applied(id.p1, id.l2, 24.15), applied(id.p2, id.l3, 345), applied(id.p2, id.l4, 24.15)].join(", ")};
      insert into invoices (tenant_id, rental_id, customer_id, vehicle_id, invoice_number, invoice_date, subtotal, rental_fee, tax_amount, total_amount, status) values ('${id.tenant}', '${id.rental}', '${id.customer}', '${id.vehicle}', 'INV-QA-${id.tenant.slice(0, 6)}', '2026-10-09', 345, 345, 24.15, 369.15, 'paid');
      commit;`);
    for (const role of ["head_admin", "viewer", "manager"]) {
      const login = { email: `${slug}-${role}@example.com`, password };
      const made = await rest("../../auth/v1/admin/users", { method: "POST", as: "service", body: { ...login, email_confirm: true } });
      if (!made.data?.id) throw new Error(`test login not made: ${made.status}`);
      const appId = randomUUID();
      users[role] = { ...login, authId: made.data.id, appId };
      await sql(`begin; set local session_replication_role = replica;
        insert into app_users (id, auth_user_id, tenant_id, email, name, role, is_active) values ('${appId}', '${made.data.id}', '${id.tenant}', '${login.email}', 'QA ${role}', '${role}', true);
        ${role === "manager" ? `insert into manager_permissions (app_user_id, tab_key, access_level) values ('${appId}', 'rentals', 'viewer');` : ""} commit;`);
    }
  } catch (e) {
    await undo().catch(() => {});
    throw e;
  }
  return { id, slug, number, users, undo };
}
