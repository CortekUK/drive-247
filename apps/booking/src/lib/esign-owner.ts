import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * feat-024 spec 01.12 – 01.14: who may open or sign an agreement through the
 * `/api/esign/*` routes.
 *
 * These routes hold the service key and the BoldSign key, so before this they
 * returned any renter's agreement to anyone who knew a rental or agreement id
 * (and rental ids are readable with the public key). Now the caller must send
 * their own session (`Authorization: Bearer <access token>`), and the rental
 * the request resolves to must belong to a customer linked to that login in
 * `customer_users`.
 *
 * No session → 401. Anything not theirs, or not found → 404, so the answer does
 * not tell a stranger which ids exist.
 */
export type EsignTarget = { rentalId?: string | null; agreementId?: string | null; envelopeId?: string | null };

export type OwnerCheck = { ok: true; rentalId: string } | { ok: false; response: NextResponse };

const refuse = (status: 401 | 404, error: string): OwnerCheck => ({
  ok: false,
  response: NextResponse.json({ ok: false, error }, { status }),
});

export async function requireAgreementOwner(
  request: NextRequest,
  supabase: SupabaseClient<any, any, any>,
  target: EsignTarget,
): Promise<OwnerCheck> {
  const header = request.headers.get('authorization') || '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token) return refuse(401, 'Sign in to open this agreement');

  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  const userId = userData?.user?.id;
  if (userError || !userId) return refuse(401, 'Sign in to open this agreement');

  // Resolve the one rental the request is about. Every id given must agree.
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

  const { data: rental } = await supabase.from('rentals').select('customer_id').eq('id', rentalId).maybeSingle();
  if (!rental?.customer_id) return refuse(404, 'Agreement not found');

  const { data: link } = await supabase
    .from('customer_users')
    .select('id')
    .eq('auth_user_id', userId)
    .eq('customer_id', rental.customer_id)
    .maybeSingle();
  if (!link) return refuse(404, 'Agreement not found');

  return { ok: true, rentalId };
}
