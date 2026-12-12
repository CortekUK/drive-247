// Process a pending Stripe payment — polls Stripe to check if checkout session is paid
// Uses service role to bypass RLS

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import Stripe from "https://esm.sh/stripe@14.21.0?target=deno";
import { getConnectAccountId, getStripeClientForRecord } from "../_shared/stripe-client.ts";
import { recordKlarnaCheckout } from "../_shared/klarna.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const { checkoutSessionId } = await req.json();

    if (!checkoutSessionId) {
      return new Response(JSON.stringify({ ok: false, error: "Missing checkoutSessionId" }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log("[PROCESS-PENDING] Looking for payment with session:", checkoutSessionId);

    // Find the payment by checkout session ID
    let { data: payment, error: findError } = await supabase
      .from('payments')
      .select('id, status, rental_id, tenant_id, amount, target_categories, extension_id, platform_account, customer_id, vehicle_id')
      .eq('stripe_checkout_session_id', checkoutSessionId)
      .maybeSingle();

    // SELF-HEAL for auto-extension pay-links whose Pending payments row was never
    // persisted. auto-extend-rentals (pay-link path) creates the checkout session
    // and stamps rental_extensions.stripe_checkout_session_id, then inserts the
    // Pending payments row — but that insert was historically UNCHECKED, so a
    // silent failure left a payable session with NO payments row. When the
    // customer then paid, BOTH reconcilers (this poller + the webhook extension
    // branch) look the row up by session id, find nothing, and no-op — the
    // extension sits "approved/unpaid", the rental never rolls forward, and the
    // money is stranded (RevTek / Sabrina Jones $294.25, post UK→UAE migration).
    //
    // Recover by reconstructing the missing row from the extension record. The
    // normal paid-flow below (mark Completed -> apply-payment -> finalize_rental_extension)
    // then finalizes it. This is account-agnostic (UK or UAE) because platform_account
    // is taken from the rental the extension belongs to.
    if (!findError && !payment) {
      const { data: ext } = await supabase
        .from('rental_extensions')
        .select('id, rental_id, tenant_id, total_amount, status')
        .eq('stripe_checkout_session_id', checkoutSessionId)
        .maybeSingle();
      if (ext && ext.status !== 'paid' && ext.status !== 'active') {
        // platform_account must follow the RENTAL the charge lives on, not the
        // tenant's current model (which may have flipped UK->UAE since booking).
        const { data: rentalRow } = await supabase
          .from('rentals')
          .select('customer_id, vehicle_id, platform_account')
          .eq('id', ext.rental_id)
          .maybeSingle();
        const { data: created, error: createErr } = await supabase
          .from('payments')
          .insert({
            rental_id: ext.rental_id,
            customer_id: rentalRow?.customer_id ?? null,
            vehicle_id: rentalRow?.vehicle_id ?? null,
            tenant_id: ext.tenant_id,
            extension_id: ext.id,
            amount: ext.total_amount,
            remaining_amount: ext.total_amount,
            payment_date: new Date().toISOString().split('T')[0],
            method: 'Card',
            payment_type: 'Payment',
            status: 'Pending',
            verification_status: 'pending',
            capture_status: 'requires_capture',
            stripe_checkout_session_id: checkoutSessionId,
            booking_source: 'auto_extend',
            platform_account: rentalRow?.platform_account === 'uae' ? 'uae' : 'uk',
            target_categories: ['Extension Rental', 'Extension Tax', 'Extension Service Fee', 'Extension Add-on', 'Extension Insurance'],
          })
          .select('id, status, rental_id, tenant_id, amount, target_categories, extension_id, platform_account, customer_id, vehicle_id')
          .single();
        if (createErr) {
          console.error('[PROCESS-PENDING] extension self-heal: failed to reconstruct payments row:', createErr);
        } else {
          console.log('[PROCESS-PENDING] extension self-heal: reconstructed missing payments row', created.id, 'for extension', ext.id);
          payment = created;
        }
      }
    }

    if (findError || !payment) {
      return new Response(JSON.stringify({ ok: false, error: "Payment not found" }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (payment.status === 'Applied' || payment.status === 'Completed' || payment.status === 'Partial') {
      // Include rentalId so the booking-success page safety-net can still
      // call place-deposit-hold even when the webhook beat us to the row.
      // Without this, the alreadyProcessed branch returned no rentalId and the
      // hold never got placed for the email-link flow (R-b631e8 reproducer).
      return new Response(JSON.stringify({
        ok: true,
        status: payment.status,
        alreadyProcessed: true,
        rentalId: payment.rental_id || null,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check with Stripe if the session is actually paid
    const tenantId = payment.tenant_id;
    let stripeMode: 'test' | 'live' = 'test';
    let connectAccountId: string | null = null;

    if (tenantId) {
      const { data: tenantData } = await supabase
        .from('tenants')
        .select('stripe_mode, stripe_account_id, stripe_onboarding_complete, payment_model, own_stripe_account_id, own_stripe_test_account_id')
        .eq('id', tenantId)
        .single();

      if (tenantData) {
        stripeMode = (tenantData.stripe_mode as 'test' | 'live') || 'test';
        // Resolve the connected account for the platform the payment was
        // CREATED on (payments.platform_account), not the tenant's current model.
        connectAccountId = getConnectAccountId({
          ...tenantData,
          payment_model: payment.platform_account === 'uae' ? 'own' : 'managed',
        });
      }
    }

    const stripe = getStripeClientForRecord(payment, stripeMode);
    const stripeOptions = connectAccountId ? { stripeAccount: connectAccountId } : undefined;

    let sessionPaid = false;
    let paymentIntentId: string | null = null;
    try {
      const session = await stripe.checkout.sessions.retrieve(checkoutSessionId, stripeOptions);
      sessionPaid = session.payment_status === 'paid';
      if (sessionPaid) await recordKlarnaCheckout(supabase, stripe, session, stripeOptions);
      paymentIntentId = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id || null;
      console.log("[PROCESS-PENDING] Stripe session status:", session.payment_status, "paid:", sessionPaid);
    } catch (stripeErr: any) {
      console.error("[PROCESS-PENDING] Stripe session check failed:", stripeErr.message);
      // If we can't check Stripe, don't process — return "not paid yet"
      return new Response(JSON.stringify({ ok: false, notPaidYet: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!sessionPaid) {
      return new Response(JSON.stringify({ ok: false, notPaidYet: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log("[PROCESS-PENDING] Session is paid! Processing payment:", payment.id);

    // Update to Completed. CHECK the error — historically we didn't, which
    // masked a long-standing bug where this UPDATE silently failed (the
    // payments.paid_at column didn't exist for a while, the chk_pnl_category_valid
    // constraint didn't allow Extension* categories, and payment_apply_fifo_v2
    // didn't honor target_categories — all three triggered constraint errors
    // that rolled back this UPDATE without ever surfacing). Now if the UPDATE
    // fails, we return an explicit error so the caller (booking-success page,
    // rental-detail polling) doesn't show "Payment Received" while the row
    // is stuck in Pending.
    const { error: updateError } = await supabase
      .from('payments')
      .update({
        status: 'Completed',
        capture_status: 'captured',
        paid_at: new Date().toISOString(),
        stripe_payment_intent_id: paymentIntentId,
      })
      .eq('id', payment.id);

    if (updateError) {
      console.error("[PROCESS-PENDING] CRITICAL: failed to update payment to Completed:", updateError);
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'Stripe captured the payment but our DB update failed',
          detail: updateError.message,
          paymentId: payment.id,
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Apply payment to ledger. Pass target_categories explicitly when present
    // (defense in depth — apply-payment also reads from the payment record, but
    // an explicit pass guards against any path where the read might miss). This
    // is critical for "Add Payment on Tax row" flows: without target_categories
    // apply-payment runs universal FIFO and lands the money on Rental first.
    const targets: string[] | null = (payment as any)?.target_categories ?? null;
    const { data: applyResult, error: applyError } = await supabase.functions.invoke('apply-payment', {
      body: {
        paymentId: payment.id,
        ...(Array.isArray(targets) && targets.length > 0 ? { targetCategories: targets } : {}),
      },
    });

    if (applyError) {
      console.error("[PROCESS-PENDING] apply-payment error:", applyError);
    } else {
      console.log("[PROCESS-PENDING] apply-payment result:", applyResult?.status, "allocated:", applyResult?.allocated);
    }

    // Phase 3: if this payment funded a rental extension, finalize it atomically.
    // The RPC updates rental_extensions.status, extends rentals.end_date
    // (guarded so we never shrink), clears the legacy pending-extension flags,
    // and back-stamps payments.extension_id if missing. Idempotent.
    // Bonzah is confirmed at approval time (matches original-rental flow).
    if (payment.extension_id) {
      const { data: finalizeResult, error: finalizeError } = await supabase.rpc('finalize_rental_extension', {
        p_extension_id: payment.extension_id,
        p_payment_id: payment.id,
      });
      if (finalizeError) {
        console.error("[PROCESS-PENDING] finalize_rental_extension error:", finalizeError);
      } else {
        console.log("[PROCESS-PENDING] Extension finalized:", finalizeResult);

        // Finance Sync — enqueue extension_charge so the sync layer creates a
        // NEW invoice in Xero/Zoho (spec §8.3 says extensions always get their
        // own invoice with reference INV-<rental> / EXT-N). Non-fatal: a sync
        // enqueue failure must never break the extension-finalization flow.
        if (payment.tenant_id && payment.rental_id) {
          try {
            const { data: ext } = await supabase
              .from('rental_extensions')
              .select('id, sequence_number, total_amount, tax_amount, rental_id')
              .eq('id', payment.extension_id)
              .maybeSingle();
            const { data: tenantRow } = await supabase
              .from('tenants')
              .select('currency_code')
              .eq('id', payment.tenant_id)
              .maybeSingle();
            const totalAmount = Number(ext?.total_amount ?? payment.amount ?? 0);
            const taxAmount = Number(ext?.tax_amount ?? 0);
            if (ext && totalAmount > 0) {
              await supabase.rpc('enqueue_financial_event', {
                p_tenant_id: payment.tenant_id,
                p_event_type: 'extension_charge',
                p_amount_cents: Math.round(totalAmount * 100),
                p_tax_cents: Math.round(taxAmount * 100),
                p_currency: (tenantRow as { currency_code?: string } | null)?.currency_code ?? 'USD',
                p_rental_id: ext.rental_id,
                p_customer_id: payment.customer_id ?? null,
                p_vehicle_id: payment.vehicle_id ?? null,
                p_source_table: 'rental_extensions',
                p_source_id: ext.id,
                p_description: `Rental extension #${ext.sequence_number ?? 1}`,
                p_metadata: { extension_number: ext.sequence_number, payment_id: payment.id },
              });
            }
          } catch (err) {
            console.error('[finance-sync] enqueue extension_charge failed (non-fatal):', err);
          }
        }
      }
    }

    // Update invoice status
    if (payment.rental_id) {
      await supabase.from('invoices').update({ status: 'paid' }).eq('rental_id', payment.rental_id);

      // Legacy fallback: if extension_id wasn't stamped (pre-Phase-3 payments),
      // still clear the extension scratch fields based on target_categories.
      // Phase 3+ payments are handled by the RPC above.
      if (!payment.extension_id) {
        const hasExtensionTargets = payment.target_categories &&
          Array.isArray(payment.target_categories) &&
          payment.target_categories.some((c: string) => c.startsWith('Extension'));
        if (hasExtensionTargets) {
          await supabase.from('rentals').update({
            extension_checkout_url: null,
            extension_amount: null
          }).eq('id', payment.rental_id);
          console.log("[PROCESS-PENDING] Legacy: cleared extension checkout fields for rental:", payment.rental_id);
        }
      }
    }

    return new Response(JSON.stringify({
      ok: true,
      status: applyResult?.status || 'Completed',
      allocated: applyResult?.allocated || 0,
      rentalId: payment.rental_id || null,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: any) {
    console.error("[PROCESS-PENDING] Error:", error);
    return new Response(JSON.stringify({ ok: false, error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
