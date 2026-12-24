import { sendCardFailedEmail, sendDisputeAlert, sendTeamPaymentFailedAlert, sendTeamSubscriptionEndedAlert } from "../_shared/billing-emails.ts";
import { jsonResponse, errorResponse } from "../_shared/cors.ts";
import Stripe from "https://esm.sh/stripe@14.21.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { recordWebhookDelivery } from "../_shared/webhook-health.ts";
import { onMigrationTaskComplete } from "../_shared/migration-progress.ts";
import {
  getSubscriptionStripeClientForAccount,
  getSubscriptionWebhookSecretCandidates,
  type SubscriptionAccount,
} from "../_shared/subscription-stripe.ts";
import { uploadPaidConversion } from "../_shared/google-ads-conversions.ts";
import { STRIPE_AD_OPT_OUT_KEY } from "../_shared/ad-opt-out.ts";
import { captureServer } from "../_shared/posthog-server.ts";
import { closePausesResumedInStripe } from "../_shared/subscription-pause.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return errorResponse("Method not allowed", 405);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const body = await req.text();
  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    // Recorded, not just refused. Sibling handlers record this exit and this one
    // did not, so a probe that never reaches signature verification left no
    // trace at all — the gap is invisible precisely because nothing is written.
    await recordWebhookDelivery(supabase, {
      platform: "stripe_subscription", outcome: "rejected_signature",
      httpStatus: 400, failureCode: "missing_signature_header",
    });
    return errorResponse("Missing stripe-signature header", 400);
  }

  // Determine mode from Stripe's livemode flag, then verify signature with correct secret
  let payload: any;
  try {
    payload = JSON.parse(body);
  } catch {
    await recordWebhookDelivery(supabase, {
      platform: "stripe_subscription", outcome: "rejected_malformed",
      httpStatus: 400, failureCode: "invalid_json",
    });
    return errorResponse("Invalid JSON body", 400);
  }
  const mode: "test" | "live" = payload.livemode ? "live" : "test";

  // The same webhook URL is registered on both platform accounts (UK legacy +
  // UAE) during the migration. Try each account's signing secret — whichever
  // verifies tells us which account the event came from.
  const candidates = getSubscriptionWebhookSecretCandidates(mode);
  if (candidates.length === 0) {
    console.error(`Missing webhook secret for mode: ${mode}`);
    // THE EXIT THIS FEATURE EXISTS FOR. With no signing secret configured,
    // EVERY subscription event is refused with a 500 and Stripe eventually
    // stops retrying — tenant billing silently stops syncing, and until this
    // record existed there was nothing anywhere to say so. A 500 here is a
    // platform misconfiguration, never the caller's fault, so it is recorded
    // as `failed` rather than as a rejection.
    await recordWebhookDelivery(supabase, {
      platform: "stripe_subscription", outcome: "failed", mode,
      httpStatus: 500, failureCode: "webhook_secret_not_configured",
    });
    return errorResponse("Webhook not configured", 500);
  }

  let event: Stripe.Event | null = null;
  let account: SubscriptionAccount = "uk";
  let stripe: Stripe | null = null;
  for (const candidate of candidates) {
    try {
      const client = getSubscriptionStripeClientForAccount(candidate.account, mode);
      event = await client.webhooks.constructEventAsync(body, signature, candidate.secret);
      account = candidate.account;
      stripe = client;
      break;
    } catch (_err) {
      // Wrong secret (or missing key) for this candidate — try the next one.
    }
  }

  if (!event || !stripe) {
    console.error("Webhook signature verification failed for all configured accounts");
    // Fail-open health record — see _shared/webhook-health.ts.
    await recordWebhookDelivery(supabase, {
      platform: "stripe_subscription", outcome: "rejected_signature",
      httpStatus: 400, failureCode: "signature_mismatch",
    });
    return errorResponse("Invalid signature", 400);
  }

  console.log(`Subscription webhook event: ${event.type} (${event.id}) [account: ${account}, mode: ${mode}]`);

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const sessionObj = event.data.object as any;
        if (sessionObj.metadata?.type === "credit_purchase") {
          await handleCreditPurchase(supabase, sessionObj, event.id, account);
        } else {
          await handleCheckoutCompleted(stripe, supabase, sessionObj, account, mode);
        }
        break;
      }
      // 'created' routes to the same handler purely for its self-heal insert. A
      // subscription that reaches Stripe but never reaches us — checkout webhook
      // lost to an outage, or one an operator built by hand in the Dashboard —
      // used to be invisible forever: every later update was an UPDATE matching
      // zero rows, and the reconciler only walks rows we already have.
      case "customer.subscription.created":
      case "customer.subscription.updated":
        await handleSubscriptionUpdated(stripe, supabase, event.data.object, account);
        break;
      case "customer.subscription.deleted":
        await handleSubscriptionDeleted(supabase, event.data.object, account, event.livemode);
        break;
      // A card added under Wallet on Stripe's billing page becomes the customer's
      // default. The subscription itself does not change, so this is the only event.
      case "customer.updated":
        await handleCustomerUpdated(stripe, supabase, event.data.object);
        break;
      case "invoice.paid":
        await handleInvoicePaid(supabase, event.data.object, stripe);
        // In the background: Stripe gets its answer without waiting on Google.
        inBackground(reportFirstPayment(supabase, event.data.object, stripe, event.livemode));
        break;
      // feat-005 D13: Stripe warns 3 days before a trial ends.
      // Trial-ending emails are sent by customer-management-run (Haris, feat-010:
      // 3, 2 and 1 days before), not from this webhook, so a company gets one set.
      case "invoice.payment_failed":
        await handleInvoicePaymentFailed(supabase, event.data.object, event.livemode);
        break;
      // An invoice can stop being owed WITHOUT being paid — support voids it as
      // goodwill, or Stripe writes it off. Nothing used to tell us, so the local
      // row stayed 'open' forever. That matters because the portal anchors the
      // 7-day grace clock on the OLDEST open invoice: a long-dead voided invoice
      // silently pinned the anchor in the past, which means graceEndsAt was
      // permanently expired and the tenant was hard-blocked with a "pay your
      // pending invoice" link pointing at an invoice Stripe considers settled —
      // with no self-service way out.
      case "invoice.voided":
      case "invoice.marked_uncollectible":
      case "invoice.deleted":
        await handleInvoiceClosed(supabase, event.data.object, event.type);
        break;
      // Money can flow BACKWARDS, and nothing here used to notice. A refund
      // issued from the Stripe dashboard leaves the invoice at status 'paid',
      // and the reconciler compares only status/amounts due+paid — so billing
      // history and the admin revenue roll-up both kept reporting money we had
      // already given back. A dispute is worse: the funds are clawed back
      // immediately while the tenant keeps full platform access, on no screen.
      case "charge.refunded":
        await handleChargeRefunded(supabase, event.data.object);
        break;
      case "charge.dispute.created":
      case "charge.dispute.updated":
      case "charge.dispute.closed":
        await handleChargeDispute(supabase, event.data.object, event.type, stripe);
        break;
      default:
        console.log(`Unhandled subscription webhook event: ${event.type}`);
    }
  } catch (error) {
    // Return 500 (not 200) so Stripe retries for up to 3 days. All handlers are
    // idempotent (upsert/onConflict, re-flip no-ops, retire matches nothing on
    // replay), so a retried event is safe — and a transient DB/Stripe error
    // during a migration no longer silently loses the whole event.
    console.error(`Error handling ${event.type}:`, error);
    await recordWebhookDelivery(supabase, {
      platform: "stripe_subscription", outcome: "failed",
      eventId: event?.id, eventType: event?.type,
      httpStatus: 500, failureCode: "handler_threw",
    });
    return errorResponse(`Handler error for ${event.type}: ${error?.message ?? error}`, 500);
  }

  await recordWebhookDelivery(supabase, {
    platform: "stripe_subscription", outcome: "handled",
    eventId: event?.id, eventType: event?.type, httpStatus: 200,
  });
  return jsonResponse({ received: true });
});

/**
 * Convert a Stripe unix-seconds timestamp to ISO, or null if it is absent or
 * unusable. `new Date(undefined * 1000)` is an Invalid Date whose .toISOString()
 * THROWS RangeError — the bug this guards against.
 */
