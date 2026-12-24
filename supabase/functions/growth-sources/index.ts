// growth-sources  (feat-035 Part 2)
//
// Tenant-facing. A head admin or admin of a v2 tenant connects and disconnects
// the places Growth leads come from — Facebook/Instagram Pages and Google Ads
// lead forms — and sets the per-source Demo report-back switch and the new-lead
// alert. (The old lead-sources is the super-admin equivalent for contact_requests.)
//
// Actions: meta_connect, google_connect, google_rotate, disconnect, set_demo, set_alert.
// The Meta app is the project's own (META_LEADS_APP_ID/SECRET). Page webhooks are
// pointed at growth-webhook-meta, so nobody configures them by hand.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse, errorResponse } from '../_shared/cors.ts';
import { GRAPH, metaAppCredentials, metaVerifyToken } from '../_shared/lead-intake.ts';

const META_SCOPES = ['pages_show_list', 'pages_manage_metadata', 'pages_read_engagement', 'leads_retrieval'];

function randomKey(): string {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function graph(path: string, init?: RequestInit) {
  const res = await fetch(`${GRAPH}${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) throw new Error(data?.error?.message ?? `Meta returned ${res.status}`);
  return data;
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const auth = req.headers.get('Authorization');
    if (!auth) return errorResponse('Missing authorization header', 401);
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await caller.auth.getUser();
    if (!user) return errorResponse('Unauthorized', 401);

    const supabase = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: me } = await supabase.from('app_users')
      .select('id, role, tenant_id, is_active').eq('auth_user_id', user.id).maybeSingle();
    if (!me || me.is_active === false || !me.tenant_id || !['head_admin', 'admin'].includes(me.role)) {
      return errorResponse('Only a head admin or an admin may connect a source', 403);
    }
    const tenantId = me.tenant_id as string;
    const functionsBase = `${url}/functions/v1`;
    const body = await req.json().catch(() => ({}));
    const action = body.action as string;
    const { appId, appSecret } = metaAppCredentials();

    const upsertSource = async (provider: string, status: string, label: string | null, error: string | null = null) => {
      await supabase.from('growth_sources').upsert({
        tenant_id: tenantId, provider, status, account_label: label, last_error: error,
        connected_by: me.id, updated_at: new Date().toISOString(),
      }, { onConflict: 'tenant_id,provider' });
    };

    switch (action) {
      case 'meta_connect': {
        if (!appId || !appSecret) return errorResponse('Meta app is not configured', 400);
        const code = body.code as string;
        const redirectUri = body.redirect_uri as string;
        if (!code || !redirectUri) return errorResponse('Missing code or redirect_uri', 400);
        // code → short-lived user token → long-lived user token
        const short = await graph(`/oauth/access_token?client_id=${appId}&client_secret=${appSecret}&redirect_uri=${encodeURIComponent(redirectUri)}&code=${encodeURIComponent(code)}`);
        const long = await graph(`/oauth/access_token?grant_type=fb_exchange_token&client_id=${appId}&client_secret=${appSecret}&fb_exchange_token=${short.access_token}`);
        const pagesRes = await graph(`/me/accounts?fields=id,name,access_token&access_token=${long.access_token}`);
        let pages = (pagesRes.data ?? []) as { id: string; name: string; access_token: string }[];
        const chosen = body.page_ids as string[] | undefined;
        if (chosen?.length) pages = pages.filter((p) => chosen.includes(p.id));
        if (!pages.length) return errorResponse('No Pages were returned by Facebook', 400);

        const srcId = (await supabase.from('growth_sources').upsert({
          tenant_id: tenantId, provider: 'meta', status: 'connected',
          account_label: pages.map((p) => p.name).join(', '), last_error: null, connected_by: me.id,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'tenant_id,provider' }).select('id').single()).data!.id;

        for (const p of pages) {
          // Subscribe the Page to leadgen, pointed at our webhook.
          try {
            await graph(`/${p.id}/subscribed_apps`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({ subscribed_fields: 'leadgen', access_token: p.access_token }),
            });
          } catch (e) { console.warn('[GROWTH-SOURCES] subscribe', p.id, e instanceof Error ? e.message : e); }
          await supabase.from('growth_source_pages').upsert({
            tenant_id: tenantId, source_id: srcId, page_id: p.id, page_name: p.name,
            access_token: p.access_token, subscribed: true,
          }, { onConflict: 'page_id' });
        }
        void functionsBase; void metaVerifyToken;
        return jsonResponse({ ok: true, pages: pages.map((p) => ({ id: p.id, name: p.name })) });
      }

      case 'google_connect': {
        const srcId = (await supabase.from('growth_sources').upsert({
          tenant_id: tenantId, provider: 'google', status: 'waiting', account_label: 'Google Ads',
          connected_by: me.id, updated_at: new Date().toISOString(),
        }, { onConflict: 'tenant_id,provider' }).select('id').single()).data!.id;
        // One key per source; replace any existing.
        await supabase.from('growth_webhook_keys').delete().eq('source_id', srcId);
        const key = randomKey();
        await supabase.from('growth_webhook_keys').insert({ tenant_id: tenantId, source_id: srcId, provider: 'google', key });
        return jsonResponse({ ok: true, webhook_url: `${functionsBase}/growth-webhook-google?c=${srcId}`, key });
      }

      case 'google_rotate': {
        const { data: src } = await supabase.from('growth_sources').select('id').eq('tenant_id', tenantId).eq('provider', 'google').maybeSingle();
        if (!src) return errorResponse('Google is not connected', 404);
        await supabase.from('growth_webhook_keys').delete().eq('source_id', src.id);
        const key = randomKey();
        await supabase.from('growth_webhook_keys').insert({ tenant_id: tenantId, source_id: src.id, provider: 'google', key });
        return jsonResponse({ ok: true, webhook_url: `${functionsBase}/growth-webhook-google?c=${src.id}`, key });
      }

      case 'disconnect': {
        const provider = body.provider as string;
        if (provider === 'meta') {
          const { data: pages } = await supabase.from('growth_source_pages').select('page_id, access_token').eq('tenant_id', tenantId);
          for (const p of pages ?? []) {
            try { await graph(`/${p.page_id}/subscribed_apps?access_token=${p.access_token}`, { method: 'DELETE' }); } catch { /* best effort */ }
          }
          await supabase.from('growth_source_pages').delete().eq('tenant_id', tenantId);
        } else if (provider === 'google') {
          const { data: src } = await supabase.from('growth_sources').select('id').eq('tenant_id', tenantId).eq('provider', 'google').maybeSingle();
          if (src) await supabase.from('growth_webhook_keys').delete().eq('source_id', src.id);
        }
        await upsertSource(provider, 'disconnected', null);
        return jsonResponse({ ok: true });
      }

      case 'set_demo': {
        const provider = body.provider as string;
        await supabase.from('growth_sources').update({ demo_report_back: !!body.on, updated_at: new Date().toISOString() })
          .eq('tenant_id', tenantId).eq('provider', provider);
        return jsonResponse({ ok: true });
      }

      case 'set_alert': {
        await supabase.from('growth_alert_settings').upsert({
          tenant_id: tenantId, email_enabled: body.email_enabled !== false,
          sms_enabled: !!body.sms_enabled, updated_at: new Date().toISOString(),
        }, { onConflict: 'tenant_id' });
        return jsonResponse({ ok: true });
      }

      case 'meta_oauth_url': {
        const redirectUri = body.redirect_uri as string;
        const state = (body.state as string) || '';
        if (!appId) return errorResponse('Meta app is not configured', 400);
        const u = `https://www.facebook.com/v21.0/dialog/oauth?client_id=${appId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${META_SCOPES.join(',')}&response_type=code${state ? `&state=${encodeURIComponent(state)}` : ''}`;
        return jsonResponse({ ok: true, url: u });
      }

      default:
        return errorResponse('Unknown action', 400);
    }
  } catch (e) {
    console.error('[GROWTH-SOURCES]', e instanceof Error ? e.message : e);
    return errorResponse(e instanceof Error ? e.message : 'Something went wrong', 500);
  }
});
