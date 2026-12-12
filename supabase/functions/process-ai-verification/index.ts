// @ts-nocheck - This is a Deno Edge Function, not Node.js TypeScript
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { signedDocumentUrl } from '../_shared/document-storage.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { driverNameMatchesDocument, isDocumentExpired } from '../_shared/secondary-driver-rules.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ProcessRequest {
  sessionId: string;
  documentFrontPath: string;
  documentBackPath?: string;
  selfiePath: string;
}

interface ProcessResponse {
  ok: boolean;
  result?: 'verified' | 'rejected' | 'review_required';
  details?: {
    ocrData: any;
    faceMatchScore: number;
    faceMatchResult: string;
  };
  error?: string;
  detail?: string;
}

/** The driver a session belongs to, or null when it is a customer's session. */
function additionalDriverId(verification: { customer_id?: string | null; external_user_id?: string | null }): string | null {
  const externalId = verification.external_user_id || '';
  if (verification.customer_id || !externalId.startsWith('additional_driver_')) return null;
  return externalId.replace(/^additional_driver_/, '');
}

/**
 * Show a check that could not finish as failed. Otherwise the driver sits on
 * "pending" forever with nobody able to clear it. Only the driver's current
 * session counts: a link that was replaced must not change their status.
 */
async function failAdditionalDriver(supabase: any, driverId: string | null, verificationId: string | undefined) {
  if (!driverId || !verificationId) return;
  const { error } = await supabase
    .from('rental_additional_drivers')
    .update({ verification_status: 'rejected' })
    .eq('id', driverId)
    .or(`identity_verification_id.eq.${verificationId},identity_verification_id.is.null`);
  if (error) console.error('[ProcessAI] could not mark additional driver failed:', error);
}

/**
 * Get public URL for a storage path
 */
