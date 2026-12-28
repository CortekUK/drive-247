// Lets go of website bookings nobody finished paying for (feat-045).
// The rule is in unpaid-booking-rules.ts. Called every minute by
// recover-pending-stripe-payments, after it has settled every card that was paid.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { getConnectAccountId, getStripeClientForRecord } from "./stripe-client.ts";
import { chargeIsUnpaid, mayLetGo, UNPAID_HOLD_MINUTES, UNPAID_MAX_AGE_HOURS, waitedLongEnough } from "./unpaid-booking-rules.ts";

/** Starts with [VOIDED], so staff are never told "Refund processed" for money that never arrived. */
const NOTE = "[VOIDED] The booking was not paid in time";

type Row = Record<string, any>;

/**
 * Cancel every open card charge of one rental at Stripe, so it can never go
 * through later. False when that is not certain: then the booking is left alone.
 */
async function closeCardForms(sb: SupabaseClient, rental: Row, nowMs: number): Promise<boolean> {
  const { data: rows, error } = await sb.from("payments").select("id, stripe_payment_intent_id, platform_account")
    .eq("rental_id", rental.id).eq("status", "Pending").not("stripe_payment_intent_id", "is", null);
  if (error) return false;
  const tenant = rental.tenants;
  const mode = tenant.stripe_mode === "live" ? "live" : "test";
  for (const row of rows ?? []) {
    const stripe = getStripeClientForRecord(row, mode);
    const account = getConnectAccountId({ ...tenant, payment_model: row.platform_account === "uae" ? "own" : "managed" });
    const options = account ? { stripeAccount: account } : undefined;
    const intent = await stripe.paymentIntents.retrieve(row.stripe_payment_intent_id, { expand: ["latest_charge"] }, options);
    if (!chargeIsUnpaid(intent.status)) return false;
    // A card refused a few minutes ago: they are still here, trying.
    const lastTry = typeof intent.latest_charge === "object" && intent.latest_charge ? intent.latest_charge.created * 1000 : 0;
    if (!waitedLongEnough([lastTry], nowMs)) return false;
    // The note goes on first: Stripe's own message about the cancelled charge can arrive before the next line.
    await sb.from("payments").update({ refund_reason: NOTE }).eq("id", row.id).eq("status", "Pending");
    try {
      if (intent.status !== "canceled") await stripe.paymentIntents.cancel(intent.id, undefined, options);
    } catch (cause) {
      // Paid in this very second, or Stripe did not answer.
      await sb.from("payments").update({ refund_reason: null }).eq("id", row.id).eq("refund_reason", NOTE);
      throw cause;
    }
    await sb.from("payments").update({ status: "Reversed", capture_status: "cancelled", remaining_amount: 0, updated_at: new Date().toISOString() })
      .eq("id", row.id).eq("status", "Pending").is("paid_at", null);
  }
  return true;
}

export async function letGoOfUnpaidBookings(sb: SupabaseClient, nowMs: number): Promise<{ released: number; errors: number }> {
  const out = { released: 0, errors: 0 };
  const { data, error } = await sb.from("rentals")
    .select(`id, rental_number, status, payment_status, approval_status, created_at,
      rental_payment_plans!inner(status, pay_way, created_by),
      tenants!inner(stripe_mode, stripe_account_id, stripe_onboarding_complete, payment_model, own_stripe_account_id, own_stripe_test_account_id, payment_provider),
      payments(status, paid_at, booking_source, payment_provider, created_at, stripe_payment_intent_id, stripe_checkout_session_id)`)
    .eq("status", "Pending").eq("payment_status", "pending")
    .eq("rental_payment_plans.status", "draft").eq("rental_payment_plans.pay_way", "card").is("rental_payment_plans.created_by", null)
    .gte("created_at", new Date(nowMs - UNPAID_MAX_AGE_HOURS * 3_600_000).toISOString())
    .lte("created_at", new Date(nowMs - UNPAID_HOLD_MINUTES * 60_000).toISOString())
    .order("created_at", { ascending: true }).limit(25);
  if (error) throw error;

  for (const rental of (data ?? []) as Row[]) {
    try {
      const plan = Array.isArray(rental.rental_payment_plans) ? rental.rental_payment_plans[0] : rental.rental_payment_plans;
      const ready = mayLetGo({
        status: rental.status,
        paymentStatus: rental.payment_status,
        approvalStatus: rental.approval_status,
        createdMs: Date.parse(rental.created_at),
        plan: { status: plan.status, payWay: plan.pay_way, madeByStaff: plan.created_by !== null },
        onSquare: rental.tenants.payment_provider === "square",
        payments: (rental.payments ?? []).map((p: Row) => ({
          status: p.status,
          paidAt: p.paid_at,
          bookingSource: p.booking_source,
          provider: p.payment_provider,
          createdMs: Date.parse(p.created_at),
          cardForm: p.stripe_payment_intent_id !== null,
          hostedPage: p.stripe_checkout_session_id !== null,
        })),
      }, nowMs);
      if (!ready || !(await closeCardForms(sb, rental, nowMs))) continue;

      // The same words the site uses when the customer leaves the page: the renter is
      // not shown a booking they were told was never made. Staff still see it.
      const { data: gone, error: cancelError } = await sb.from("rentals")
        .update({ status: "Cancelled", cancellation_reason: "customer_requested", updated_at: new Date().toISOString() })
        .eq("id", rental.id).eq("status", "Pending").eq("payment_status", "pending").select("id");
      if (cancelError) throw cancelError;
      if (gone?.length) {
        // Pay pressed in the moment between the two: close that charge as well. If it
        // was already paid, the booking is theirs again.
        if (!(await closeCardForms(sb, rental, Infinity).catch(() => false))) {
          await sb.from("rentals").update({ status: "Pending", cancellation_reason: null, updated_at: new Date().toISOString() })
            .eq("id", rental.id).eq("status", "Cancelled");
          console.error(`[unpaid] rental ${rental.id} was paid as it was let go: put back`);
          continue;
        }
        out.released++;
        console.log(`[unpaid] let go of rental ${rental.rental_number ?? rental.id}`);
      }
    } catch (cause) {
      out.errors++;
      console.error(`[unpaid] rental ${rental.id} left as it was:`, cause instanceof Error ? cause.message : cause);
    }
  }
  return out;
}
