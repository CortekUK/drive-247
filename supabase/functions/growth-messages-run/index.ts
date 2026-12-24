// growth-messages-run  (feat-035 Part 3) — the follow-up scheduler.
//
// Called on a schedule (every minute). Claims due queued messages, sends each
// (email any hour; a text only 09:00–20:00 in the company's time zone, else it
// waits), and records the outcome. verify_jwt = false; guarded by the service key.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { sendGrowthMessage } from '../_shared/growth-send.ts';

const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

// Is it inside 09:00–20:00 for the given IANA tz right now?
function withinTextHours(tz: string | null): boolean {
  try {
    const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: tz || 'UTC' }).format(new Date()));
    return hour >= 9 && hour < 20;
  } catch { return true; }
}

Deno.serve(async (req) => {
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const bearer = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  if (bearer !== service && req.headers.get('x-cron-key') !== Deno.env.get('CRON_SECRET')) {
    return json({ error: 'Unauthorized' }, 401);
  }
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, service);
  const now = new Date().toISOString();

  const { data: due, error } = await supabase.rpc('growth_claim_due_messages', { p_now: now, p_limit: 100 });
  if (error) return json({ error: error.message }, 500);

  let sent = 0, skipped = 0, failed = 0, deferred = 0;
  const tzCache = new Map<string, string | null>();

  for (const m of due ?? []) {
    try {
      const { data: lead } = await supabase.from('growth_leads')
        .select('id, tenant_id, name, phone, email, no_emails, no_texts, texts_consent').eq('id', m.lead_id).maybeSingle();
      const { data: step } = await supabase.from('growth_stage_steps').select('subject, body').eq('id', m.step_id).maybeSingle();
      if (!lead || !step) { await finish(supabase, m.id, 'skipped', 'gone'); skipped++; continue; }
      if (m.channel === 'email' && lead.no_emails) { await finish(supabase, m.id, 'skipped', 'opted_out'); skipped++; continue; }
      if (m.channel === 'sms' && (lead.no_texts || !lead.texts_consent)) { await finish(supabase, m.id, 'skipped', 'opted_out'); skipped++; continue; }

      if (m.channel === 'sms') {
        if (!tzCache.has(lead.tenant_id)) {
          const { data: t } = await supabase.from('tenants').select('timezone').eq('id', lead.tenant_id).maybeSingle();
          tzCache.set(lead.tenant_id, t?.timezone ?? null);
        }
        if (!withinTextHours(tzCache.get(lead.tenant_id) ?? null)) {
          // Put it back for the next run; it will go out after 09:00.
          await supabase.from('growth_messages').update({ status: 'queued' }).eq('id', m.id);
          deferred++; continue;
        }
      }

      const r = await sendGrowthMessage(supabase, { lead, channel: m.channel, subject: step.subject, body: step.body });
      await finish(supabase, m.id, 'sent', null, r.providerId);
      sent++;
    } catch (e) {
      const err = e as { message?: string; skip?: boolean };
      if (err.skip) { await finish(supabase, m.id, 'skipped', err.message ?? 'skip'); skipped++; }
      else { await finish(supabase, m.id, 'failed', (err.message ?? 'error').slice(0, 200)); failed++; console.error('[GROWTH-RUN]', err.message); }
    }
  }
  return json({ ok: true, claimed: (due ?? []).length, sent, skipped, failed, deferred });
});

// deno-lint-ignore no-explicit-any
async function finish(supabase: any, id: string, status: string, reason: string | null, provider?: string) {
  await supabase.rpc('growth_finish_message', { p_id: id, p_status: status, p_reason: reason, p_provider: provider ?? null });
}
