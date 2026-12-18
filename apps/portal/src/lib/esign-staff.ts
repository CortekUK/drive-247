import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Who may open or act on an agreement through the portal's `/api/esign/*`
 * routes. The booking site's half is `apps/booking/src/lib/esign-owner.ts`.
 *
 * The caller sends their own session (`Authorization: Bearer <access token>`),
 * must be active staff, and every id in the request must belong to one rental
 * of their own company. Super admins may open any company's.
 *
 * No session: 401. Not theirs, or not found: 404, the same answer for both.
 */
export type EsignTarget = { rentalId?: string | null; agreementId?: string | null; envelopeId?: string | null };

export type StaffCheck = { ok: true; rentalId: string; tenantId: string } | { ok: false; response: NextResponse };

const refuse = (status: 401 | 404, error: string): StaffCheck => ({
  ok: false,
  response: NextResponse.json({ ok: false, error }, { status }),
});

export async function requireAgreementStaff(
  request: NextRequest,
  supabase: SupabaseClient<any, any, any>,
  target: EsignTarget,
): Promise<StaffCheck> {
  const header = request.headers.get('authorization') || '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token) return refuse(401, 'Sign in to open this agreement');

  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  const userId = userData?.user?.id;
  if (userError || !userId) return refuse(401, 'Sign in to open this agreement');

  const { data: staff } = await supabase
    .from('app_users')
    .select('tenant_id, is_active, is_super_admin')
    .eq('auth_user_id', userId)
    .maybeSingle();
  if (!staff?.is_active) return refuse(404, 'Agreement not found');

  // The one rental the request is about. Every id given must agree.
  const rentalIds = new Set<string>();
  if (target.rentalId) rentalIds.add(target.rentalId);
  if (target.agreementId) {
    const { data } = await supabase.from('rental_agreements').select('rental_id').eq('id', target.agreementId).maybeSingle();
    if (!data?.rental_id) return refuse(404, 'Agreement not found');
    rentalIds.add(data.rental_id);
  }
  if (target.envelopeId) {
    const { data: a } = await supabase.from('rental_agreements').select('rental_id').eq('document_id', target.envelopeId).maybeSingle();
    const { data: r } = a ? { data: null } : await supabase.from('rentals').select('id').eq('docusign_envelope_id', target.envelopeId).maybeSingle();
    const found = a?.rental_id || r?.id;
    if (!found) return refuse(404, 'Agreement not found');
    rentalIds.add(found);
  }
  if (rentalIds.size !== 1) return refuse(404, 'Agreement not found');
  const [rentalId] = [...rentalIds];

  const { data: rental } = await supabase.from('rentals').select('tenant_id').eq('id', rentalId).maybeSingle();
  if (!rental?.tenant_id) return refuse(404, 'Agreement not found');
  if (!staff.is_super_admin && staff.tenant_id !== rental.tenant_id) return refuse(404, 'Agreement not found');

  return { ok: true, rentalId, tenantId: rental.tenant_id };
}
