// change-subscription-plan-v2 — v2 Billing's "Upgrade / Switch plan".
//
// A NEW function (V2_PLAN §7): nothing existing changes. It moves a tenant's
// LIVE Drive247 subscription to another plan through Stripe's own hosted
// "confirm your plan change" page (a Billing Portal session with a
// `subscription_update_confirm` flow). Stripe Checkout can't do this — it only
// starts new subscriptions, and create-subscription-checkout refuses a second
// one. On that page Stripe shows the prorated amount, takes it from the card,
// and switches the plan; then it sends the operator back to Billing.
//
// POST (JWT) { tenantId, action, planKey? | planId?, promoCode?, returnUrl? }
//
//   action "session"  → { url }  Stripe's confirm page for the chosen plan.
//     planKey   "starter" | "growth" | "scale" — the site's self-serve plans
//     planId    a subscription_plans row of this tenant (per-tenant pricing)
//     promoCode optional; must be an active Stripe promotion code
//     returnUrl where Stripe sends them back (Billing, ?status=plan-updated)
//
//   action "confirm"  → { changed, planName }  After the return: if the live
//     subscription is now on the chosen plan's price, record it — a
//     subscription_plans row for the tenant (as signup-provision does) and the
//     subscription's plan metadata, which subscription-webhook reads on the
//     `customer.subscription.updated` that follows. Safe to call more than
//     once; does nothing if the change didn't happen.
//
// Proration: `always_invoice` — the difference for the rest of the period is
// invoiced and charged immediately, which is what the portal's confirm page
// shows. A move to a cheaper plan produces a credit on the next bill instead.
//
// Who may: staff of this tenant who can edit billing (head_admin, admin, a
// manager with an editor grant on Settings › Subscription), or a super admin.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import {
  getSubscriptionStripeMode,
  getTenantSubscriptionAccount,
  getSubscriptionStripeClientForAccount,
} from "../_shared/subscription-stripe.ts";
import { authorizeTenantAccess } from "../_shared/tenant-auth.ts";
import { fetchSignupPlan } from "../_shared/signup-plans.ts";
import { getOrCreateSignupPrice } from "../_shared/signup-stripe.ts";
import { carryPromoToNewProduct, discountRefsOf } from "../_shared/platform-promo.ts";
import { isTierCouponId } from "../_shared/platform-promo-rules.ts";

/**
 * feat-005 F1: a promo code typed for a plan change is parked here at "session"
 * and added on "confirm". Sending it to Stripe's confirm page as `discounts`
 * REPLACED the whole list: the referral reward and the signup discount were lost.
 */
const PENDING_PROMO = "d247_pending_plan_promo";
const PENDING_PRICE = "d247_pending_plan_price";

const LOG = "[change-subscription-plan-v2]";
const LIVE_STATUSES = ["active", "trialing", "past_due"];

interface Target {
  priceId: string;
  productId: string;
  name: string;
  amountCents: number;
  currency: string;
  interval: string;
  description: string | null;
  features: string[];
  /** The tenant's subscription_plans row, when it already exists. */
  planRowId: string | null;
}

async function canEditBilling(supabase: any, appUserId: string, isSuperAdmin: boolean): Promise<boolean> {
  if (isSuperAdmin) return true;
  const { data: me } = await supabase.from("app_users").select("role").eq("id", appUserId).maybeSingle();
  const role = me?.role as string | undefined;
  if (role === "head_admin" || role === "admin") return true;
  if (role !== "manager") return false;
  const { data: grant } = await supabase
    .from("manager_permissions")
    .select("access_level")
    .eq("app_user_id", appUserId)
    .eq("tab_key", "settings.subscription")
    .maybeSingle();
  return grant?.access_level === "editor";
}

