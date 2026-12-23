// admin-cancel-subscription — a Drive247 super admin cancels a company's
// subscription from Rental Companies → Cancel requests (22 Dec 2026).
//
// "Who is cancelled must not be charged, in Drive or in Stripe." Cancelling
// used to be an approve button that only ended the plan at the end of the
// period, and a cancellation asked for by text or WhatsApp had no button at
// all, so companies that had left kept getting bills (Hezkee, Chloe's).
//
//   POST { tenantId, when: "now" | "period_end", requestId?, reason? }
//
//   now        → the Stripe subscription is cancelled today. Every unpaid bill
//                on it (open, or a draft about to be charged) is voided, so no
//                retry, reminder or charge goes out. Nothing is refunded.
//   period_end → the subscription ends at the end of the period already paid
//                for (cancel_at_period_end); no further bill is raised.
//
// Either way our rows say the same at once (the webhook writes it again),
// any booked pause is ended, the company's waiting cancel requests are marked
// approved (or one is created, for a request that came by text), an audit row
// is written and the company gets the "cancellation confirmed" email.
//
// Super admins only. Works on both Stripe accounts and in test or live mode.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { getSubscriptionStripeClientForAccount } from "../_shared/subscription-stripe.ts";
import { sendCancellationApprovedEmail } from "../_shared/billing-emails.ts";

