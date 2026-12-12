/**
 * platform-card · feat-021 "Skip for now": add a card to the Drive247
 * subscription from inside the portal.
 *
 * Someone who skipped the card at signup is on a 14-day trial with no card.
 * The portal banner, the reminder emails and "Publish" all open the same card
 * form as the signup (Stripe Payment Element: card, Apple Pay, Google Pay).
 *
 *   start   → the client secret to confirm: the subscription's own pending
 *             setup intent when it is still usable (the one the signup's card
 *             step made), else a new setup intent for the same customer. Also
 *             the UAE publishable key and the trial end date.
 *   finish  → after Stripe says the setup succeeded: the card becomes the
 *             default on BOTH the customer and the subscription; the trial
 *             end date is never touched (the trial never restarts); the
 *             discount already on the subscription (NEWYEAR20, or a kept BF30)
 *             stays as it is, so nobody gets two. Then: the booking site
 *             comes off hold, Meta gets AddPaymentInfo (report only; the
 *             StartTrial went at signup, Neema 6 Dec; someone who skipped
 *             before that change gets their first StartTrial now, under the
 *             account's one trial id), PostHog gets `card_added_later`, and Stripe gets
 *             `d247_card_added_at` for the card-first vs skipper comparison.
 *   preview → the owner's private preview link while the site is on hold.
 *
 * Auth: a head_admin / admin of the tenant, or a super admin (tenantId given).
 * A declined card or failed 3-D Secure never reaches `finish`: Stripe shows the
 * error on the form and the trial carries on with no card. Nothing is cancelled.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { handleCors, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { authorizeTenantAccess } from "../_shared/tenant-auth.ts";
import { getSubscriptionStripeClientForAccount } from "../_shared/subscription-stripe.ts";
import { getSignupPublishableKey } from "../_shared/signup-stripe.ts";
import { isSecured, setupClientSecretOf, trialEndIso } from "../_shared/signup-trial.ts";
import { readSignupMeta, writeSignupMeta } from "../_shared/signup-state.ts";
import { metaTestCode, sendAddPaymentInfo, sendStartTrialLater } from "../_shared/meta-conversions.ts";
import { captureServer } from "../_shared/posthog-server.ts";
import { cardSourceOf } from "../_shared/card-skip.ts";
import { sendPrepaidCardEmail, usDay } from "../_shared/prepaid-card-email.ts";

const LOG = "[platform-card]";
const EXPAND = ["pending_setup_intent", "default_payment_method"];

interface Body {
  action?: "start" | "finish" | "preview";
  tenantId?: string;
  setupIntentId?: string;
  source?: string;
  origin?: string;
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return errorResponse("Method not allowed", 405);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return errorResponse("Missing authorization header", 401);
    const { data: { user }, error: userError } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (userError || !user) return errorResponse("Unauthorized", 401);

    let body: Body;
    try {
      body = await req.json();
    } catch {
      return errorResponse("Invalid JSON body", 400);
    }

    // The caller's own tenant unless a super admin names one.
    const { data: me } = await supabase
      .from("app_users")
      .select("tenant_id, role, is_super_admin, is_active")
      .eq("auth_user_id", user.id)
      .maybeSingle();
    const tenantId = (body.tenantId || me?.tenant_id || "") as string;
    if (!tenantId) return errorResponse("No company for this account", 404);
    const access = await authorizeTenantAccess(supabase, user.id, tenantId);
    if (!access.ok) return errorResponse(access.message, access.status);
    if (!me?.is_super_admin && !["head_admin", "admin"].includes(String(me?.role ?? ""))) {
      return errorResponse("Only an admin of this company can add the card", 403);
    }

    const { data: tenant } = await supabase
      .from("tenants")
      .select("id, slug, subscription_account, subscription_stripe_mode, booking_site_held, booking_preview_token, custom_booking_domain")
      .eq("id", tenantId)
      .maybeSingle();
    if (!tenant) return errorResponse("Company not found", 404);

    if (body.action === "preview") {
      return jsonResponse({
        held: tenant.booking_site_held === true,
        previewToken: tenant.booking_site_held ? tenant.booking_preview_token ?? null : null,
      });
    }

    if (tenant.subscription_account !== "uae") {
      return errorResponse("This account's billing is managed from the Billing page", 409);
    }
    const mode: "test" | "live" = tenant.subscription_stripe_mode === "live" ? "live" : "test";
    const stripe = getSubscriptionStripeClientForAccount("uae", mode);

    const { data: row } = await supabase
      .from("tenant_subscriptions")
      .select("id, stripe_subscription_id, stripe_customer_id, status, trial_end, card_last4")
      .eq("tenant_id", tenantId)
      .in("status", ["trialing", "active", "past_due"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!row?.stripe_subscription_id) return errorResponse("No subscription found for this company", 404);

    let sub: any;
    try {
      sub = await stripe.subscriptions.retrieve(row.stripe_subscription_id, { expand: EXPAND });
    } catch (e) {
      console.error(`${LOG} could not read subscription ${row.stripe_subscription_id}:`, e);
      return errorResponse("We couldn't reach our payment provider", 502);
    }
    const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;

    // ------------------------------------------------------------- start
    if (body.action === "start") {
      if (sub.status === "canceled" || sub.status === "incomplete_expired") {
        return errorResponse("Your free trial has ended. Start a new subscription from the Billing page.", 409);
      }
      const hasCard = !!sub.default_payment_method || (sub.status === "trialing" && isSecured(sub));
      if (hasCard) {
        // The card came in another way (Stripe's billing page): there is no
        // `finish` to come, so the booking site goes live here.
        if (tenant.booking_site_held) {
          await supabase.from("tenants").update({ booking_site_held: false }).eq("id", tenantId);
        }
        return jsonResponse({ hasCard: true, trialEnd: trialEndIso(sub) });
      }

      // Apple Pay needs the page's domain registered with Stripe; each
      // company's portal is its own subdomain. Idempotent; never blocks.
      const host = hostOf(body.origin);
      if (host) {
        try {
          await (stripe as any).paymentMethodDomains.create({ domain_name: host });
        } catch (e: any) {
          if (!/already|exists/i.test(String(e?.message ?? ""))) {
            console.warn(`${LOG} could not register ${host} for Apple Pay (non-fatal):`, e?.message ?? e);
          }
        }
      }

      let clientSecret = setupClientSecretOf(sub);
      let setupIntentId: string | null = clientSecret ? (sub.pending_setup_intent?.id ?? null) : null;
      if (!clientSecret) {
        const si = await stripe.setupIntents.create({
          customer: customerId,
          usage: "off_session",
          payment_method_types: ["card"],
          metadata: { tenant_id: tenantId, d247_card_later: "true", d247_subscription: sub.id },
        });
        clientSecret = si.client_secret;
        setupIntentId = si.id;
      }

      return jsonResponse({
        hasCard: false,
        clientSecret,
        setupIntentId,
        publishableKey: getSignupPublishableKey(mode),
        trialEnd: trialEndIso(sub),
        status: sub.status,
      });
    }

    // ------------------------------------------------------------ finish
    if (body.action === "finish") {
      const setupIntentId = typeof body.setupIntentId === "string" ? body.setupIntentId : "";
      if (!/^seti_[A-Za-z0-9]+$/.test(setupIntentId)) return errorResponse("setupIntentId is required", 400);

      const si: any = await stripe.setupIntents.retrieve(setupIntentId);
      const siCustomer = typeof si.customer === "string" ? si.customer : si.customer?.id;
      const isPending = sub.pending_setup_intent && (sub.pending_setup_intent.id ?? sub.pending_setup_intent) === si.id;
      if (!isPending && siCustomer !== customerId) {
        console.error(`${LOG} setup intent ${si.id} belongs to ${siCustomer}, not ${customerId}`);
        return errorResponse("That card setup does not belong to this company", 403);
      }
      if (si.status !== "succeeded") {
        return errorResponse("The card was not saved. Please try again.", 409);
      }
      const pm = typeof si.payment_method === "string" ? si.payment_method : si.payment_method?.id;
      if (!pm) return errorResponse("The card was not saved. Please try again.", 409);

      const source = cardSourceOf(body.source);
      const now = new Date();
      // The card on BOTH the customer and the subscription. trial_end is not
      // sent, so the trial keeps its end date; the discount is not touched.
      await stripe.customers.update(customerId, { invoice_settings: { default_payment_method: pm } });
      sub = await stripe.subscriptions.update(sub.id, {
        default_payment_method: pm,
        metadata: {
          ...(sub.metadata ?? {}),
          d247_card_added_at: now.toISOString(),
          d247_card_added_source: source,
        },
        expand: EXPAND,
      });

      const card = (sub.default_payment_method as any)?.card ?? null;
      await supabase
        .from("tenant_subscriptions")
        .update({
          ...(card
            ? {
              card_brand: card.brand,
              card_last4: card.last4,
              card_exp_month: card.exp_month,
              card_exp_year: card.exp_year,
              // Neema, 7 Dec: the portal's prepaid-card bar reads these.
              card_funding: ["prepaid", "debit", "credit"].includes(card.funding) ? card.funding : "unknown",
              card_funding_last4: card.last4,
            }
            : {}),
          updated_at: now.toISOString(),
        })
        .eq("id", row.id);

      // The booking site goes live.
      if (tenant.booking_site_held) {
        await supabase.from("tenants").update({ booking_site_held: false }).eq("id", tenantId);
      }

      // The signup's owner: Meta's StartTrial (once, under the trial id) and PostHog.
      const ownerId = typeof sub.metadata?.d247_signup_auth_user === "string" ? sub.metadata.d247_signup_auth_user : null;
      let daysSinceSignup: number | null = null;
      if (ownerId) {
        try {
          const { data: owner } = await supabase.auth.admin.getUserById(ownerId);
          const meta = readSignupMeta(owner?.user);
          if (meta) {
            const skippedAt = meta.cardSkippedAt ? Date.parse(meta.cardSkippedAt) : NaN;
            if (Number.isFinite(skippedAt)) daysSinceSignup = Math.floor((now.getTime() - skippedAt) / 86_400_000);
            const firstCard = meta.cardSkipped === true && !meta.cardAddedAt;
            const trackable = (meta.mode === "live" && !meta.rehearsal) || !!metaTestCode();
            if (firstCard && trackable) {
              const event = {
                userId: ownerId,
                email: meta.email,
                fullName: meta.fullName,
                phone: meta.phone ?? null,
                signals: meta.tracking ?? null,
                req,
              };
              const promo = typeof sub.metadata?.d247_promo_code === "string" ? sub.metadata.d247_promo_code : null;
              const plan = typeof meta.planId === "string" ? meta.planId : null;
              // Neema, 6 Dec: the trial was counted at signup; this is report only
              // (10 Dec brief: one per card, `card_<subscription id>`).
              await sendAddPaymentInfo(event, { subscriptionId: sub.id, plan, promo });
              // Skipped before that change: no StartTrial was ever sent, so this is their first.
              if (!meta.startTrialSentAt) await sendStartTrialLater(event, { cardOnFile: true, plan, promo });
            }
            if (firstCard) {
              await writeSignupMeta(supabase, ownerId, { cardAddedAt: now.toISOString() });
              await captureServer("card_added_later", ownerId, {
                source,
                days_since_signup: daysSinceSignup,
                promo_code: sub.metadata?.d247_promo_code ?? null,
                tenant_slug: tenant.slug,
                ...(meta.tracking?.utm ?? {}),
              });
            }
          }
        } catch (e) {
          console.error(`${LOG} tracking after the card (non-fatal):`, e);
        }
      }

      // Neema, 7 Dec: a prepaid card gets an email (the portal shows a bar too).
      if (card?.funding === "prepaid") {
        let to: string | null = user.email ?? null;
        let firstName: string | null = null;
        let portalUrl = `https://${tenant.slug}.portal.drive-247.com`;
        if (ownerId) {
          try {
            const { data: owner } = await supabase.auth.admin.getUserById(ownerId);
            const m = readSignupMeta(owner?.user);
            if (m?.email) to = m.email;
            if (m?.fullName) firstName = m.fullName.split(/\s+/)[0] || null;
            if (m?.portalUrl) portalUrl = m.portalUrl;
          } catch (e) {
            console.error(`${LOG} prepaid email: owner lookup (non-fatal):`, e);
          }
        }
        const endIso = sub.status === "trialing" ? trialEndIso(sub) : null;
        const endMs = endIso ? Date.parse(endIso) : NaN;
        if (to) {
          await sendPrepaidCardEmail({
            supabase,
            kind: "saved",
            to,
            firstName,
            portalUrl,
            trialEndText: Number.isFinite(endMs) ? usDay(endMs) : null,
            trialEndMs: Number.isFinite(endMs) ? endMs : null,
            tenantId,
            ownerId: ownerId ?? user.id,
            last4: card.last4 ?? null,
            source: "platform-card",
          });
        }
      }

      console.log(`${LOG} card added for tenant ${tenantId} (${tenant.slug}) from ${source}; trial ends ${trialEndIso(sub)}`);
      return jsonResponse({
        ok: true,
        card: card ? { brand: card.brand, last4: card.last4 } : null,
        trialEnd: trialEndIso(sub),
        siteReleased: tenant.booking_site_held === true,
      });
    }

    return errorResponse("Unknown action", 400);
  } catch (e) {
    console.error(`${LOG} unexpected:`, e);
    return errorResponse("Something went wrong saving the card. Please try again.", 500);
  }
});

/** The host of the page asking, when it is one of ours (for Apple Pay). */
function hostOf(origin: unknown): string | null {
  if (typeof origin !== "string") return null;
  try {
    const u = new URL(origin);
    if (u.protocol !== "https:") return null;
    return u.hostname;
  } catch {
    return null;
  }
}
