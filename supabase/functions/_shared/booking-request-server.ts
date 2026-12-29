// Is this company taking cash for now? Asked with the server key: which accounts
// a company has connected is never sent to a visitor. (feat-030, spec 06)
import { type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { onCash, squareIsLinked, type CashFacts } from './booking-request-rules.ts';

export async function companyOnCash(sb: SupabaseClient, tenant: CashFacts & { id: string }): Promise<boolean> {
  if (!tenant.cash_payments_since) return false;
  if (tenant.payment_provider !== 'square') return onCash(tenant);
  const { data, error } = await sb.from('square_connections').select('status, location_id').eq('tenant_id', tenant.id);
  return onCash(tenant, error ? undefined : squareIsLinked(data ?? []));
}
