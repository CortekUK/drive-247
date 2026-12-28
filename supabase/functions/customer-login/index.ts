/**
 * customer-login (feat-024 spec 08): emails about a customer's own account.
 *
 *   { action: 'send', customerId }      make their login if there is none, and email them how to
 *                                       sign in. Staff who may edit customers. `onlyIfMissing`
 *                                       does nothing when they already have a login.
 *   { action: 'blocked', customerId }   email them that the company restricted their account.
 *                                       Staff who may block, within ten minutes of the block.
 *
 * Returns { sent, to?, reason? }. The company is the customer's own, never one the caller names.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse, errorResponse } from '../_shared/cors.ts';
import { requestOrigin } from '../_shared/booking-site-origin.ts';
import { bearerOf } from '../_shared/internal-auth.ts';
import { giveCustomerAccount, sendBlockedNotice } from '../_shared/customer-login.ts';

// deno-lint-ignore no-explicit-any
async function mayEdit(db: any, req: Request, tenantId: string, tabs: string[]): Promise<boolean> {
  const { data: { user } } = await db.auth.getUser(bearerOf(req));
  if (!user) return false;
  const { data: staff } = await db
    .from('app_users').select('id, tenant_id, role, is_active, is_super_admin').eq('auth_user_id', user.id).maybeSingle();
  if (!staff || staff.is_active === false) return false;
  if (staff.is_super_admin) return true;
  if (staff.tenant_id !== tenantId) return false;
  if (['head_admin', 'admin', 'ops'].includes(staff.role)) return true;
  if (staff.role !== 'manager') return false;
  const { data: rights } = await db
    .from('manager_permissions').select('tab_key').eq('app_user_id', staff.id).eq('access_level', 'editor').in('tab_key', tabs).limit(1);
  return (rights ?? []).length > 0;
}

Deno.serve(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const body = await req.json().catch(() => ({}));
    const customerId = typeof body.customerId === 'string' ? body.customerId : '';
    if (!/^[0-9a-f-]{36}$/i.test(customerId)) return errorResponse('customerId is required');
    if (body.action !== 'send' && body.action !== 'blocked') return errorResponse('unknown action');

    const { data: customer } = await db.from('customers').select('tenant_id').eq('id', customerId).maybeSingle();
    const tenantId = customer?.tenant_id as string | null;

    // One answer for "no such customer" and "not yours", so ids cannot be tried out.
    const tabs = body.action === 'send' ? ['customers'] : ['customers', 'blocked_customers'];
    if (!tenantId || !(await mayEdit(db, req, tenantId, tabs))) return errorResponse('You cannot do this for this customer', 403);

    return jsonResponse(body.action === 'send'
      ? await giveCustomerAccount(db, {
        customerId, tenantId, source: 'staff', origin: requestOrigin(req), onlyIfMissing: body.onlyIfMissing === true,
      })
      : await sendBlockedNotice(db, { customerId, tenantId }));
  } catch (error) {
    console.error('[customer-login]', error);
    return errorResponse('Something went wrong. Please try again.', 500);
  }
});
