// klarna-switch: "Installments with Klarna" on the portal's Integrations page (feat-026).
//
//   status { tenantId }   staff of this company   on, off, or why it cannot be on
//   on     { tenantId }   admins                  refused unless Stripe takes Klarna on this account
//   off    { tenantId }   admins                  always allowed
//
// Whether an account can take Klarna is read from Stripe each time, never
// stored: Stripe and Klarna approve accounts, and can take that back.
//
// The tenant id comes from the body, so the caller is checked against it
// before anything is read. Every query is scoped by it.
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { errorResponse, handleCors, jsonResponse } from '../_shared/cors.ts';
import { isKlarnaTenant, klarnaTakes } from '../_shared/klarna.ts';
import { getTenantChargeContext } from '../_shared/stripe-client.ts';

type Action = 'status' | 'on' | 'off';

/** `ready` is the only answer that may be switched on. */
type Standing = 'ready' | 'no_stripe' | 'square' | 'not_available';

async function callerMay(admin: SupabaseClient, req: Request, tenantId: string, action: Action): Promise<Response | null> {
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: auth } = jwt ? await admin.auth.getUser(jwt) : { data: null };
  if (!auth?.user) return errorResponse('Sign in first.', 401);
  const { data: staff } = await admin
    .from('app_users').select('is_super_admin, is_active, tenant_id, role').eq('auth_user_id', auth.user.id).maybeSingle();
  if (staff?.is_active === false) return errorResponse('Not allowed.', 403);
  if (staff?.is_super_admin === true) return null;
  if (staff?.tenant_id !== tenantId) return errorResponse('Not allowed.', 403);
  if (action !== 'status' && staff.role !== 'head_admin' && staff.role !== 'admin') {
    return errorResponse('Only an admin can turn Klarna on or off.', 403);
  }
  return null;
}

interface TenantRow {
  id: string;
  payment_provider: string | null;
  currency_code: string | null;
  payment_model: string | null;
  stripe_mode: string | null;
  own_stripe_account_id: string | null;
  own_stripe_test_account_id: string | null;
}

async function standingOf(admin: SupabaseClient, tenant: TenantRow): Promise<Standing> {
  if (tenant.payment_provider === 'square') return 'square';
  const own = tenant.stripe_mode === 'live' ? tenant.own_stripe_account_id : tenant.own_stripe_test_account_id;
  if (tenant.payment_model === 'own' && !own) return 'no_stripe';
  const { stripe, stripeOptions, connectAccountId } = await getTenantChargeContext(admin, tenant.id);
  if (!connectAccountId) return 'no_stripe';

  const [account, configs] = await Promise.all([
    stripe.accounts.retrieve(connectAccountId),
    stripe.paymentMethodConfigurations.list({ limit: 20 }, stripeOptions),
  ]);
  if (!klarnaTakes(account.country, tenant.currency_code ?? 'USD')) return 'not_available';
  // Payments we make on the account use the settings Stripe keeps for our
  // platform (`application`). An older account may only have its own.
  // deno-lint-ignore no-explicit-any
  const all = configs.data.filter((c: any) => c.active && c.is_default);
  // deno-lint-ignore no-explicit-any
  const ours = all.find((c: any) => c.application) ?? all[0];
  return ours?.klarna?.available === true && ours.klarna.display_preference?.value === 'on' ? 'ready' : 'not_available';
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== 'POST') return errorResponse('POST only', 405);

  try {
    const { tenantId, action } = (await req.json().catch(() => ({}))) as { tenantId?: string; action?: Action };
    if (!tenantId || !action || !['status', 'on', 'off'].includes(action)) return errorResponse('The request could not be read.');

    const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const refused = await callerMay(admin, req, tenantId, action);
    if (refused) return refused;

    const { data: tenant, error } = await admin
      .from('tenants').select('id, slug, payment_provider, currency_code, klarna_enabled, payment_model, stripe_mode, own_stripe_account_id, own_stripe_test_account_id').eq('id', tenantId).maybeSingle();
    if (error) throw error;
    if (!tenant || !isKlarnaTenant(tenant.slug)) return errorResponse('Klarna is not available for this company.', 404);

    if (action === 'off') {
      const { error: failed } = await admin.from('tenants').update({ klarna_enabled: false }).eq('id', tenant.id);
      if (failed) throw failed;
      return jsonResponse({ enabled: false, standing: await standingOf(admin, tenant).catch(() => 'ready') });
    }

    const standing = await standingOf(admin, tenant);
    if (action === 'on') {
      if (standing !== 'ready') return jsonResponse({ error: 'Klarna cannot be turned on for this Stripe account yet.', standing }, 409);
      const { error: failed } = await admin.from('tenants').update({ klarna_enabled: true }).eq('id', tenant.id);
      if (failed) throw failed;
      return jsonResponse({ enabled: true, standing });
    }
    return jsonResponse({ enabled: tenant.klarna_enabled === true, standing });
  } catch (err) {
    console.error('klarna-switch failed:', err instanceof Error ? err.message : JSON.stringify(err));
    return errorResponse('Something went wrong. Please try again.', 500);
  }
});
