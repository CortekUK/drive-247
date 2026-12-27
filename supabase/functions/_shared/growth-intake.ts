// Growth > Leads intake (feat-035 Part 2). Separate from the old lead-intake.ts:
// that writes contact_requests; this writes growth_leads via growth_intake_lead.
//
// Meta and Google both hand over a flat list of (question, answer) pairs. We
// pick out name / phone / email and keep the rest as the card's "Form answers".

import { sendEmail, getTenantNotificationRecipient } from './resend-service.ts';

// deno-lint-ignore no-explicit-any
type Supabase = any;

export interface GrowthField {
  key: string;      // provider key: Meta full_name / Google FULL_NAME or column_name
  label?: string;   // the question text when given
  value: string;
}

const NORM = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

const NAME_KEYS = new Set(['full_name', 'name', 'your_name']);
const FIRST_KEYS = new Set(['first_name', 'given_name']);
const LAST_KEYS = new Set(['last_name', 'family_name', 'surname']);
const EMAIL_KEYS = new Set(['email', 'work_email', 'email_address']);
const PHONE_KEYS = new Set(['phone_number', 'phone', 'work_phone_number', 'mobile', 'telephone']);
const CONSENT_KEYS = new Set(['sms_consent', 'texts_consent', 'consent_to_texts', 'agree_to_texts']);

export interface GrowthLeadPayload {
  name: string | null;
  phone: string | null;
  email: string | null;
  answers: { question: string; answer: string }[];
  textsConsent: boolean;
}

/** Fold a provider's field list into a growth lead. */
export function growthLeadFromFields(fields: GrowthField[]): GrowthLeadPayload {
  let name = '', first = '', last = '', phone = '', email = '';
  let textsConsent = false;
  const answers: { question: string; answer: string }[] = [];

  for (const f of fields) {
    const value = (f.value ?? '').toString().trim();
    if (!value) continue;
    const k = NORM(f.key);
    const kl = NORM(f.label ?? '');
    const is = (set: Set<string>) => set.has(k) || set.has(kl);
    if (is(NAME_KEYS)) name = name || value;
    else if (is(FIRST_KEYS)) first = first || value;
    else if (is(LAST_KEYS)) last = last || value;
    else if (is(EMAIL_KEYS)) email = email || value;
    else if (is(PHONE_KEYS)) phone = phone || value;
    else if (is(CONSENT_KEYS)) textsConsent = /^(y|yes|true|1|on)$/i.test(value);
    else answers.push({ question: f.label || f.key.replace(/_/g, ' '), answer: value });
  }

  return {
    name: name || [first, last].filter(Boolean).join(' ') || null,
    phone: phone || null,
    email: email || null,
    answers,
    textsConsent,
  };
}

export interface SaveGrowthLeadInput {
  tenantId: string;
  source: 'meta' | 'google';
  externalLeadId: string | null;
  sourceRef: string | null;
  isTest: boolean;
  fields: GrowthField[];
}

export interface SaveGrowthLeadResult {
  id: string | null;
  outcome: 'created' | 'asked_again' | 'duplicate_ignored';
}

/** Save through the SECURITY DEFINER RPC (service role, explicit tenant). */
export async function saveGrowthLead(supabase: Supabase, input: SaveGrowthLeadInput): Promise<SaveGrowthLeadResult> {
  const p = growthLeadFromFields(input.fields);
  if (!p.phone && !p.email) throw new Error('lead has neither a phone nor an email');
  const { data, error } = await supabase.rpc('growth_intake_lead', {
    p_tenant: input.tenantId,
    p_source: input.source,
    p_name: p.name,
    p_phone: p.phone,
    p_email: p.email,
    p_answers: p.answers,
    p_external_lead_id: input.externalLeadId,
    p_source_ref: input.sourceRef,
    p_texts_consent: p.textsConsent,
    p_is_test: input.isTest,
  });
  if (error) throw new Error(`growth_intake_lead failed: ${error.message}`);
  return { id: (data?.id as string) ?? null, outcome: (data?.outcome as SaveGrowthLeadResult['outcome']) };
}

/** Mark a source connected the first time a real lead lands (Google "waiting" → "connected"). */
export async function flipSourceConnected(supabase: Supabase, tenantId: string, provider: 'meta' | 'google') {
  await supabase.from('growth_sources')
    .update({ status: 'connected', last_error: null, updated_at: new Date().toISOString() })
    .eq('tenant_id', tenantId).eq('provider', provider).eq('status', 'waiting');
}

/**
 * The new-lead alert (story 20). Email always (when the tenant has an address and
 * alerts are on); SMS is wired in Part 3 with the tenant's Telnyx connection.
 * A test lead never raises an alert, unless opts.allowTest is set — the "Send a
 * test lead" button passes it so the operator sees the real alert email.
 */
export async function sendNewLeadAlert(
  supabase: Supabase,
  tenantId: string,
  leadId: string,
  opts?: { allowTest?: boolean },
) {
  const { data: lead } = await supabase.from('growth_leads')
    .select('id, name, phone, email, source, is_test').eq('id', leadId).maybeSingle();
  if (!lead) return;
  if (lead.is_test && !opts?.allowTest) return;

  const { data: settings } = await supabase.from('growth_alert_settings')
    .select('email_enabled').eq('tenant_id', tenantId).maybeSingle();
  if (settings && settings.email_enabled === false) return; // default (no row) = on

  const to = await getTenantNotificationRecipient(supabase, tenantId);
  if (!to) return;

  const { data: tenant } = await supabase.from('tenants').select('slug').eq('id', tenantId).maybeSingle();
  const base = tenant?.slug ? `https://${tenant.slug}.portal.drive-247.com` : 'https://portal.drive-247.com';
  const cardUrl = `${base}/growth/leads?lead=${leadId}`;
  const name = lead.name || lead.email || lead.phone || 'A new lead';
  const where = lead.source === 'meta' ? 'Facebook/Instagram' : lead.source === 'google' ? 'Google' : 'by hand';

  const btn = (href: string, label: string, dark: boolean) =>
    `<a href="${href}" style="display:inline-block;padding:10px 18px;margin:4px 8px 4px 0;border-radius:8px;text-decoration:none;font-weight:600;${dark ? 'background:#0f172a;color:#fff;' : 'background:#eef2ff;color:#4338ca;'}">${label}</a>`;

  const html = `
    <div style="font-family:'DM Sans',Arial,sans-serif;color:#080812">
      <h2 style="margin:0 0 6px">New lead</h2>
      <p style="margin:0 0 16px;color:#404040">${name} just came in from ${where}.</p>
      <table style="font-size:14px;color:#404040;border-collapse:collapse;margin-bottom:18px">
        <tr><td style="padding:2px 12px 2px 0;color:#737373">Name</td><td>${lead.name || '—'}</td></tr>
        <tr><td style="padding:2px 12px 2px 0;color:#737373">Phone</td><td>${lead.phone || '—'}</td></tr>
        <tr><td style="padding:2px 12px 2px 0;color:#737373">Email</td><td>${lead.email || '—'}</td></tr>
      </table>
      ${lead.phone ? btn(`tel:${lead.phone}`, 'Call', true) : ''}
      ${btn(cardUrl, 'Open the card', false)}
    </div>`;

  try {
    await sendEmail(to, `New lead: ${name}`, html, supabase, tenantId);
  } catch (e) {
    console.error('[GROWTH] new-lead alert email failed', e instanceof Error ? e.message : e);
  }
}
