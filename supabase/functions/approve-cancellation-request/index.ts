// approve-cancellation-request — super admin answers a company's cancellation
// request (feat-005, Ghulam's D11: cancelling stays a request a person approves).
//
// Found live on 1 Dec 2026 (findings F33): "Approved" in the request queue only
// changed the request's label. Stripe kept billing and nothing reached the
// company, and super admin had no other way to cancel.
//
//   POST { requestId, decision: "approve" | "reject" }
//
//   approve → the subscription ends at the end of the period already paid for
//             (cancel_at_period_end). No refund, no cut-off today: the company
//             keeps what it paid for. The request is marked approved, audited.
//   reject  → the request is marked rejected; the subscription is untouched.
//
// Super admin only. Works in test and live mode alike: this is the real
// cancellation path, unlike end-test-subscription.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import {
  getSubscriptionStripeMode,
  getTenantSubscriptionAccount,
  getSubscriptionStripeClientForAccount,
} from "../_shared/subscription-stripe.ts";
import { sendCancellationApprovedEmail } from "../_shared/billing-emails.ts";

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return errorResponse("Missing authorization header", 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY") ?? "");
    const { data: { user }, error: userError } = await anonClient.auth.getUser(authHeader.replace("Bearer ", ""));
    if (userError || !user) return errorResponse("Unauthorized", 401);

    const supabase = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    const { data: appUser } = await supabase
      .from("app_users").select("id, is_active, is_super_admin")
      .eq("auth_user_id", user.id).maybeSingle();
    if (!appUser?.is_active || appUser?.is_super_admin !== true) {
      return errorResponse("Only super admins can answer a cancellation request.", 403);
    }

    const body = await req.json().catch(() => ({})) as { requestId?: string; decision?: string };
    const requestId = typeof body.requestId === "string" ? body.requestId : "";
    const decision = body.decision === "approve" ? "approve" : body.decision === "reject" ? "reject" : "";
    if (!requestId || !decision) return errorResponse("requestId and decision (approve | reject) are required", 400);

    const { data: request } = await supabase
      .from("go_live_requests")
      .select("id, tenant_id, status, integration_type")
      .eq("id", requestId)
      .maybeSingle();
    if (!request || request.integration_type !== "subscription_cancellation") {
      return errorResponse("That cancellation request was not found.", 404);
    }
    if (request.status !== "pending") {
      return jsonResponse({ error: `This request is already ${request.status}.`, code: "already_answered" }, 409);
    }

    const tenantId = request.tenant_id as string;
    let endsAt: string | null = null;

    if (decision === "approve") {
      const { data: sub } = await supabase
        .from("tenant_subscriptions")
        .select("id, stripe_subscription_id, status")
        .eq("tenant_id", tenantId)
        .in("status", ["active", "trialing", "past_due"])
        .maybeSingle();
      if (!sub?.stripe_subscription_id) {
        return jsonResponse({ error: "This company has no live subscription to cancel.", code: "no_live_subscription" }, 409);
      }

      const mode = await getSubscriptionStripeMode(supabase, tenantId);
      const account = await getTenantSubscriptionAccount(supabase, tenantId);
      const stripe = getSubscriptionStripeClientForAccount(account, mode);

      // End at the end of the period already paid for. A booked pause is
      // ended first: a paused subscription cannot be left to run out.
      const updated = await stripe.subscriptions.update(sub.stripe_subscription_id, {
        cancel_at_period_end: true,
        pause_collection: "",
        metadata: { d247_cancel_request_id: requestId, d247_cancel_approved_by: appUser.id },
      } as never);
      const end = (updated as { cancel_at?: number | null; current_period_end?: number }).cancel_at
        ?? (updated as { current_period_end?: number }).current_period_end ?? null;
      endsAt = end ? new Date(end * 1000).toISOString() : null;

      // The webhook writes the same; here too so super admin sees it at once.
      await supabase.from("tenant_subscriptions").update({ cancel_at: endsAt }).eq("id", sub.id);
      // A booked pause on a subscription that is ending would act on nothing.
      await supabase
        .from("tenant_subscription_pauses")
        .update({ status: "ended" })
        .eq("tenant_id", tenantId)
        .in("status", ["scheduled", "active"]);
    }

    await supabase
      .from("go_live_requests")
      .update({ status: decision === "approve" ? "approved" : "rejected", reviewed_at: new Date().toISOString() })
      .eq("id", requestId);

    await supabase.from("audit_logs").insert({
      action: decision === "approve" ? "subscription_cancellation_approved" : "subscription_cancellation_rejected",
      tenant_id: tenantId,
      entity_type: "go_live_request",
      entity_id: requestId,
      actor_id: appUser.id,
      is_super_admin_action: true,
      details: { ends_at: endsAt },
    });

    // feat-005 D13: the company is told its cancellation is confirmed.
    if (decision === "approve") await sendCancellationApprovedEmail(supabase, tenantId, endsAt, requestId);

    return jsonResponse({ success: true, decision, endsAt });
  } catch (err) {
    console.error("[approve-cancellation-request] failed:", err);
    return errorResponse((err as { message?: string })?.message ?? "Failed", 500);
  }
});
