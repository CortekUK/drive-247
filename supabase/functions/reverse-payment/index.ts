import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { hasProcessorHandle } from "../_shared/payments/predicates.ts";
import { planRefundClearing } from "../_shared/reverse-refund-rules.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface ReversePaymentRequest {
  paymentId: string;
  reason: string;
  reversedBy?: string;
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const { paymentId, reason, reversedBy }: ReversePaymentRequest = await req.json();

    if (!paymentId) {
      return new Response(
        JSON.stringify({ success: false, error: "Payment ID is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!reason || reason.trim().length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: "Reversal reason is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log("Reversing payment:", paymentId, "Reason:", reason);

    // 1. Get the payment details
    const { data: payment, error: paymentError } = await supabase
      .from("payments")
      .select("*")
      .eq("id", paymentId)
      .single();

    if (paymentError || !payment) {
      console.error("Payment not found:", paymentError);
      return new Response(
        JSON.stringify({ success: false, error: "Payment not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 2. Validate payment can be reversed
    //
    // Reversal is a BOOK-KEEPING correction for a payment that was recorded by
    // hand: it rewrites the ledger and moves no money. Anything a processor
    // touched must go through refund instead, so the money actually comes back.
    //
    // This used to test `stripe_payment_intent_id` alone. That was the same
    // question while Stripe was the only rail, but the live
    // `payments_provider_handle_exclusivity_check` forbids a Square row from
    // carrying any stripe_* handle — so every genuine Square charge read as
    // "manual" and was reversible from one click, silently detaching the ledger
    // from money still sitting at Square. See hasProcessorHandle() for why the
    // widening cannot change the answer for a Stripe row.
    if (hasProcessorHandle(payment)) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Cannot reverse a card payment. Use refund instead."
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Cannot reverse already refunded payments
    if (payment.refund_status === 'completed' || payment.refund_status === 'processing') {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Cannot reverse a payment that has already been refunded"
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check if payment has a reversal note (already reversed)
    if (payment.refund_reason?.includes('[REVERSED]')) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "This payment has already been reversed"
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log("Payment details:", {
      id: payment.id,
      amount: payment.amount,
      status: payment.status,
      customer_id: payment.customer_id,
      rental_id: payment.rental_id
    });

    // 3. Get all payment applications for this payment
    const { data: applications, error: appError } = await supabase
      .from("payment_applications")
      .select("id, charge_entry_id, amount_applied")
      .eq("payment_id", paymentId);

    if (appError) {
      console.error("Error fetching payment applications:", appError);
      return new Response(
        JSON.stringify({ success: false, error: "Failed to fetch payment allocations" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log("Found", applications?.length || 0, "payment applications to reverse");

    // 3b. Clear any refund that was only written down against this payment.
    // If the payment never happened, neither did its refund; left behind, it
    // makes an unpaid charge read "Refunded" and blocks collecting it. This runs
    // BEFORE anything else changes, so a failure here leaves the payment as it
    // was and Reverse can simply be pressed again.
    let refundCleared = 0;
    let refundLeft = 0;
    if (payment.rental_id && applications && applications.length > 0) {
      const { data: entries, error: entriesError } = await supabase
        .from("ledger_entries")
        .select("id, type, category, extension_id, amount, reference, created_at")
        .eq("rental_id", payment.rental_id)
        .in("type", ["Charge", "Refund"]);
      if (entriesError) throw new Error(`Could not read the rental's refunds: ${entriesError.message}`);

      const groupOf = (e: any) => `${e.category}|${e.extension_id ?? ""}`;
      const refundsByGroup = new Map<string, any[]>();
      const groupByCharge = new Map<string, string>();
      for (const e of entries || []) {
        if (e.type === "Charge") groupByCharge.set(e.id, groupOf(e));
        else refundsByGroup.set(groupOf(e), [...(refundsByGroup.get(groupOf(e)) || []), e]);
      }

      if (refundsByGroup.size > 0) {
        const { data: allApplications, error: allAppsError } = await supabase
          .from("payment_applications")
          .select("payment_id, charge_entry_id, amount_applied")
          .in("charge_entry_id", [...groupByCharge.keys()]);
        if (allAppsError) throw new Error(`Could not read the rental's payments: ${allAppsError.message}`);

        for (const [group, refunds] of refundsByGroup) {
          const paid = (allApplications || []).filter((a: any) => groupByCharge.get(a.charge_entry_id) === group);
          const sum = (rows: any[]) => rows.reduce((t, a) => t + Number(a.amount_applied || 0), 0);
          const byThis = sum(paid.filter((a: any) => a.payment_id === paymentId));
          if (byThis <= 0) continue;

          const plan = planRefundClearing(byThis, sum(paid.filter((a: any) => a.payment_id !== paymentId)), refunds);
          if (plan.remove.length > 0) {
            const { error } = await supabase.from("ledger_entries").delete().in("id", plan.remove).eq("type", "Refund");
            if (error) throw new Error(`Could not clear the refund: ${error.message}`);
          }
          for (const row of plan.reduce) {
            const { error } = await supabase
              .from("ledger_entries")
              .update({ amount: row.amount, updated_at: new Date().toISOString() })
              .eq("id", row.id)
              .eq("type", "Refund");
            if (error) throw new Error(`Could not clear the refund: ${error.message}`);
          }
          refundCleared += plan.cleared;
          refundLeft += plan.left;
        }
      }
      console.log("Refunds cleared with this payment:", refundCleared, "left in place:", refundLeft);
    }

    // 4. Restore remaining_amount on each charge that was paid
    if (applications && applications.length > 0) {
      for (const app of applications) {
        // Get current charge
        const { data: charge, error: chargeError } = await supabase
          .from("ledger_entries")
          .select("id, remaining_amount, amount, type")
          .eq("id", app.charge_entry_id)
          .single();

        if (chargeError) {
          console.error("Error fetching charge:", chargeError);
          continue;
        }

        if (charge) {
          // Restore the remaining amount
          const newRemainingAmount = (charge.remaining_amount || 0) + app.amount_applied;

          console.log(`Restoring charge ${charge.id}: remaining ${charge.remaining_amount} + applied ${app.amount_applied} = ${newRemainingAmount}`);

          const { error: updateError } = await supabase
            .from("ledger_entries")
            .update({
              remaining_amount: newRemainingAmount,
              updated_at: new Date().toISOString()
            })
            .eq("id", app.charge_entry_id);

          if (updateError) {
            console.error("Error restoring charge remaining_amount:", updateError);
          }
        }
      }

      // 5. Delete payment applications
      const { error: deleteAppError } = await supabase
        .from("payment_applications")
        .delete()
        .eq("payment_id", paymentId);

      if (deleteAppError) {
        console.error("Error deleting payment applications:", deleteAppError);
      } else {
        console.log("Deleted payment applications");
      }
    }

    // 6. Delete P&L revenue entries created by this payment
    // These entries have source_ref like "{paymentId}_{chargeId}"
    const { data: pnlEntries, error: pnlError } = await supabase
      .from("pnl_entries")
      .select("id")
      .eq("payment_id", paymentId);

    if (!pnlError && pnlEntries && pnlEntries.length > 0) {
      const { error: deletePnlError } = await supabase
        .from("pnl_entries")
        .delete()
        .eq("payment_id", paymentId);

      if (deletePnlError) {
        console.error("Error deleting P&L entries:", deletePnlError);
      } else {
        console.log("Deleted", pnlEntries.length, "P&L entries");
      }
    }

    // 7. Remove the payment's own ledger entry, as Undo does. This used to insert
    // an offsetting 'Adjustment' row instead, which the database always refused
    // (that type is not allowed, and payment_id is unique), so the reversed money
    // stayed counted as paid. The payments row stays, marked Reversed, as history.
    const { error: ledgerError } = await supabase
      .from("ledger_entries")
      .delete()
      .eq("payment_id", paymentId)
      .eq("type", "Payment");
    if (ledgerError) throw new Error(`Could not remove the payment entry: ${ledgerError.message}`);

    // 8. Update the payment record
    const { error: updatePaymentError } = await supabase
      .from("payments")
      .update({
        status: "Reversed",
        remaining_amount: 0, // No longer has any allocation
        refund_reason: `[REVERSED] ${reason}`,
        refund_processed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", paymentId);

    if (updatePaymentError) {
      console.error("Error updating payment status:", updatePaymentError);
      return new Response(
        JSON.stringify({ success: false, error: "Failed to update payment status" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log("Payment reversed successfully");

    return new Response(
      JSON.stringify({
        success: true,
        message: "Payment reversed successfully",
        details: {
          paymentId,
          amount: payment.amount,
          applicationsReversed: applications?.length || 0,
          refundCleared,
          refundLeft,
          reason,
        }
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error: any) {
    console.error("Reverse payment error:", error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
