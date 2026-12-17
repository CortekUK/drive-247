import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAgreementOwner } from '@/lib/esign-owner';

/**
 * A signed agreement that our side never heard about.
 *
 * Only BoldSign's webhook marks an agreement signed. When its message never
 * comes, the renter has signed but the booking still asks them to "Read and
 * sign", and the company chases a signature it already has. Staging gets no
 * BoldSign messages at all: Northwind signs on BoldSign's live account, whose
 * webhook points at production (found on R-138e07, 17 Dec 2026).
 *
 * So the renter's page asks here. This asks BoldSign directly and, if the
 * document is finished, hands that to our own webhook, which records it exactly
 * as if BoldSign's message had come: the status ladder, the signed PDF, the
 * rental. It lives in this app, not an edge function, because this app holds
 * the BoldSign keys that made the document; staging's functions have only the
 * test key.
 */
const BOLDSIGN_BASE_URL = process.env.BOLDSIGN_BASE_URL || 'https://api.boldsign.com';
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const OPEN = ['sent', 'delivered', 'pending', 'viewed'];
const DONE = ['completed', 'signed'];

function keyFor(mode: 'test' | 'live'): string {
  return mode === 'live'
    ? process.env.BOLDSIGN_LIVE_API_KEY || process.env.BOLDSIGN_API_KEY || ''
    : process.env.BOLDSIGN_TEST_API_KEY || process.env.BOLDSIGN_API_KEY || '';
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as { agreementId?: string; rentalId?: string };
    if (!body.agreementId || !body.rentalId) return NextResponse.json({ ok: false, error: 'Missing agreement' }, { status: 400 });

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const owner = await requireAgreementOwner(request, supabase, { rentalId: body.rentalId, agreementId: body.agreementId });
    if (!owner.ok) return owner.response;

    const { data: agreement } = await supabase
      .from('rental_agreements')
      .select('document_id, document_status, boldsign_mode, envelope_sent_at, rental_id')
      .eq('id', body.agreementId)
      .eq('rental_id', body.rentalId)
      .maybeSingle();
    const status = String(agreement?.document_status ?? '').toLowerCase();
    if (!agreement?.document_id || !OPEN.includes(status)) return NextResponse.json({ ok: true, signed: DONE.includes(status) });

    const key = keyFor(agreement.boldsign_mode === 'live' ? 'live' : 'test');
    if (!key) return NextResponse.json({ ok: true, signed: false });
    const answer = await fetch(`${BOLDSIGN_BASE_URL}/v1/document/properties?documentId=${encodeURIComponent(agreement.document_id)}`, {
      headers: { 'X-API-KEY': key },
    });
    if (!answer.ok) return NextResponse.json({ ok: true, signed: false });
    const document = await answer.json();
    if (!DONE.includes(String(document?.status ?? '').toLowerCase())) return NextResponse.json({ ok: true, signed: false });

    // Our webhook does no sender check: this is the same call BoldSign makes.
    const handed = await fetch(`${supabaseUrl}/functions/v1/boldsign-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supabaseServiceKey}` },
      body: JSON.stringify({
        event: { eventType: 'Completed', eventUtcTimestamp: new Date().toISOString() },
        document: { documentId: agreement.document_id, status: 'Completed', messageTitle: '', signerDetails: [], createdDate: '', activityDate: '' },
      }),
    });
    if (!handed.ok) {
      console.error('[esign/settle] signed agreement not recorded', agreement.document_id, handed.status);
      return NextResponse.json({ ok: false, signed: false }, { status: 502 });
    }
    console.log('[esign/settle] signed on BoldSign, recorded by the backup:', agreement.document_id);
    return NextResponse.json({ ok: true, signed: true });
  } catch (error) {
    console.error('[esign/settle]', error);
    return NextResponse.json({ ok: false, signed: false }, { status: 500 });
  }
}
