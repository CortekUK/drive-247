// growth-inbound-sms  (feat-035 Part 3, stories 13–15)
// A text reply from a lead. STOP opts them out of texts; any other reply stops
// the follow-ups and shows on the card. verify_jwt = false (Telnyx webhook).
//
// NOTE: forwarding the reply into the company's existing inbox/phone (story 14)
// is handled with Hamza's messaging functions — this records the reply and
// stops the sequence; the forward is wired in that work.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { normalizeE164 } from '../_shared/telnyx-client.ts';

const ok = () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return ok();
  let payload: { data?: { payload?: { from?: { phone_number?: string }; to?: { phone_number?: string }[]; text?: string } }; event_type?: string };
  try { payload = await req.json(); } catch { return ok(); }
  const p = payload?.data?.payload;
  if (!p || payload?.data === undefined) return ok();
  const from = p.from?.phone_number ? normalizeE164(p.from.phone_number) : '';
  const text = (p.text ?? '').trim();
  if (!from) return ok();

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  // Match the most recent lead with this phone (digits).
  const digits = from.replace(/\D/g, '');
  const { data: lead } = await supabase.from('growth_leads')
    .select('id').eq('phone_key', digits).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!lead) return ok();

  if (/^\s*stop\s*$/i.test(text)) await supabase.rpc('growth_opt_out', { p_lead: lead.id, p_channel: 'sms' });
  else await supabase.rpc('growth_mark_replied', { p_lead: lead.id, p_channel: 'sms', p_preview: text });
  return ok();
});