function toIsoOrNull(unixSeconds: unknown): string | null {
  const n = Number(unixSeconds);
  if (!Number.isFinite(n) || n <= 0) return null;
  const d = new Date(n * 1000);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Resolve a subscription's billing window.
 *
 * Stripe REMOVED `current_period_start` / `current_period_end` from the
 * Subscription object in API version 2025-03-31 (basil) and moved them onto the
 * subscription ITEMS. A webhook payload is rendered at the *endpoint's*
 * configured API version, which can be newer than the SDK version we pin
 * (2023-10-16) — so the raw event may omit these fields even though an SDK
 * `subscriptions.retrieve()` still returns them.
 *
 * Reading them unguarded threw `RangeError: Invalid time value`, which 500'd
 * EVERY customer.subscription.updated event and silently froze the DB (Stripe
 * then retried and failed again). Prefer the SDK-retrieved object, fall back to
 * the raw event, then to item-level fields, and never throw.
 *
 * Returns nulls when nothing is resolvable; callers must OMIT the columns in
 * that case rather than writing null over a previously-good value.
 */
function resolveSubscriptionPeriod(
  ...candidates: any[]
): { start: string | null; end: string | null } {
  for (const sub of candidates) {
    if (!sub) continue;
    const item = sub.items?.data?.[0];
    const start =
      toIsoOrNull(sub.current_period_start) ?? toIsoOrNull(item?.current_period_start);
    const end =
      toIsoOrNull(sub.current_period_end) ?? toIsoOrNull(item?.current_period_end);
    if (start || end) return { start, end };
  }
  return { start: null, end: null };
}

/** Spread-able patch that never clobbers a good stored period with null. */
function periodPatch(period: { start: string | null; end: string | null }) {
  return {
    ...(period.start ? { current_period_start: period.start } : {}),
    ...(period.end ? { current_period_end: period.end } : {}),
  };
}

/**
 * The subscription an invoice belongs to.
 *
 * Stripe relocated this in the 2025 API versions: `invoice.subscription` became
 * `invoice.parent.subscription_details.subscription`. Same class of change as
 * the current_period_* move that took the webhook down — and because a webhook
 * payload is rendered at the ENDPOINT's API version, a newer endpoint silently
 * yields undefined here, which would strand every invoice event with
 * "No tenant found". Read both shapes.
 */
function resolveInvoiceSubscriptionId(invoice: any): string | null {
  const direct = invoice?.subscription;
  if (typeof direct === "string" && direct) return direct;
  if (direct?.id) return direct.id;
  const nested = invoice?.parent?.subscription_details?.subscription;
  if (typeof nested === "string" && nested) return nested;
  if (nested?.id) return nested.id;
  return null;
}

/**
 * Tenant id carried on the invoice itself, via the subscription metadata Stripe
 * copies onto it.
 *
 * Last-resort resolver for the invoice handlers, which otherwise only ask local
 * state ("which tenant owns this customer / this subscription row?"). That is
 * circular for a tenant we have no rows for yet: Stripe does not guarantee
 * delivery order, so invoice.payment_failed can arrive before the
 * subscription.created that would have adopted the subscription — and the
 * invoice was then dropped with a 200, permanently.
 */
function resolveInvoiceTenantId(invoice: any): string | null {
  return (
    invoice?.parent?.subscription_details?.metadata?.tenant_id ||
    invoice?.subscription_details?.metadata?.tenant_id ||
    invoice?.metadata?.tenant_id ||
    null
  );
}

type ResolvedCard = { brand?: string; last4?: string; exp_month?: number; exp_year?: number };

/**
 * Find the card that will actually be charged for this subscription.
 *
 * We only ever read `subscription.default_payment_method`, which is null unless
 * a payment method was explicitly pinned to the subscription. Stripe Checkout
 * normally attaches the card to the CUSTOMER instead and bills through
 * `invoice_settings.default_payment_method` — so the field we read is empty for
 * most healthy subscriptions.
 *
 * Result: 19 of 26 live subscriptions stored no card at all, and the portal
 * told tenants Stripe charges every month "No payment method on file". Worst
 * for the past_due tenants, who were simultaneously being told to go and fix a
 * card we claimed did not exist.
 *
 * Checked in the order Stripe itself resolves them, then a last resort of any
 * card on the customer. Returns null when nothing is found, and callers must
 * leave the stored card untouched in that case rather than blanking it.
 */
async function resolveSubscriptionCard(stripe: Stripe, sub: any): Promise<ResolvedCard | null> {
  const fromPm = (pm: any): ResolvedCard | null =>
    pm?.card ? { brand: pm.card.brand, last4: pm.card.last4, exp_month: pm.card.exp_month, exp_year: pm.card.exp_year } : null;

  // 1. Pinned to the subscription (already expanded by the caller).
  const direct = fromPm(sub?.default_payment_method);
  if (direct) return direct;

  const customerId = typeof sub?.customer === "string" ? sub.customer : sub?.customer?.id;
  if (!customerId) return null;

  try {
    // 2. The customer's invoice default — where Checkout usually puts it.
    const customer: any = await stripe.customers.retrieve(customerId, {
      expand: ["invoice_settings.default_payment_method"],
    });
    if (customer?.deleted) return null;
    const fromCustomer = fromPm(customer?.invoice_settings?.default_payment_method);
    if (fromCustomer) return fromCustomer;

    // 3. Whatever actually paid the most recent invoice.
    const latestInvoiceId =
      typeof sub?.latest_invoice === "string" ? sub.latest_invoice : sub?.latest_invoice?.id;
    if (latestInvoiceId) {
      const inv: any = await stripe.invoices.retrieve(latestInvoiceId, {
        expand: ["payment_intent.payment_method"],
      });
      const fromInvoice = fromPm(inv?.payment_intent?.payment_method);
      if (fromInvoice) return fromInvoice;
    }

    // 4. Any card on file — better than telling a paying tenant they have none.
    const pms = await stripe.paymentMethods.list({ customer: customerId, type: "card", limit: 1 });
    const fromList = fromPm(pms?.data?.[0]);
    if (fromList) return fromList;
  } catch (e) {
    console.warn(`Could not resolve card for subscription ${sub?.id}:`, (e as any)?.message ?? e);
  }
  return null;
}

/** Columns the go-live readiness gate needs. */
const GO_LIVE_SELECT =
  "setup_completed_at, stripe_charges_enabled, own_stripe_account_id, stripe_onboarding_complete, bonzah_username";

/**
 * Decide which capabilities may switch from test to live now that the tenant is
 * paying.
 *
 * WHY THIS GATE EXISTS. Paying for the platform is not the same as being ready
 * to take real money or bind real insurance. This previously flipped BOTH
 * stripe_mode and bonzah_mode to 'live' on the sole condition that
 * setup_completed_at was NULL — which is an idempotency guard ("only once"),
 * not a readiness check. Production evidence when this was found: of the 9
 * tenants due to auto-go-live, EIGHT had no Bonzah credentials at all and none
 * had stripe_charges_enabled=true. Flipping those would have pointed real
 * customer bookings at an unconfigured live insurance integration.
 *
 * Rule: switch a capability to live only when THAT capability is configured.
 * They are decided independently — a tenant with Connect ready but no Bonzah
 * credentials goes live on payments only.
 *
 * setup_completed_at is stamped ONLY when everything went live, so a tenant
 * that finishes configuring later is still picked up by a subsequent event
 * instead of being permanently marked done while stuck in test mode.
 */
function resolveGoLive(tenant: any): {
  patch: Record<string, unknown>;
  reason: string;
} {
  if (!tenant || tenant.setup_completed_at) return { patch: {}, reason: "already-complete" };

  const connectReady =
    tenant.stripe_charges_enabled === true ||
    (!!tenant.own_stripe_account_id && tenant.stripe_onboarding_complete === true);
  const bonzahReady = !!tenant.bonzah_username;

  const patch: Record<string, unknown> = {};
  if (connectReady) patch.stripe_mode = "live";
  if (bonzahReady) patch.bonzah_mode = "live";

  // Only "done" when there is nothing left to switch on.
  if (connectReady && bonzahReady) {
    patch.setup_completed_at = new Date().toISOString();
  }

  return {
    patch,
    reason: `connectReady=${connectReady} bonzahReady=${bonzahReady}`,
  };
}

async function handleCheckoutCompleted(
  stripe: Stripe,
  supabase: any,
  session: any,
  account: SubscriptionAccount,
  mode: "test" | "live"
) {
  if (session.mode !== "subscription") return;

  const tenantId = session.metadata?.tenant_id;
  if (!tenantId) { console.error("No tenant_id in checkout session metadata"); return; }

  const subscriptionId = session.subscription;
  if (!subscriptionId) { console.error("No subscription ID in checkout session"); return; }

  const planId = session.metadata?.plan_id || null;
  const planName = session.metadata?.plan_name || null;
  const isUaeMigration = account === "uae" && session.metadata?.migration === "uae-capture";

  // UK→UAE migration: retire the legacy UK subscription BEFORE upserting the
  // new UAE row (a partial unique index allows only one active/trialing/
  // past_due row per tenant). The Stripe-side UK subscription is set to
  // cancel_at_period_end so it simply stops when the already-paid period ends.
  if (isUaeMigration) {
    // Flip the tenant to the UAE account FIRST so the post-migration guard in
    // handleSubscriptionUpdated ignores the UK subscription.updated event that
    // the cancel_at_period_end call below will trigger (it can arrive before
    // this handler finishes).
    await supabase
      .from("tenants")
      .update({ subscription_account: "uae" })
      .eq("id", tenantId);

    const { data: oldSubs } = await supabase
      .from("tenant_subscriptions")
      .select("id, stripe_subscription_id, stripe_account, status, current_period_end")
      .eq("tenant_id", tenantId)
      .in("status", ["active", "trialing", "past_due"])
      .neq("stripe_subscription_id", subscriptionId);

    for (const oldSub of oldSubs || []) {
      if (oldSub.stripe_subscription_id) {
        // Cancel the old sub on WHICHEVER account it actually lives on — a UK
        // legacy sub, OR a duplicate UAE sub from a re-generated capture link.
        // If this throws we let it propagate (event 500s → Stripe retries):
        // NEVER retire the DB row while its Stripe subscription is still live,
        // or it double-bills invisibly.
        const oldAccount = oldSub.stripe_account === "uae" ? "uae" : "uk";
        const oldStripe = getSubscriptionStripeClientForAccount(oldAccount, mode);
        try {
          if (oldAccount === "uae" || oldSub.status === "past_due") {
            // Duplicate UAE sub = redundant; past-due UK sub has no paid period to
            // preserve and its open invoice would keep smart-retrying. Kill both now.
            await oldStripe.subscriptions.cancel(oldSub.stripe_subscription_id);
            console.log(`UAE migration: canceled ${oldAccount} subscription ${oldSub.stripe_subscription_id} (status ${oldSub.status}) for tenant ${tenantId}`);
          } else {
            // Active/trialing UK sub: let the already-paid period run out.
            await oldStripe.subscriptions.update(oldSub.stripe_subscription_id, {
              cancel_at_period_end: true,
            });
            console.log(`UAE migration: set UK subscription ${oldSub.stripe_subscription_id} to cancel_at_period_end for tenant ${tenantId}`);
          }
        } catch (cancelErr) {
          // A subscription that doesn't exist on that account can't double-bill,
          // so a stale/foreign DB reference must NOT block the migration forever
          // (it would 500 → Stripe retries → stuck). Anything else (network,
          // auth, rate limit) still propagates so we never retire a row whose
          // Stripe subscription is genuinely still live.
          const code = (cancelErr as any)?.code;
          const msg = String((cancelErr as any)?.message ?? cancelErr);
          const alreadyGone =
            code === "resource_missing" || /no such subscription/i.test(msg);
          if (!alreadyGone) throw cancelErr;
          console.warn(
            `UAE migration: subscription ${oldSub.stripe_subscription_id} not found on the ${oldAccount} account — treating as already cancelled. (${msg})`
          );
        }
      }
      // Only reached once the Stripe-side cancel above succeeded.
      await supabase
        .from("tenant_subscriptions")
        .update({
          status: "canceled",
          canceled_at: new Date().toISOString(),
          ended_at: oldSub.current_period_end || new Date().toISOString(),
        })
        .eq("id", oldSub.id);
      console.log(`UAE migration: retired legacy subscription row ${oldSub.id} for tenant ${tenantId}`);
    }
  }

  // Set when this checkout completes the operator's "confirm payment details"
  // migration task, so we notify + reward once the tenant row is updated.
  let migrationPaymentCaptured = false;

  let resolvedPlanName = planName || "pro";
  if (planId) {
    const { data: plan } = await supabase
      .from("subscription_plans")
      .select("name")
      .eq("id", planId)
      .single();
    if (plan) resolvedPlanName = plan.name;
  }

  const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ["default_payment_method"],
  });

  // Checkout usually attaches the card to the customer, not the subscription —
  // see resolveSubscriptionCard.
  const card = await resolveSubscriptionCard(stripe, subscription);

  const { error: subError } = await supabase
    .from("tenant_subscriptions")
    .upsert({
      tenant_id: tenantId,
      stripe_subscription_id: subscription.id,
      stripe_customer_id: subscription.customer as string,
      status: subscription.status,
      plan_name: resolvedPlanName,
      plan_id: planId,
      amount: subscription.items.data[0]?.price?.unit_amount || 0,
      currency: subscription.currency,
      interval: subscription.items.data[0]?.price?.recurring?.interval || "month",
      ...periodPatch(resolveSubscriptionPeriod(subscription)),
      // Omit rather than null when unresolvable: this is an UPSERT, so writing
      // nulls on a replay would wipe a card we had already recorded.
      ...(card
        ? {
            card_brand: card.brand || null,
            card_last4: card.last4 || null,
            card_exp_month: card.exp_month || null,
            card_exp_year: card.exp_year || null,
          }
        : {}),
      trial_end: subscription.trial_end
        ? new Date(subscription.trial_end * 1000).toISOString()
        : null,
      // Tag which platform account bills this subscription. UK rows keep the
      // column's default; only events verified from the UAE account tag 'uae'.
      ...(account === "uae" ? { stripe_account: "uae" } : {}),
    }, { onConflict: "stripe_subscription_id" });

  if (subError) { console.error("Error upserting subscription:", subError); throw subError; }

  // If trialing, force test mode for Stripe Connect and Bonzah so tenant can configure safely.
  // EXCEPTION: a uae-capture migration rides Stripe's trial primitive purely to
  // defer the first UAE charge until the paid UK period ends — the tenant is an
  // existing (often live) operator, so never knock them back to test mode.
  const tenantUpdate: Record<string, any> = {
    subscription_plan: resolvedPlanName,
    stripe_subscription_customer_id: subscription.customer as string,
  };
  // feat-021: subscribing with a card takes the booking site off "Opening soon".
  if (card && ["active", "trialing", "past_due"].includes(subscription.status)) {
    tenantUpdate.booking_site_held = false;
  }
  if (isUaeMigration) {
    tenantUpdate.subscription_account = "uae";
    migrationPaymentCaptured = true;
    console.log(`UAE migration complete for tenant ${tenantId} — subscription now bills on the UAE account`);
  } else if (subscription.status === "trialing") {
    // Forcing test mode is a KINDNESS TO A NEW OPERATOR — it lets them wire up
    // Connect and Bonzah during their trial without touching real money. Applied
    // to an ESTABLISHED LIVE operator it is a catastrophe: _shared/stripe-client.ts
    // reads tenants.stripe_mode to choose the Connect account for customer
    // booking payments, so their real rentals start charging the TEST account.
    // Customers see a successful payment; no money arrives. Insurance binds in
    // Bonzah test.
    //
    // The old condition was only "the new subscription is trialing", which is
    // true for every plan we sell — every one carries trial_days > 0 or
    // billing_model 'upfront_monthly', and both set a trial on the Stripe
    // subscription. So a live operator whose subscription lapsed and who then
    // re-subscribed was silently knocked back to test.
    //
    // Worse, it is not symmetric: the way back is resolveGoLive, which requires
    // Connect readiness columns to be populated. For a tenant billing through
    // the managed account those columns are empty, so nothing ever writes
    // stripe_mode back and the flip is PERMANENT.
    //
    // So: only ever demote a tenant who has not already gone live.
    const { data: current } = await supabase
      .from("tenants")
      .select("stripe_mode, bonzah_mode, setup_completed_at, stripe_charges_enabled, own_stripe_account_id, stripe_onboarding_complete")
      .eq("id", tenantId)
      .maybeSingle();

    const hasBeenLive =
      current?.stripe_mode === "live" ||
      current?.bonzah_mode === "live" ||
      !!current?.setup_completed_at ||
      current?.stripe_charges_enabled === true ||
      (!!current?.own_stripe_account_id && current?.stripe_onboarding_complete === true);

    if (hasBeenLive) {
      console.log(
        `Trial started for tenant ${tenantId} — NOT forcing test mode: this is an established live operator (stripe_mode=${current?.stripe_mode}, setup_completed_at=${current?.setup_completed_at})`
      );
    } else {
      tenantUpdate.stripe_mode = "test";
      tenantUpdate.bonzah_mode = "test";
      tenantUpdate.setup_completed_at = null;
      console.log(`Trial started for new tenant ${tenantId} — forcing test mode for Stripe Connect & Bonzah`);
    }
  }

  const { error: tenantError } = await supabase
    .from("tenants")
    .update(tenantUpdate)
    .eq("id", tenantId);

  if (tenantError) console.error("Error updating tenant plan:", tenantError);

  // ── Platform Terms of Service acceptance (authoritative record) ────────────
  //
  // create-subscription-checkout also stamps this when the in-app checkbox was
  // ticked, but THIS is the record that matters, for two reasons:
  //   · it fires on a COMPLETED payment, not on a session that may be abandoned
  //   · when Stripe's consent_collection is enabled, session.consent.terms_of_service
  //     is Stripe's own attestation, collected on their hosted page. That cannot
  //     be forged by a caller hitting our edge function directly, which is the
  //     one thing a client-sent boolean can never rule out.
  //
  // Written as a SEPARATE update rather than folded into tenantUpdate above,
  // because it needs write-once semantics (`.is(null)`) that must not apply to
  // the plan/status fields — and because a failure here must not roll back the
  // subscription sync.
  //
  // Deliberately silent for paths that carry no tos metadata (notably the
  // super-admin-driven create-uae-subscription-capture migration): absence of
  // consent data means nobody accepted anything, so nothing should be recorded.
  {
    const stripeConsent = session.consent?.terms_of_service === "accepted";
    const inAppConsent = session.metadata?.tos_accepted_in_app === "true";
    const tosVersion = session.metadata?.tos_version || null;
    // Set by create-subscription-checkout. Absent on the UAE migration path and
    // on any older session, which read as "operator" — correct, because those
    // paths only ever reach here carrying Stripe's own consent.
    const actorIsOperator = session.metadata?.tos_actor !== "super_admin";

    // Stripe's consent is attested by whoever COMPLETED the payment (always the
    // operator), so it counts regardless of who created the session. The in-app
    // boolean is forgeable and belongs to the session's creator, so it counts
    // only when that creator was the operator.
    if (tosVersion && (stripeConsent || (inAppConsent && actorIsOperator))) {
      const { error: tosError } = await supabase
        .from("tenants")
        .update({
          platform_tos_accepted_at: new Date().toISOString(),
          platform_tos_version: tosVersion,
          platform_tos_accepted_by: session.metadata?.tos_accepted_by || null,
          platform_tos_accepted_by_email:
            session.metadata?.tos_accepted_by_email ||
            session.customer_details?.email ||
            null,
          // Stripe does not expose the acceptor's IP on the session, and the
          // one visible here would be Stripe's webhook egress, not the tenant's
          // — so leave whatever create-subscription-checkout captured. This is
          // why the filter below is on platform_tos_accepted_at rather than a
          // blanket overwrite.
        })
        .eq("id", tenantId)
        // Write-once: the FIRST acceptance is the legally meaningful one. If
        // create-subscription-checkout already stamped it minutes ago, this is
        // a no-op — which is correct, and also makes the handler safe under
        // Stripe's at-least-once webhook redelivery.
        .is("platform_tos_accepted_at", null);

      if (tosError) {
        console.error(`Error recording platform ToS acceptance for tenant ${tenantId}:`, tosError);
      } else {
        console.log(
          `Platform ToS acceptance recorded for tenant ${tenantId} (version ${tosVersion}, stripe_consent=${stripeConsent}, in_app=${inAppConsent})`,
        );
      }
    } else {
      // Log both signals, not just the missing-version case: "nothing recorded"
      // is otherwise indistinguishable from "the checkbox is not wired".
      console.warn(
        `No ToS acceptance recorded for tenant ${tenantId} on session ${session.id} (tos_version=${tosVersion ?? "none"}, stripe_consent=${stripeConsent}, in_app=${inAppConsent}, actor=${session.metadata?.tos_actor ?? "unknown"})`,
      );
    }
  }

  // Auto-refund the $1 card-verification charge if present.
  // In `mode: "subscription"` Checkout, session.payment_intent is ALWAYS null —
  // the $1 setup-fee charge lives on the subscription's first invoice's
  // payment_intent. Resolve it from there (this is why the $1 was never
  // actually being refunded before).
  if (session.metadata?.setup_fee === "true") {
    try {
      let piId: string | null = (session.payment_intent as string) || null;
      if (!piId && subscription.latest_invoice) {
        const inv = await stripe.invoices.retrieve(
          subscription.latest_invoice as string,
          { expand: ["payment_intent"] }
        );
        const invPi = (inv as any).payment_intent;
        piId = typeof invPi === "string" ? invPi : invPi?.id || null;
      }
      if (piId) {
        const refund = await stripe.refunds.create({
          payment_intent: piId,
          // Refund ONLY the $1 verification, never a plan charge. setup_fee is now set
          // solely for deferred-charge plans (trial/upfront) whose first invoice is
          // $1-only, but cap defensively at the hardcoded verification amount (100 minor
          // units) so an amount-less refund can never return a plan charge that happens
          // to share the first invoice's payment_intent.
          amount: 100,
          reason: "requested_by_customer",
        });
        console.log(`Auto-refunded $1 verification charge (refund: ${refund.id}, PI: ${piId}) for tenant ${tenantId}`);
      } else {
        console.warn(`setup_fee set but no payment_intent found to refund for tenant ${tenantId}`);
      }
    } catch (refundErr) {
      console.warn(`Failed to auto-refund verification charge for tenant ${tenantId}:`, refundErr.message);
    }
  }

  // Silently attach the metered e-sign usage price to the subscription. It is
  // deliberately kept OFF the Checkout page (it renders as a confusing duplicate
  // "Drive247 Platform Subscription" row), so we add it here after the fact.
  // Per-signature billing (report-usage-event → Stripe meter) needs this price on
  // the subscription to actually bill. Non-fatal: a failure here must never block
  // the subscription setup or the $1 refund above — worst case, e-sign usage is
  // uncharged until re-synced, which we surface with an error log. Idempotent on
  // Stripe retries via the existing-item guard (the price only ever appears once).
  const meteredPriceId = session.metadata?.esign_metered_price_id;
  if (meteredPriceId) {
    try {
      const alreadyAttached = subscription.items.data.some(
        (i: any) => i.price?.id === meteredPriceId
      );
      if (!alreadyAttached) {
        await stripe.subscriptionItems.create({
          subscription: subscription.id,
          price: meteredPriceId,
          proration_behavior: "none",
        });
        console.log(`Attached metered e-sign price ${meteredPriceId} to subscription ${subscription.id} for tenant ${tenantId}`);
      }
    } catch (meterErr) {
      console.error(`Failed to attach metered e-sign price to subscription ${subscription.id} for tenant ${tenantId}:`, (meterErr as any)?.message ?? meterErr);
    }
  }

  // Task 2 done: notify the admin and grant the 100-credit reward if the
  // operator has now completed both migration steps. Best-effort by design —
  // it must never fail the webhook (which would trigger a Stripe retry of an
  // already-successful subscription setup).
  if (migrationPaymentCaptured) {
    await onMigrationTaskComplete(supabase, tenantId, "payment");
  }

  // ── Settle an anonymous subscription link, if this checkout came from one ──
  //
  // Additive and fully contained: a checkout with no subscription_link_id (every
  // existing flow) skips this entirely, and a throw here can never fail a
  // checkout that Stripe has already collected money for.
  //
  // The status gate is the point. This handler is reached for ANY completed
  // session — there is no payment_status check above, and `status` is written
  // verbatim — so an abandoned SCA challenge lands as 'incomplete'. Marking the
  // link paid on that would show George a green "Paid" for a customer who never
  // successfully paid. settle_subscription_link enforces the same rule again in
  // SQL; this gate just avoids a pointless call.
  const linkId = session.metadata?.subscription_link_id;
  if (linkId) {
    try {
      if (["active", "trialing", "past_due"].includes(subscription.status)) {
        await supabase.rpc("settle_subscription_link", {
          p_link_id: linkId,
          p_source: "webhook",
          p_stripe_subscription_id: subscription.id,
        });
        // Tell both sides. Fire-and-forget and separately try/caught: the money
        // is already correct at this point, and an email must never be able to
        // fail a webhook Stripe would then retry for three days.
        try {
          await supabase.functions.invoke("notify-subscription-activated", { body: { linkId } });
        } catch (notifyErr) {
          console.error(`[subscription-webhook] activation notify failed for ${linkId}:`, notifyErr);
        }
      } else {
        await supabase
          .from("subscription_links")
          .update({
            payment_attempted_at: new Date().toISOString(),
            last_failure_reason: `subscription_${subscription.status}`,
          })
          .eq("id", linkId)
          .eq("status", "pending");
      }
    } catch (linkErr) {
      console.error(`[subscription-webhook] link settlement failed for ${linkId}:`, linkErr);
    }
  }

  console.log(`Subscription ${subscription.id} activated for tenant ${tenantId}, plan: ${resolvedPlanName}`);
}

