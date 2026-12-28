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
import { googleAdsOAuthConfigured, googleOAuthUrl, exchangeCode, listAccessibleCustomers, gaqlSearch } from '../_shared/google-ads-oauth.ts';

const META_SCOPES = ['pages_show_list', 'pages_manage_metadata', 'pages_read_engagement', 'leads_retrieval', 'business_management'];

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

type FbPage = { id: string; name: string; access_token: string };

/**
 * Collect the user's Pages. Classic login returns them on /me/accounts, but
 * Facebook Login for Business often owns Pages under a Business portfolio, so
 * when /me/accounts is empty we also walk the user's businesses' owned/client
 * pages and fetch a Page token for any that come back without one.
 */
async function collectMetaPages(userToken: string): Promise<FbPage[]> {
  const out = new Map<string, Partial<FbPage>>();
  const tk = encodeURIComponent(userToken);
  try {
    const r = await graph(`/me/accounts?fields=id,name,access_token&limit=100&access_token=${tk}`);
    for (const p of (r.data ?? [])) out.set(p.id, p);
  } catch (e) { console.warn('[GROWTH-SOURCES] /me/accounts', e instanceof Error ? e.message : e); }

  if (out.size === 0) {
    try {
      const bz = await graph(`/me/businesses?fields=id,name&limit=50&access_token=${tk}`);
      for (const b of (bz.data ?? [])) {
        for (const edge of ['owned_pages', 'client_pages']) {
          try {
            const pr = await graph(`/${b.id}/${edge}?fields=id,name,access_token&limit=100&access_token=${tk}`);
            for (const p of (pr.data ?? [])) if (!out.has(p.id)) out.set(p.id, p);
          } catch { /* some businesses expose neither edge */ }
        }
      }
    } catch (e) { console.warn('[GROWTH-SOURCES] /me/businesses', e instanceof Error ? e.message : e); }
  }

  // A Page found via a business may arrive without a usable Page token; fetch one.
  for (const [id, p] of out) {
    if (!p.access_token) {
      try {
        const t = await graph(`/${id}?fields=name,access_token&access_token=${tk}`);
        if (t.access_token) out.set(id, { id, name: p.name ?? t.name, access_token: t.access_token });
      } catch { /* no admin token for this one */ }
    }
  }
  return [...out.values()].filter((p): p is FbPage => !!p.access_token && !!p.id);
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
        const pages = await collectMetaPages(long.access_token);
        if (!pages.length) return errorResponse('No Facebook Pages came back. Sign in with the account that manages your Page (lead forms live on a Page), choose that Page, and make sure it is in your Business portfolio.', 400);

        // Hold the Pages (not subscribed yet) so the operator can pick which one
        // belongs to THIS tenant. Nothing receives leads until meta_attach runs.
        const srcId = (await supabase.from('growth_sources').upsert({
          tenant_id: tenantId, provider: 'meta', status: 'waiting',
          account_label: null, last_error: null, connected_by: me.id,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'tenant_id,provider' }).select('id').single()).data!.id;

        await supabase.from('growth_source_pages').delete().eq('tenant_id', tenantId);
        for (const p of pages) {
          await supabase.from('growth_source_pages').upsert({
            tenant_id: tenantId, source_id: srcId, page_id: p.id, page_name: p.name,
            access_token: p.access_token, subscribed: false,
          }, { onConflict: 'page_id' });
        }
        void functionsBase; void metaVerifyToken;
        return jsonResponse({ ok: true, needs_selection: true, pages: pages.map((p) => ({ id: p.id, name: p.name })) });
      }

      case 'meta_attach': {
        const ids = (body.page_ids as string[] | undefined) ?? [];
        if (!ids.length) return errorResponse('Pick at least one Page', 400);
        const { data: rows } = await supabase.from('growth_source_pages').select('*').eq('tenant_id', tenantId);
        const chosen = (rows ?? []).filter((r) => ids.includes(r.page_id));
        if (!chosen.length) return errorResponse('Those Pages are no longer available — connect again', 400);

        // Subscribe ONLY the chosen Pages to leadgen, pointed at our webhook.
        for (const p of chosen) {
          try {
            await graph(`/${p.page_id}/subscribed_apps`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({ subscribed_fields: 'leadgen', access_token: p.access_token }),
            });
          } catch (e) { console.warn('[GROWTH-SOURCES] subscribe', p.page_id, e instanceof Error ? e.message : e); }
          await supabase.from('growth_source_pages').update({ subscribed: true }).eq('page_id', p.page_id);
        }
        // Drop the Pages the operator did not pick (unsubscribed anyway).
        const drop = (rows ?? []).filter((r) => !ids.includes(r.page_id)).map((r) => r.page_id);
        if (drop.length) await supabase.from('growth_source_pages').delete().in('page_id', drop);

        await supabase.from('growth_sources').update({
          status: 'connected', account_label: chosen.map((c) => c.page_name).join(', '),
          updated_at: new Date().toISOString(),
        }).eq('tenant_id', tenantId).eq('provider', 'meta');
        return jsonResponse({ ok: true, pages: chosen.map((c) => ({ id: c.page_id, name: c.page_name })) });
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

      // --- One-click Google sign-in (mirrors the Meta flow) ----------------
      case 'google_oauth_url': {
        const redirectUri = body.redirect_uri as string;
        const state = (body.state as string) || '';
        if (!redirectUri) return errorResponse('Missing redirect_uri', 400);
        if (!googleAdsOAuthConfigured()) return errorResponse('Google sign-in is not set up yet', 400);
        return jsonResponse({ ok: true, url: googleOAuthUrl(redirectUri, state) });
      }

      case 'google_oauth_connect': {
        if (!googleAdsOAuthConfigured()) return errorResponse('Google sign-in is not set up yet', 400);
        const code = body.code as string;
        const redirectUri = body.redirect_uri as string;
        if (!code || !redirectUri) return errorResponse('Missing code or redirect_uri', 400);

        const { accessToken, refreshToken } = await exchangeCode(code, redirectUri);
        const customerIds = await listAccessibleCustomers(accessToken);
        if (!customerIds.length) return errorResponse('No Google Ads accounts came back for this sign-in. Sign in with the Google account that can open your Ads account.', 400);

        // Hold the accounts (not polling yet) so the operator picks which is theirs
        // — a login can reach many accounts. Nothing is pulled until google_attach.
        const srcId = (await supabase.from('growth_sources').upsert({
          tenant_id: tenantId, provider: 'google', status: 'waiting', account_label: null,
          last_error: null, connected_by: me.id, updated_at: new Date().toISOString(),
        }, { onConflict: 'tenant_id,provider' }).select('id').single()).data!.id;

        const accounts: { id: string; name: string }[] = [];
        for (const cid of customerIds) {
          let name = cid;
          try {
            const rows = await gaqlSearch(cid, accessToken, 'SELECT customer.descriptive_name FROM customer LIMIT 1');
            name = rows[0]?.customer?.descriptiveName || cid;
          } catch (e) { console.warn('[GROWTH-SOURCES] descriptive_name', cid, e instanceof Error ? e.message : e); }
          await supabase.from('growth_google_accounts').upsert({
            tenant_id: tenantId, source_id: srcId, customer_id: cid, descriptive_name: name,
            refresh_token: refreshToken, selected: false, updated_at: new Date().toISOString(),
          }, { onConflict: 'tenant_id,customer_id' });
          accounts.push({ id: cid, name });
        }
        return jsonResponse({ ok: true, needs_selection: true, accounts });
      }

      case 'google_attach': {
        const ids = (body.customer_ids as string[] | undefined)?.map((x) => String(x).replace(/\D/g, '')).filter(Boolean) ?? [];
        if (!ids.length) return errorResponse('Pick at least one account', 400);
        const { data: rows } = await supabase.from('growth_google_accounts').select('*').eq('tenant_id', tenantId);
        const chosen = (rows ?? []).filter((r) => ids.includes(r.customer_id));
        if (!chosen.length) return errorResponse('Those accounts are no longer available — connect again', 400);
        // Tick the chosen; drop the rest so their refresh token is not kept.
        await supabase.from('growth_google_accounts').update({ selected: true, updated_at: new Date().toISOString() })
          .eq('tenant_id', tenantId).in('customer_id', ids);
        const drop = (rows ?? []).filter((r) => !ids.includes(r.customer_id)).map((r) => r.customer_id);
        if (drop.length) await supabase.from('growth_google_accounts').delete().eq('tenant_id', tenantId).in('customer_id', drop);
        // Stays 'waiting' until the first polled lead flips it to 'connected'.
        await supabase.from('growth_sources').update({
          status: 'waiting', account_label: chosen.map((c) => c.descriptive_name || c.customer_id).join(', '),
          last_error: null, updated_at: new Date().toISOString(),
        }).eq('tenant_id', tenantId).eq('provider', 'google');
        return jsonResponse({ ok: true, accounts: chosen.map((c) => ({ id: c.customer_id, name: c.descriptive_name })) });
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
          await supabase.from('growth_google_accounts').delete().eq('tenant_id', tenantId);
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
