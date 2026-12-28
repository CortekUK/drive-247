import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { recordWebhookDelivery } from '../_shared/webhook-health.ts';
import { handleCors, jsonResponse, errorResponse } from '../_shared/cors.ts';
import { getBoldSignApiKey, getBoldSignBaseUrl, getTenantBoldSignMode } from '../_shared/boldsign-client.ts';
import type { BoldSignMode } from '../_shared/boldsign-client.ts';
import { handleIndividualEvent } from '../agreements-v2/webhook-event.ts';
import { agreementEmailSender } from '../agreements-v2/send-email.ts';
import { signingRecordEmail } from '../agreements-v2/emails.ts';
import { downloadSigningRecord } from '../agreements-v2/provider.ts';
import { bytesToBase64 } from '../agreements-v2/pdf-input.ts';
import { INDIVIDUAL_TABLE } from '../agreements-v2/tables.ts';
import { getTenantNotificationRecipient } from '../_shared/resend-service.ts';

interface BoldSignEvent {
  event: {
    eventType: string;
    eventUtcTimestamp: string;
  };
  document: {
    documentId: string;
    messageTitle: string;
    status: string;
    signerDetails: Array<{
      signerName: string;
      signerEmail: string;
      status: string;
      signedDate?: string;
    }>;
    createdDate: string;
    activityDate: string;
    expiryDate?: string;
  };
}

// Map BoldSign status to our DB document_status
function mapBoldSignStatus(eventType: string): string {
  const statusMap: Record<string, string> = {
    'Sent': 'sent',
    'Viewed': 'delivered',
    'Signed': 'signed',
    'Completed': 'completed',
    'Declined': 'declined',
    'Revoked': 'voided',
    'Expired': 'expired',
    'Reassigned': 'sent',
  };
  return statusMap[eventType] || 'pending';
}

/**
 * A SIGNED AGREEMENT NEVER BECOMES UNSIGNED AGAIN.
 *
 * BoldSign keeps sending events after a document is finished — a renter who
 * re-opens their copy raises another `Viewed`, which maps to 'delivered'. That
 * was written straight over 'completed', and the agreement went back to looking
 * unsigned: the operator chases a renter who already signed, re-sends, revokes
 * the renter's link doing it, and the renter is told to sign something BoldSign
 * will not open because it is already complete. Every loop adds an email.
 *
 * Found on Moore Luxe, 2 Oct 2026: four agreements holding an
 * `envelope_completed_at` — only ever written on completion — while their
 * status read 'delivered'. Signed on 6, 8, 12 and 19 Sep; still being chased
 * three weeks later.
 *
 * The ladder is sent → delivered → signed → completed. Anything in FINAL is the
 * end of the line: nothing moves a document out of it. Ranked statuses may only
 * move forward. An unranked incoming status (declined, voided, expired) is a
 * real outcome and is allowed from any non-final state.
 */
const STATUS_RANK: Record<string, number> = { pending: 0, sent: 1, delivered: 2, signed: 3, completed: 4 };
const FINAL_STATUSES = new Set(['completed', 'declined', 'voided', 'expired']);

function isStatusRegression(current: string | null | undefined, incoming: string): boolean {
  if (!current || current === incoming) return false;
  if (FINAL_STATUSES.has(current)) return true;
  const from = STATUS_RANK[current];
  const to = STATUS_RANK[incoming];
  if (from === undefined || to === undefined) return false;
  return to < from;
}

/**
 * The id of a customer's "agreement signed" notice, always the same one for the
 * same document and person. BoldSign sends Signed and then Completed, and the
 * booking site hands us Completed as well, so one signature came in two or three
 * times and the renter was told each time. Two calls can run side by side, so
 * the database's primary key does the refusing, not a look first.
 */
