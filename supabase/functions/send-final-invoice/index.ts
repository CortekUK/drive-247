// The final invoice of a finished rental: staff see it, then send it (feat-034).
//
//   preview   The whole email exactly as the customer would get it, who it goes to,
//             what to check first, and when it was last sent. Sends nothing.
//   send      The same email, sent. Only if nothing on it changed since the preview.
//
// Every figure is worked out here from the rental's charges. The browser sends no
// amounts, no address and no wording.
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { formatCurrency } from '../_shared/format-utils.ts';
import { sendResendEmail } from '../_shared/resend-service.ts';
import { getEmailTemplate, getTenantInfo, replaceTemplateVariables, resolveEmailData, wrapEmailHtml } from '../_shared/email-template-service.ts';
import { buildFinalInvoice, fillInvoiceSlot, invoiceFingerprint, invoiceHtml, withInvoiceSlot } from '../_shared/final-invoice-rules.ts';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
type Sb = SupabaseClient;

const refuse = (status: number, code: string, error: string) => jsonResponse({ ok: false, code, error }, status);
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The signed-in staff member, if they may change rentals. Same rule as staff-rental-payment. */
async function staffFor(sb: Sb, req: Request): Promise<{ staff?: Row; fail?: Response }> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data } = token ? await sb.auth.getUser(token) : { data: { user: null } };
  if (!data?.user) return { fail: refuse(401, 'signed_out', 'Please sign in again.') };
  const { data: staff } = await sb.from('app_users').select('id, tenant_id, role, is_active, is_super_admin')
    .eq('auth_user_id', data.user.id).maybeSingle();
  if (!staff || staff.is_active === false || (!staff.tenant_id && staff.is_super_admin !== true)) return { fail: refuse(403, 'not_staff', 'Only company staff can do this.') };
  if (staff.role === 'viewer') return { fail: refuse(403, 'view_only', 'View-only staff cannot send invoices.') };
  if (staff.role === 'manager') {
    const { data: perm } = await sb.from('manager_permissions').select('access_level')
      .eq('app_user_id', staff.id).eq('tab_key', 'rentals').maybeSingle();
    if (perm?.access_level !== 'editor') return { fail: refuse(403, 'view_only', 'You can view rentals but not send invoices.') };
  }
  return { staff };
}

