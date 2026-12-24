// growth-webhook-meta  (feat-035 Part 2)
//
// Meta Lead Ads webhook for Growth. Object "page", field "leadgen". The Meta
// app is subscribed to it by growth-sources when a tenant connects a Page.
//   GET  — Meta's handshake: echo hub.challenge when hub.verify_token matches.
//   POST — leadgen ids; the lead is fetched from the Graph API with the Page token.
// verify_jwt = false (Meta sends no JWT). Every POST is HMAC-checked.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { GRAPH, metaAppCredentials, metaVerifyToken, safeEqual } from '../_shared/lead-intake.ts';
import { saveGrowthLead, flipSourceConnected, sendNewLeadAlert, type GrowthField } from '../_shared/growth-intake.ts';

const text = (b: string, s = 200) => new Response(b, { status: s });

async function hmacHex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface MetaLead { id: string; created_time?: string; field_data?: { name: string; values?: string[] }[]; campaign_name?: string; ad_name?: string; form_name?: string; is_test?: boolean; }

async function fetchLead(leadId: string, token: string): Promise<MetaLead> {
  const get = async (fields: string) => {
    const res = await fetch(`${GRAPH}/${leadId}?fields=${fields}&access_token=${encodeURIComponent(token)}`);
    return { ok: res.ok, data: await res.json() };
  };
  const full = await get('id,created_time,field_data,ad_name,campaign_name,form_id,is_organic');
  if (full.ok) return full.data;
  const basic = await get('id,created_time,field_data,form_id');
  if (!basic.ok) throw new Error(basic.data?.error?.message ?? 'Could not read the lead from Meta');
  return basic.data;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === 'GET') {
    const ok = url.searchParams.get('hub.mode') === 'subscribe' &&
      safeEqual(url.searchParams.get('hub.verify_token') ?? '', await metaVerifyToken());
    return ok ? text(url.searchParams.get('hub.challenge') ?? '') : text('Forbidden', 403);
  }
  if (req.method !== 'POST') return text('Method not allowed', 405);

  const { appSecret } = metaAppCredentials();
  const body = await req.text();
  const signature = req.headers.get('x-hub-signature-256') ?? '';
  if (!appSecret || !signature.startsWith('sha256=') || !safeEqual(signature.slice(7), await hmacHex(appSecret, body))) {
    return text('Invalid signature', 401);
  }

  let payload: { object?: string; entry?: { id?: string; changes?: { field?: string; value?: { leadgen_id?: string; page_id?: string; form_id?: string; ad_id?: string } }[] }[] };
  try { payload = JSON.parse(body); } catch { return text('Invalid JSON', 400); }
  if (payload.object !== 'page') return text('ok');

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  let failed = 0;

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== 'leadgen' || !change.value?.leadgen_id) continue;
      const pageId = change.value.page_id ?? entry.id;
      const leadId = change.value.leadgen_id;

      const { data: page } = await supabase.from('growth_source_pages')
        .select('tenant_id, access_token').eq('page_id', pageId).maybeSingle();
      if (!page?.access_token) { console.warn(`[GROWTH-META] lead ${leadId} for unconnected page ${pageId}`); continue; }

      try {
        const lead = await fetchLead(leadId, page.access_token);
        const fields: GrowthField[] = (lead.field_data ?? []).map((f) => ({ key: f.name, value: (f.values ?? []).join(', ') }));
        const detail = [lead.campaign_name, lead.ad_name, lead.form_name].filter(Boolean).join(' · ');
        const res = await saveGrowthLead(supabase, {
          tenantId: page.tenant_id, source: 'meta', externalLeadId: leadId,
          sourceRef: detail || null, isTest: lead.is_test === true, fields,
        });
        await flipSourceConnected(supabase, page.tenant_id, 'meta');
        if (res.id && res.outcome !== 'duplicate_ignored') await sendNewLeadAlert(supabase, page.tenant_id, res.id);
        console.log(`[GROWTH-META] ${leadId} ${res.outcome}`);
      } catch (e) {
        failed++;
        const msg = e instanceof Error ? e.message : String(e);
        console.error(`[GROWTH-META] ${leadId}`, msg);
      }
    }
  }
  return failed ? text('Some leads could not be saved', 500) : text('ok');
});