/**
 * Adopt a subscription that exists in Stripe but has no local row.
 *
 * Reachable whenever `checkout.session.completed` never landed — a webhook
 * outage (we had one), a hand-built Dashboard subscription for a sales-led
 * deal, or an endpoint misconfigured at the moment of signup. Before this, the
 * tenant was billed by Stripe while the portal showed them as never-subscribed,
 * and no later event could repair it: every `subscription.updated` was an
 * UPDATE matching zero rows, and reconcile-subscriptions iterates DB rows so it
 * cannot discover a subscription it has never recorded.
 *
 * Returns false (without throwing) only on a unique-index conflict — see below.
 */
async function insertMissingSubscription(
  supabase: any,
  subscription: any,
  fullSub: any,
  card: any,
  tenantId: string,
  account: SubscriptionAccount
): Promise<boolean> {
  const planId = subscription.metadata?.plan_id || null;
  let planName = subscription.metadata?.plan_name || null;
  if (!planName && planId) {
    const { data: plan } = await supabase
      .from("subscription_plans").select("name").eq("id", planId).maybeSingle();
    planName = plan?.name || null;
  }

  const item = fullSub.items?.data?.[0];

  const { error } = await supabase.from("tenant_subscriptions").insert({
    tenant_id: tenantId,
    stripe_subscription_id: subscription.id,
    stripe_customer_id: subscription.customer as string,
    plan_id: planId,
    plan_name: planName || "pro",
    amount: item?.price?.unit_amount || 0,
    currency: fullSub.currency || "usd",
    interval: item?.price?.recurring?.interval || "month",
    status: subscription.status,
    ...periodPatch(resolveSubscriptionPeriod(fullSub, subscription)),
    cancel_at: subscription.cancel_at ? new Date(subscription.cancel_at * 1000).toISOString() : null,
    canceled_at: subscription.canceled_at ? new Date(subscription.canceled_at * 1000).toISOString() : null,
    ended_at: subscription.ended_at ? new Date(subscription.ended_at * 1000).toISOString() : null,
    trial_end: subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null,
    ...cancellationPatch(fullSub?.cancellation_details ? fullSub : subscription),
    card_brand: card?.brand || null,
    card_last4: card?.last4 || null,
    card_exp_month: card?.exp_month || null,
    card_exp_year: card?.exp_year || null,
    ...(account === "uae" ? { stripe_account: "uae" } : {}),
  });

  if (!error) {
    console.log(
      `Adopted unseen subscription ${subscription.id} for tenant ${tenantId} (status ${subscription.status}) — no local row existed`
    );
    return true;
  }

  // 23505 = the partial unique index allowing ONE active/trialing/past_due row
  // per tenant. That means this tenant already has a different live
  // subscription: a genuine data conflict (two billable subscriptions in
  // Stripe), not a transient fault. Retrying for three days cannot resolve it,
  // and guessing which one wins could retire a subscription Stripe is still
  // charging — so log loudly and let the event settle. It is also the benign
  // ordering during a UAE migration, where subscription.created can arrive
  // before checkout.session.completed retires the legacy row; that handler
  // performs the swap correctly moments later.
  if (error.code === "23505") {
    console.error(
      `CONFLICT adopting ${subscription.id} for tenant ${tenantId}: another active/trialing/past_due subscription already exists. Not retrying — resolve in Stripe.`
    );
    return false;
  }

  console.error("Error inserting unseen subscription:", error);
  throw error;
}