const LIVE = ["active", "trialing", "past_due", "unpaid", "paused", "incomplete"];

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return errorResponse("Missing authorization header", 401);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: { user }, error: userError } = await db.auth.getUser(authHeader.replace("Bearer ", ""));
    if (userError || !user) return errorResponse("Unauthorized", 401);

    const { data: staff } = await db
      .from("app_users")
      .select("id, is_super_admin, is_active")
      .eq("auth_user_id", user.id)
      .eq("is_super_admin", true)
      .maybeSingle();
    if (!staff || staff.is_active === false) return errorResponse("Only Drive247 super admins can cancel a subscription", 403);

    const body = await req.json().catch(() => ({})) as {
      tenantId?: string; when?: string; requestId?: string; reason?: string;
    };
    const tenantId = typeof body.tenantId === "string" ? body.tenantId : "";
    const when = body.when === "period_end" ? "period_end" : body.when === "now" ? "now" : "";
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
    if (!tenantId || !when) return errorResponse("tenantId and when (now | period_end) are required", 400);

    const { data: tenant } = await db.from("tenants").select("id, company_name").eq("id", tenantId).maybeSingle();
    if (!tenant) return errorResponse("No company with that id", 404);

    const { data: subs } = await db
      .from("tenant_subscriptions")
      .select("id, stripe_subscription_id, stripe_account, stripe_mode, status")
      .eq("tenant_id", tenantId)
      .in("status", LIVE);
    const live = (subs ?? []).filter((s) => typeof s.stripe_subscription_id === "string" && s.stripe_subscription_id.startsWith("sub_"));
    if (!live.length) {
      return jsonResponse({ error: `${tenant.company_name} has no subscription that is still running.`, code: "no_live_subscription" }, 409);
    }

    const nowIso = new Date().toISOString();
    let endsAt: string | null = null;
    const done: Array<Record<string, unknown>> = [];

    for (const row of live) {
      const subId = row.stripe_subscription_id as string;
      const stripe = getSubscriptionStripeClientForAccount(row.stripe_account === "uk" ? "uk" : "uae", row.stripe_mode === "test" ? "test" : "live");
      const voided: string[] = [];
      try {
        if (when === "now") {
          // Unpaid bills first, so nothing is charged between the two calls.
          const open = await stripe.invoices.list({ subscription: subId, status: "open", limit: 100 });
          for (const inv of open.data) {
            if ((inv.amount_paid ?? 0) > 0) continue; // part-paid: left for a person
            await stripe.invoices.voidInvoice(inv.id);
            voided.push(inv.id);
          }
          // A subscription's draft cannot be deleted; finalise it quietly, then void it.
          const drafts = await stripe.invoices.list({ subscription: subId, status: "draft", limit: 100 });
          for (const inv of drafts.data) {
            await stripe.invoices.update(inv.id, { auto_advance: false });
            await stripe.invoices.finalizeInvoice(inv.id, { auto_advance: false });
            await stripe.invoices.voidInvoice(inv.id);
            voided.push(inv.id);
          }
          const c = await stripe.subscriptions.cancel(subId, {
            invoice_now: false,
            prorate: false,
            cancellation_details: reason ? { comment: reason } : undefined,
          } as never);
          endsAt = c.ended_at ? new Date(c.ended_at * 1000).toISOString() : nowIso;
          await db.from("tenant_subscriptions").update({
            status: "canceled",
            canceled_at: nowIso,
            ended_at: endsAt,
            pause_collection: null,
            cancellation_comment: reason || null,
            updated_at: nowIso,
          }).eq("id", row.id);
        } else {
          const u = await stripe.subscriptions.update(subId, {
            cancel_at_period_end: true,
            pause_collection: "",
            cancellation_details: reason ? { comment: reason } : undefined,
          } as never) as { cancel_at?: number | null; items?: { data?: Array<{ current_period_end?: number }> } };
          const end = u.cancel_at ?? u.items?.data?.[0]?.current_period_end ?? null;
          endsAt = end ? new Date(end * 1000).toISOString() : null;
          await db.from("tenant_subscriptions").update({
            cancel_at: endsAt,
            pause_collection: null,
            cancellation_comment: reason || null,
            updated_at: nowIso,
          }).eq("id", row.id);
        }
        if (voided.length) {
          await db.from("tenant_subscription_invoices").update({ status: "void" }).in("stripe_invoice_id", voided);
        }
        done.push({ subscription: subId, when, voided, endsAt });
      } catch (e) {
        return jsonResponse({
          error: `Stripe refused the change for ${subId}: ${(e as Error).message}. Check it in Stripe before trying again.`,
          done,
        }, 502);
      }
    }

    // A booked or running pause would act on a subscription that is ending.
    await db.from("tenant_subscription_pauses")
      .update({ status: "ended", ended_at: nowIso, ended_by: staff.id, updated_at: nowIso })
      .eq("tenant_id", tenantId)
      .in("status", ["scheduled", "active"]);

    // Close the company's waiting requests; a request that came by text gets one now.
    let requestId = typeof body.requestId === "string" && body.requestId ? body.requestId : "";
    const { data: waiting } = await db
      .from("go_live_requests")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("integration_type", "subscription_cancellation")
      .eq("status", "pending");
    const ids = (waiting ?? []).map((w) => w.id as string);
    if (ids.length) {
      await db.from("go_live_requests")
        .update({ status: "approved", reviewed_at: nowIso, reviewed_by: staff.id, admin_note: reason || null, updated_at: nowIso })
        .in("id", ids);
      if (!requestId) requestId = ids[0];
    } else if (!requestId) {
      const { data: created } = await db.from("go_live_requests").insert({
        tenant_id: tenantId,
        // requested_by cannot be empty: the staff member who took the request.
        requested_by: staff.id,
        integration_type: "subscription_cancellation",
        status: "approved",
        note: "CANCELLATION — asked outside the portal (by text, call or email)",
        admin_note: reason || null,
        reviewed_at: nowIso,
        reviewed_by: staff.id,
      }).select("id").maybeSingle();
      requestId = (created?.id as string) ?? crypto.randomUUID();
    }

    await db.from("audit_logs").insert({
      action: "subscription_canceled",
      entity_type: "tenant",
      entity_id: tenantId,
      tenant_id: tenantId,
      actor_id: staff.id,
      is_super_admin_action: true,
      details: { when, reason: reason || null, request_id: requestId, subscriptions: done },
    });

    await sendCancellationApprovedEmail(db, tenantId, endsAt, requestId);

    return jsonResponse({ ok: true, when, endsAt, subscriptions: done });
  } catch (e) {
    console.error("[admin-cancel-subscription] failed:", e);
    return errorResponse((e as Error)?.message ?? String(e), 500);
  }
});
