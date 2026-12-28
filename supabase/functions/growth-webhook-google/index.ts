// growth-webhook-google  (feat-035 Part 2)
//
// Google Ads lead-form webhook for Growth. In Google Ads → lead form → Lead
// delivery options → Webhook integration, paste the URL and key growth-sources
// shows. Google POSTs each lead as JSON and expects a 200.
//   URL: https://<project>.supabase.co/functions/v1/growth-webhook-google?c=<source id>
//   Key: the source's webhook key
// verify_jwt = false (Google sends no JWT). google_key in the body is the credential.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { safeEqual } from '../_shared/lead-intake.ts';
import { saveGrowthLead, flipSourceConnected, sendNewLeadAlert, type GrowthField } from '../_shared/growth-intake.ts';

const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

interface GoogleLead { lead_id?: string; form_id?: number | string; campaign_id?: number | string; google_key?: string; is_test?: boolean; lead_submit_time?: string; user_column_data?: { column_id?: string; column_name?: string; string_value?: string }[]; }

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const sourceId = new URL(req.url).searchParams.get('c');
  if (!sourceId || !/^[0-9a-f-]{36}$/i.test(sourceId)) return json({ error: 'Unknown connection' }, 404);

  let lead: GoogleLead;
  try { lead = await req.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: key } = await supabase.from('growth_webhook_keys')
    .select('tenant_id, key').eq('source_id', sourceId).eq('provider', 'google').maybeSingle();
  if (!key?.key) return json({ error: 'Unknown connection' }, 404);
  if (!lead.google_key || !safeEqual(lead.google_key, key.key)) return json({ error: 'Invalid key' }, 401);

  const fields: GrowthField[] = (lead.user_column_data ?? []).map((c) => ({
    key: c.column_id || c.column_name || 'answer', label: c.column_name, value: c.string_value ?? '',
  }));
  // Google's test button sends a fixed lead id; give each test its own so all show.
  const externalId = lead.is_test ? `test-${crypto.randomUUID()}` : String(lead.lead_id ?? crypto.randomUUID());
  const detail = [lead.campaign_id && `Campaign ${lead.campaign_id}`, lead.form_id && `Form ${lead.form_id}`].filter(Boolean).join(' · ');

  try {
    const res = await saveGrowthLead(supabase, {
      tenantId: key.tenant_id, source: 'google', externalLeadId: externalId,
      sourceRef: detail || null, isTest: lead.is_test === true, fields,
    });
    await flipSourceConnected(supabase, key.tenant_id, 'google');
    if (res.id && res.outcome !== 'duplicate_ignored') await sendNewLeadAlert(supabase, key.tenant_id, res.id);
    console.log(`[GROWTH-GOOGLE] ${externalId} ${res.outcome}`);
    return json({ ok: true, result: res.outcome });
  } catch (e) {
    console.error('[GROWTH-GOOGLE]', e instanceof Error ? e.message : e);
    return json({ error: 'Could not save the lead' }, 500);
  }
});
