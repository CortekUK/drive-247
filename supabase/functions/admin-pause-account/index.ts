// admin-pause-account — a Drive247 super admin pauses a company's billing
// from Rental Companies → Cancel requests → "Pause account" (22 Dec 2026).
//
// "A paused company must not be charged, in Stripe or in Drive247." Staff pick
// a company and how long: any whole number of months up to 24, or "don't
// know yet". The
// company's own pause rules (not in a free trial, not with an unpaid bill, not
// in the last 10 days before a bill) do not apply here: staff decide.
//
//   POST { tenantId, months: 1..6, openEnded?: boolean, note?: string }
//
// What happens, in this order:
//   1. Every unpaid bill on the subscription (open, or a draft about to be
//      charged) is voided, so no retry or reminder goes out during the pause.
//   2. Stripe stops collecting: pause_collection "void" until the end date, so
//      every bill raised during the pause is voided by Stripe itself.
//   3. The pause is written to tenant_subscription_pauses, so it shows in
//      Customer Management → Pausing Accounts. subscription-pause-run ends it
//      on the end date (billing back on, the days used after it charged, as
//      for every pause); "End pause" there ends it early.
//
// "Don't know yet" books the longest pause allowed, 24 months, and is marked
// open-ended in the audit row; staff end it from Pausing Accounts when the
// company comes back.
//
// Super admins only.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { getSubscriptionStripeClientForAccount } from "../_shared/subscription-stripe.ts";
import { addMonths, toYmd } from "../_shared/subscription-pause.ts";

/** Longest pause staff can book here (DB check: months 1..24, 731 days). */
const MAX_MONTHS = 24;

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
    if (!staff || staff.is_active === false) return errorResponse("Only Drive247 super admins can pause an account", 403);

    const body = await req.json().catch(() => ({})) as {
      tenantId?: string; months?: number; openEnded?: boolean; note?: string;
    };
    const tenantId = typeof body.tenantId === "string" ? body.tenantId : "";
    const openEnded = body.openEnded === true;
    const months = openEnded ? MAX_MONTHS : Number(body.months);
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
    if (!tenantId) return errorResponse("Pick a company", 400);
    if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS) {
      return errorResponse(`Pick 1 to ${MAX_MONTHS} months`, 400);
    }

    const now = new Date();
    const nowIso = now.toISOString();

    const { data: tenant } = await db.from("tenants").select("id, company_name").eq("id", tenantId).maybeSingle();
    if (!tenant) return errorResponse("No company with that id", 404);

    // A pause whose end has passed is over; close it so it never blocks this one.
    await db.from("tenant_subscription_pauses")
      .update({ status: "ended", ended_at: nowIso, updated_at: nowIso })
      .eq("tenant_id", tenantId)
      .in("status", ["scheduled", "active"])
      .lte("ends_at", nowIso);
    const { data: open } = await db.from("tenant_subscription_pauses")
      .select("id, ends_at")
      .eq("tenant_id", tenantId)
      .in("status", ["scheduled", "active"])
      .maybeSingle();
    if (open) {
      return errorResponse(`${tenant.company_name} is already paused until ${toYmd(new Date(open.ends_at))}. End that pause in Pausing Accounts first.`, 409);
    }

    const { data: sub } = await db
      .from("tenant_subscriptions")
      .select("id, stripe_subscription_id, stripe_account, stripe_mode, status, cancel_at")
      .eq("tenant_id", tenantId)
      .in("status", ["active", "trialing", "past_due"])
      .maybeSingle();
    if (!sub?.stripe_subscription_id?.startsWith("sub_")) {
      return errorResponse(`${tenant.company_name} has no running subscription to pause`, 409);
    }
    if (sub.cancel_at) {
      return errorResponse(`${tenant.company_name}'s subscription is already set to end; there is nothing to pause`, 409);
    }

    const endsAt = addMonths(now, months);
    const stripe = getSubscriptionStripeClientForAccount(
      sub.stripe_account === "uk" ? "uk" : "uae",
      sub.stripe_mode === "test" ? "test" : "live",
    );
    const subId = sub.stripe_subscription_id as string;
    const voided: string[] = [];

    try {
      // 1. Nothing unpaid is left to be collected during the pause.
      const openBills = await stripe.invoices.list({ subscription: subId, status: "open", limit: 100 });
      for (const inv of openBills.data) {
        if ((inv.amount_paid ?? 0) > 0) continue; // part-paid: left for a person
        await stripe.invoices.voidInvoice(inv.id);
        voided.push(inv.id);
      }
      const drafts = await stripe.invoices.list({ subscription: subId, status: "draft", limit: 100 });
      for (const inv of drafts.data) {
        await stripe.invoices.update(inv.id, { auto_advance: false });
        await stripe.invoices.finalizeInvoice(inv.id, { auto_advance: false });
        await stripe.invoices.voidInvoice(inv.id);
        voided.push(inv.id);
      }
      // 2. Stripe stops collecting until the end date.
      await stripe.subscriptions.update(subId, {
        pause_collection: { behavior: "void", resumes_at: Math.floor(endsAt.getTime() / 1000) },
      });
    } catch (e) {
      return jsonResponse({
        error: `Stripe refused the pause: ${(e as Error).message}. Nothing was paused; check the subscription in Stripe.`,
        voided,
      }, 502);
    }

    // 3. Drive247's side: the pause row, the subscription and the bills.
    const { data: row, error: insertError } = await db.from("tenant_subscription_pauses").insert({
      tenant_id: tenantId,
      start_date: toYmd(now),
      end_date: toYmd(endsAt),
      months,
      starts_at: nowIso,
      ends_at: endsAt.toISOString(),
      status: "active",
      stripe_status: "applied",
      stripe_attempts: 1,
      stripe_subscription_id: subId,
      requested_by: staff.id,
    }).select("id").single();
    if (insertError) {
      // Stripe is paused but the row failed: say so plainly rather than hide it.
      return jsonResponse({
        error: `Billing is paused in Stripe until ${toYmd(endsAt)}, but the pause could not be saved here (${insertError.message}). Tell the team.`,
      }, 500);
    }
    await db.from("tenant_subscriptions").update({ pause_collection: "void", updated_at: nowIso }).eq("id", sub.id);
    if (voided.length) {
      await db.from("tenant_subscription_invoices").update({ status: "void" }).in("stripe_invoice_id", voided);
    }

    await db.from("audit_logs").insert({
      action: "subscription_paused_by_staff",
      entity_type: "tenant",
      entity_id: tenantId,
      tenant_id: tenantId,
      actor_id: staff.id,
      is_super_admin_action: true,
      details: { pause_id: row.id, months, open_ended: openEnded, ends_at: endsAt.toISOString(), voided, note: note || null },
    });

    return jsonResponse({ ok: true, pauseId: row.id, endsAt: endsAt.toISOString(), months, openEnded, voided });
  } catch (e) {
    console.error("[admin-pause-account] failed:", e);
    return errorResponse((e as Error)?.message ?? String(e), 500);
  }
});