async function rows(query: PromiseLike<{ data: Row[] | null; error: unknown }>): Promise<Row[]> {
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

/** The shared email frame is 600px wide, which pushes the amounts off a phone's screen. */
const PHONE_CSS = `<style>@media only screen and (max-width: 640px) {
  table[style*="600px"] { width: 100% !important; }
  td[style*="40px 20px"] { padding: 12px 8px !important; }
  td[style*="40px 35px"] { padding: 24px 18px !important; }
}</style>`;

async function buildEmail(sb: Sb, rental: Row) {
  const [entries, extensions, fines, booked] = await Promise.all([
    rows(sb.from('ledger_entries').select('id, type, category, amount, remaining_amount, reference, extension_id').eq('rental_id', rental.id).in('type', ['Charge', 'Refund']).order('entry_date').order('created_at')),
    rows(sb.from('rental_extension_totals').select('id, sequence_number, previous_end_date, new_end_date, total_amount, display_status').eq('rental_id', rental.id)),
    rows(sb.from('fines').select('id, type, reference_no, amount, status').eq('rental_id', rental.id)),
    rows(sb.from('invoices').select('invoice_number').eq('rental_id', rental.id).order('created_at').limit(1)),
  ]);
  const chargeIds = entries.filter((e) => e.type === 'Charge').map((e) => e.id);
  const applications: Row[] = [];
  // In slices: a long weekly rental has enough charges to overrun one address line.
  for (let i = 0; i < chargeIds.length; i += 80) {
    applications.push(...await rows(sb.from('payment_applications').select('amount_applied, payment_id, payments(payment_date, method)').in('charge_entry_id', chargeIds.slice(i, i + 80))));
  }
  const [tenant, template, data] = await Promise.all([
    getTenantInfo(sb, rental.tenant_id),
    getEmailTemplate(sb, rental.tenant_id, 'final_invoice'),
    resolveEmailData(sb, { rentalId: rental.id, tenantId: rental.tenant_id }),
  ]);
  const money = (cents: number) => formatCurrency(cents / 100, tenant.currency_code);
  const invoice = buildFinalInvoice({ startDate: rental.start_date, endDate: rental.end_date, entries, extensions, applications, fines, money });
  const number = booked[0]?.invoice_number || data.rental_number || '';
  data.invoice_number = number;
  data.invoice_total = money(invoice.totalCents);
  data.balance_due = money(invoice.balanceCents);

  const block = invoiceHtml(invoice, { money, heading: `Final invoice ${number}`.trim(), accent: tenant.accent_color });
  const content = fillInvoiceSlot(replaceTemplateVariables(withInvoiceSlot(template.content), data), block);
  const html = wrapEmailHtml(content, {
    companyName: tenant.company_name, accentColor: tenant.accent_color, primaryColor: tenant.primary_color, logoUrl: tenant.logo_url, contactEmail: tenant.company_email,
  }).replace('</head>', () => `${PHONE_CSS}</head>`);
  return { invoice, html, subject: replaceTemplateVariables(template.subject, data), to: text(data.customer_email), hasCharges: chargeIds.length > 0 };
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const body = (await req.json().catch(() => ({}))) as Row;
    const action = text(body.action);
    if (action !== 'preview' && action !== 'send') return refuse(400, 'bad_request', 'Nothing to do.');
    const { staff, fail } = await staffFor(sb, req);
    if (!staff) return fail!;

    const rentalId = text(body.rentalId);
    const { data: rental } = UUID_RE.test(rentalId)
      ? await sb.from('rentals').select('id, tenant_id, status, start_date, end_date').eq('id', rentalId).maybeSingle()
      : { data: null };
    // Another company's rental looks exactly like one that does not exist.
    if (!rental || (staff.is_super_admin !== true && rental.tenant_id !== staff.tenant_id)) return refuse(404, 'not_found', 'This rental could not be found.');
    if (rental.status !== 'Closed') return refuse(409, 'not_finished', 'The final invoice is for a finished rental. Record the key return first.');

    const email = await buildEmail(sb, rental);
    if (!email.hasCharges) return refuse(409, 'no_charges', 'This rental has no charges to invoice.');
    const fingerprint = invoiceFingerprint(email.invoice);

    if (action === 'preview') {
      const { data: last } = await sb.from('audit_logs').select('created_at, details').eq('tenant_id', rental.tenant_id)
        .eq('entity_id', rental.id).eq('action', 'final_invoice_sent').order('created_at', { ascending: false }).limit(1).maybeSingle();
      return jsonResponse({
        ok: true, to: email.to, subject: email.subject, html: email.html, fingerprint,
        totalCents: email.invoice.totalCents, balanceCents: email.invoice.balanceCents, warnings: email.invoice.warnings,
        lastSent: last ? { at: last.created_at, to: last.details?.recipient ?? null } : null,
      });
    }

    if (!EMAIL_RE.test(email.to)) return refuse(409, 'no_email', 'This customer has no email address. Add one to the customer, then send.');
    if (body.fingerprint !== fingerprint) return refuse(409, 'changed', 'The charges or payments changed since you opened this. Check the new invoice, then send.');
    const requestId = text(body.requestId);
    if (!UUID_RE.test(requestId)) return refuse(400, 'bad_request', 'Please close this and open it again.');

    const sent = await sendResendEmail({
      to: email.to, subject: email.subject, html: email.html, tenantId: rental.tenant_id,
      source: 'send-final-invoice', notificationKey: 'final_invoice',
      // Two presses, or a retry after a lost reply, are one email.
      idempotencyKey: `final-invoice:${rental.id}:${requestId}`,
    }, sb);
    if (!sent.success) return refuse(502, 'not_sent', 'The email could not be sent. Nothing went to the customer. Try again.');

    const { error } = await sb.from('audit_logs').insert({
      actor_id: staff.id, tenant_id: rental.tenant_id, action: 'final_invoice_sent', entity_type: 'rental', entity_id: rental.id,
      details: { recipient: email.to, total: email.invoice.totalCents / 100, balance_due: email.invoice.balanceCents / 100 }, activity_source: 'tenant_user',
    });
    if (error) console.error('[send-final-invoice] history not written:', error.message);
    return jsonResponse({ ok: true, to: email.to });
  } catch (cause) {
    console.error('[send-final-invoice]', cause instanceof Error ? cause.message : cause);
    return refuse(500, 'failed', 'Something went wrong. Nothing was sent. Try again.');
  }
});