async function handleSubscriptionUpdated(
  stripe: Stripe,
  supabase: any,
  subscription: any,
  account: SubscriptionAccount
) {
  const tenantId = subscription.metadata?.tenant_id;
  if (!tenantId) { console.error("No tenant_id in subscription metadata"); return; }

  // Post-migration guard: once a tenant bills on the UAE account, events about
  // their legacy UK subscription (which is winding down via
  // cancel_at_period_end) must not overwrite the retired DB row or the
  // tenant's plan — the UAE subscription is now the source of truth.
  if (account === "uk") {
    const { data: tenantRow } = await supabase
      .from("tenants")
      .select("subscription_account")
      .eq("id", tenantId)
      .maybeSingle();
    if (tenantRow?.subscription_account === "uae") {
      console.log(`Ignoring UK subscription.updated for migrated tenant ${tenantId} (sub ${subscription.id})`);
      return;
    }
  }

  const fullSub = await stripe.subscriptions.retrieve(subscription.id, {
    expand: ["default_payment_method"],
  });

  const card = await resolveSubscriptionCard(stripe, fullSub);

  // Resumed in Stripe by hand: close the pause booked here too.
  try {
    const closed = await closePausesResumedInStripe(supabase, fullSub.id, fullSub.pause_collection);
    if (closed) console.log(`Closed ${closed} pause(s) for ${fullSub.id}: resumed in Stripe`);
  } catch (e) {
    console.error(`Could not close the pause for ${fullSub.id}:`, e);
  }

  // READ FROM fullSub, NOT FROM THE EVENT.
  //
  // The event payload is a snapshot of the subscription when the event was
  // CREATED, and Stripe retries a failed delivery with backoff for up to three
  // days. fullSub was just fetched, so it is current by definition.
  //
  // The old code wrote the event's status while already using fullSub for the
  // periods, which let a late retry overwrite newer truth. Cancel a
  // subscription and Stripe emits both 'updated' (still active, cancel_at set)
  // and 'deleted'. If the 'updated' delivery fails once and is retried after
  // 'deleted' has been processed, it wrote status back to 'active' with
  // canceled_at/ended_at nulled — resurrecting a canceled subscription, handing
  // back full paid access, and re-running the auto-go-live path with it.
  const authoritative = {
    status: fullSub.status ?? subscription.status,
    cancel_at: fullSub.cancel_at ?? subscription.cancel_at,
    canceled_at: fullSub.canceled_at ?? subscription.canceled_at,
    ended_at: fullSub.ended_at ?? subscription.ended_at,
    trial_end: fullSub.trial_end ?? subscription.trial_end,
  };

  const patch = {
    status: authoritative.status,
    // fullSub first: it comes from the SDK pinned to apiVersion 2023-10-16, so
    // it still carries top-level period fields even when the newer-versioned
    // webhook payload omits them.
    ...periodPatch(resolveSubscriptionPeriod(fullSub, subscription)),
    cancel_at: authoritative.cancel_at ? new Date(authoritative.cancel_at * 1000).toISOString() : null,
    canceled_at: authoritative.canceled_at ? new Date(authoritative.canceled_at * 1000).toISOString() : null,
    ended_at: authoritative.ended_at ? new Date(authoritative.ended_at * 1000).toISOString() : null,
    trial_end: authoritative.trial_end
      ? new Date(authoritative.trial_end * 1000).toISOString()
      : null,
    ...cancellationPatch(fullSub?.cancellation_details ? fullSub : subscription),
    ...(card
      ? {
          card_brand: card.brand || null,
          card_last4: card.last4 || null,
          card_exp_month: card.exp_month || null,
          card_exp_year: card.exp_year || null,
        }
      : {}),
    ...(account === "uae" ? { stripe_account: "uae" } : {}),
  };

  // feat-005 (found live 1 Dec): a plan change records the new plan in the
  // subscription's metadata (change-subscription-plan-v2 `confirm`), and this
  // handler never copied it, so the row kept the old plan and Billing the old
  // price. Sync plan_id / plan_name, and the amount of the PLAN line (not an
  // add-on, not a metered charge).
  const metaPlanId: string | null = fullSub?.metadata?.plan_id || null;
  if (metaPlanId) {
    let planName: string | null = fullSub.metadata?.plan_name || null;
    if (!planName) {
      const { data: plan } = await supabase.from("subscription_plans").select("name").eq("id", metaPlanId).maybeSingle();
      planName = plan?.name || null;
    }
    const planItem = (fullSub.items?.data ?? []).find((i: any) => {
      const product = typeof i?.price?.product === "string" ? i.price.product : i?.price?.product?.id;
      return !String(product ?? "").startsWith("d247_integration_") && i?.price?.recurring?.usage_type !== "metered";
    });
    Object.assign(patch, {
      plan_id: metaPlanId,
      ...(planName ? { plan_name: planName } : {}),
      ...(planItem?.price?.unit_amount != null ? { amount: planItem.price.unit_amount } : {}),
    });
  }

  // Belt and braces on top of reading fullSub: never move a row OUT of a
  // terminal state. Nothing legitimately un-cancels a subscription — Stripe
  // issues a new subscription id for that — so any event trying to is stale.
  const { data: existingRow } = await supabase
    .from("tenant_subscriptions")
    .select("id, status")
    .eq("stripe_subscription_id", subscription.id)
    .maybeSingle();

  const TERMINAL = ["canceled", "incomplete_expired"];
  if (
    existingRow &&
    TERMINAL.includes(existingRow.status) &&
    !TERMINAL.includes(patch.status)
  ) {
    console.warn(
      `Refusing to move ${subscription.id} out of terminal state '${existingRow.status}' to '${patch.status}' — treating as a stale/out-of-order event`
    );
    return;
  }

  // .select() so we learn how many rows this actually touched. Without it a
  // no-match UPDATE returns error:null — indistinguishable from success — and
  // the event was acknowledged 200 while nothing was written.
  const { data: updated, error } = await supabase
    .from("tenant_subscriptions")
    .update(patch)
    .eq("stripe_subscription_id", subscription.id)
    .select("id");

  if (error) { console.error("Error updating subscription:", error); throw error; }

  // feat-005 D9: a booked downgrade has happened once the plan on the row is
  // the booked plan (or its date has passed). Clear the booking.
  if ((patch as { plan_name?: string }).plan_name) {
    await supabase.from("tenant_subscriptions")
      .update({ scheduled_plan_name: null, scheduled_plan_amount: null, scheduled_change_at: null })
      .eq("stripe_subscription_id", subscription.id)
      .eq("scheduled_plan_name", (patch as { plan_name?: string }).plan_name);
  }
  await supabase.from("tenant_subscriptions")
    .update({ scheduled_plan_name: null, scheduled_plan_amount: null, scheduled_change_at: null })
    .eq("stripe_subscription_id", subscription.id)
    .lt("scheduled_change_at", new Date(Date.now() - 86_400_000).toISOString());

  if (!updated || updated.length === 0) {
    // We have never seen this subscription. Stripe is the source of truth, so
    // adopt it rather than dropping the event.
    const inserted = await insertMissingSubscription(
      supabase, subscription, fullSub, card, tenantId, account
    );
    if (!inserted) return; // conflict already logged; tenant row must not move
  }

  // ── Second settler for anonymous subscription links ──────────────────────
  //
  // checkout.session.completed is not guaranteed to be the event that tells us a
  // link was paid. Stripe creates the subscription object BEFORE payment
  // confirms, so on a 3-D Secure card the first event we see is
  // customer.subscription.created carrying status 'incomplete' — verified live:
  // a failed 3DS challenge produced an 'incomplete' row through this path while
  // checkout.session.completed never fired at all. This handler is also the only
  // one that runs if that event is lost entirely.
  //
  // Same rule as everywhere else: only a LIVE status settles. settle_subscription_link
  // re-checks the invariant in SQL and returns false rather than raising, so a
  // late or duplicate delivery cannot mark a link paid twice or produce a second
  // notification.
  const subLinkId = subscription.metadata?.subscription_link_id;
  if (subLinkId) {
    try {
      if (["active", "trialing", "past_due"].includes(patch.status)) {
        await supabase.rpc("settle_subscription_link", {
          p_link_id: subLinkId,
          p_source: "webhook",
          p_stripe_subscription_id: subscription.id,
        });
        // Same announcement, same guarantees. notify-subscription-activated
        // claims the row, so whichever settler arrives first sends and the
        // others no-op — the operator is never emailed twice.
        try {
          await supabase.functions.invoke("notify-subscription-activated", { body: { linkId: subLinkId } });
        } catch (notifyErr) {
          console.error(`[subscription-webhook] activation notify failed for ${subLinkId}:`, notifyErr);
        }
      } else if (["incomplete", "unpaid", "incomplete_expired"].includes(patch.status)) {
        // Record the failed attempt so George sees "card declined" rather than
        // an unexplained silence, and leave the link PENDING so the prospect can
        // simply try again with the link he already sent them.
        await supabase
          .from("subscription_links")
          .update({
            payment_attempted_at: new Date().toISOString(),
            last_failure_reason: `subscription_${patch.status}`,
          })
          .eq("id", subLinkId)
          .eq("status", "pending");
      }
    } catch (linkErr) {
      console.error(`[subscription-webhook] link settlement failed for ${subLinkId}:`, linkErr);
    }
  }

  let activePlan = "basic";
  // patch.status, not subscription.status: the event payload is a snapshot from
  // when the event was CREATED and Stripe retries for up to three days, so a
  // late delivery would otherwise set the plan and run auto-go-live off state
  // that is no longer true.
  //
  // past_due RESOLVES ITS PLAN like a live status. A tenant whose renewal has
  // just failed is still inside the grace window and still a paying customer;
  // leaving activePlan at "basic" wrote "basic" over their real plan NAME the
  // moment dunning started, and left it wrong for the whole window — wrong on
  // the admin tenant list, on the admin tenant detail page, and anywhere else
  // that reads tenants.subscription_plan. (It is the recorded NAME only:
  // entitlement is driven by tenant_subscriptions.status, not by this column.)
  // Only handleSubscriptionDeleted — a subscription that has genuinely ended —
  // reverts to "basic". The auto-go-live branch below deliberately stays on
  // `patch.status === "active"`: going live must require a genuinely active
  // subscription, never one in dunning.
  //
  // `unpaid` and `paused` are here for the same reason as past_due, and missing
  // them left the identical clobber one status over: "mark subscription unpaid"
  // is a configurable end-of-dunning outcome in Stripe (the alternative to
  // cancel), and a paused subscription has not ended either. Both keep a real
  // plan, so neither may overwrite its name with "basic"; the row's own status
  // is what says they are not currently paying.
  if (["active", "trialing", "past_due", "unpaid", "paused"].includes(patch.status)) {
    const subPlanName = subscription.metadata?.plan_name;
    if (subPlanName) {
      activePlan = subPlanName;
    } else {
      const { data: existingSub } = await supabase
        .from("tenant_subscriptions")
        .select("plan_name")
        .eq("stripe_subscription_id", subscription.id)
        .single();
      activePlan = existingSub?.plan_name || "pro";
    }
  }
  // Auto go-live: when the subscription becomes active, switch the capabilities
  // the tenant has actually configured to live mode. See resolveGoLive().
  const goLiveUpdate: Record<string, any> = { subscription_plan: activePlan };

  // Keep the billing-portal pointer on the customer who actually owes us. Only
  // checkout used to write this, so an adopted subscription (or one whose
  // customer changed) left "Manage billing" and every customer-id invoice
  // lookup aimed at a stale customer. Guarded on a LIVE status so a winding-down
  // or canceled subscription never drags the pointer backwards.
  if (["active", "trialing", "past_due"].includes(patch.status)) {
    goLiveUpdate.stripe_subscription_customer_id = subscription.customer as string;
    // feat-021: a card takes the booking site off "Opening soon" however it was
    // added. platform-card does it for our own form; a card saved on Stripe's
    // billing page only ever reaches us here.
    if (card) goLiveUpdate.booking_site_held = false;
  }
  if (patch.status === "active") {
    const { data: currentTenant } = await supabase
      .from("tenants")
      .select(GO_LIVE_SELECT)
      .eq("id", tenantId)
      .single();

    const { patch, reason } = resolveGoLive(currentTenant);
    Object.assign(goLiveUpdate, patch);
    if (Object.keys(patch).length > 0) {
      console.log(`Auto go-live for tenant ${tenantId}: ${JSON.stringify(patch)} (${reason})`);
    } else if (reason !== "already-complete") {
      console.log(`Auto go-live SKIPPED for tenant ${tenantId} — not configured (${reason})`);
    }
  }

  await supabase.from("tenants").update(goLiveUpdate).eq("id", tenantId);
  console.log(`Subscription ${subscription.id} updated: status=${subscription.status}, plan=${activePlan}`);
}

