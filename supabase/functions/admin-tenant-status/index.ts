// admin-tenant-status — a Drive247 super admin suspends or re-activates a rental company.
//
// 22 Dec 2026: "who is cancelled or suspended must not be charged, in Drive
// and in Stripe." Suspend used to flip tenants.status and nothing else, so the
// company's Stripe subscription kept billing a company that could not log in.
//
//   { tenantId, status: "suspended" }
//       Every live subscription of the company (active, trialing, past_due) has
//       its billing paused in Stripe (pause_collection "void", no end date) and
//       every open bill on it is voided, so nothing is charged and no retry or
//       reminder goes out. Our rows say the same. Only then is the company
//       suspended: if Stripe cannot be reached, nothing changes.
//
//   { tenantId, status: "active" }
//       The company is switched back on. Billing restarts only on the
//       subscriptions that Suspend paused (marked d247_suspended_pause = "1");
//       a pause booked in Pausing Accounts is left as it is.
//
// Super admins only.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { getSubscriptionStripeClientForAccount } from "../_shared/subscription-stripe.ts";

const LIVE = ["active", "trialing", "past_due"];
const MARK = "d247_suspended_pause";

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
    const tenantId = String(body?.tenantId ?? "");
    const status = body?.status === "suspended" ? "suspended" : body?.status === "active" ? "active" : null;
    if (!tenantId || !status) return errorResponse("tenantId and status (active or suspended) are required", 400);

    const { data: tenant } = await db.from("tenants").select("id, company_name, status").eq("id", tenantId).maybeSingle();
    if (!tenant) return errorResponse("No company with that id", 404);

    const { data: subs } = await db
      .from("tenant_subscriptions")
      .select("id, stripe_subscription_id, stripe_account, stripe_mode, status")
      .eq("tenant_id", tenantId)
      .in("status", LIVE);

    const billing: Array<Record<string, unknown>> = [];
    const nowIso = new Date().toISOString();

    for (const row of subs ?? []) {
      const subId = row.stripe_subscription_id as string | null;
      if (!subId || !subId.startsWith("sub_")) continue;
      const account = row.stripe_account === "uk" ? "uk" : "uae";
      const mode = row.stripe_mode === "test" ? "test" : "live";
      let stripe;
      try {
        stripe = getSubscriptionStripeClientForAccount(account, mode);
      } catch (e) {
        return errorResponse(`Billing could not be reached for ${account}/${mode} (${(e as Error).message}). Nothing was changed.`, 502);
      }

      try {
        const sub = await stripe.subscriptions.retrieve(subId);
        if (status === "suspended") {
          await stripe.subscriptions.update(subId, {
            pause_collection: { behavior: "void" },
            metadata: { [MARK]: "1" },
          });
          const open = await stripe.invoices.list({ subscription: subId, status: "open", limit: 100 });
          const voided: string[] = [];
          for (const inv of open.data) {
            if ((inv.amount_paid ?? 0) > 0) continue; // part-paid bills are left for a person to decide
            await stripe.invoices.voidInvoice(inv.id);
            voided.push(inv.id);
          }
          // Drafts not yet finalised would still be charged an hour after creation.
          const drafts = await stripe.invoices.list({ subscription: subId, status: "draft", limit: 100 });
          for (const inv of drafts.data) {
            await stripe.invoices.update(inv.id, { auto_advance: false });
            await stripe.invoices.finalizeInvoice(inv.id, { auto_advance: false });
            await stripe.invoices.voidInvoice(inv.id);
            voided.push(inv.id);
          }
          await db.from("tenant_subscriptions").update({ pause_collection: "void", updated_at: nowIso }).eq("id", row.id);
          if (voided.length) {
            await db.from("tenant_subscription_invoices").update({ status: "void" }).in("stripe_invoice_id", voided);
          }
          billing.push({ subscription: subId, paused: true, voided });
        } else {
          // Only undo a pause that Suspend made.
          if (sub.metadata?.[MARK] === "1") {
            await stripe.subscriptions.update(subId, {
              pause_collection: "",
              metadata: { [MARK]: "" },
            });
            await db.from("tenant_subscriptions").update({ pause_collection: null, updated_at: nowIso }).eq("id", row.id);
            billing.push({ subscription: subId, resumed: true });
          } else {
            billing.push({ subscription: subId, resumed: false, reason: sub.pause_collection ? "paused by a booked pause" : "was not paused" });
          }
        }
      } catch (e) {
        return jsonResponse(
          {
            error: `Billing for ${subId} could not be updated (${(e as Error).message}). The company was NOT ${status === "suspended" ? "suspended" : "activated"}.`,
            billing,
          },
          502,
        );
      }
    }

    const { error: upErr } = await db.from("tenants").update({ status }).eq("id", tenantId);
    if (upErr) return errorResponse(`Billing was updated but the company status was not: ${upErr.message}`, 500);

    await db.from("audit_logs").insert({
      action: status === "suspended" ? "tenant_suspended" : "tenant_activated",
      entity_type: "tenant",
      entity_id: tenantId,
      tenant_id: tenantId,
      actor_id: staff.id,
      is_super_admin_action: true,
      details: { billing },
    });

    return jsonResponse({ ok: true, status, billing });
  } catch (e) {
    return errorResponse((e as Error).message ?? String(e), 500);
  }
});
