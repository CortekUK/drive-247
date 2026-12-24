// Growth follow-up sending helpers (feat-035 Part 3): shared by the scheduler
// and the test send. Email via Resend (branded); SMS via the company's own Telnyx.

import { getTenantBranding, wrapWithBrandedTemplate, sendEmail } from './resend-service.ts';
import { getTelnyxSecrets } from './telnyx-secrets.ts';
import { sendTelnyxSms, normalizeE164 } from './telnyx-client.ts';
import { growthFill, growthMergeValues } from './growth-merge.ts';

// deno-lint-ignore no-explicit-any
type Supabase = any;

export interface GrowthLeadForSend {
  id: string; tenant_id: string; name: string | null; phone: string | null; email: string | null;
}

export function bookingLinkForTenant(slug: string | null): string {
  return slug ? `https://${slug}.drive-247.com` : '';
}

async function unsubSig(leadId: string): Promise<string> {
  const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`growth-unsub:${leadId}`));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

export async function unsubscribeUrl(leadId: string): Promise<string> {
  const base = `${Deno.env.get('SUPABASE_URL')}/functions/v1/growth-unsubscribe`;
  return `${base}?lead=${leadId}&sig=${await unsubSig(leadId)}`;
}
export async function verifyUnsub(leadId: string, sig: string): Promise<boolean> {
  return sig === await unsubSig(leadId);
}

/** Render + send one follow-up. Returns the provider id, or throws. */
export async function sendGrowthMessage(
  supabase: Supabase,
  opts: { lead: GrowthLeadForSend; channel: 'email' | 'sms'; subject: string | null; body: string },
): Promise<{ providerId: string }> {
  const { lead, channel } = opts;
  const { data: tenant } = await supabase.from('tenants')
    .select('slug, name, business_name, twilio_phone_number, telnyx_messaging_profile_id').eq('id', lead.tenant_id).maybeSingle();
  const company = tenant?.business_name || tenant?.name || null;
  const values = growthMergeValues({ name: lead.name, company, bookingLink: bookingLinkForTenant(tenant?.slug ?? null) });
  const body = growthFill(opts.body, values);

  if (channel === 'email') {
    if (!lead.email) throw new Error('lead has no email');
    const subject = growthFill(opts.subject || 'A quick follow-up', values);
    const branding = await getTenantBranding(lead.tenant_id, supabase);
    const unsub = await unsubscribeUrl(lead.id);
    const paras = body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${p.replace(/\n/g, '<br/>')}</p>`).join('');
    const html = wrapWithBrandedTemplate(
      `${paras}<p style="margin:24px 0 0;font-size:12px;color:#737373">Don't want these? <a href="${unsub}">Unsubscribe</a>.</p>`,
      branding,
    );
    const res = await sendEmail(lead.email, subject, html, supabase, lead.tenant_id);
    if (!res?.success) throw new Error(res?.error || 'email send failed');
    return { providerId: String(res?.id ?? res?.messageId ?? '') };
  }

  // SMS via the company's own Telnyx connection.
  if (!lead.phone) throw new Error('lead has no phone');
  const from = tenant?.twilio_phone_number ? normalizeE164(tenant.twilio_phone_number) : '';
  if (!from) { const e = new Error('no_telnyx'); (e as { skip?: boolean }).skip = true; throw e; }
  let apiKey = '';
  try { apiKey = (await getTelnyxSecrets(supabase, lead.tenant_id)).apiKey; } catch { /* none */ }
  if (!apiKey) { const e = new Error('no_telnyx'); (e as { skip?: boolean }).skip = true; throw e; }
  const to = normalizeE164(lead.phone);
  const r = await sendTelnyxSms(apiKey, from, to, body, { messagingProfileId: tenant?.telnyx_messaging_profile_id ?? null });
  return { providerId: r.id };
}