/**
 * Stripe's record of WHY a subscription ended, for admin → Customer Management
 * → Cancellations. `reason` is Stripe's (cancellation_requested /
 * payment_failed / payment_disputed); feedback and comment are what the
 * customer said, when Stripe collected it. Absent fields are written as null,
 * so a reactivated subscription clears them.
 */
function cancellationPatch(sub: any): Record<string, string | null> {
  const d = sub?.cancellation_details;
  if (!d || typeof d !== "object") return {};
  return {
    cancellation_reason: typeof d.reason === "string" ? d.reason : null,
    cancellation_feedback: typeof d.feedback === "string" ? d.feedback : null,
    cancellation_comment: typeof d.comment === "string" ? d.comment.slice(0, 1000) : null,
  };
}

/**
 * The customer's default card changed: record it on their live subscription and
 * take the booking site off "Opening soon" (feat-021). A card pinned to the
 * subscription still wins, because that is the one Stripe charges.
 */
async function handleCustomerUpdated(stripe: Stripe, supabase: any, customer: any) {
  if (!customer?.invoice_settings?.default_payment_method) return;

  const { data: row, error } = await supabase
    .from("tenant_subscriptions")
    .select("id, tenant_id, stripe_subscription_id")
    .eq("stripe_customer_id", customer.id)
    .in("status", ["active", "trialing", "past_due"])
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!row) return;

  const sub = await stripe.subscriptions.retrieve(row.stripe_subscription_id, { expand: ["default_payment_method"] });
  if (!["active", "trialing", "past_due"].includes(sub.status)) return;
  const card = await resolveSubscriptionCard(stripe, sub);
  if (!card) return;

  const { error: cardError } = await supabase
    .from("tenant_subscriptions")
    .update({
      card_brand: card.brand || null,
      card_last4: card.last4 || null,
      card_exp_month: card.exp_month || null,
      card_exp_year: card.exp_year || null,
    })
    .eq("id", row.id);
  if (cardError) throw cardError;

  const { error: holdError } = await supabase
    .from("tenants")
    .update({ booking_site_held: false })
    .eq("id", row.tenant_id)
    .eq("booking_site_held", true);
  if (holdError) throw holdError;
  console.log(`Card on file recorded for tenant ${row.tenant_id} from customer.updated`);
}

async function handleSubscriptionDeleted(supabase: any, subscription: any, account: SubscriptionAccount, livemode: boolean) {
  const tenantId = subscription.metadata?.tenant_id;

  // Read BEFORE the update: the team is told only about a subscription we know
  // and that was paid at some point. 'incomplete' never was (an abandoned
  // signup). 'canceled' still counts: the hourly reconciler can get there before
  // this event does, and a Stripe redelivery is caught by the send's
  // idempotency key.
  const { data: before } = await supabase
    .from("tenant_subscriptions")
    .select("status, plan_name")
    .eq("stripe_subscription_id", subscription.id)
    .maybeSingle();

  const { error } = await supabase
    .from("tenant_subscriptions")
    .update({
      status: "canceled",
      canceled_at: subscription.canceled_at ? new Date(subscription.canceled_at * 1000).toISOString() : new Date().toISOString(),
      ended_at: subscription.ended_at ? new Date(subscription.ended_at * 1000).toISOString() : new Date().toISOString(),
      ...cancellationPatch(subscription),
    })
    .eq("stripe_subscription_id", subscription.id);

  if (error) console.error("Error marking subscription canceled:", error);

  // feat-005 S5 (proved live 1 Dec): an add-on's line goes with the
  // subscription in Stripe, but its row stayed "active" here, so Billing and
  // super admin kept showing it. Close every live add-on on this subscription.
  const endedAt = subscription.ended_at ? new Date(subscription.ended_at * 1000).toISOString() : new Date().toISOString();
  const { error: addonError } = await supabase
    .from("tenant_integration_subscriptions_v2")
    .update({ status: "canceled", canceled_at: endedAt, error: "its platform subscription ended", updated_at: new Date().toISOString() })
    .eq("stripe_subscription_id", subscription.id)
    .in("status", ["active", "pending"]);
  if (addonError) console.error("Error closing add-ons of the canceled subscription (non-fatal):", addonError);

  // feat-005 (found 2 Dec): a pause booked on a subscription that has ended
  // must end with it. Left "scheduled", it moved a returning company's next
  // bill in Billing (Jan 16) while Stripe billed the new subscription on Dec 15.
  const { error: pauseError } = await supabase
    .from("tenant_subscription_pauses")
    .update({ status: "ended", ended_at: endedAt, updated_at: new Date().toISOString() })
    .eq("stripe_subscription_id", subscription.id)
    .in("status", ["scheduled", "active"]);
  if (pauseError) console.error("Error ending the pause of the canceled subscription (non-fatal):", pauseError);

  if (tenantId) {
    // Don't downgrade the tenant's plan if another subscription is still
    // active/trialing — e.g. the legacy UK subscription finally ending at
    // period end AFTER the tenant migrated to a UAE subscription.
    const { data: otherActive } = await supabase
      .from("tenant_subscriptions")
      .select("id")
      .eq("tenant_id", tenantId)
      .in("status", ["active", "trialing", "past_due"])
      .neq("stripe_subscription_id", subscription.id)
      .limit(1);

    if (otherActive && otherActive.length > 0) {
      console.log(`Subscription ${subscription.id} (${account}) deleted for tenant ${tenantId}, but another active subscription exists — keeping current plan`);
    } else {
      await supabase.from("tenants").update({ subscription_plan: "basic" }).eq("id", tenantId);

      // Tell the team (Bryan) the company has left. Not for test mode, not for a
      // subscription that never paid, and not for the UK subscription a migrated
      // tenant leaves behind: the tenant flips to 'uae' before that cancel, and
      // its deleted event can land before the new UAE row exists. Never throws.
      const wasPaying = !!before && !["incomplete", "incomplete_expired"].includes(before.status);
      let migratedAway = false;
      if (wasPaying && account === "uk") {
        const { data: t } = await supabase.from("tenants").select("subscription_account").eq("id", tenantId).maybeSingle();
        migratedAway = t?.subscription_account === "uae";
      }
      if (livemode && wasPaying && !migratedAway) {
        await sendTeamSubscriptionEndedAlert(supabase, tenantId, subscription, before?.plan_name ?? null);
      }
    }
  }
  console.log(`Subscription ${subscription.id} deleted/canceled`);
}

function parseInvoiceLineItems(invoice: any): { baseAmount: number; usageAmount: number; usageQuantity: number } {
  let baseAmount = 0;
  let usageAmount = 0;
  let usageQuantity = 0;

  const lines = invoice.lines?.data || [];
  for (const line of lines) {
    if (line.price?.recurring?.usage_type === "metered") {
      usageAmount += line.amount || 0;
      usageQuantity += line.quantity || 0;
    } else {
      baseAmount += line.amount || 0;
    }
  }

  return { baseAmount, usageAmount, usageQuantity };
}

/**
 * Google Ads and SEO list (Dec 8 2026), items 4 and 5: a subscription's FIRST
 * paid (non-zero) invoice is the moment a trial became a paying customer.
 *   - Google Ads: "Became paying" uploaded with the amount, tied to the ad
 *     click kept at signup (_shared/google-ads-conversions.ts).
 *   - PostHog: `subscription_first_payment` on the owner, the funnel's last
 *     step, carrying the acquisition channel (a new event; nothing renamed).
 * Only self-serve signups carry an owner (subscription metadata
 * d247_signup_auth_user), so only they are reported. Live mode only. Never
 * throws: billing must not depend on ad tracking.
 */
/** Keep a job running after the response (Supabase Edge Runtime), or just let it run. */
function inBackground(job: Promise<unknown>): void {
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(job);
}

async function reportFirstPayment(supabase: any, invoice: any, stripe: Stripe | undefined, livemode: boolean) {
  try {
    if (!livemode || !stripe || !invoice?.id || !(Number(invoice.amount_paid) > 0)) return;
    const subscriptionId = resolveInvoiceSubscriptionId(invoice);
    if (!subscriptionId) return;

    // The first non-zero paid invoice of this customer: nothing paid before it.
    const earlier = await stripe.invoices.list({ customer: invoice.customer, status: "paid", limit: 100 });
    const paidBefore = earlier.data.some(
      (i: any) => i.id !== invoice.id && Number(i.amount_paid) > 0 && i.created <= invoice.created,
    );
    if (paidBefore) return;

    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    const ownerId = typeof sub.metadata?.d247_signup_auth_user === "string" ? sub.metadata.d247_signup_auth_user : null;
    if (!ownerId) return;

    const { data: attr } = await supabase
      .from("signup_attribution")
      .select("email, gclid, gbraid, wbraid, acquisition_channel, signup_src, utm, google_paid_conversion_at")
      .eq("auth_user_id", ownerId)
      .maybeSingle();

    const paidAt = Number(invoice.status_transitions?.paid_at) || Math.floor(Date.now() / 1000);
    const amount = Number(invoice.amount_paid);

    await captureServer("subscription_first_payment", ownerId, {
      invoice_id: invoice.id,
      value: amount / 100,
      currency: String(invoice.currency ?? "usd").toUpperCase(),
      acquisition_channel: attr?.acquisition_channel ?? null,
      signup_src: attr?.signup_src ?? null,
      utm_source: attr?.utm?.utm_source ?? null,
      utm_campaign: attr?.utm?.utm_campaign ?? null,
    });

    if (attr?.google_paid_conversion_at) return; // already sent (a retried webhook)
    // Privacy policy section 8: opted out of ad sharing at signup (_shared/ad-opt-out.ts).
    if (sub.metadata?.[STRIPE_AD_OPT_OUT_KEY] === "true") {
      console.log(`First payment ${invoice.id}: not uploaded to Google Ads, the signup opted out of ad sharing`);
      return;
    }
    let email: string | null = attr?.email ?? null;
    if (!email) {
      const { data: owner } = await supabase.auth.admin.getUserById(ownerId);
      email = owner?.user?.email ?? null;
    }
    const sent = await uploadPaidConversion({
      invoiceId: invoice.id,
      amountCents: amount,
      currency: String(invoice.currency ?? "usd"),
      paidAt,
      gclid: attr?.gclid ?? null,
      gbraid: attr?.gbraid ?? null,
      wbraid: attr?.wbraid ?? null,
      email,
    });
    if (sent && attr) {
      await supabase.from("signup_attribution")
        .update({ google_paid_conversion_at: new Date().toISOString() })
        .eq("auth_user_id", ownerId);
    }
  } catch (e) {
    console.error("First-payment reporting (non-fatal):", e);
  }
}

