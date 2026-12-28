// growth-inbound-email  (feat-035 Part 3, stories 13–14)
// An email reply from a lead stops the follow-ups and shows on the card.
// verify_jwt = false (inbound-email provider webhook).
//
// NOTE: like growth-inbound-sms, the forward into the company's own inbox is
// Hamza's messaging work; this records the reply and stops the sequence.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

const ok = () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return ok();
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return ok(); }
  // Providers differ; accept the common shapes.
  const from = String((body.from as string) || (body.sender as string) || ((body.envelope as { from?: string })?.from) || '').toLowerCase();
  const email = (from.match(/[^<\s]+@[^>\s]+/)?.[0] ?? '').toLowerCase();
  const text = String((body.text as string) || (body['stripped-text'] as string) || (body.subject as string) || '');
  if (!email) return ok();

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: lead } = await supabase.from('growth_leads')
    .select('id').eq('email_key', email).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!lead) return ok();
  await supabase.rpc('growth_mark_replied', { p_lead: lead.id, p_channel: 'email', p_preview: text });
  return ok();
});
