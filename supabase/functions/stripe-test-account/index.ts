// stripe-test-account: which Stripe TEST account the Northwind test company uses (feat-026).
//
//   status { tenantId }             the accounts, and the one in use
//   use    { tenantId, accountId }  move to the other one
//
// Klarna does not work on a UAE account, so it is tested on a US one. Super
// admins only, Northwind only, and only while its payments are in test mode:
// nothing here can touch a live account.
//
// Saved cards, holds and refunds stay on the account they were made on. They
// work again after switching back.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { errorResponse, handleCors, jsonResponse } from '../_shared/cors.ts';

const ACCOUNTS = [
  { id: 'acct_1UH3xPJ5gYWBVGvJ', label: 'UAE', klarna: false },
  { id: 'acct_1Tsk7wJp1ujfXLGx', label: 'US', klarna: true },
] as const;

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== 'POST') return errorResponse('POST only', 405);

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: auth } = jwt ? await admin.auth.getUser(jwt) : { data: null };
    if (!auth?.user) return errorResponse('Sign in first.', 401);
    const { data: caller } = await admin
      .from('app_users').select('id, email, is_active, is_super_admin').eq('auth_user_id', auth.user.id).maybeSingle();
    if (caller?.is_super_admin !== true || caller.is_active === false) return errorResponse('Super admin only.', 403);

    const { tenantId, action, accountId } = (await req.json().catch(() => ({}))) as { tenantId?: string; action?: string; accountId?: string };
    if (!tenantId || (action !== 'status' && action !== 'use')) return errorResponse('The request could not be read.');

    const { data: tenant, error } = await admin
      .from('tenants').select('id, slug, payment_model, stripe_mode, own_stripe_test_account_id').eq('id', tenantId).maybeSingle();
    if (error) throw error;
    if (tenant?.slug !== 'northwind') return errorResponse('Only the Northwind test company has this switch.', 404);

    if (action === 'status') return jsonResponse({ accounts: ACCOUNTS, current: tenant.own_stripe_test_account_id });

    const next = ACCOUNTS.find((a) => a.id === accountId);
    if (!next) return errorResponse('That is not one of the test accounts.');
    if (tenant.stripe_mode !== 'test' || tenant.payment_model !== 'own') {
      return errorResponse('Northwind is not in Stripe test mode, so nothing was changed.', 409);
    }

    const { error: failed } = await admin
      .from('tenants')
      .update({
        own_stripe_test_account_id: next.id,
        own_stripe_test_connected_at: new Date().toISOString(),
        // Left on, the UAE account would refuse every payment page that asks for Klarna.
        ...(next.klarna ? {} : { klarna_enabled: false }),
      })
      .eq('id', tenant.id).eq('stripe_mode', 'test');
    if (failed) throw failed;

    const { error: notLogged } = await admin.from('audit_logs').insert({
      actor_id: caller.id,
      action: 'super_admin_switch_stripe_test_account',
      tenant_id: tenant.id,
      is_super_admin_action: true,
      entity_type: 'tenant',
      entity_id: tenant.id,
      details: { from: tenant.own_stripe_test_account_id, to: next.id, by: caller.email },
    });
    if (notLogged) console.error('stripe-test-account: audit log failed:', notLogged.message);

    return jsonResponse({ accounts: ACCOUNTS, current: next.id });
  } catch (err) {
    console.error('stripe-test-account failed:', err instanceof Error ? err.message : JSON.stringify(err));
    return errorResponse('Something went wrong. Please try again.', 500);
  }
});