async function handleInvoicePaid(supabase: any, invoice: any, stripe?: Stripe) {
  const subscriptionId = resolveInvoiceSubscriptionId(invoice);
  const customerId = invoice.customer;

  let { data: tenant } = await supabase.from("tenants").select("id").eq("stripe_subscription_customer_id", customerId).maybeSingle();
  if (!tenant) {
    // Fallback: the tenants column can be stale (e.g. overwritten by a credit
    // purchase creating a customer on the other account, or a UAE first-charge
    // invoice racing ahead of checkout.session.completed). Resolve via the
    // subscription row instead so the invoice is never silently dropped.
    const { data: subByCustomer } = await supabase
      .from("tenant_subscriptions").select("tenant_id").eq("stripe_customer_id", customerId).maybeSingle();
    if (subByCustomer) tenant = { id: subByCustomer.tenant_id };
    else if (subscriptionId) {
      const { data: subById } = await supabase
        .from("tenant_subscriptions").select("tenant_id").eq("stripe_subscription_id", subscriptionId).maybeSingle();
      if (subById) tenant = { id: subById.tenant_id };
    }
  }
  if (!tenant) {
    const metaTenantId = resolveInvoiceTenantId(invoice);
    if (metaTenantId) {
      const { data: t } = await supabase.from("tenants").select("id").eq("id", metaTenantId).maybeSingle();
      if (t) tenant = t;
    }
  }
  if (!tenant) { console.log("No tenant found for customer:", customerId, "sub:", subscriptionId); return; }


  const { data: sub } = await supabase.from("tenant_subscriptions").select("id").eq("stripe_subscription_id", subscriptionId).maybeSingle();

  const { baseAmount, usageAmount, usageQuantity } = parseInvoiceLineItems(invoice);

  /* ── the RECEIPT, which is not the invoice ────────────────────────────────
     An invoice is the bill; a receipt is proof that it was paid. They are two
     different documents and the Billing page offers them as two different
     actions, so the receipt has to be a real Stripe object rather than a local
     re-render of the invoice.
     Stripe puts `receipt_url` on the CHARGE, not on the invoice, so it has to
     be fetched. Best-effort by design: a receipt we could not retrieve must
     never fail the invoice write — the payment happened either way, and the
     row carrying the money matters more than the link to its receipt. */
  let receiptUrl: string | null = null;
  let chargeId: string | null = typeof invoice.charge === "string" ? invoice.charge : null;
  const paymentIntentId: string | null =
    typeof invoice.payment_intent === "string" ? invoice.payment_intent : null;

  try {
    /* The client is an OPTIONAL parameter on this handler, so it can genuinely
       be absent — and calling through it unguarded would turn a missing
       receipt into a thrown invoice write. */
    if (!stripe) throw new Error("no stripe client in scope");
    if (!chargeId && paymentIntentId) {
      const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
      chargeId = typeof pi.latest_charge === "string" ? pi.latest_charge : null;
    }
    if (chargeId) {
      const charge = await stripe.charges.retrieve(chargeId);
      receiptUrl = charge.receipt_url ?? null;
    }
  } catch (e) {
    console.error("Could not retrieve the Stripe receipt for invoice", invoice.id, e);
  }

  const { error } = await supabase
    .from("tenant_subscription_invoices")
    .upsert({
      tenant_id: tenant.id,
      subscription_id: sub?.id || null,
      stripe_invoice_id: invoice.id,
      stripe_invoice_pdf: invoice.invoice_pdf || null,
      stripe_hosted_invoice_url: invoice.hosted_invoice_url || null,
      stripe_receipt_url: receiptUrl,
      stripe_charge_id: chargeId,
      stripe_payment_intent_id: paymentIntentId,
      status: "paid",
      amount_due: invoice.amount_due || 0,
      amount_paid: invoice.amount_paid || 0,
      currency: invoice.currency || "usd",
      period_start: invoice.period_start ? new Date(invoice.period_start * 1000).toISOString() : null,
      period_end: invoice.period_end ? new Date(invoice.period_end * 1000).toISOString() : null,
      due_date: invoice.due_date ? new Date(invoice.due_date * 1000).toISOString() : null,
      paid_at: new Date().toISOString(),
      invoice_number: invoice.number || null,
      // Why the bill was raised. Without it the Billing list can't tell a
      // month's bill from a plan change and showed "Dec 5 – Dec 5" (5 Dec).
      // Only written when Stripe sends it, so it never wipes a stored value.
      ...(invoice.billing_reason ? { billing_reason: invoice.billing_reason } : {}),
      // Stripe's own date for the invoice. created_at is our INSERT time, which
      // the reconciler stamps whenever it backfills — so ordering billing
      // history by it produced fabricated dates in the wrong order and could
      // push a tenant's currently-unpaid invoice out of view.
      invoice_date: toIsoOrNull(invoice.created),
      base_amount: baseAmount || null,
      usage_amount: usageAmount || null,
      usage_quantity: usageQuantity || null,
    }, { onConflict: "stripe_invoice_id" });

  if (error) console.error("Error upserting invoice:", error);
  console.log(`Invoice ${invoice.id} paid for tenant ${tenant.id} (base: ${baseAmount}, usage: ${usageAmount}, qty: ${usageQuantity})`);

  // Self-heal: a paid recurring invoice (billing_reason "subscription_cycle")
  // means the subscription is active. If the trialing→active
  // `customer.subscription.updated` event was missed/dropped by Stripe, the
  // subscription row would otherwise stay frozen at "trialing" and the portal
  // would render a nonsensical "Trial · 0 days left". Promoting here closes
  // that gap. We deliberately only act on "subscription_cycle" so the initial
  // $1 setup-fee / trial-start invoice ("subscription_create") never triggers
  // a premature go-live during the trial.
  if (sub?.id && invoice.billing_reason === "subscription_cycle" && (invoice.amount_paid || 0) > 0) {
    // current_period_end comes along for the MONOTONIC period write below — the
    // settled invoice's period is not necessarily the subscription's current
    // cycle, so the write has to know what is already stored. Widened on the
    // existing read rather than added as a second round-trip.
    const { data: currentSub } = await supabase
      .from("tenant_subscriptions")
      .select("status, current_period_start, current_period_end")
      .eq("id", sub.id)
      .single();

    // Was this invoice settled LATE? Decided from the INVOICE, which is
    // immutable and arrives with the event — never from tenant_subscriptions.
    //
    // Paying an overdue invoice makes Stripe emit BOTH invoice.paid and
    // customer.subscription.updated, with no ordering guarantee, and Supabase
    // serves them in separate concurrent isolates. If the latter wins the race
    // it writes status='active' before we read it here. Deriving "was this
    // late" from our own row therefore silently skipped the tenant's fresh
    // start on roughly half of all late payments, with nothing logged.
    const paidAtMs =
      (invoice.status_transitions?.paid_at ? invoice.status_transitions.paid_at * 1000 : 0) ||
      Date.now();

    // LATE means a payment attempt FAILED first. Nothing else.
    //
    // attempt_count is 1 for an invoice that succeeded on its first charge, and
    // >1 only once Stripe has had a decline and retried — which is precisely the
    // situation the "fresh start" exists for.
    //
    // It must NOT be inferred from the clock. The previous version also treated
    // `paid_at > (due_date || period_end)` as late, and that fires on EVERY
    // ordinary renewal: a charge_automatically subscription has no due_date at
    // all, and Stripe raises the renewal invoice AT period_end then auto-
    // finalizes it roughly an hour later, so paid_at is always after period_end.
    //
    // Caught on a test clock with a real renewal:
    //   billing_reason subscription_cycle | attempt_count 1 | due_date null
    //   period_end 2026-08-29 11:02       | paid_at    2026-08-29 12:02
    // A healthy customer who paid first time was therefore treated as late,
    // granted a cycle reset, and parked at status 'trialing' — which drops them
    // out of the MRR figure, may suppress metered billing for the window, and
    // walks their billing date forward every single month.
    const wasLate = (invoice.attempt_count || 0) > 1;

    // "active" is included so a racing customer.subscription.updated cannot
    // make this whole block a no-op. Re-running it for an already-active
    // subscription is harmless: the status write is idempotent and resolveGoLive
    // has its own readiness gate. Terminal states are still excluded so a
    // canceled subscription is never resurrected.
    if (currentSub && ["trialing", "past_due", "incomplete", "active"].includes(currentSub.status)) {
      // ── the billing window, written FORWARD ONLY ─────────────────────────
      //
      // An invoice's period is the cycle THAT INVOICE covers, which is NOT
      // always the subscription's current cycle. On an ordinary renewal the
      // `subscription_cycle` invoice carries the period that just ENDED, and a
      // late payment — or a retried / out-of-order delivery of an older
      // invoice.paid after the next renewal has already landed — carries a
      // period a month or more in the past. This used to write that period onto
      // the row unconditionally, walking current_period_end BACKWARDS, and
      // everything keyed on that date then misreads: the portal's "next
      // payment" date, and the neighbours of the grace anchor.
      //
      // So: prefer the subscription's OWN window from Stripe when a client is
      // in hand (authoritative, and it self-heals a row whose
      // customer.subscription.updated was lost), fall back to the invoice, and
      // in BOTH cases refuse to move current_period_end earlier than the value
      // already stored — a retry can deliver stale data from either source, and
      // the status promotion below must happen regardless.
      let period = resolveSubscriptionPeriod({
        current_period_start: invoice.period_start,
        current_period_end: invoice.period_end,
      });
      if (stripe && subscriptionId) {
        try {
          const liveSub = await stripe.subscriptions.retrieve(subscriptionId);
          const livePeriod = resolveSubscriptionPeriod(liveSub);
          // MERGE per field, never swap wholesale. `resolveSubscriptionPeriod`
          // reads start and end independently (Stripe moved them onto the item,
          // so either can be absent), and replacing the whole window whenever
          // Stripe answered with EITHER field threw away a usable invoice
          // period_end whenever the live answer carried only a start — which is
          // precisely the partial shape that helper exists for.
          period = {
            start: livePeriod.start ?? period.start,
            end: livePeriod.end ?? period.end,
          };
        } catch (retrieveErr) {
          console.warn(
            `invoice.paid: could not retrieve subscription ${subscriptionId} for its billing window (non-fatal, falling back to the invoice's period):`,
            (retrieveErr as any)?.message ?? retrieveErr,
          );
        }
      }

      // Monotonic, and decided per SHAPE of what we hold:
      //
      //  - both dates: the window is an atomic PAIR. Write it only when its end
      //    is newer than the stored end; writing a stale start beside a kept
      //    newer end would leave a window that never existed (an August start
      //    against an October end), which is worse than the backwards walk this
      //    guard exists to stop.
      //  - a start only (no end anywhere — Stripe moved these onto the item, so
      //    either can be absent): compare against the stored START, since there
      //    is no end to compare. HEAD wrote this unconditionally; dropping it
      //    entirely was a regression, and gating it on the end it does not have
      //    silently discarded a legitimate advance.
      //  - an end only: same rule as the pair, on the end alone.
      const msOf = (v: string | null | undefined) => (v ? new Date(v).getTime() : NaN);
      // No stored value (or an unparseable one) is not a reason to refuse: a
      // first real window is always an improvement on nothing.
      const isNewer = (candidate: number, stored: number) =>
        Number.isFinite(candidate) && (!Number.isFinite(stored) || candidate > stored);

      const endAdvances = isNewer(msOf(period.end), msOf(currentSub.current_period_end));
      const startOnlyAdvances =
        !period.end &&
        isNewer(msOf(period.start), msOf(currentSub.current_period_start));

      const periodWrite = period.end
        ? endAdvances
          ? periodPatch(period)
          : {}
        : startOnlyAdvances
          ? { current_period_start: period.start }
          : {};

      if (period.end && !endAdvances) {
        console.log(
          `invoice.paid: period write SKIPPED for subscription ${sub.id} (invoice ${invoice.id}) — candidate current_period_end ${period.end} is not newer than the stored ${currentSub.current_period_end}; status still promoted to active`,
        );
      } else if (!period.end && period.start && !startOnlyAdvances) {
        console.log(
          `invoice.paid: start-only period write SKIPPED for subscription ${sub.id} (invoice ${invoice.id}) — candidate current_period_start ${period.start} is not newer than the stored ${currentSub.current_period_start}; status still promoted to active`,
        );
      }

      await supabase
        .from("tenant_subscriptions")
        .update({
          status: "active",
          ...periodWrite,
          updated_at: new Date().toISOString(),
        })
        .eq("id", sub.id);

      // ── Cycle reset on a LATE payment (requirement E7) ──────────────────
      // "If they pay on the 29th, start their new billing cycle from the 29th,
      // not the 22nd. We absorb the 7 lost days to give them a fresh start."
      //
      // Paying an overdue invoice does NOT move Stripe's anchor by itself — the
      // subscription resumes on its original schedule, so a tenant who paid 7
      // days late would be billed again only ~23 days later.
      //
      // WHY trial_end AND NOT billing_cycle_anchor
      // This previously used `billing_cycle_anchor: "now"`. Resetting the anchor
      // makes Stripe invoice the customer IMMEDIATELY for the newly-started
      // period — so a tenant who had just settled their overdue invoice was
      // charged a second full period seconds later. `proration_behavior: "none"`
      // did not prevent that; it only suppressed the credit for the days they
      // had already paid for, which made the outcome worse rather than safer.
      //
      // `trial_end` is the mechanism Stripe provides for moving the next billing
      // date WITHOUT raising an invoice now, and it is already how this codebase
      // defers the first UAE charge during the UK→UAE migration
      // (create-uae-subscription-capture: "zero double-billing"). At trial_end
      // Stripe bills once and re-anchors the cycle there, which is exactly the
      // "fresh start" the requirement asks for.
      //
      // The new end date is one BILLING INTERVAL from now, derived from the span
      // of the invoice just settled (period_end - period_start). Taking it from
      // the invoice avoids an extra API round-trip and automatically respects
      // whatever interval/interval_count the plan uses.
      //
      // SAFETY:
      //  - only when the invoice was settled LATE (see `wasLate` above); a
      //    normal on-time renewal must never have its billing date moved
      //  - skipped entirely while any OTHER invoice is still open, so we never
      //    hand out a free period to a tenant who still owes money, and never
      //    move the subscription off past_due while dunning should be running
      //  - proration_behavior 'none' so entering the deferral raises no invoice
      //    and issues no credit — we are granting time, not refunding money
      //  - Stripe rejects a trial_end under 48h out, so we skip rather than
      //    throw when the derived interval is too short or unknown; billing then
      //    simply continues on its original schedule
      //  - idempotency_key is the invoice id, so Stripe collapses duplicate
      //    deliveries/retries of this same invoice.paid event into one update
      //  - non-fatal: a failure here must not fail the webhook and cause Stripe
      //    to retry the whole event (which already applied the payment)
      //
      // KNOWN TRADE-OFFS while the deferral is active (all cost Drive247, not
      // the tenant — recorded here so they are not rediscovered as surprises):
      //  - the subscription sits at Stripe status 'trialing' until the new date.
      //    Portal access is unaffected (isSubscribed covers 'trialing', as does
      //    _shared/subscription-gate.ts) and Setup Mode does not reappear
      //    because setup_completed_at is backfilled for live tenants
      //    (migration 20260725100000).
      //  - the super-admin MRR tile sums status === 'active' only, so a tenant
      //    who has just PAID drops out of the headline for the deferral window.
      //  - metered e-sign usage may not bill during a Stripe trial. UNVERIFIED
      //    against Stripe — must be confirmed in test mode before relying on it.
      //  - the absorbed time is a full interval from the payment, not capped at
      //    GRACE_DAYS, so an unusually late settlement (e.g. via the admin
      //    manual override) buys more free time than the 7 days the requirement
      //    describes.
      // Per Ghulam (2026-09-10): DO NOT grant free trial days on a late payment.
      // The late payer is ALREADY returned to 'active' on the paid period above
      // (status + current_period mirrored from the settled invoice). The E7
      // "fresh start" cycle-reset below deferred the next charge via `trial_end`
      // and parked the subscription at Stripe status 'trialing' (dropping it out
      // of the Active list + MRR tile even though it had just paid — the RBVS
      // confusion). It is DISABLED so a late payer keeps billing on its original
      // schedule with no free period and reads 'active'. Kept behind a flag
      // rather than deleted so the perk can be restored if the policy changes.
      const GRANT_LATE_PAYMENT_FRESH_START = false;
      if (GRANT_LATE_PAYMENT_FRESH_START && wasLate && stripe && subscriptionId) {
        // Stripe Checkout/Subscriptions require trial_end >= 48h in the future.
        const MIN_TRIAL_END_MS = 48 * 60 * 60 * 1000;
        const intervalMs =
          invoice.period_start && invoice.period_end && invoice.period_end > invoice.period_start
            ? (invoice.period_end - invoice.period_start) * 1000
            : null;
        // Anchor on when the tenant actually PAID, not on when we happened to
        // process the event. After a webhook retry backlog those can differ by
        // days, which would silently hand out extra free time and make the
        // result depend on delivery timing rather than on the payment.
        const newPeriodEndMs = intervalMs != null ? paidAtMs + intervalMs : null;

        // Deferring while the customer still owes money would be wrong twice
        // over: they would get a free period they have not paid for, and moving
        // the subscription off past_due silences the portal's dunning banner and
        // grace countdown (both keyed on status) while an invoice is still open.
        let otherOpenInvoices = 0;
        try {
          const openList = await stripe.invoices.list({
            customer: invoice.customer,
            status: "open",
            limit: 100,
          });
          otherOpenInvoices = (openList.data || []).filter((i: any) => i.id !== invoice.id).length;
        } catch (listErr) {
          // Unknown means unsafe — skip the perk rather than risk the above.
          otherOpenInvoices = -1;
          console.error(
            `Cycle reset: could not list open invoices for ${invoice.customer} (non-fatal):`,
            (listErr as any)?.message ?? listErr,
          );
        }

        if (newPeriodEndMs == null) {
          console.warn(
            `Cycle reset skipped for ${subscriptionId}: invoice ${invoice.id} has no usable period span — billing stays on the original schedule`,
          );
        } else if (newPeriodEndMs - Date.now() < MIN_TRIAL_END_MS) {
          console.warn(
            `Cycle reset skipped for ${subscriptionId}: derived interval is under Stripe's 48h trial_end minimum`,
          );
        } else if (otherOpenInvoices !== 0) {
          console.warn(
            `Cycle reset skipped for ${subscriptionId}: ${otherOpenInvoices < 0 ? "could not confirm" : otherOpenInvoices} other open invoice(s) — tenant still owes money, leaving billing and dunning untouched`,
          );
        } else {
          try {
            await stripe.subscriptions.update(
              subscriptionId,
              {
                trial_end: Math.floor(newPeriodEndMs / 1000),
                proration_behavior: "none",
              },
              { idempotencyKey: `cycle-reset-${invoice.id}` },
            );

            // Mirror the new window locally so Settings shows the correct "next
            // payment" date immediately, rather than the pre-reset date until
            // customer.subscription.updated lands.
            const { error: mirrorErr } = await supabase
              .from("tenant_subscriptions")
              .update({
                current_period_start: new Date(paidAtMs).toISOString(),
                current_period_end: new Date(newPeriodEndMs).toISOString(),
                updated_at: new Date().toISOString(),
              })
              .eq("id", sub.id);
            if (mirrorErr) {
              // Stripe is authoritative and already updated; surface the drift
              // rather than leaving the row silently showing the old date.
              console.error(
                `Cycle reset: Stripe updated but local mirror failed for ${subscriptionId}:`,
                mirrorErr,
              );
            }

            console.log(
              `Cycle reset for subscription ${subscriptionId} after late payment (invoice ${invoice.id}) — next charge deferred to ${new Date(newPeriodEndMs).toISOString()}, no invoice raised now`,
            );
          } catch (anchorErr) {
            console.error(
              `Failed to reset billing cycle for ${subscriptionId} (non-fatal):`,
              (anchorErr as any)?.message ?? anchorErr,
            );
          }
        }
      }

      // Auto go-live (mirrors handleSubscriptionUpdated — same readiness gate).
      const { data: t } = await supabase
        .from("tenants")
        .select(GO_LIVE_SELECT)
        .eq("id", tenant.id)
        .single();
      const { patch, reason } = resolveGoLive(t);
      if (Object.keys(patch).length > 0) {
        await supabase.from("tenants").update(patch).eq("id", tenant.id);
        console.log(`Auto go-live (via invoice.paid) for tenant ${tenant.id}: ${JSON.stringify(patch)} (${reason})`);
      } else if (reason !== "already-complete") {
        console.log(`Auto go-live SKIPPED (via invoice.paid) for tenant ${tenant.id} — not configured (${reason})`);
      }
      console.log(`Subscription ${subscriptionId} synced to active via invoice.paid for tenant ${tenant.id} (was ${currentSub.status})`);
    }
  }
}