/** The Stripe Price for the chosen plan, on THIS tenant's billing account. */
async function resolveTarget(
  supabase: any,
  stripe: any,
  tenantId: string,
  account: "uk" | "uae",
  mode: "test" | "live",
  planKey: unknown,
  planId: unknown,
): Promise<Target | { error: string; status: number }> {
  // A per-tenant plan the super admin set up.
  if (typeof planId === "string" && planId) {
    const { data: row } = await supabase
      .from("subscription_plans")
      .select("id, name, description, features, amount, currency, interval, stripe_price_id, stripe_product_id, stripe_account, is_active")
      .eq("id", planId)
      .eq("tenant_id", tenantId)
      .maybeSingle();
    if (!row || !row.is_active) return { error: "That plan isn't available.", status: 404 };
    if (!row.stripe_price_id) return { error: "That plan has no price set up yet.", status: 409 };
    if (row.stripe_account && row.stripe_account !== account) {
      return { error: "That plan is on a different billing account. Please contact support.", status: 409 };
    }
    return {
      priceId: row.stripe_price_id,
      productId: row.stripe_product_id,
      name: row.name,
      amountCents: row.amount,
      currency: row.currency,
      interval: row.interval,
      description: row.description,
      features: Array.isArray(row.features) ? row.features : [],
      planRowId: row.id,
    };
  }

  // One of the site's self-serve plans.
  const plan = await fetchSignupPlan(supabase, planKey);
  if (!plan) return { error: "Unknown plan.", status: 400 };
  // feat-005 (found 1 Dec): a plan the admin has hidden is not on offer. Without
  // this a company could call us directly with an old key ("starter", $1) and
  // move to a plan the Billing screen never shows.
  {
    const { data: row } = await supabase.from("signup_plans").select("is_visible").eq("plan_key", plan.id).maybeSingle();
    if (!row || row.is_visible !== true) return { error: "That plan isn't available.", status: 404 };
  }

  let priceId: string;
  let productId: string;
  if (account === "uae") {
    // Signup's home account: the exact Price the admin set, else by lookup_key.
    if (plan.stripePriceId) {
      const p = await stripe.prices.retrieve(plan.stripePriceId);
      priceId = p.id;
      productId = typeof p.product === "string" ? p.product : p.product.id;
    } else {
      ({ priceId, productId } = await getOrCreateSignupPrice(stripe, plan, mode));
    }
  } else {
    // A legacy UK-account tenant: use the plan's Price there if one exists, and
    // never create one from here (signup-stripe's price cache is per mode, not
    // per account, so it must not be used across accounts).
    const found = await stripe.prices.list({ lookup_keys: [plan.lookupKey], active: true, limit: 1 });
    const p = found.data[0];
    if (!p) return { error: "This plan isn't set up on your billing account yet. Please contact support.", status: 409 };
    priceId = p.id;
    productId = typeof p.product === "string" ? p.product : p.product.id;
  }

  // Reuse the tenant's row for this price if it has one.
  const { data: existing } = await supabase
    .from("subscription_plans")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("stripe_price_id", priceId)
    .maybeSingle();

  return {
    priceId,
    productId,
    name: plan.name,
    amountCents: plan.amountCents,
    currency: plan.currency,
    interval: plan.interval,
    description: plan.tagline,
    features: plan.features,
    planRowId: existing?.id ?? null,
  };
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return errorResponse("Missing authorization header", 401);

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: { user }, error: userError } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (userError || !user) return errorResponse("Unauthorized", 401);

    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const tenantId = typeof body.tenantId === "string" ? body.tenantId : "";
    const action = body.action === "confirm" ? "confirm" : body.action === "preview" ? "preview" : "session";
    if (!tenantId) return errorResponse("tenantId is required");

    const access = await authorizeTenantAccess(supabase, user.id, tenantId);
    if (!access.ok) return errorResponse(access.message, access.status);
    if (!(await canEditBilling(supabase, access.appUser.id, access.appUser.is_super_admin))) {
      return errorResponse("You don't have permission to change the plan.", 403);
    }

    // The live subscription, and never anything but this tenant's.
    const { data: live } = await supabase
      .from("tenant_subscriptions")
      .select("id, stripe_subscription_id, status, plan_name")
      .eq("tenant_id", tenantId)
      .in("status", LIVE_STATUSES)
      .maybeSingle();
    if (!live?.stripe_subscription_id) return errorResponse("There's no active subscription to change.", 404);
    if (live.status === "past_due") {
      return errorResponse("Please pay your outstanding invoice before changing plan.", 409);
    }

    const mode = await getSubscriptionStripeMode(supabase, tenantId);
    const account = await getTenantSubscriptionAccount(supabase, tenantId);
    const stripe = getSubscriptionStripeClientForAccount(account, mode);

    const sub = await stripe.subscriptions.retrieve(live.stripe_subscription_id);
    // feat-005 S1: the plan is the line that is neither an add-on
    // (product d247_integration_*) nor a per-use (metered) charge. Never simply
    // the first line: add-ons sit on the same subscription.
    const productOf = (i: { price: { product: string | { id: string } } }) =>
      typeof i.price.product === "string" ? i.price.product : i.price.product.id;
    const item =
      (sub.items?.data ?? []).find(
        (i: { price: { product: string | { id: string }; recurring?: { usage_type?: string } | null } }) =>
          !productOf(i).startsWith("d247_integration_") && i.price.recurring?.usage_type !== "metered",
      ) ?? null;
    if (!item) return errorResponse("The subscription has no plan on it. Please contact support.", 409);
    const currentPriceId: string = item.price.id;
    const currentProductId: string = typeof item.price.product === "string" ? item.price.product : item.price.product.id;

    // feat-005 D9: "Keep my plan" — drop a booked downgrade; nothing else changes.
    if (body.action === "keep") {
      if (sub.schedule) {
        const existing = typeof sub.schedule === "string" ? sub.schedule : (sub.schedule as { id: string }).id;
        try { await stripe.subscriptionSchedules.release(existing); } catch { /* already released */ }
      }
      await supabase.from("tenant_subscriptions").update({ scheduled_plan_name: null, scheduled_plan_amount: null, scheduled_change_at: null }).eq("stripe_subscription_id", sub.id);
      return jsonResponse({ kept: true });
    }

    const target = await resolveTarget(supabase, stripe, tenantId, account, mode, body.planKey, body.planId);
    if ("error" in target) return errorResponse(target.error, target.status);

    // feat-005 F55: what Stripe itself would charge for this change, so the
    // portal's "Today" and "From your next bill" are Stripe's numbers, with
    // every discount on the subscription (signup code, stay offer, referral
    // reward), not a full-price estimate. Read only: nothing changes.
    if (action === "preview") {
      const swap = [{ id: item.id, price: target.priceId, quantity: item.quantity ?? 1 }];
      const inTrial = sub.status === "trialing";
      let todayCents = 0;
      if (!inTrial) {
        const now = await stripe.invoices.retrieveUpcoming({
          subscription: sub.id,
          subscription_items: swap,
          subscription_proration_behavior: "always_invoice",
          subscription_proration_date: Math.floor(Date.now() / 1000),
        } as never);
        // With always_invoice the preview IS the bill Stripe raises today, discounts included.
        todayCents = Math.max(0, (now as { total: number }).total ?? 0);
      }
      const next = await stripe.invoices.retrieveUpcoming({
        subscription: sub.id,
        subscription_items: swap,
        subscription_proration_behavior: "none",
      } as never);
      return jsonResponse({
        todayCents,
        nextBillCents: (next as { total: number }).total,
        nextBillAt: (next as { next_payment_attempt?: number | null; period_end?: number }).next_payment_attempt ?? (next as { period_end?: number }).period_end ?? null,
        trial: inTrial,
      });
    }

    // ── after the return: record the change, if it happened ───────────────
    if (action === "confirm") {
      if (currentPriceId !== target.priceId) return jsonResponse({ changed: false });

      let planRowId = target.planRowId;
      if (!planRowId) {
        const { data: row, error } = await supabase
          .from("subscription_plans")
          .insert({
            tenant_id: tenantId,
            name: target.name,
            description: target.description,
            features: target.features,
            amount: target.amountCents,
            currency: target.currency,
            interval: target.interval,
            stripe_price_id: target.priceId,
            stripe_product_id: target.productId,
            stripe_account: account,
            trial_days: 0,
            is_active: true,
            sort_order: 0,
          })
          .select("id")
          .single();
        if (error || !row) {
          console.error(`${LOG} plan row insert failed for ${tenantId}:`, error);
          return errorResponse("The plan changed, but we couldn't record it. Please contact support.", 500);
        }
        planRowId = row.id;
      }

      // subscription-webhook reads these on the customer.subscription.updated
      // this triggers, and syncs plan_id / plan_name onto tenant_subscriptions.
      if (sub.metadata?.plan_id !== planRowId || sub.metadata?.plan_name !== target.name) {
        await stripe.subscriptions.update(sub.id, {
          metadata: { ...(sub.metadata ?? {}), plan_id: planRowId, plan_name: target.name },
        });
      }
      // feat-002 (suspicion 3): a promo or referral discount still running is
      // moved onto the new plan for the bills that are left. Never blocks the
      // confirm: the plan change itself has already happened.
      let carried = null;
      try {
        carried = await carryPromoToNewProduct(supabase, stripe as never, sub.id, target.productId, { account, mode });
      } catch (e) {
        console.error(`${LOG} could not move the promo discount for ${tenantId} (non-fatal):`, e);
      }
      // feat-005 F1: the code typed for this change joins the discounts already
      // there (kept by id); the referral reward stays last. Non-fatal.
      let promoAdded = false;
      const pending = sub.metadata?.[PENDING_PROMO];
      if (pending && sub.metadata?.[PENDING_PRICE] === target.priceId) {
        try {
          const fresh = await stripe.subscriptions.retrieve(sub.id, { expand: ["discounts"] });
          const refs = discountRefsOf(fresh as never);
          const others = refs.filter(r => !isTierCouponId(r.couponId)).map(r => ({ discount: r.discountId }));
          const tiers = refs.filter(r => isTierCouponId(r.couponId)).map(r => ({ discount: r.discountId }));
          await stripe.subscriptions.update(sub.id, {
            discounts: [...others, { promotion_code: pending }, ...tiers],
            metadata: { [PENDING_PROMO]: "", [PENDING_PRICE]: "" },
          } as never);
          promoAdded = true;
        } catch (e) {
          console.error(`${LOG} could not add the plan-change promo for ${tenantId} (non-fatal):`, e);
        }
      }
      console.log(`${LOG} tenant ${tenantId} now on ${target.name} (${target.priceId})`);
      return jsonResponse({ changed: true, planName: target.name, promoCarried: carried, promoAdded });
    }

    // ── the session: Stripe's hosted confirm page ─────────────────────────
    // feat-005 D9: choosing the plan you are on while a downgrade is booked
    // keeps it: the booking is dropped and nothing else changes.
    if (currentPriceId === target.priceId && sub.schedule) {
      const existing = typeof sub.schedule === "string" ? sub.schedule : (sub.schedule as { id: string }).id;
      try { await stripe.subscriptionSchedules.release(existing); } catch { /* already released */ }
      await supabase.from("tenant_subscriptions").update({ scheduled_plan_name: null, scheduled_plan_amount: null, scheduled_change_at: null }).eq("stripe_subscription_id", sub.id);
      return jsonResponse({ kept: true, planName: target.name });
    }
    if (currentPriceId === target.priceId) return errorResponse("You're already on that plan.", 409);
    const returnUrl = typeof body.returnUrl === "string" ? body.returnUrl : "";
    if (!/^https?:\/\//.test(returnUrl)) return errorResponse("returnUrl is required");

    // feat-005 (found live 30 Nov): Stripe's confirm page refuses a subscription
    // with more than one line ("cannot update … because it has multiple items"),
    // so a company with an add-on could never change plan. Then the change is
    // made here, on the plan line only, after the company confirmed it in our
    // own dialog. The difference is charged to the saved card; if that payment
    // does not go through, Stripe keeps the old plan (pending_if_incomplete).
    // feat-005 S2 (found live 1 Dec): in the free trial, Stripe's page ENDS the
    // trial and charges the new plan in full today, and moves the billing date.
    // A trial company keeps its trial: the plan line is swapped, nothing is
    // charged, and the first bill (at trial end) is the new plan's price.
    // feat-005 D9 (found live 1 Dec, F29): a downgrade switched at once and put
    // a credit on the account. Ghulam: it takes effect at the END of the period
    // already paid for, with no credit. A subscription schedule keeps the
    // current plan, its add-ons and every discount until the period ends, then
    // moves to the lower plan with the same add-ons and discounts. Nothing is
    // charged or credited today. (In the free trial the plan is simply swapped
    // for free, below.)
    const currentAmount = Number(item.price.unit_amount ?? 0);
    if (sub.status !== "trialing" && target.amountCents < currentAmount) {
      if (typeof body.promoCode === "string" && body.promoCode.trim()) {
        return errorResponse("A code can't be added to a downgrade. Ask us and we'll add it to your next bill.", 409);
      }
      // A schedule already on the subscription (an earlier downgrade): replace it.
      if (sub.schedule) {
        const existing = typeof sub.schedule === "string" ? sub.schedule : (sub.schedule as { id: string }).id;
        try { await stripe.subscriptionSchedules.release(existing); } catch { /* already released */ }
      }
      // The plan row the new phase points at, so Billing names the plan right.
      let planRowId = target.planRowId;
      if (!planRowId) {
        const { data: row } = await supabase.from("subscription_plans").insert({
          tenant_id: tenantId, name: target.name, description: target.description, features: target.features,
          amount: target.amountCents, currency: target.currency, interval: target.interval,
          stripe_price_id: target.priceId, stripe_product_id: target.productId, stripe_account: account,
          trial_days: 0, is_active: true, sort_order: 0,
        }).select("id").single();
        planRowId = row?.id ?? null;
      }
      const fresh = await stripe.subscriptions.retrieve(sub.id, { expand: ["discounts"] });
      const schedule = await stripe.subscriptionSchedules.create({ from_subscription: sub.id });
      const now = schedule.phases[0];
      const itemsNow = (fresh.items?.data ?? []).map((i: { price: { id: string }; quantity?: number }) => ({ price: i.price.id, quantity: i.quantity ?? 1 }));
      const itemsNext = (fresh.items?.data ?? []).map((i: { id: string; price: { id: string }; quantity?: number }) => ({
        price: i.id === item.id ? target.priceId : i.price.id,
        quantity: i.quantity ?? 1,
      }));
      const discounts = discountRefsOf(fresh as never).map((r) => ({ discount: r.discountId }));
      const periodEnd = now.end_date;
      await stripe.subscriptionSchedules.update(schedule.id, {
        end_behavior: "release",
        proration_behavior: "none",
        phases: [
          { items: itemsNow, discounts, start_date: now.start_date, end_date: periodEnd, metadata: fresh.metadata ?? {} },
          {
            items: itemsNext,
            discounts,
            iterations: 1,
            proration_behavior: "none",
            metadata: { ...(fresh.metadata ?? {}), ...(planRowId ? { plan_id: planRowId } : {}), plan_name: target.name },
          },
        ],
      } as never);
      await supabase.from("tenant_subscriptions").update({
        scheduled_plan_name: target.name,
        scheduled_plan_amount: target.amountCents,
        scheduled_change_at: new Date(periodEnd * 1000).toISOString(),
      }).eq("stripe_subscription_id", sub.id);
      console.log(`${LOG} downgrade scheduled for tenant ${tenantId}: ${currentPriceId} → ${target.priceId} at ${new Date(periodEnd * 1000).toISOString()}`);
      return jsonResponse({ scheduled: true, effectiveAt: new Date(periodEnd * 1000).toISOString(), planName: target.name });
    }

    // An upgrade (or a move back to the same plan) while a downgrade is booked:
    // the booking is dropped first, so the end-of-period switch never undoes it.
    if (action === "session" && sub.schedule) {
      const existing = typeof sub.schedule === "string" ? sub.schedule : (sub.schedule as { id: string }).id;
      try { await stripe.subscriptionSchedules.release(existing); } catch { /* already released */ }
      await supabase.from("tenant_subscriptions").update({ scheduled_plan_name: null, scheduled_plan_amount: null, scheduled_change_at: null }).eq("stripe_subscription_id", sub.id);
    }

    if (sub.status === "trialing") {
      if (typeof body.promoCode === "string" && body.promoCode.trim()) {
        return errorResponse("A code can't be added while changing plan in your free trial. Change plan first, then ask us to add the code.", 409);
      }
      await stripe.subscriptions.update(sub.id, {
        items: [{ id: item.id, price: target.priceId, quantity: item.quantity ?? 1 }],
        proration_behavior: "none",
      } as never);
      console.log(`${LOG} trial change for tenant ${tenantId}: ${currentPriceId} → ${target.priceId} (no charge)`);
      return jsonResponse({ applied: true, trial: true });
    }

    if ((sub.items?.data?.length ?? 0) > 1) {
      if (typeof body.promoCode === "string" && body.promoCode.trim()) {
        return errorResponse("A code can't be added while changing plan with an add-on on your bill. Change plan first, then ask us to add the code.", 409);
      }
      try {
        await stripe.subscriptions.update(sub.id, {
          items: [{ id: item.id, price: target.priceId, quantity: item.quantity ?? 1 }],
          proration_behavior: "always_invoice",
          payment_behavior: "pending_if_incomplete",
        } as never);
      } catch (e) {
        const msg = (e as { message?: string })?.message ?? "";
        console.error(`${LOG} direct change failed for ${tenantId}:`, msg);
        return errorResponse(`Your card couldn't be charged for the change, so your plan stays as it is. ${msg}`.trim(), 402);
      }
      console.log(`${LOG} direct change for tenant ${tenantId}: ${currentPriceId} → ${target.priceId}`);
      return jsonResponse({ applied: true });
    }

    let promotionCodeId: string | null = null;
    if (typeof body.promoCode === "string" && body.promoCode.trim()) {
      const found = await stripe.promotionCodes.list({ code: body.promoCode.trim(), active: true, limit: 1 });
      promotionCodeId = found.data[0]?.id ?? null;
      if (!promotionCodeId) return errorResponse("That promo code can't be used here.", 400);
    }
    // feat-005 F1: park the code for "confirm" (or clear one left by an
    // abandoned session), instead of handing Stripe a list that replaces all.
    if ((sub.metadata?.[PENDING_PROMO] ?? "") !== (promotionCodeId ?? "") || (promotionCodeId && sub.metadata?.[PENDING_PRICE] !== target.priceId)) {
      await stripe.subscriptions.update(sub.id, {
        metadata: { [PENDING_PROMO]: promotionCodeId ?? "", [PENDING_PRICE]: promotionCodeId ? target.priceId : "" },
      });
    }

    // Allowed moves for this flow only: the current price and the target, each
    // under its product. A fresh configuration per session, as
    // create-subscription-portal-session does, so the account's default portal
    // settings (plan changes off) are never touched.
    // feat-005 F23: the site plans (starter_2/growth_2/scale_2) share ONE
    // product, and Stripe refuses two prices with the same interval under one
    // product ("must have unique billing intervals"). Then only the target goes.
    const products = new Map<string, Set<string>>();
    if (currentProductId !== target.productId) products.set(currentProductId, new Set([currentPriceId]));
    products.set(target.productId, new Set([target.priceId]));

    const configuration = await stripe.billingPortal.configurations.create({
      business_profile: { headline: "Change your Drive247 plan" },
      features: {
        payment_method_update: { enabled: true },
        invoice_history: { enabled: true },
        subscription_cancel: { enabled: false },
        subscription_update: {
          enabled: true,
          // No "promotion_code": the page's own code box would replace every
          // discount on the subscription (feat-005 F1).
          default_allowed_updates: ["price"],
          proration_behavior: "always_invoice",
          products: [...products].map(([product, prices]) => ({ product, prices: [...prices] })),
        },
      },
    });

    const session = await stripe.billingPortal.sessions.create({
      customer: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
      configuration: configuration.id,
      return_url: returnUrl,
      flow_data: {
        type: "subscription_update_confirm",
        subscription_update_confirm: {
          subscription: sub.id,
          items: [{ id: item.id, price: target.priceId, quantity: item.quantity ?? 1 }],
        },
        after_completion: { type: "redirect", redirect: { return_url: returnUrl } },
      },
    });

    console.log(`${LOG} session for tenant ${tenantId}: ${currentPriceId} → ${target.priceId} (${account}/${mode})`);
    return jsonResponse({ url: session.url });
  } catch (error) {
    console.error(`${LOG} failed:`, error);
    return errorResponse((error as { message?: string })?.message || "Internal server error", 500);
  }
});
