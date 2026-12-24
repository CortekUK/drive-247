// growth-unsubscribe  (feat-035 Part 3, story 15)
// The Unsubscribe link in every follow-up email. Signed with the lead id so it
// cannot be forged. Stops emails to that person; texts still go. verify_jwt = false.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { verifyUnsub } from '../_shared/growth-send.ts';

const page = (msg: string) => new Response(
  `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem;color:#080812"><h2>${msg}</h2></body>`,
  { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
);

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const lead = url.searchParams.get('lead') ?? '';
  const sig = url.searchParams.get('sig') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(lead) || !(await verifyUnsub(lead, sig))) return page('This link is not valid.');
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  await supabase.rpc('growth_opt_out', { p_lead: lead, p_channel: 'email' });
  return page("You're unsubscribed. You won't get any more emails from us.");
});