/**
 * An invoice stopped being owed WITHOUT being paid — voided, written off as
 * uncollectible, or deleted while still a draft.
 *
 * Why this matters more than it looks: the portal anchors the 7-day grace clock
 * on the OLDEST invoice whose LOCAL status is open/uncollectible
 * (use-tenant-subscription.ts). Nothing previously told us an invoice had been
 * closed out in the Stripe dashboard, so the row stayed 'open' indefinitely and
 * pinned that anchor in the past — leaving graceEndsAt permanently expired. The
 * tenant was then hard-blocked and handed a "pay your pending invoice" link for
 * an invoice Stripe already considers settled, with no self-service way out.
 *
 * Only ever updates a row we already have: if we never recorded the invoice
 * there is nothing to correct, and inserting a voided invoice would add noise to
 * the tenant's billing history.
 */
async function handleInvoiceClosed(supabase: any, invoice: any, eventType: string) {
  // Stripe's own terminal status is authoritative; fall back per event type for
  // invoice.deleted, which carries no useful status.
  const status =
    invoice.status === "void" || invoice.status === "uncollectible"
      ? invoice.status
      : eventType === "invoice.marked_uncollectible"
        ? "uncollectible"
        : "void";

  // Errors THROW rather than being logged and swallowed. The top-level handler
  // turns a throw into an HTTP 500, which makes Stripe retry for up to 3 days.
  // Swallowing here would permanently lose the close on a transient DB blip, and
  // the consequence is not cosmetic: the row stays 'open', keeps anchoring the
  // grace clock, and the tenant stays blocked over a settled invoice. This
  // handler is idempotent (it only ever sets a terminal status), so retries are
  // safe.
  const { data: existing, error: readErr } = await supabase
    .from("tenant_subscription_invoices")
    .select("id, tenant_id, status")
    .eq("stripe_invoice_id", invoice.id)
    .maybeSingle();

  if (readErr) {
    throw new Error(`${eventType}: failed to read invoice ${invoice.id}: ${readErr.message ?? readErr}`);
  }

  if (!existing) {
    console.log(`${eventType}: no local row for invoice ${invoice.id} — nothing to close`);
    return;
  }
  if (existing.status === "paid") {
    // Defensive: never walk a paid invoice backwards on a late/duplicate event.
    console.warn(`${eventType}: refusing to reopen already-paid invoice ${invoice.id}`);
    return;
  }

  const { error } = await supabase
    .from("tenant_subscription_invoices")
    // A closed bill is never retried again, so its next retry date goes too.
    // Kept, it told the gate "Stripe will try again on Dec 7" and the company
    // was never locked after Stripe gave up (found 5 Dec on staging).
    .update({ status, next_payment_attempt: null, updated_at: new Date().toISOString() })
    .eq("id", existing.id);

  if (error) {
    throw new Error(`${eventType}: failed to close invoice ${invoice.id}: ${error.message ?? error}`);
  }
  // Only 'void' actually frees the tenant. The portal's grace anchor treats
  // open AND uncollectible as still-owed (use-tenant-subscription.ts), which is
  // deliberate: 'void' means we cancelled the debt (e.g. goodwill), whereas
  // 'uncollectible' means we wrote it off as bad debt and they still have not
  // paid — so they stay blocked. Say which happened rather than implying both
  // release the block.
  console.log(
    `${eventType}: invoice ${invoice.id} marked ${status} for tenant ${existing.tenant_id}` +
      (status === "void"
        ? " — grace anchor released, tenant unblocked"
        : " — still counts as owed, tenant remains gated"),
  );
}

async function handleInvoicePaymentFailed(supabase: any, invoice: any, livemode: boolean) {
  const customerId = invoice.customer;

  const subscriptionId = resolveInvoiceSubscriptionId(invoice);

  let { data: tenant } = await supabase.from("tenants").select("id, company_name, contact_email").eq("stripe_subscription_customer_id", customerId).maybeSingle();
  // Fallback via the subscription, mirroring handleInvoicePaid. Resolving on the
  // customer id alone silently dropped the event for any tenant whose
  // stripe_subscription_customer_id was never backfilled.
  if (!tenant && subscriptionId) {
    const { data: viaSub } = await supabase
      .from("tenant_subscriptions").select("tenant_id").eq("stripe_subscription_id", subscriptionId).maybeSingle();
    if (viaSub?.tenant_id) {
      const { data: t } = await supabase
        .from("tenants").select("id, company_name, contact_email").eq("id", viaSub.tenant_id).maybeSingle();
      tenant = t;
    }
  }
  if (!tenant) {
    const metaTenantId = resolveInvoiceTenantId(invoice);
    if (metaTenantId) {
      const { data: t } = await supabase
        .from("tenants").select("id, company_name, contact_email").eq("id", metaTenantId).maybeSingle();
      if (t) tenant = t;
    }
  }
  if (!tenant) { console.log("No tenant found for customer:", customerId, "sub:", subscriptionId); return; }

  // feat-005 D13: tell the company, on every failed attempt (never throws).
  await sendCardFailedEmail(supabase, tenant.id, invoice);
  // And the team (Bryan), so someone can call them. Live mode only; never throws.
  await sendTeamPaymentFailedAlert(supabase, tenant.id, invoice, livemode);

  const { data: sub } = await supabase.from("tenant_subscriptions").select("id").eq("stripe_subscription_id", subscriptionId).maybeSingle();

  const { baseAmount, usageAmount, usageQuantity } = parseInvoiceLineItems(invoice);

  await supabase
    .from("tenant_subscription_invoices")
    .upsert({
      tenant_id: tenant.id,
      subscription_id: sub?.id || null,
      stripe_invoice_id: invoice.id,
      stripe_invoice_pdf: invoice.invoice_pdf || null,
      stripe_hosted_invoice_url: invoice.hosted_invoice_url || null,
      // Stripe keeps a failed invoice at status 'open' — identical to one nobody
      // has attempted yet — so status alone cannot answer the operator question
      // "did this payment FAIL, or is it simply not due?". attempt_count is the
      // distinguishing fact: Stripe tried and was declined. Persist it (and the
      // next dunning retry) so the admin can tell the two apart.
      status: invoice.status || "open",
      attempt_count: invoice.attempt_count ?? 1,
      next_payment_attempt: invoice.next_payment_attempt
        ? new Date(invoice.next_payment_attempt * 1000).toISOString()
        : null,
      billing_reason: invoice.billing_reason || null,
      amount_due: invoice.amount_due || 0,
      amount_paid: invoice.amount_paid || 0,
      currency: invoice.currency || "usd",
      period_start: invoice.period_start ? new Date(invoice.period_start * 1000).toISOString() : null,
      period_end: invoice.period_end ? new Date(invoice.period_end * 1000).toISOString() : null,
      due_date: invoice.due_date ? new Date(invoice.due_date * 1000).toISOString() : null,
      invoice_number: invoice.number || null,
      // Stripe's own date for the invoice. created_at is our INSERT time, which
      // the reconciler stamps whenever it backfills — so ordering billing
      // history by it produced fabricated dates in the wrong order and could
      // push a tenant's currently-unpaid invoice out of view.
      invoice_date: toIsoOrNull(invoice.created),
      base_amount: baseAmount || null,
      usage_amount: usageAmount || null,
      usage_quantity: usageQuantity || null,
    }, { onConflict: "stripe_invoice_id" });

  console.log(`Invoice payment failed for tenant ${tenant.id} (${tenant.company_name})`);
}