async function signedNoticeId(documentId: string, customerUserId: string): Promise<string> {
  const bytes = new TextEncoder().encode(`agreement-signed:${documentId}:${customerUserId}`);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 16);
  hash[6] = (hash[6] & 0x0f) | 0x80; // uuid version 8 (custom)
  hash[8] = (hash[8] & 0x3f) | 0x80; // uuid variant
  const hex = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function downloadSignedDocument(
  supabaseClient: ReturnType<typeof createClient>,
  documentId: string,
  apiKey: string,
  baseUrl: string
): Promise<{ success: boolean; fileUrl?: string; fileName?: string; error?: string }> {
  try {
    console.log('Downloading signed document from BoldSign for document:', documentId);

    const response = await fetch(
      `${baseUrl}/v1/document/download?documentId=${documentId}`,
      {
        headers: { 'X-API-KEY': apiKey },
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Error downloading from BoldSign:', response.status, errorText);
      return { success: false, error: `BoldSign download failed: ${response.status}` };
    }

    const pdfBlob = await response.blob();
    console.log('Document downloaded, size:', pdfBlob.size, 'bytes');

    // Upload to Supabase Storage
    const fileName = `rental-agreement-${documentId}-signed.pdf`;
    console.log('Uploading to Supabase Storage, filename:', fileName);

    const { data: uploadData, error: uploadError } = await supabaseClient.storage
      .from('customer-documents')
      .upload(fileName, pdfBlob, {
        contentType: 'application/pdf',
        upsert: true,
      });

    if (uploadError) {
      console.error('Error uploading signed document to Supabase:', uploadError);
      return { success: false, error: uploadError.message };
    }

    console.log('Upload successful, storage path:', uploadData?.path);

    // Get public URL
    const { data: urlData } = supabaseClient.storage
      .from('customer-documents')
      .getPublicUrl(fileName);

    console.log('Signed document uploaded successfully:', urlData.publicUrl);
    return { success: true, fileUrl: urlData.publicUrl, fileName };
  } catch (error) {
    console.error('Error downloading signed document:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

async function handleBoldSignWebhook(supabaseClient: ReturnType<typeof createClient>, event: BoldSignEvent) {
  try {
    const eventType = event.event.eventType;
    const documentId = event.document.documentId;

    console.log('Processing BoldSign webhook:', eventType, 'Document:', documentId);

    if (!documentId) {
      console.error('No document ID in webhook event');
      return { ok: false, error: 'Missing document ID' };
    }

    // Step 1: Look up rental_agreements by document_id (new table)
    const { data: agreement } = await supabaseClient
      .from('rental_agreements')
      .select('id, rental_id, tenant_id, agreement_type, boldsign_mode, document_status')
      .eq('document_id', documentId)
      .maybeSingle();

    let rental: any;
    let agreementType: 'original' | 'extension' = 'original';
    let agreementId: string | null = null;

    if (agreement) {
      // Found in rental_agreements table
      agreementId = agreement.id;
      agreementType = agreement.agreement_type as 'original' | 'extension';
      console.log('Found agreement:', agreementId, 'type:', agreementType);

      const { data: rentalData, error: rentalError } = await supabaseClient
        .from('rentals')
        .select('*, tenant_id, boldsign_mode, customers:customer_id(id, name, email)')
        .eq('id', agreement.rental_id)
        .single();

      if (rentalError || !rentalData) {
        console.error('Rental not found for agreement:', agreementId);
        return { ok: false, error: 'Rental not found' };
      }
      rental = rentalData;
    } else {
      // Step 2: Fallback to rentals.docusign_envelope_id (backward compat)
      console.log('Agreement not found in rental_agreements, falling back to rentals table');
      const { data: rentalData, error: rentalError } = await supabaseClient
        .from('rentals')
        .select('*, tenant_id, boldsign_mode, customers:customer_id(id, name, email)')
        .eq('docusign_envelope_id', documentId)
        .single();

      if (rentalError || !rentalData) {
        // Step 3: an agreement sent on its own, not tied to a rental. Without this
        // it stayed Pending after signing until someone reloaded the list (feat-031).
        const individual = await handleIndividualEvent(documentId, eventType, {
          client: supabaseClient as any,
          fetch: (input, init) => fetch(input, init),
          env: (key) => Deno.env.get(key) ?? undefined,
          sendEmail: agreementEmailSender(supabaseClient),
        });
        if (individual) {
          console.log('Individual agreement:', documentId, eventType, individual.status ?? individual.error);
          return individual;
        }

        // Production and staging share one BoldSign account, so each receives the
        // other's events. A document we never issued is not an error: answer 200 so
        // BoldSign does not retry it or switch the webhook off (feat-031 Q3).
        console.log('Document not issued here, ignored:', documentId);
        return { ok: true, ignored: 'unknown_document' } as any;
      }
      rental = rentalData;
    }

    console.log('Found rental:', rental.id, 'Event:', eventType, 'Agreement type:', agreementType);

    const mappedStatus = mapBoldSignStatus(eventType);

    // Always update rental_agreements row if we have one — unless the event
    // would walk a finished agreement backwards. See isStatusRegression.
    if (agreementId && isStatusRegression(agreement?.document_status as string | null, mappedStatus)) {
      console.log(
        `Ignoring '${eventType}' for agreement ${agreementId}: it would move ` +
          `${agreement?.document_status} back to ${mappedStatus}`,
      );
    } else if (agreementId) {
      const agreementUpdate: Record<string, unknown> = {
        document_status: mappedStatus,
      };
      if (mappedStatus === 'completed') {
        agreementUpdate.envelope_completed_at = new Date().toISOString();
      }

      // Download signed document for completed agreements (both original and extension)
      if (mappedStatus === 'completed') {
        const resolvedMode = await resolveMode(supabaseClient, agreement, rental);
        const downloadResult = await downloadAndStore(supabaseClient, documentId, resolvedMode, rental, agreementType);
        if (downloadResult.docRecordId) {
          agreementUpdate.signed_document_id = downloadResult.docRecordId;
        }
      }

      await supabaseClient
        .from('rental_agreements')
        .update(agreementUpdate)
        .eq('id', agreementId);
    }

    // A document the rental no longer points at: "Resend agreement" creates a
    // new document and revokes the old one, and the old one's Revoked event
    // arrives a minute later. Letting it through marked the rental 'voided'
    // while the new document was still out for signature — and 'voided' is
    // final, so the new document's own events (signed, completed) were then
    // ignored at the rental level, and the customer portal offered no way to
    // sign (Moore Luxe R-65d560, 8 Oct). Its rental_agreements row is updated
    // above; the rental follows only its current document.
    const superseded =
      agreementType === 'original' &&
      !!rental?.docusign_envelope_id &&
      rental.docusign_envelope_id !== documentId;
    if (superseded) {
      console.log(
        `Ignoring '${eventType}' for rental ${rental.id}: document ${documentId} was replaced by ${rental.docusign_envelope_id}`,
      );
    } else if (agreementType === 'original' && isStatusRegression(rental?.document_status as string | null, mappedStatus)) {
      console.log(
        `Ignoring '${eventType}' for rental ${rental.id}: it would move ` +
          `${rental?.document_status} back to ${mappedStatus}`,
      );
    } else if (agreementType === 'original') {
      const rentalUpdate: Record<string, unknown> = {
        document_status: mappedStatus,
      };

      if (mappedStatus === 'completed') {
        // IMPORTANT: do NOT flip rental.status to 'Active' or vehicle.status
        // to 'Rented' here. Signing the agreement is not the same as the
        // customer taking possession of the keys. The rental remains
        // 'Pending' (and the vehicle stays 'Available') until the operator
        // marks the key handover complete via the rental detail page, which
        // is what `use-key-handover.ts → markKeyHanded("giving")` (and the
        // `syncStatusToActive` useEffect in rentals/[id]/page.tsx) are wired
        // to do. Activating on signed-only would call the car
        // out before the customer had it.

        // Download signed doc if not already done via agreement path
        if (!agreementId) {
          const resolvedMode = await resolveMode(supabaseClient, null, rental);
          const downloadResult = await downloadAndStore(supabaseClient, documentId, resolvedMode, rental, 'original');
          if (downloadResult.docRecordId) {
            rentalUpdate.signed_document_id = downloadResult.docRecordId;
            rentalUpdate.envelope_completed_at = new Date().toISOString();
          }
        } else {
          // Copy signed_document_id from agreement update
          const { data: updatedAgreement } = await supabaseClient
            .from('rental_agreements')
            .select('signed_document_id, envelope_completed_at')
            .eq('id', agreementId)
            .single();
          if (updatedAgreement?.signed_document_id) {
            rentalUpdate.signed_document_id = updatedAgreement.signed_document_id;
            rentalUpdate.envelope_completed_at = updatedAgreement.envelope_completed_at;
          }
        }
      }

      const { error: updateError } = await supabaseClient
        .from('rentals')
        .update(rentalUpdate)
        .eq('id', rental.id);

      if (updateError) {
        console.error('Error updating rental:', updateError);
        return { ok: false, error: updateError.message };
      }
    }
    // For extension agreements: do NOT change rental status or vehicle status

    // Sync additional driver signing status. BoldSign sends one webhook per
    // signer event AND a final "Completed" event when all signers have
    // signed. We match each signerDetails[i] back to a rental_additional_drivers
    // row by email and update its signing_status accordingly. We only act on
    // signers other than the primary customer (whose status is captured by
    // the rental-level document_status above).
    try {
      // `payload` is not a binding in this scope -- the handler's parameter is
      // `event` (see handleBoldSignWebhook(supabaseClient, event) above). This
      // threw ReferenceError on EVERY webhook callback, so the whole block was
      // dead: additional drivers' signing_status has never been synced from
      // BoldSign. The catch below swallowed it into a warning, which is why it
      // ran unnoticed -- it appears in the logs after every agreement send.
      const signerDetails = (event as any)?.document?.signerDetails as Array<{
        signerEmail?: string;
        signerName?: string;
        status?: string;
      }> | undefined;
      const primaryEmail = (rental as any).customers?.email?.toLowerCase();
      if (Array.isArray(signerDetails) && signerDetails.length > 1) {
        for (const s of signerDetails) {
          const email = s.signerEmail?.toLowerCase();
          if (!email || email === primaryEmail) continue;
          let driverStatus: 'sent' | 'signed' | 'declined' | null = null;
          const sigStatus = (s.status || '').toLowerCase();
          if (sigStatus.includes('signed') || sigStatus.includes('completed')) driverStatus = 'signed';
          else if (sigStatus.includes('declined') || sigStatus.includes('revoked')) driverStatus = 'declined';
          else if (sigStatus.includes('sent') || sigStatus.includes('viewed')) driverStatus = 'sent';
          if (!driverStatus) continue;
          const update: Record<string, unknown> = { signing_status: driverStatus };
          if (driverStatus === 'signed') update.signed_at = new Date().toISOString();
          await supabaseClient
            .from('rental_additional_drivers')
            .update(update)
            .eq('rental_id', rental.id)
            .eq('boldsign_signer_email', s.signerEmail);
        }
      }
    } catch (signerSyncErr) {
      console.warn('Additional driver signing status sync failed:', signerSyncErr);
    }

    // Send customer notification when agreement is signed or completed. Not for
    // a document already voided, declined or expired: a late event for one told
    // the renter it was signed.
    const endedUnsigned = ['voided', 'declined', 'expired'].includes(String(agreement?.document_status));
    if (!endedUnsigned && (mappedStatus === 'signed' || mappedStatus === 'completed')) {
      try {
        const { data: customerUser } = await supabaseClient
          .from('customer_users')
          .select('id')
          .eq('customer_id', rental.customer_id)
          .eq('tenant_id', rental.tenant_id)
          .maybeSingle();

        if (customerUser?.id) {
          // Fetch tenant name for the notification message
          const { data: tenantData } = await supabaseClient
            .from('tenants')
            .select('company_name, app_name')
            .eq('id', rental.tenant_id)
            .single();

          const companyName = tenantData?.company_name || tenantData?.app_name || 'Drive 247';

          const { error: noticeError } = await supabaseClient
            .from('customer_notifications')
            .insert({
              id: await signedNoticeId(documentId, customerUser.id),
              customer_user_id: customerUser.id,
              tenant_id: rental.tenant_id,
              title: 'Rental Agreement Signed',
              message: `Your rental agreement with ${companyName} has been successfully signed. You can view and download it from your Agreements page.`,
              type: 'agreement',
              link: '/portal/agreements',
              metadata: { rental_id: rental.id, document_id: documentId },
            });
          // 23505: this signature was already told to them.
          if (noticeError && noticeError.code !== '23505') {
            console.warn('Failed to create agreement signed notification:', noticeError);
          } else if (!noticeError) {
            console.log('Agreement signed notification sent to customer:', customerUser.id);
          }
        }
      } catch (notifErr) {
        console.warn('Failed to create agreement signed notification:', notifErr);
      }
    }

    console.log('Successfully processed webhook for rental:', rental.id, 'agreement type:', agreementType);
    return { ok: true };
  } catch (error) {
    console.error('Error handling webhook:', error);
    return { ok: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

/**
 * Email the rental company the signing record of an agreement just completed
 * (Ghulam, 19 Dec 2026). One email per document: the idempotency key refuses a
 * repeated message. A failure never fails the webhook; the same record can be
 * downloaded from the Agreements page.
 */
async function emailSigningRecord(client: ReturnType<typeof createClient>, documentId: string): Promise<void> {
  const { data: rental } = await client
    .from('rental_agreements')
    .select('tenant_id, agreement_type, boldsign_mode, rentals!rental_agreements_rental_id_fkey(rental_number, customers!rentals_customer_id_fkey(name))')
    .eq('document_id', documentId)
    .maybeSingle();
  const { data: individual } = rental
    ? { data: null }
    : await client.from(INDIVIDUAL_TABLE).select('tenant_id, title, recipient_name, boldsign_mode').eq('document_id', documentId).maybeSingle();
  const row = (rental ?? individual) as any;
  if (!row) return;

  const to = await getTenantNotificationRecipient(client, row.tenant_id);
  if (!to) return;
  const mode: BoldSignMode =
    row.boldsign_mode === 'test' || row.boldsign_mode === 'live' ? row.boldsign_mode : await getTenantBoldSignMode(client, row.tenant_id);
  const record = await downloadSigningRecord(documentId, getBoldSignApiKey(mode), {
    fetch: (input, init) => fetch(input, init),
    env: (key) => Deno.env.get(key) ?? undefined,
  });
  if (!record.ok) throw new Error(`BoldSign signing record failed: ${record.status}`);

  const title = rental
    ? [row.agreement_type === 'extension' ? 'Extension agreement' : 'Rental agreement', row.rentals?.rental_number].filter(Boolean).join(' ')
    : String(row.title ?? 'Agreement');
  const sent = await agreementEmailSender(client)(row.tenant_id, signingRecordEmail({
    documentId,
    to,
    customerName: String((rental ? row.rentals?.customers?.name : row.recipient_name) ?? ''),
    title,
    pdfBase64: bytesToBase64(new Uint8Array(await record.arrayBuffer())),
  }));
  if (!sent.ok) throw new Error(sent.error ?? 'The signing record email was not sent');
}

// Helper: resolve BoldSign mode from agreement/rental/tenant
async function resolveMode(
  supabaseClient: ReturnType<typeof createClient>,
  agreement: { boldsign_mode: string | null } | null,
  rental: any
): Promise<BoldSignMode> {
  let mode: BoldSignMode = (agreement?.boldsign_mode as BoldSignMode) || (rental.boldsign_mode as BoldSignMode) || 'test';
  if (!mode || mode === ('test' as any)) {
    if (rental.tenant_id) {
      mode = await getTenantBoldSignMode(supabaseClient, rental.tenant_id);
    }
  }
  return mode;
}

// Helper: download signed PDF, store in customer_documents, return record ID
async function downloadAndStore(
  supabaseClient: ReturnType<typeof createClient>,
  documentId: string,
  boldsignMode: BoldSignMode,
  rental: any,
  agreementType: string
): Promise<{ docRecordId?: string }> {
  let BOLDSIGN_API_KEY: string;
  try {
    BOLDSIGN_API_KEY = getBoldSignApiKey(boldsignMode);
  } catch {
    console.error('BoldSign API key not configured for mode:', boldsignMode);
    return {};
  }
  const BOLDSIGN_BASE_URL = getBoldSignBaseUrl();

  const downloadResult = await downloadSignedDocument(
    supabaseClient,
    documentId,
    BOLDSIGN_API_KEY,
    BOLDSIGN_BASE_URL
  );

  if (downloadResult.success && downloadResult.fileUrl) {
    console.log('Creating customer_documents record...');
    const docLabel = agreementType === 'extension' ? 'Extension Agreement' : 'Rental Agreement';

    const { data: docRecord, error: docError } = await supabaseClient
      .from('customer_documents')
      .insert({
        customer_id: rental.customer_id,
        document_type: 'Other',
        document_name: `Signed ${docLabel} - ${rental.customers?.name || 'Customer'}`,
        file_url: downloadResult.fileUrl,
        file_name: downloadResult.fileName || `rental-agreement-${documentId}-signed.pdf`,
        mime_type: 'application/pdf',
        verified: true,
        status: 'Active',
        tenant_id: rental.tenant_id,
      })
      .select()
      .single();

    if (docError) {
      console.error('Error creating document record:', docError);
      return {};
    }
    console.log('Created document record:', docRecord.id);
    return { docRecordId: docRecord.id };
  }

  console.error('Failed to download signed document:', downloadResult.error);
  return {};
}

Deno.serve(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

    const rawBody = await req.text();
    let event: BoldSignEvent;
    try {
      event = JSON.parse(rawBody) as BoldSignEvent;
    } catch {
      console.error('Failed to parse webhook body as JSON. Body starts with:', rawBody.substring(0, 200));
      // Fail-open health record — see _shared/webhook-health.ts. This endpoint
      // performs NO sender verification, so unparseable bodies are expected
      // traffic from scanners and the rate is itself the signal worth watching.
      await recordWebhookDelivery(supabaseClient, {
        platform: 'boldsign', outcome: 'rejected_malformed',
        httpStatus: 200, failureCode: 'invalid_json',
      });
      return jsonResponse({ ok: false, error: 'Invalid JSON payload' });
    }

    console.log('Received BoldSign webhook event:', {
      eventType: event.event?.eventType,
      documentId: event.document?.documentId,
      status: event.document?.status,
    });

    if (!event.document?.documentId) {
      console.error('No document ID in webhook payload');
      await recordWebhookDelivery(supabaseClient, {
        platform: 'boldsign', outcome: 'rejected_malformed',
        eventType: event.event?.eventType, httpStatus: 200,
        failureCode: 'no_document_id',
      });
      return jsonResponse({ ok: false, error: 'No document ID in payload' });
    }

    const result = await handleBoldSignWebhook(supabaseClient, event);
    if (result.ok && event.event?.eventType === 'Completed') {
      await emailSigningRecord(supabaseClient, event.document.documentId).catch((e) =>
        console.error('Signing record email:', e instanceof Error ? e.message : e),
      );
    }

    await recordWebhookDelivery(supabaseClient, {
      platform: 'boldsign',
      outcome: result.ok ? 'handled' : 'failed',
      eventId: event.document?.documentId,
      eventType: event.event?.eventType,
      httpStatus: result.ok ? 200 : 400,
      failureCode: result.ok ? null : 'handler_reported_failure',
    });
    return jsonResponse(result, result.ok ? 200 : 400);
  } catch (error) {
    console.error('Webhook function error:', error);
    // `supabaseClient` is block-scoped to the try above, so build one here.
    try {
      const healthClient = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      );
      await recordWebhookDelivery(healthClient, {
        platform: 'boldsign', outcome: 'failed',
        httpStatus: 500, failureCode: 'handler_threw',
      });
    } catch { /* never let observability change the response */ }
    return errorResponse(
      error instanceof Error ? error.message : 'Internal server error',
      500
    );
  }
});
