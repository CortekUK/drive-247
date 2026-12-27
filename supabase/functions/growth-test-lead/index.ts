// growth-test-lead  (feat-035 Part 2, story 5.8 / spec 05)
//
// A head admin or admin sends a test lead carrying their OWN name, email and
// phone. It is marked Test, lands in New, and is left out of the numbers and of
// any report back. Used from the Sources page to prove the board works.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse, errorResponse } from '../_shared/cors.ts';
import { saveGrowthLead, sendNewLeadAlert } from '../_shared/growth-intake.ts';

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
    if (!me || me.is_active === false || !me.tenant_id || !['head_admin', 'admin'].includes(me.role)) {
      return errorResponse('Only a head admin or an admin may send a test lead', 403);
    }
    const provider = (await req.json().catch(() => ({})))?.provider === 'google' ? 'google' : 'meta';
    const name = me.name || user.email || 'Test lead';
    const email = me.email || user.email || null;
    const phone = me.forwarding_number || null;
    if (!email && !phone) return errorResponse('Your account has no email or phone to test with', 400);

    const res = await saveGrowthLead(supabase, {
      tenantId: me.tenant_id, source: provider, externalLeadId: `test-${crypto.randomUUID()}`,
      sourceRef: 'Test lead', isTest: true,
      fields: [
        { key: 'full_name', value: name },
        ...(email ? [{ key: 'email', value: email }] : []),
        ...(phone ? [{ key: 'phone_number', value: phone }] : []),
      ],
    });
    // Fire the real new-lead alert so the operator sees exactly what a live
    // Meta/Google lead sends, even though this lead is marked Test. Mirrors the
    // webhook: anything that produced a card (created / asked_again) alerts.
    let alerted = false;
    if (res.id && res.outcome !== 'duplicate_ignored') {
      await sendNewLeadAlert(supabase, me.tenant_id, res.id, { allowTest: true });
      alerted = true;
    }
    return jsonResponse({ ok: true, id: res.id, outcome: res.outcome, alerted });
  } catch (e) {
    console.error('[GROWTH-TEST-LEAD]', e instanceof Error ? e.message : e);
    return errorResponse(e instanceof Error ? e.message : 'Something went wrong', 500);
  }
});