/**
 * Claim a Stripe event id so a handler that cannot be made naturally idempotent
 * runs at most once. Returns false when this delivery is a duplicate.
 *
 * Fails OPEN on an unexpected DB error: refusing to grant paid-for credits
 * because a bookkeeping table was briefly unavailable is worse than the
 * duplicate this guards against, and the payment-reference check downstream
 * still catches the common case.
 */
async function claimStripeEvent(
  supabase: any,
  eventId: string,
  eventType: string,
  account: SubscriptionAccount
): Promise<boolean> {
  if (!eventId) return true;
  const { error } = await supabase
    .from("processed_stripe_events")
    .insert({ event_id: eventId, event_type: eventType, stripe_account: account });
  if (!error) return true;
  if (error.code === "23505") return false;
  console.error("processed_stripe_events claim failed (continuing):", error);
  return true;
}

/** The invoice a charge belongs to, across old and new Stripe payload shapes. */
function resolveChargeInvoiceId(charge: any): string | null {
  const direct = charge?.invoice;
  if (typeof direct === "string" && direct) return direct;
  if (direct?.id) return direct.id;
  return null;
}

/**
 * Record a refund against the platform invoice it came from.
 *
 * Stripe leaves a refunded invoice at status 'paid' — refunds live on the
 * CHARGE — so every read-side of ours counted the money as collected forever.
 * Storing amount_refunded lets billing history show it and lets the admin
 * revenue roll-up subtract it.
 */
/**
 * feat-005 G10 (found live 1 Dec): on newer bills a charge no longer names its
 * invoice, so a dispute (and a refund) was "not a subscription charge" and
 * dropped. Our own invoice rows keep the charge and payment ids: use them.
 */
async function invoiceIdForCharge(supabase: any, charge: any): Promise<string | null> {
  const direct = resolveChargeInvoiceId(charge);
  if (direct) return direct;
  const chargeId = typeof charge === "string" ? charge : charge?.id;
  const piId = typeof charge?.payment_intent === "string" ? charge.payment_intent : charge?.payment_intent?.id;
  for (const [col, val] of [["stripe_charge_id", chargeId], ["stripe_payment_intent_id", piId]] as const) {
    if (!val) continue;
    const { data } = await supabase.from("tenant_subscription_invoices").select("stripe_invoice_id").eq(col, val).maybeSingle();
    if (data?.stripe_invoice_id) return data.stripe_invoice_id;
  }
  return null;
}

async function handleChargeRefunded(supabase: any, charge: any) {
  const invoiceId = await invoiceIdForCharge(supabase, charge);
  if (!invoiceId) {
    console.log("Refunded charge has no invoice — not a subscription charge, ignoring");
    return;
  }

  const refunded = charge.amount_refunded || 0;
  const { data, error } = await supabase
    .from("tenant_subscription_invoices")
    .update({
      amount_refunded: refunded,
      refunded_at: refunded > 0 ? new Date().toISOString() : null,
    })
    .eq("stripe_invoice_id", invoiceId)
    .select("id, tenant_id");

  if (error) { console.error("Error recording refund:", error); throw error; }
  if (!data || data.length === 0) {
    // Not one of ours (a booking/Connect charge shares this event type on some
    // accounts). Nothing to do, and nothing is lost by ignoring it.
    console.log(`Refund for invoice ${invoiceId} matched no platform invoice row`);
    return;
  }
  console.log(`Recorded refund of ${refunded} on invoice ${invoiceId} (tenant ${data[0].tenant_id})`);
}

/**
 * Track a disputed subscription charge.
 *
 * A dispute takes the money back immediately. Without this the tenant kept full
 * access and appeared fully paid-up on every screen.
 */
async function handleChargeDispute(
  supabase: any,
  dispute: any,
  eventType: string,
  stripe?: Stripe,
) {
  // A DISPUTE DOES NOT CARRY AN INVOICE. It references a charge, and only the
  // CHARGE knows its invoice. The first cut of this handler looked for an
  // invoice id on the dispute itself and gave up when it found none — which is
  // always — so it silently did nothing on every dispute it received. Dead code
  // that read as coverage.
  //
  // Retrieve the charge to get there. Stripe does not expand it for us on the
  // webhook payload.
  const chargeId = typeof dispute.charge === "string" ? dispute.charge : dispute.charge?.id;

  let targetInvoiceId: string | null =
    (typeof dispute.charge === "object" ? resolveChargeInvoiceId(dispute.charge) : null) || null;

  if (!targetInvoiceId && chargeId && stripe) {
    try {
      const charge: any = await stripe.charges.retrieve(chargeId);
      targetInvoiceId = await invoiceIdForCharge(supabase, charge);
    } catch (e) {
      console.warn(`Could not retrieve charge ${chargeId} for dispute ${dispute.id}:`, (e as any)?.message ?? e);
    }
  }

  if (!targetInvoiceId && chargeId) targetInvoiceId = await invoiceIdForCharge(supabase, { id: chargeId });

  if (!targetInvoiceId) {
    console.log(`Dispute ${dispute.id} (${eventType}) could not be tied to an invoice — likely a booking charge, ignoring`);
    return;
  }

  const closed = eventType === "charge.dispute.closed";
  // feat-005 (found 2 Dec): Stripe can send the dispute before invoice.paid has
  // stored the bill (2s apart with a fast dispute). Wait briefly for the row,
  // and if it is still missing, fail so Stripe redelivers instead of the
  // dispute being dropped for good.
  let data: any[] | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await supabase
      .from("tenant_subscription_invoices")
      .update({
        dispute_status: dispute.status || (closed ? "closed" : "needs_response"),
        disputed_at: new Date().toISOString(),
      })
      .eq("stripe_invoice_id", targetInvoiceId)
      .select("id, tenant_id");
    if (res.error) { console.error("Error recording dispute:", res.error); throw res.error; }
    data = res.data;
    if (data && data.length) break;
    await new Promise((r) => setTimeout(r, 3000));
  }
  if (!data || data.length === 0) {
    throw new Error(`Dispute ${dispute.id}: platform invoice ${targetInvoiceId} not stored yet; Stripe will redeliver`);
  }
  console.warn(
    `DISPUTE ${dispute.status} on platform invoice ${targetInvoiceId} (tenant ${data[0].tenant_id}) — review access and collections`
  );
  // feat-005 G10: the team hears about a new chargeback straight away.
  if (eventType === "charge.dispute.created") await sendDisputeAlert(supabase, data[0].tenant_id, dispute, targetInvoiceId);
}

async function handleCreditPurchase(
  supabase: any,
  session: any,
  eventId: string,
  account: SubscriptionAccount
) {
  const tenantId = session.metadata?.tenant_id;
  const packageId = session.metadata?.package_id;
  const credits = parseInt(session.metadata?.credits || "0", 10);
  const packageName = session.metadata?.package_name || "Credits";

  if (!tenantId || !credits) {
    console.error("Missing tenant_id or credits in credit purchase metadata");
    return;
  }

  // Determine if this was a test or live purchase based on Stripe's livemode
  const isTestPurchase = !session.livemode;

  // EXACTLY ONCE. Everything else in this file is idempotent by construction —
  // upserts keyed on a Stripe id, re-flips that no-op. add_credits ADDS, so a
  // redelivery of the same event grants the credits a second time.
  //
  // This is not hypothetical. globalmotiontransport received 400 live credits
  // for one 200-credit payment on 2026-07-17, the two grants 33 seconds apart —
  // the signature of Stripe's first retry. The handler awaits a BoldSign retry
  // sweep at the end, which can push the response past Stripe's webhook timeout
  // and cause exactly that retry.
  //
  // Claim the event id before granting anything. The insert is the lock: two
  // concurrent deliveries race on the primary key and precisely one wins.
  const claimed = await claimStripeEvent(supabase, eventId, "checkout.session.completed", account);
  if (!claimed) {
    console.log(`Credit purchase for event ${eventId} already processed — skipping duplicate grant`);
    return;
  }

  // Second guard, for a duplicate that somehow arrives under a different event
  // id (e.g. a purchase replayed by hand).
  const paymentRef = session.payment_intent || session.id;
  if (paymentRef) {
    const { data: already } = await supabase
      .from("credit_transactions")
      .select("id")
      .eq("stripe_payment_id", paymentRef)
      .eq("type", "purchase")
      .maybeSingle();
    if (already) {
      console.log(`Credits for payment ${paymentRef} already granted (txn ${already.id}) — skipping`);
      return;
    }
  }

  // Add credits to wallet (test credits go to test_balance, live to balance)
  const { data, error } = await supabase.rpc("add_credits", {
    p_tenant_id: tenantId,
    p_amount: credits,
    p_type: "purchase",
    p_description: `Purchased ${packageName} package (${credits} ${isTestPurchase ? "test " : ""}credits)`,
    p_package_id: packageId || null,
    // Same reference the duplicate guard above looks for, so a retry can
    // recognise its own earlier success. Previously this stored
    // session.payment_intent while the guard checked `payment_intent || id`,
    // so for a session with no payment intent the two never agreed.
    p_stripe_payment_id: paymentRef || null,
    p_is_test_mode: isTestPurchase,
  });

  if (error) {
    // RELEASE THE CLAIM. The claim exists to stop a SECOND grant, not to stop a
    // FIRST one. Leaving it in place after a failed grant meant Stripe's retry
    // hit `claimed === false`, returned early, and the credits were never
    // granted at all — the customer has paid and silently received nothing,
    // with the webhook reporting success. Deleting it lets the retry do the work.
    const { error: releaseErr } = await supabase
      .from("processed_stripe_events")
      .delete()
      .eq("event_id", eventId);
    if (releaseErr) {
      console.error(
        `CRITICAL: credits not granted for event ${eventId} AND the claim could not be released (${releaseErr.message}). Grant them by hand.`,
      );
    }
    console.error("Error adding credits after purchase:", error);
    throw error;
  }

  // Save the payment method for future auto-refill
  if (session.payment_intent) {
    try {
      // The payment_intent has setup_future_usage so the PM is saved on the customer
      // Store the PM ID on the wallet for auto-refill
      const { data: piData } = await supabase
        .from("tenant_credit_wallets")
        .select("stripe_payment_method_id")
        .eq("tenant_id", tenantId)
        .single();

      if (piData && !piData.stripe_payment_method_id) {
        // We'll update this when we can resolve the PM from the PI
        // For now, auto-refill will fall back to customer's default PM
        console.log("Payment method will be resolved from customer default for auto-refill");
      }
    } catch (pmErr) {
      console.warn("Could not save payment method for auto-refill:", pmErr);
    }
  }

  console.log(`Credit purchase completed: ${credits} ${isTestPurchase ? "TEST" : "LIVE"} credits added for tenant ${tenantId} (package: ${packageName})`);

  // A low/empty e-sign wallet parks agreements as document_status='credit_failed'
  // and raises an ESIGN_LOW_CREDIT reminder. Now that the LIVE wallet is topped
  // up, resolve that alert and auto-retry the parked agreements so the customer
  // finally receives an up-to-date contract. Best-effort — never block the webhook.
  if (!isTestPurchase) {
    try {
      await supabase
        .from("reminders")
        .update({ status: "done", updated_at: new Date().toISOString() })
        .eq("rule_code", "ESIGN_LOW_CREDIT")
        .eq("tenant_id", tenantId)
        .in("status", ["pending", "sent"]);
    } catch (e) {
      console.warn("Failed to resolve ESIGN_LOW_CREDIT reminder:", e);
    }

    try {
      await supabase.functions.invoke("retry-credit-failed-agreements", {
        body: { tenantId },
      });
      console.log(`Triggered credit_failed agreement retry for tenant ${tenantId}`);
    } catch (e) {
      console.warn("Failed to trigger credit_failed agreement retry:", e);
    }
  }
}
