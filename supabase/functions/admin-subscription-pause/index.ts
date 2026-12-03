// admin-subscription-pause — Drive247 staff book or cancel a pause for a company.
//
// Ghulam, 4 Dec 2026: staff can book a longer pause for an account (up to 6
// months) at the owner's request; it shows in Pausing Accounts like any other.
// Super admins only. Two actions:
//
//   { action: "book", tenantId, startDate: "YYYY-MM-DD", endDate: "YYYY-MM-DD" }
//       The tenant's own rules apply (not during a free trial, not with an unpaid
//       bill, not when the subscription is already set to end, not in the last
//       10 days before a bill, one pause at a time), except the length: whole
//       months from 1 to 6. It does not need the company to be allowed to pause
//       itself. Starting today pauses Stripe at once; a later start is picked up
//       by subscription-pause-run, which also ends it and charges the days used.
//
//   { action: "end", pauseId }
//       A booked pause is cancelled; a running one ends now, billing switches
//       back on and the days used after it are charged (same as the tenant's
//       "End pause").
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import {
  chargeDaysUsedAfterPause,
  checkPause,
  errText,
  PAUSE_MAX_MONTHS_STAFF,
  stripePause,
  stripeResume,
} from "../_shared/subscription-pause.ts";

Deno.serve(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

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
    if (!staff || staff.is_active === false) return errorResponse("Only Drive247 super admins can do this", 403);

    const body = await req.json().catch(() => ({}));
    const now = new Date();

    /* ── End / cancel ─────────────────────────────────────────────────────── */
    if (body?.action === "end") {
      const pauseId = String(body?.pauseId ?? "");
      const { data: open } = await db
        .from("tenant_subscription_pauses")
        .select("*")
        .eq("id", pauseId)
        .in("status", ["scheduled", "active"])
        .maybeSingle();
      if (!open) return errorResponse("There is no booked or running pause with that id", 409);
      const { data: sub } = await db
        .from("tenant_subscriptions")
        .select("stripe_subscription_id, stripe_account")
        .eq("tenant_id", open.tenant_id)
        .in("status", ["active", "trialing", "past_due"])
        .maybeSingle();
      const target = {
        stripe_subscription_id: open.stripe_subscription_id ?? sub?.stripe_subscription_id ?? null,
        stripe_account: sub?.stripe_account ?? null,
      };
      const running = new Date(open.starts_at).getTime() <= now.getTime();
      const patch: Record<string, unknown> = {
        status: running ? "ended" : "cancelled",
        ended_at: now.toISOString(),
        ended_by: staff.id,
        updated_at: now.toISOString(),
      };
      if (open.stripe_status === "applied") {
        try {
          await stripeResume(db, open.tenant_id, target);
          patch.stripe_status = "resumed";
          patch.stripe_error = null;
          try {
            const did = await chargeDaysUsedAfterPause(db, open.tenant_id, target, open, now);
            console.log("admin-subscription-pause: days used", open.id, did);
          } catch (e) {
            patch.stripe_error = `Days used charge: ${errText(e)}`;
          }
        } catch (e) {
          return errorResponse(`Could not switch billing back on: ${errText(e)}`, 502);
        }
      } else if (open.stripe_status === "pending") {
        patch.stripe_status = "not_needed";
      }
      await db.from("tenant_subscription_pauses").update(patch).eq("id", open.id);
      return jsonResponse({ success: true, status: patch.status });
    }

    /* ── Book ─────────────────────────────────────────────────────────────── */
    if (body?.action !== "book") return errorResponse("Unknown action", 400);
    const tenantId = String(body?.tenantId ?? "");
    if (!tenantId) return errorResponse("Pick a company", 400);

    // A pause whose end has passed is over; close it so it never blocks this one.
    await db
      .from("tenant_subscription_pauses")
      .update({ status: "ended", ended_at: now.toISOString(), updated_at: now.toISOString() })
      .eq("tenant_id", tenantId)
      .in("status", ["scheduled", "active"])
      .lte("ends_at", now.toISOString());

    const { data: open } = await db
      .from("tenant_subscription_pauses")
      .select("id")
      .eq("tenant_id", tenantId)
      .in("status", ["scheduled", "active"])
      .maybeSingle();
    if (open) return errorResponse("This company already has a pause booked", 409);

    const { data: sub } = await db
      .from("tenant_subscriptions")
      .select("stripe_subscription_id, stripe_account, status, current_period_end, interval, trial_end, cancel_at")
      .eq("tenant_id", tenantId)
      .in("status", ["active", "trialing", "past_due"])
      .maybeSingle();
    if (!sub?.stripe_subscription_id) return errorResponse("This company has no active subscription to pause", 409);
    if (sub.status === "past_due") return errorResponse("This company has an unpaid bill; it must be paid before a pause", 409);
    if (sub.status === "trialing" || (sub.trial_end && new Date(sub.trial_end).getTime() > now.getTime())) {
      return errorResponse("This company is still on its free trial", 409);
    }
    if (sub.cancel_at) return errorResponse("This company's subscription is already set to end", 409);
    if (!sub.current_period_end) return errorResponse("The billing date isn't known yet, please try again later", 409);

    const check = checkPause({
      startDate: String(body?.startDate ?? ""),
      endDate: String(body?.endDate ?? ""),
      now,
      knownBill: new Date(sub.current_period_end),
      interval: sub.interval || "month",
      maxMonths: PAUSE_MAX_MONTHS_STAFF,
    });
    if (!check.ok) return jsonResponse({ success: false, code: check.code, error: check.message }, 422);

    const { data: row, error: insertError } = await db
      .from("tenant_subscription_pauses")
      .insert({
        tenant_id: tenantId,
        start_date: check.startDate,
        end_date: check.endDate,
        months: check.months,
        starts_at: check.startsAt.toISOString(),
        ends_at: check.endsAt.toISOString(),
        status: "scheduled",
        stripe_subscription_id: sub.stripe_subscription_id,
        requested_by: staff.id,
      })
      .select("*")
      .single();
    if (insertError) {
      if ((insertError as { code?: string }).code === "23505") return errorResponse("This company already has a pause booked", 409);
      throw insertError;
    }

    if (check.startsAt.getTime() <= now.getTime()) {
      const patch: Record<string, unknown> = { status: "active", stripe_attempts: 1, updated_at: new Date().toISOString() };
      try {
        await stripePause(db, tenantId, sub, check.endsAt);
        patch.stripe_status = "applied";
      } catch (e) {
        patch.stripe_status = "failed";
        patch.stripe_error = errText(e);
      }
      await db.from("tenant_subscription_pauses").update(patch).eq("id", row.id);
      Object.assign(row, patch);
    }
    return jsonResponse({ success: true, pause: row });
  } catch (error) {
    console.error("admin-subscription-pause error:", errText(error));
    return errorResponse(errText(error) || "Internal server error", 500);
  }
});