function getStoragePublicUrl(supabase: any, bucket: string, path: string): string {
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

/**
 * Call the ai-document-ocr function
 */
async function callOCR(
  documentFrontUrl: string,
  documentBackUrl?: string
): Promise<{ ok: boolean; extractedData?: any; error?: string }> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  const response = await fetch(`${supabaseUrl}/functions/v1/ai-document-ocr`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${serviceKey}`
    },
    body: JSON.stringify({
      documentFrontUrl,
      documentBackUrl
    })
  });

  return await response.json();
}

/**
 * Call the ai-face-match function
 */
async function callFaceMatch(
  documentImageUrl: string,
  selfieImageUrl: string
): Promise<{ ok: boolean; similarity?: number; isMatch?: boolean; needsReview?: boolean; error?: string }> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  const response = await fetch(`${supabaseUrl}/functions/v1/ai-face-match`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${serviceKey}`
    },
    body: JSON.stringify({
      documentImageUrl,
      selfieImageUrl
    })
  });

  return await response.json();
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // Outside the try so the catch below can still fail the driver's check.
  let driverId: string | null = null;
  let failedSessionId: string | undefined;

  try {
    const { sessionId, documentFrontPath, documentBackPath, selfiePath } = await req.json() as ProcessRequest;

    if (!sessionId || !documentFrontPath || !selfiePath) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'sessionId, documentFrontPath, and selfiePath are required'
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Create Supabase client
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Verify the session exists and is pending (query by session_id, not id).
    // external_user_id is fetched too so we can detect additional-driver sessions
    // — they have customer_id=NULL and external_user_id="additional_driver_<uuid>".
    const { data: verification, error: verificationError } = await supabaseClient
      .from('identity_verifications')
      .select('id, customer_id, tenant_id, status, external_user_id')
      .eq('session_id', sessionId)
      .single();

    // Store the record ID for subsequent updates
    const recordId = verification?.id;

    if (verificationError || !verification) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'Verification session not found'
        }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    driverId = additionalDriverId(verification as any);
    failedSessionId = recordId;

    // Update status to processing
    await supabaseClient
      .from('identity_verifications')
      .update({
        status: 'processing',
        updated_at: new Date().toISOString()
      })
      .eq('id', recordId);

    // Get public URLs for the images
    const bucket = 'customer-documents';
    const documentFrontUrl = getStoragePublicUrl(supabaseClient, bucket, documentFrontPath);
    const documentBackUrl = documentBackPath
      ? getStoragePublicUrl(supabaseClient, bucket, documentBackPath)
      : undefined;
    const selfieUrl = getStoragePublicUrl(supabaseClient, bucket, selfiePath);

    console.log('Processing AI verification for session:', sessionId);

    // feat-024: the bucket is private, so the checks read short-lived signed links. What is
    // stored on the row stays the plain reference; every screen signs it when it is shown.
    const frontLink = (await signedDocumentUrl(supabaseClient, documentFrontUrl)) ?? documentFrontUrl;
    const backLink = (await signedDocumentUrl(supabaseClient, documentBackUrl)) ?? undefined;
    const selfieLink = (await signedDocumentUrl(supabaseClient, selfieUrl)) ?? selfieUrl;

    // Step 1: OCR extraction
    console.log('Step 1: Running OCR extraction...');
    const ocrResult = await callOCR(frontLink, backLink);

    if (!ocrResult.ok) {
      console.error('OCR failed:', ocrResult.error);

      await supabaseClient
        .from('identity_verifications')
        .update({
          status: 'completed',
          review_status: 'completed',
          review_result: 'RED',
          rejection_reason: `OCR extraction failed: ${ocrResult.error}`,
          ai_face_match_result: 'error',
          updated_at: new Date().toISOString()
        })
        .eq('id', recordId);
      await failAdditionalDriver(supabaseClient, driverId, recordId);

      return new Response(
        JSON.stringify({
          ok: false,
          result: 'rejected',
          error: 'Document processing failed',
          detail: ocrResult.error
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const ocrData = ocrResult.extractedData;
    console.log('OCR extraction complete:', {
      firstName: ocrData?.firstName,
      lastName: ocrData?.lastName,
      documentType: ocrData?.documentType
    });

    // Step 2: Face matching
    console.log('Step 2: Running face matching...');
    const faceResult = await callFaceMatch(frontLink, selfieLink);

    if (!faceResult.ok) {
      const faceErrorDetail = faceResult.detail || faceResult.error || 'Unknown error';
      console.error('Face match failed:', faceResult.error, faceErrorDetail);

      await supabaseClient
        .from('identity_verifications')
        .update({
          status: 'completed',
          review_status: 'completed',
          review_result: 'RED',
          rejection_reason: `Face matching failed: ${faceErrorDetail}`,
          ai_ocr_data: ocrData,
          ai_face_match_result: 'error',
          document_front_url: documentFrontUrl,
          document_back_url: documentBackUrl || null,
          selfie_image_url: selfieUrl,
          updated_at: new Date().toISOString()
        })
        .eq('id', recordId);
      await failAdditionalDriver(supabaseClient, driverId, recordId);

      return new Response(
        JSON.stringify({
          ok: false,
          result: 'rejected',
          error: 'Face verification failed',
          detail: faceErrorDetail
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Face match result:', {
      similarity: faceResult.similarity,
      isMatch: faceResult.isMatch,
      needsReview: faceResult.needsReview
    });

    // Determine final result
    let finalResult: 'verified' | 'rejected' | 'review_required';
    let reviewResult: 'GREEN' | 'RED' | 'RETRY';
    let faceMatchResultStr: 'match' | 'no_match' | 'pending';

    if (faceResult.isMatch) {
      finalResult = 'verified';
      reviewResult = 'GREEN';
      faceMatchResultStr = 'match';
    } else if (faceResult.needsReview) {
      finalResult = 'review_required';
      reviewResult = 'RETRY';
      faceMatchResultStr = 'pending';
    } else {
      finalResult = 'rejected';
      reviewResult = 'RED';
      faceMatchResultStr = 'no_match';
    }

    // A driver is not a customer: no one reviews their check by hand, so a
    // result that needs review is a failed check they can retry with a new link.
    let driverRow: { name: string; listing_only: boolean; identity_verification_id: string | null } | null = null;
    let driverFailure: string | null = null;
    if (driverId) {
      const { data, error: driverRowError } = await supabaseClient
        .from('rental_additional_drivers')
        .select('name, listing_only, identity_verification_id')
        .eq('id', driverId)
        .maybeSingle();
      if (driverRowError) console.error('[ProcessAI] additional driver lookup failed:', driverRowError);
      driverRow = data;

      if (finalResult === 'review_required') {
        finalResult = 'rejected';
        reviewResult = 'RED';
        driverFailure = 'We could not confirm that your selfie matches your document. Please try again with clearer photos.';
      } else if (finalResult === 'verified' && driverRow?.listing_only) {
        // Secondary drivers only: the face check proves the selfie matches the
        // ID, not that the ID belongs to the person the renter named.
        if (!driverNameMatchesDocument(driverRow.name, ocrData?.firstName, ocrData?.lastName)) {
          finalResult = 'rejected';
          reviewResult = 'RED';
          driverFailure = 'The name on this document does not match the name given for this driver.';
        } else if (isDocumentExpired(ocrData?.documentExpiry, new Date().toISOString().slice(0, 10))) {
          finalResult = 'rejected';
          reviewResult = 'RED';
          driverFailure = 'This document has expired.';
        }
      }
    }

    // Looked up before anything is saved: a licence on the blocked list is a failed check,
    // so its number never reaches the customer or driver (R15).
    let blockedCheck: { reason: string | null } | null = null;
    if (ocrData?.documentNumber && verification.tenant_id) {
      const { data } = await supabaseClient
        .from('blocked_identities')
        .select('reason')
        .eq('identity_number', ocrData.documentNumber)
        .eq('tenant_id', verification.tenant_id)
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();
      blockedCheck = data;
    }
    const detailsProven = finalResult === 'verified' && !blockedCheck;

    // Update verification record with all results
    const updateData: any = {
      status: 'completed',
      review_status: 'completed',
      review_result: reviewResult,
      verification_completed_at: new Date().toISOString(),
      // OCR data
      ai_ocr_data: ocrData,
      first_name: ocrData?.firstName || null,
      last_name: ocrData?.lastName || null,
      date_of_birth: ocrData?.dateOfBirth || null,
      document_type: ocrData?.documentType || null,
      document_number: ocrData?.documentNumber || null,
      document_country: ocrData?.documentCountry || null,
      document_expiry_date: ocrData?.documentExpiry || null,
      // Face match data
      ai_face_match_score: faceResult.similarity ? faceResult.similarity / 100 : null,
      ai_face_match_result: faceMatchResultStr,
      // Image URLs
      document_front_url: documentFrontUrl,
      document_back_url: documentBackUrl || null,
      selfie_image_url: selfieUrl,
      // Invalidate QR token
      qr_session_token: null,
      updated_at: new Date().toISOString()
    };

    if (finalResult === 'rejected') {
      updateData.rejection_reason = driverFailure ?? 'Face does not match document photo';
    }

    await supabaseClient
      .from('identity_verifications')
      .update(updateData)
      .eq('id', recordId);

    // Additional-driver routing: when the verification was opened by
    // send-additional-driver-invite the external_user_id is
    // "additional_driver_<uuid>" and customer_id is NULL. Update the
    // rental_additional_drivers row instead of the customers table so the
    // portal badge flips to Verified/Rejected in realtime.
    // A link that has since been replaced must not change the driver's status.
    const isCurrentSession =
      !driverRow?.identity_verification_id || driverRow.identity_verification_id === recordId;
    if (driverId && isCurrentSession) {
      let driverStatus: 'pending' | 'verified' | 'rejected' = 'pending';
      if (finalResult === 'verified') driverStatus = 'verified';
      else if (finalResult === 'rejected') driverStatus = 'rejected';
      const driverUpdate: Record<string, unknown> = {
        verification_status: driverStatus,
      };
      // R15 applies to extra drivers too: the number only from a passed check.
      if (detailsProven) driverUpdate.license_number = ocrData?.documentNumber || null;
      const { error: drvErr } = await supabaseClient
        .from('rental_additional_drivers')
        .update(driverUpdate)
        .eq('id', driverId);
      if (drvErr) {
        console.error('[ProcessAI] additional driver row update failed:', drvErr);
      } else {
        console.log('[ProcessAI] additional driver routed:', driverId, driverStatus);
      }
    }

    // Update customer status if customer_id exists
    if (verification.customer_id) {
      let customerStatus = 'pending';
      if (finalResult === 'verified') {
        customerStatus = 'verified';
      } else if (finalResult === 'rejected') {
        customerStatus = 'rejected';
      }

      const customerUpdate: Record<string, unknown> = {
        identity_verification_status: customerStatus,
      };
      // feat-024 R15: a licence number reaches the customer record only from a
      // PASSED check. A failed or review check leaves the record's number alone.
      if (detailsProven && ocrData?.documentNumber) {
        customerUpdate.license_number = ocrData.documentNumber;
      }
      // Also copy DOB from the verification — like the licence number (R15),
      // only from a PASSED check: a failed or unreadable ID must not
      // overwrite the date of birth on the record.
      if (detailsProven && ocrData?.dateOfBirth) {
        customerUpdate.date_of_birth = ocrData.dateOfBirth;
      }
      const { error: custErr } = await supabaseClient
        .from('customers')
        .update(customerUpdate)
        .eq('id', verification.customer_id);
      if (custErr) {
        // The licence-number index is platform-wide, so a person who already
        // rents from another company under the same licence made this whole
        // update fail — the verdict was dropped and the customer sat on
        // "pending" for good (QA sheet C6.5). Save the verdict regardless;
        // the number is still on the verification row.
        console.error('[ProcessAI] customer update failed, retrying without licence number:', custErr.message);
        delete customerUpdate.license_number;
        const { error: retryErr } = await supabaseClient
          .from('customers')
          .update(customerUpdate)
          .eq('id', verification.customer_id);
        if (retryErr) console.error('[ProcessAI] customer update failed again:', retryErr.message);
      }
    }

    // Check for blocked identities
    if (ocrData?.documentNumber && verification.tenant_id) {
      if (blockedCheck) {
        console.log('BLOCKED IDENTITY DETECTED:', ocrData.documentNumber);

        // Update to rejected
        await supabaseClient
          .from('identity_verifications')
          .update({
            review_result: 'RED',
            rejection_reason: `Blocked identity: ${blockedCheck.reason}`
          })
          .eq('id', recordId);

        if (verification.customer_id) {
          await supabaseClient
            .from('customers')
            .update({
              identity_verification_status: 'rejected',
              is_blocked: true,
              blocked_at: new Date().toISOString(),
              blocked_reason: `Blocked identity: ${blockedCheck.reason}`
            })
            .eq('id', verification.customer_id);
        } else if (driverId && isCurrentSession) {
          // Additional drivers don't have a `customers` row to block, but we
          // still need to flip their per-rental verification_status to rejected.
          await supabaseClient
            .from('rental_additional_drivers')
            .update({ verification_status: 'rejected' })
            .eq('id', driverId);
        }

        finalResult = 'rejected';
      }
    }

    console.log('AI verification complete:', finalResult);

    const response: ProcessResponse = {
      ok: true,
      result: finalResult,
      detail: driverFailure ?? undefined,
      details: {
        ocrData,
        faceMatchScore: faceResult.similarity || 0,
        faceMatchResult: faceMatchResultStr
      }
    };

    return new Response(
      JSON.stringify(response),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Process verification error:', error);
    await failAdditionalDriver(
      createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''),
      driverId,
      failedSessionId,
    ).catch((failError) => console.error('[ProcessAI] could not mark additional driver failed:', failError));
    return new Response(
      JSON.stringify({
        ok: false,
        error: 'Verification processing failed',
        detail: error instanceof Error ? error.message : 'Unknown error'
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
