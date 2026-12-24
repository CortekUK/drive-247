// growth-message-test  (feat-035 Part 3, story 17)
// Sends a test of a follow-up to the signed-in staff member's own email or phone.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse, errorResponse } from '../_shared/cors.ts';
import { sendGrowthMessage } from '../_shared/growth-send.ts';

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
      .select('id, role, tenant_id, is_active, name, email, forwarding_number').eq('auth_user_id', user.id).maybeSingle();
    if (!me || me.is_active === false || !me.tenant_id || !['head_admin', 'admin', 'manager'].includes(me.role)) {
      return errorResponse('Not allowed', 403);
    }
    const body = await req.json().catch(() => ({}));
    const channel = body.channel === 'sms' ? 'sms' : 'email';
    const to = channel === 'email' ? (me.email || user.email) : me.forwarding_number;
    if (!to) return errorResponse(`Your account has no ${channel === 'email' ? 'email' : 'phone'} to test with`, 400);

    const fakeLead = { id: 'test', tenant_id: me.tenant_id, name: me.name || 'there', email: channel === 'email' ? to : null, phone: channel === 'sms' ? to : null };
    try {
      await sendGrowthMessage(supabase, { lead: fakeLead, channel, subject: body.subject ?? null, body: String(body.body ?? '') });
    } catch (e) {
      const err = e as { message?: string; skip?: boolean };
      if (err.skip) return errorResponse('No text connection yet — connect Telnyx to test texts', 400);
      throw e;
    }
    return jsonResponse({ ok: true, sent_to: to });
  } catch (e) {
    console.error('[GROWTH-MESSAGE-TEST]', e instanceof Error ? e.message : e);
    return errorResponse(e instanceof Error ? e.message : 'Something went wrong', 500);
  }
});
