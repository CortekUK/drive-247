// growth-poll-google  (feat-035) — the one-click Google Ads lead puller.
//
// Google Ads has no push for lead-form leads the way Meta does; the real-time
// webhook needs a key pasted into the form. For the one-click "Connect Google
// Ads" flow we instead PULL: on a schedule, for every account the tenant ticked
// (growth_google_accounts.selected), trade the stored refresh token for an
// access token and query lead_form_submission_data, then drop each new lead on
// the board through the SAME intake helpers the webhook uses — so a polled lead
// and a webhook lead are identical, and the same id twice is one card.
//
// Called on a schedule (every ~5 min). verify_jwt = false; the cron sends a
// service-role bearer read from Vault (growth_run_service_key, same as
// growth-messages-run); an x-platform-secret header is also accepted.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { refreshAccessToken, gaqlSearch, googleAdsOAuthConfigured } from '../_shared/google-ads-oauth.ts';
import { saveGrowthLead, flipSourceConnected, sendNewLeadAlert, type GrowthField } from '../_shared/growth-intake.ts';

const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

// Google keeps lead-form submissions for a limited window; pull what it returns
// and let the unique (tenant, source, external id) index drop repeats.
const LEAD_QUERY = `
  SELECT lead_form_submission_data.id,
         lead_form_submission_data.campaign,
         lead_form_submission_data.asset,
         lead_form_submission_data.submission_date_time,
         lead_form_submission_data.lead_form_submission_fields
  FROM lead_form_submission_data`;

interface SubmissionField { fieldType?: string; fieldValue?: string }
interface Submission {
  id?: string; campaign?: string; asset?: string; submissionDateTime?: string;
  leadFormSubmissionFields?: SubmissionField[];
}

Deno.serve(async (req) => {
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, service);

  // Auth: pg_cron sends a service-role bearer (Vault secret growth_run_service_key,
  // same as growth-messages-run); an x-platform-secret header is also accepted.
  const bearer = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  let authed = bearer === service;
  if (!authed) {
    const secret = req.headers.get('x-platform-secret');
    if (secret) { const { data } = await supabase.rpc('platform_verify_secret', { p_secret: secret }); authed = data === true; }
  }
  if (!authed) return json({ error: 'Unauthorized' }, 401);

  if (!googleAdsOAuthConfigured()) {
    // Expected on staging / until the OAuth client secrets are set: not an error.
    return json({ ok: true, skipped: 'google oauth not configured' });
  }
  const { data: accounts, error } = await supabase.from('growth_google_accounts')
    .select('id, tenant_id, customer_id, login_customer_id, refresh_token').eq('selected', true);
  if (error) return json({ error: error.message }, 500);

  let pulled = 0, created = 0, duplicate = 0, failedAccounts = 0;

  for (const acc of accounts ?? []) {
    try {
      const token = await refreshAccessToken(acc.refresh_token);
      const rows = await gaqlSearch(acc.customer_id, token, LEAD_QUERY, acc.login_customer_id);
      for (const r of rows) {
        const sub = (r.leadFormSubmissionData ?? {}) as Submission;
        if (!sub.id) continue;
        pulled++;
        const fields: GrowthField[] = (sub.leadFormSubmissionFields ?? [])
          .filter((f) => f.fieldValue)
          .map((f) => ({ key: f.fieldType || 'answer', label: f.fieldType, value: f.fieldValue ?? '' }));
        const detail = [sub.campaign && `Campaign ${sub.campaign}`, sub.asset && `Form ${sub.asset}`].filter(Boolean).join(' · ');
        try {
          const res = await saveGrowthLead(supabase, {
            tenantId: acc.tenant_id, source: 'google', externalLeadId: String(sub.id),
            sourceRef: detail || null, isTest: false, fields,
          });
          if (res.outcome === 'duplicate_ignored') { duplicate++; continue; }
          created++;
          await flipSourceConnected(supabase, acc.tenant_id, 'google');
          if (res.id) await sendNewLeadAlert(supabase, acc.tenant_id, res.id);
        } catch (e) {
          // A submission with no phone AND no email can't be saved — skip it.
          console.warn('[GROWTH-POLL-GOOGLE] skip', sub.id, e instanceof Error ? e.message : e);
        }
      }
      await supabase.from('growth_google_accounts').update({ last_polled_at: new Date().toISOString() }).eq('id', acc.id);
    } catch (e) {
      failedAccounts++;
      const msg = (e instanceof Error ? e.message : String(e)).slice(0, 300);
      console.error('[GROWTH-POLL-GOOGLE]', acc.customer_id, msg);
      await supabase.from('growth_sources').update({ last_error: msg, updated_at: new Date().toISOString() })
        .eq('tenant_id', acc.tenant_id).eq('provider', 'google');
    }
  }

  return json({ ok: true, accounts: (accounts ?? []).length, pulled, created, duplicate, failedAccounts });
});
