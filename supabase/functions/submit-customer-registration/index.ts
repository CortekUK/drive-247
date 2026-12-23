import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { requestOrigin } from "../_shared/booking-site-origin.ts";
import { giveCustomerAccount } from "../_shared/customer-login.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function errorResponse(message: string, status = 400) {
  return jsonResponse({ error: message }, status);
}

interface RegistrationData {
  token: string;
  name: string;
  email: string;
  phone: string;
  verificationSessionId?: string;
  isGigDriver?: boolean;
  gigDriverImagePaths?: string[];
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body: RegistrationData = await req.json();
    const { token, name, email, phone, verificationSessionId, isGigDriver, gigDriverImagePaths } = body;

    // Validate required fields
    if (!token) return errorResponse('token is required');
    if (!name) return errorResponse('name is required');
    if (!email) return errorResponse('email is required');
    if (!phone) return errorResponse('phone is required');

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Atomic claim: update invite status from 'pending' to 'used' and return it
    // This prevents race conditions where two submissions use the same token
    const { data: invite, error: claimError } = await supabase
      .from('customer_registration_invites')
      .update({ status: 'used', completed_at: new Date().toISOString() })
      .eq('token', token)
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString())
      .select('id, tenant_id')
      .single();

    if (claimError || !invite) {
      return errorResponse('Invalid, expired, or already used invite link');
    }

    const tenantId = invite.tenant_id;

    // Check if email is globally blacklisted
    const { data: blacklisted } = await supabase
      .rpc('is_globally_blacklisted', { p_email: email.trim().toLowerCase() });

    if (blacklisted) {
      await supabase
        .from('customer_registration_invites')
        .update({ status: 'pending', completed_at: null })
        .eq('id', invite.id);
      return errorResponse('Registration cannot be completed. Please contact support.', 403);
    }

    // Check if email is in blocked_identities for this tenant
    const { data: blockedEmail } = await supabase
      .from('blocked_identities')
      .select('id')
      .eq('tenant_id', tenantId)
      .eq('identity_number', email.trim().toLowerCase())
      .eq('identity_type', 'email')
      .eq('is_active', true)
      .maybeSingle();

    if (blockedEmail) {
      await supabase
        .from('customer_registration_invites')
        .update({ status: 'pending', completed_at: null })
        .eq('id', invite.id);
      return errorResponse('Registration cannot be completed. Please contact support.', 403);
    }

    // Check duplicate email WITHIN THIS COMPANY. The unique index is
    // (email, tenant_id), not email alone: this used to search every company,
    // so a person who rents elsewhere could never register by invite here
    // (QA sheet C13.7). Case-blind, like the rest of the customer entry points.
    if (email) {
      const { data: dupEmail } = await supabase
        .from('customers')
        .select('id, name')
        .eq('tenant_id', tenantId)
        .ilike('email', email.trim().toLowerCase().replace(/[\\%_]/g, (c: string) => '\\' + c))
        .limit(1)
        .maybeSingle();

      if (dupEmail) {
        await supabase
          .from('customer_registration_invites')
          .update({ status: 'pending', completed_at: null })
          .eq('id', invite.id);
        return errorResponse('A customer with this email already exists');
      }
    }

    // Insert the customer
    const customerPayload: Record<string, unknown> = {
      tenant_id: tenantId,
      customer_type: 'Individual',
      type: 'Individual',
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      status: 'Active',
    };
    if (isGigDriver) {
      customerPayload.is_gig_driver = true;
    }

    const { data: newCustomer, error: customerError } = await supabase
      .from('customers')
      .insert(customerPayload)
      .select('id')
      .single();

    if (customerError) {
      console.error('Error creating customer:', customerError);
      // Revert invite
      await supabase
        .from('customer_registration_invites')
        .update({ status: 'pending', completed_at: null })
        .eq('id', invite.id);
      const isDuplicate = customerError.message?.includes('unique constraint') || customerError.code === '23505';
      const msg = isDuplicate ? 'A customer with this email already exists' : 'Failed to create customer. Please try again.';
      return errorResponse(msg, isDuplicate ? 400 : 500);
    }

    // Link the invite to the customer
    await supabase
      .from('customer_registration_invites')
      .update({ customer_id: newCustomer.id })
      .eq('id', invite.id);

    // Link identity verification to new customer if verificationSessionId provided
    if (verificationSessionId) {
      const { error: linkError } = await supabase
        .from('identity_verifications')
        .update({
          customer_id: newCustomer.id,
          customer_email: email.trim().toLowerCase(),
        })
        .eq('session_id', verificationSessionId)
        .eq('tenant_id', tenantId);

      if (linkError) {
        console.error('Error linking verification:', linkError);
        // Non-fatal — customer was still created
      }

      // Check if the linked verification's document number is in blocked_identities
      const { data: verification } = await supabase
        .from('identity_verifications')
        .select('document_number, review_result, status, date_of_birth')
        .eq('session_id', verificationSessionId)
        .eq('tenant_id', tenantId)
        .maybeSingle();

      // Sync the completed verification result to the new customer record.
      // Booking-flow verifications complete before the customer exists, so
      // process-ai-verification skips the customers update — do it here.
      if (verification) {
        let verificationStatus: string | null = null;
        if (verification.review_result === 'GREEN') verificationStatus = 'verified';
        else if (verification.review_result === 'RED') verificationStatus = 'rejected';
        else if (verification.status === 'pending' || verification.status === 'init') verificationStatus = 'pending';

        if (verificationStatus) {
          const customerSync: Record<string, unknown> = {
            identity_verification_status: verificationStatus,
          };
          // The newer status too: the Customers list reads that one.
          if (verificationStatus === 'verified') customerSync.verification_status = 'verified';
          // feat-024 R15 (Ghulam, 12 Dec): licence details only from a PASSED check.
          // A failed or needs-review check gives the customer its verdict and nothing else.
          if (verificationStatus === 'verified') {
            if (verification.document_number) customerSync.license_number = verification.document_number;
            if (verification.date_of_birth) customerSync.date_of_birth = verification.date_of_birth;
          }

          let { error: syncError } = await supabase
            .from('customers')
            .update(customerSync)
            .eq('id', newCustomer.id);
          // customers.license_number is unique across the whole platform, so a
          // licence already on another customer (the same person at another
          // company) refused the whole update and the verified status was lost:
          // the portal showed a just-verified customer as "Unverified" (sheet
          // C7.7). Keep the verdict; leave the licence number off.
          if (syncError?.code === '23505' && 'license_number' in customerSync) {
            delete customerSync.license_number;
            ({ error: syncError } = await supabase
              .from('customers')
              .update(customerSync)
              .eq('id', newCustomer.id));
          }
          if (syncError) console.error('Error syncing verification status to customer:', syncError);
        }
      }

      if (verification?.document_number) {
        const { data: blockedIdentity } = await supabase
          .from('blocked_identities')
          .select('id')
          .eq('tenant_id', tenantId)
          .eq('identity_number', verification.document_number)
          .eq('is_active', true)
          .maybeSingle();

        if (blockedIdentity) {
          // Block the newly created customer
          await supabase
            .from('customers')
            .update({
              is_blocked: true,
              blocked_at: new Date().toISOString(),
              blocked_reason: 'Blocked identity document detected during registration',
            })
            .eq('id', newCustomer.id);

          return errorResponse('Registration cannot be completed. Please contact support.', 403);
        }
      }
    }

    // Link gig driver images if provided
    if (isGigDriver && gigDriverImagePaths && gigDriverImagePaths.length > 0) {
      for (const imagePath of gigDriverImagePaths) {
        // Move from pending/ to proper path
        const fileName = imagePath.split('/').pop() || imagePath;
        const finalPath = `${tenantId}/${newCustomer.id}/${fileName}`;

        const { error: moveError } = await supabase.storage
          .from('gig-driver-images')
          .move(imagePath, finalPath);

        const storedPath = moveError ? imagePath : finalPath;

        const { error: imgError } = await supabase
          .from('gig_driver_images')
          .insert({
            customer_id: newCustomer.id,
            tenant_id: tenantId,
            image_url: storedPath,
            file_name: fileName,
          });

        if (imgError) {
          console.error('Error linking gig driver image:', imgError);
          // Non-fatal
        }
      }
    }

    // Their login, with a temporary password by email (feat-024 spec 08). Last, so
    // somebody blocked above never gets one. A failure does not undo the
    // registration: staff can press "Send sign-in details" on their page.
    let signInEmailed = false;
    try {
      const account = await giveCustomerAccount(supabase, {
        customerId: newCustomer.id, tenantId, source: 'invite', origin: requestOrigin(req),
      });
      signInEmailed = account.sent;
      if (!account.sent) console.error('[submit-customer-registration] sign-in details not sent:', account.reason);
    } catch (error) {
      console.error('[submit-customer-registration] login step failed:', error);
    }

    return jsonResponse({
      ok: true,
      customerId: newCustomer.id,
      signInEmailed,
    });
  } catch (error) {
    console.error('Function error:', error);
    return errorResponse(
      error instanceof Error ? error.message : 'Internal server error',
      500
    );
  }
});
