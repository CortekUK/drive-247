// =============================================================================
// signup-payment-intent-v2 — self-serve step 2 WITH a Drive247 platform promo
// code (a Drive247 campaign code, or another operator's referral code).
//
// A copy of `signup-payment-intent` (V2_PLAN §7: never change an existing edge
// function) with one addition: body `promoCode`. The onboarding dialog calls
// this function only when the visitor carries a code; without one it keeps
// calling the original. Everything else is the original's behaviour:
//   - the same idempotent reuse of an incomplete subscription,
//   - the same Customer, Price and `default_incomplete` Subscription,
//   - NO tenant_id on anything Stripe holds — the tenant does not exist yet,
//     see the original's header for why that matters.
//
// The code's coupon is minted for the plan's own product (applies_to) and
// attached directly. The response's amountCents is Stripe's own first-invoice
// amount, so the card form confirms exactly the discounted figure shown.
// The redemption and the referral are recorded by the referral engine once the
// operator is provisioned (it finds the coupon on the new subscription).
// =============================================================================

import { handleCors, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { fetchSignupPlan, type SignupPlanServer } from "../_shared/signup-plans.ts";
import {
  getOrCreateSignupPrice,
  getSignupPublishableKey,
  getSignupStripeClient,
  getSignupStripeMode,
  SignupConfigError,
} from "../_shared/signup-stripe.ts";
import {
  checkThrottle,
  clientIp,
  readSignupMeta,
  recordAttempt,
  signupError,
  writeSignupMeta,
} from "../_shared/signup-state.ts";
import {
  attachHoldSubscription,
  checkCodeUsable,
  holdLimitedCodeUse,
  loadRunningSiteOffer,
  ensureCodeCoupon,
  findCode,
  productForPrice,
  publicCodeView,
  PROMO_CODE_COLUMNS,
  toCodeRow,
  type PromoCodeRow,
} from "../_shared/platform-promo.ts";
import {
  isAwaitingCard,
  isSecured,
  resolveTrialDays,
  setupClientSecretOf,
  trialCreateParams,
  trialEndIso,
  trialTermsChanged,
} from "../_shared/signup-trial.ts";
import { stampStripeCustomer, type SignupAttribution } from "../_shared/signup-attribution.ts";
import { chooseSignupCode, keepEarlierCode, type CodeTerms } from "../_shared/platform-promo-money.ts";
import { signupBill } from "../_shared/platform-promo-rules.ts";

const LOG = "[signup-payment-intent-v2]";
const HOUR_MS = 60 * 60 * 1000;

// "Already paid" is `isSecured` (_shared/signup-trial.ts): a free-trial
// subscription is `trialing` before its card is even entered.
const DEAD_STATUSES = new Set(["incomplete_expired", "canceled"]);

/** Work the visitor does not wait for; the platform keeps the function alive until it is done. */
function later(work: Promise<unknown>): void {
  const safe = work.catch((e) => console.error(`${LOG} after the reply (non-fatal):`, e));
  // deno-lint-ignore no-explicit-any
  const runtime = (globalThis as any).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(safe);
}

function clientSecretOf(sub: any): string | null {
  const pi = sub?.latest_invoice?.payment_intent;
  return typeof pi?.client_secret === "string" ? pi.client_secret : null;
}

/** What the first invoice actually asks for (the discount already applied). */
function amountDueOf(sub: any, fallback: number): number {
  const due = sub?.latest_invoice?.amount_due;
  return typeof due === "number" ? due : fallback;
}

/** A code's terms for comparing two codes (feat-019). */
function termsOf(c: PromoCodeRow): CodeTerms {
  return {
    discountType: c.discount_type,
    discountValue: Number(c.discount_value),
    duration: c.duration,
    durationMonths: c.duration_months ?? null,
  };
}

/**
 * feat-019: the campaign code on this signup's unfinished subscription, with the
 * facts `keepEarlierCode` needs. Null when there is none or Stripe can't be read:
 * then the signup simply gets today's code, as before.
 */
async function earlierCampaignCode(
  supabase: any,
  mode: "test" | "live",
  subscriptionId: string,
): Promise<{ code: PromoCodeRow; facts: { trialEndsMs: number | null; awaitingCard: boolean; usable: boolean } } | null> {
  try {
    const sub: any = await getSignupStripeClient(mode).subscriptions.retrieve(subscriptionId, { expand: ["pending_setup_intent"] });
    const codeId = sub?.metadata?.d247_promo_code_id;
    if (!codeId) return null;
    const { data } = await supabase.from("platform_promo_codes").select(PROMO_CODE_COLUMNS).eq("id", codeId).maybeSingle();
    if (!data) return null;
    const code = toCodeRow(data as Record<string, unknown>);
    return {
      code,
      facts: {
        trialEndsMs: typeof sub.trial_end === "number" ? sub.trial_end * 1000 : null,
        awaitingCard: isAwaitingCard(sub),
        usable: code.kind === "campaign" && code.status === "active",
      },
    };
  } catch (e) {
    console.warn(`${LOG} could not read the earlier subscription ${subscriptionId} (non-fatal):`, e);
    return null;
  }
}

Deno.serve(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;
  if (req.method !== "POST") return errorResponse("Method not allowed", 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    const missing = !supabaseUrl ? "SUPABASE_URL" : "SUPABASE_SERVICE_ROLE_KEY";
    console.error(`${LOG} CONFIG_MISSING: ${missing} is not set`);
    return signupError("CONFIG_MISSING", "Signup is temporarily unavailable.", 500, { env: missing });
  }

  const supabase = createClient(supabaseUrl, serviceKey);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return signupError("UNAUTHENTICATED", "Missing authorization header", 401);
    }
    const { data: { user }, error: userError } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (userError || !user) return signupError("UNAUTHENTICATED", "Unauthorized", 401);

    const meta = readSignupMeta(user);
    if (!meta) return signupError("SIGNUP_NOT_FOUND", "No signup in progress", 404);
    if (meta.status === "provisioned") {
      return signupError("ALREADY_PROVISIONED", "This signup is already complete", 409);
    }

    let body: { planId?: string; promoCode?: string; referralCode?: string };
    try {
      body = await req.json();
    } catch {
      return signupError("INVALID_BODY", "Invalid JSON body", 400);
    }

    const allowed = await checkThrottle(supabase, [
      { scope: "signup_payment_intent", key: user.id, limit: 10, windowMs: HOUR_MS },
    ]);
    await recordAttempt(supabase, {
      scope: "payment_intent",
      ip_address: clientIp(req),
      email: meta.email,
      auth_user_id: user.id,
      plan_id: meta.planId,
      outcome: allowed ? "allowed" : "blocked",
      throttleScope: "signup_payment_intent",
      throttleKey: user.id,
    });
    if (!allowed) return signupError("RATE_LIMITED", "Too many attempts. Please try again later.", 429);

    const alreadyCommitted = meta.status === "paid" || meta.status === "provisioning";
    const requested = await fetchSignupPlan(supabase, alreadyCommitted ? meta.planId : body?.planId ?? meta.planId);
    if (!requested) return signupError("PLAN_UNKNOWN", "Unknown plan", 400);
    const plan: SignupPlanServer = requested;
    // Free trial, as the super admin has it now: a trial given to this email
    // on the Signup Plans page wins, else the plan's own. 0 = pay today.
    const trialDays = await resolveTrialDays(supabase, meta.email, plan);

    // ── the promo code, checked with the same rules as everywhere else ──────
    // A brand-new signup has no tenant yet, so "new operators only" and
    // self-referral hold by construction; the plan limit is checked here.
    let promo: PromoCodeRow | null = null;
    // feat-002 · which code wins (Ghulam, 27 Nov 2026). While a campaign runs
    // every new signup gets its code; a referral carried alongside is still
    // credited to the referrer (without its discount); any other code is
    // refused. The rule itself lives in _shared/platform-promo-money.ts.
    let creditReferral: PromoCodeRow | null = null;
    let campaign: Awaited<ReturnType<typeof loadRunningSiteOffer>> = null;
    if (!alreadyCommitted) {
      const asText = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
      campaign = await loadRunningSiteOffer(supabase);
      let typed = asText(body?.promoCode);
      let referralWord = asText(body?.referralCode);
      // A referral sent as the promo code (older pages) is still a referral.
      if (typed && !referralWord) {
        const t = await findCode(supabase, typed);
        if (t.ok && t.code.kind === "referral") { referralWord = typed; typed = null; }
      }
      const choice = chooseSignupCode({
        campaignCode: campaign?.promo_code ?? null,
        referralCode: referralWord,
        linkCode: null,
        typedCode: typed,
      });
      if (!choice.ok) {
        // Ghulam, 29 Nov 2026: a referral link's code is read only, so the
        // server refuses another code too, not just the page.
        return signupError(
          "PROMO_INVALID",
          choice.reason === "referral_locked"
            ? "You came through a referral link, so its code is already applied and can't be changed."
            : "The campaign offer is already applied to your account.",
          400,
          { reason: choice.reason },
        );
      }
      // feat-019 · New Year brief: an unfinished signup keeps the campaign code
      // already on its subscription (the Black Friday signups without a card keep
      // BF30) until its trial ends, unless the code chosen now is worth more.
      // Never both. The kept code is not re-checked for expiry: it was valid
      // when it was given, and the campaign promised it until the trial ends.
      let keptWinner: PromoCodeRow | null = null;
      let creditFromChoice = choice.creditReferralCode;
      if (meta.stripeSubscriptionId) {
        const kept = await earlierCampaignCode(supabase, meta.mode ?? getSignupStripeMode(), meta.stripeSubscriptionId);
        if (kept) {
          const chosenRow = choice.code ? await findCode(supabase, choice.code) : null;
          const chosenTerms = chosenRow && chosenRow.ok ? termsOf(chosenRow.code) : null;
          if (kept.code.id !== (chosenRow && chosenRow.ok ? chosenRow.code.id : null)
            && keepEarlierCode(plan.amountCents, { ...kept.facts, terms: termsOf(kept.code) }, chosenTerms, Date.now())) {
            keptWinner = kept.code;
            // A referral that loses to the kept code is still credited, like during a campaign.
            if (chosenRow && chosenRow.ok && chosenRow.code.kind === "referral") creditFromChoice = chosenRow.code.code;
            console.log(`${LOG} keeping ${kept.code.code} from the earlier signup over ${choice.code ?? "no code"}`);
          }
        }
      }
      if (creditFromChoice) {
        const r = await findCode(supabase, creditFromChoice);
        if (r.ok && r.code.kind === "referral") {
          const ok = await checkCodeUsable(supabase, r.code, { channel: "self_serve", planKey: null });
          if (ok.ok) creditReferral = r.code;
        }
      }
      if (keptWinner) {
        promo = keptWinner;
      } else if (choice.code) {
        const found = await findCode(supabase, choice.code);
        if (!found.ok) return signupError("PROMO_INVALID", "That promo code can't be used.", 400, { reason: found.reason });
        const usable = await checkCodeUsable(supabase, found.code, { channel: "self_serve", planKey: plan.id });
        if (!usable.ok) return signupError("PROMO_INVALID", "That promo code can't be used.", 400, { reason: usable.reason });
        // Suspicion 1: take a held use of a limited code under a lock, so two
        // card steps at once cannot both get the last use.
        if (!(await holdLimitedCodeUse(supabase, found.code, user.id))) {
          return signupError("PROMO_INVALID", "That promo code can't be used.", 400, { reason: "maxed_out" });
        }
        promo = found.code;
      }
    }
    const baseView = promo ? await publicCodeView(supabase, promo) : null;
    // feat-002: the campaign's own words travel with its code, so the card step
    // shows them without any campaign written into the site.
    const promoView = baseView && campaign && promo && promo.code === campaign.promo_code
      ? { ...baseView, campaign: { name: campaign.name, headline: campaign.headline, finePrint: campaign.fine_print, bannerText: campaign.banner_text, endsAt: campaign.ends_at } }
      : baseView;

    // feat-001 spec 08.12: the card step shows these numbers instead of working
    // the discount out itself. `startUnix` is a reused subscription's own start,
    // so its dates match what Stripe will charge; a new one starts today.
    const billFor = (startUnix?: number | null) =>
      signupBill(
        plan.amountCents,
        trialDays,
        (startUnix ? new Date(startUnix * 1000) : new Date()).toISOString().slice(0, 10),
        promo
          ? {
            discountType: promo.discount_type,
            discountValue: Number(promo.discount_value),
            duration: promo.duration,
            durationMonths: promo.duration_months ?? null,
          }
          : null,
      );

    const mode = meta.mode ?? getSignupStripeMode();
    // The price the super admin pinned on a plan lives in the LIVE Stripe account.
    // A rehearsal runs on the test account, where that id does not exist, so there
    // the price is found (or made once) by the plan's lookup key instead.
    const pinnedPriceId = mode === "live" ? plan.stripePriceId : null;

    let stripe;
    let publishableKey: string;
    try {
      stripe = getSignupStripeClient(mode);
      publishableKey = getSignupPublishableKey(mode);
    } catch (e) {
      if (e instanceof SignupConfigError) {
        console.error(`${LOG} CONFIG_MISSING: ${e.env} is not set`);
        return signupError("CONFIG_MISSING", "Signup is temporarily unavailable.", 500, { env: e.env });
      }
      throw e;
    }

    let paymentAttempts = meta.paymentAttempts ?? 0;
    let customerId = meta.stripeCustomerId ?? null;
    let subscriptionId = meta.stripeSubscriptionId ?? null;

    try {
      // 1. Reuse an existing subscription wherever it is still usable.
      if (subscriptionId) {
        let existing: any = null;
        try {
          existing = await stripe.subscriptions.retrieve(subscriptionId, {
            expand: ["latest_invoice.payment_intent", "pending_setup_intent"],
          });
        } catch (e) {
          console.warn(`${LOG} could not retrieve ${subscriptionId} on uae/${mode}:`, e);
        }

        if (existing) {
          const planChanged = plan.id !== meta.planId;
          const item = existing.items?.data?.[0];
          const existingPriceId: string | null = item?.price?.id ?? null;
          const existingAmount: number | null =
            typeof item?.price?.unit_amount === "number"
              ? item.price.unit_amount * (typeof item?.quantity === "number" ? item.quantity : 1)
              : null;
          const priceChanged =
            (!!pinnedPriceId && !!existingPriceId && existingPriceId !== pinnedPriceId) ||
            (existingAmount !== null && existingAmount !== plan.amountCents) ||
            (!pinnedPriceId && !!item?.price?.lookup_key && item.price.lookup_key !== plan.lookupKey);
          // A different code (or adding/removing one) changes what the first
          // invoice asks for, so the old incomplete subscription is stale too.
          const promoChanged = (existing.metadata?.d247_promo_code_id ?? "") !== (promo?.id ?? "");
          const trialChanged = !isSecured(existing) && trialTermsChanged(existing, trialDays);
          const stale = planChanged || priceChanged || promoChanged || trialChanged;

          if (isSecured(existing)) {
            await writeSignupMeta(supabase, user.id, {
              status: "paid",
              paidAt: meta.paidAt ?? new Date().toISOString(),
              stripeCustomerId: (existing.customer as string) ?? customerId ?? undefined,
              stripeSubscriptionId: existing.id,
            });
            return jsonResponse({
              success: true,
              clientSecret: null,
              publishableKey,
              stripeCustomerId: (existing.customer ?? customerId) as string,
              stripeSubscriptionId: existing.id,
              amountCents: plan.amountCents,
              listAmountCents: plan.amountCents,
              currency: plan.currency,
              mode,
              alreadyPaid: true,
              promo: null,
              intentType: "payment",
              trialDays: existing.status === "trialing" ? trialDays : 0,
              trialEndsAt: trialEndIso(existing),
            });
          }

          // A trial whose card step was opened but not finished.
          if (isAwaitingCard(existing) && !stale) {
            const secret = setupClientSecretOf(existing);
            if (secret) {
              await writeSignupMeta(supabase, user.id, {
                status: "payment_pending",
                stripeCustomerId: (existing.customer as string) ?? customerId ?? undefined,
                stripeSubscriptionId: existing.id,
              });
              return jsonResponse({
                success: true,
                clientSecret: secret,
                publishableKey,
                stripeCustomerId: existing.customer as string,
                stripeSubscriptionId: existing.id,
                amountCents: 0,
                listAmountCents: plan.amountCents,
                currency: plan.currency,
                mode,
                alreadyPaid: false,
                promo: promoView,
                intentType: "setup",
                trialDays,
                trialEndsAt: trialEndIso(existing),
                bill: billFor(existing.start_date),
              });
            }
            console.warn(`${LOG} trialing ${existing.id} has no usable setup intent — replacing it`);
          }

          if (existing.status === "incomplete" && !stale) {
            const secret = clientSecretOf(existing);
            if (secret) {
              await writeSignupMeta(supabase, user.id, {
                status: "payment_pending",
                stripeCustomerId: (existing.customer as string) ?? customerId ?? undefined,
                stripeSubscriptionId: existing.id,
              });
              return jsonResponse({
                success: true,
                clientSecret: secret,
                publishableKey,
                stripeCustomerId: existing.customer as string,
                stripeSubscriptionId: existing.id,
                amountCents: amountDueOf(existing, plan.amountCents),
                listAmountCents: plan.amountCents,
                currency: plan.currency,
                mode,
                alreadyPaid: false,
                promo: promoView,
                intentType: "payment",
                trialDays: 0,
                trialEndsAt: null,
                bill: billFor(existing.start_date),
              });
            }
            console.warn(`${LOG} subscription ${existing.id} is incomplete with no client secret`);
          }

          if ((existing.status === "incomplete" && stale) || isAwaitingCard(existing)) {
            try {
              await stripe.subscriptions.cancel(existing.id);
              console.log(`${LOG} cancelled stale ${existing.status} ${existing.id} (plan/price/promo/trial changed)`);
            } catch (e) {
              console.warn(`${LOG} could not cancel ${existing.id} (non-fatal):`, e);
            }
          }
          if (DEAD_STATUSES.has(existing.status)) {
            console.log(`${LOG} previous subscription ${existing.id} is ${existing.status} — starting a fresh attempt`);
          }
          customerId = (existing.customer as string) ?? customerId;
        }
        // A replacement subscription needs a new idempotency key (see the
        // original: reusing it replays the dead subscription verbatim).
        paymentAttempts += 1;
        subscriptionId = null;
      }

      // 2. Customer.
      if (customerId) {
        try {
          const existingCustomer: any = await stripe.customers.retrieve(customerId);
          if (existingCustomer?.deleted) customerId = null;
        } catch {
          console.warn(`${LOG} customer ${customerId} is not on uae/${mode}; creating a new one`);
          customerId = null;
        }
      }
      // The price, its product and the code's coupon do not need the customer,
      // so they are looked up at the same time (Hamza, 24 Dec: a signup waits
      // on this function longer than on anything else).
      const priced = (async (): Promise<{ priceId: string; discounts: Array<{ coupon: string }> }> => {
        const found = pinnedPriceId ? null : await getOrCreateSignupPrice(stripe, plan, mode);
        const priceId = pinnedPriceId ?? found!.priceId;
        // The code's coupon, for this plan's product only. A free trial
        // stretches a limited-duration coupon so the discounted months start
        // after the trial rather than being spent inside it.
        if (!promo) return { priceId, discounts: [] };
        const productId = found?.productId ?? await productForPrice(stripe as never, priceId);
        const { couponId } = await ensureCodeCoupon(supabase, stripe as never, promo, {
          account: "uae", mode, productId, trialDays, signupMs: Date.now(),
        });
        return { priceId, discounts: [{ coupon: couponId }] };
      })();
      priced.catch(() => undefined); // read, and handled, below

      let stripeCustomerId: string;
      if (customerId) {
        stripeCustomerId = customerId;
      } else {
        const customer = await stripe.customers.create(
          {
            email: meta.email,
            name: meta.fullName,
            metadata: { d247_signup_auth_user: user.id, source: "self_serve_signup" },
          },
          { idempotencyKey: `signup-cus-${user.id}` },
        );
        stripeCustomerId = customer.id as string;
      }
      // Notes on the customer for our own reading; nobody waits for them.
      later((async () => {
        await stampStripeCustomer(stripe, stripeCustomerId, meta as SignupAttribution);
        // The code on the customer too, so redemptions (BF30, Black Friday) can be
        // counted from the customer list as well as the subscriptions.
        if (!promo) return;
        try {
          await stripe.customers.update(stripeCustomerId, { metadata: { promo: promo.code } });
        } catch (e) {
          console.error(`${LOG} could not tag customer ${stripeCustomerId} with ${promo.code} (non-fatal):`, e);
        }
      })());

      // 3. Price and coupon.
      const { priceId, discounts } = await priced;

      // 4. Subscription, incomplete until the card confirms.
      const subscription = await stripe.subscriptions.create(
        {
          customer: stripeCustomerId,
          items: [{ price: priceId }],
          ...(discounts.length ? { discounts } : {}),
          ...trialCreateParams(trialDays),
          payment_behavior: "default_incomplete",
          payment_settings: {
            payment_method_types: ["card"],
            save_default_payment_method: "on_subscription",
          },
          expand: ["latest_invoice.payment_intent", "pending_setup_intent"],
          metadata: {
            d247_signup: "pending",
            d247_signup_auth_user: user.id,
            signup_email: meta.email,
            plan_id: plan.id,
            plan_name: plan.name,
            ...(promo ? { d247_promo_code_id: promo.id, d247_promo_code: promo.code, promo: promo.code } : {}),
            // feat-002 row 2: the referrer is credited although the discount is the campaign's.
            ...(creditReferral ? { d247_credit_referral_code_id: creditReferral.id, d247_credit_referral_code: creditReferral.code } : {}),
            ...(trialDays > 0 ? { d247_trial_days: String(trialDays) } : {}),
          },
        } as never,
        // The code is part of the key: the same attempt with a different code
        // is a different subscription.
        { idempotencyKey: `signup-sub-${user.id}-${plan.id}-${paymentAttempts}-${promo?.id ?? "none"}-r${creditReferral?.id ?? "none"}-t${trialDays}` },
      );

      if (promo) await attachHoldSubscription(supabase, promo, user.id, subscription.id as string);

      const clientSecret = trialDays > 0 ? setupClientSecretOf(subscription) : clientSecretOf(subscription);
      if (!clientSecret) {
        console.error(`${LOG} no client secret on new subscription ${subscription.id}`);
        return signupError("STRIPE_UNAVAILABLE", "We couldn't start the payment. No charge was made.", 502);
      }

      await writeSignupMeta(supabase, user.id, {
        status: "payment_pending",
        planId: plan.id,
        stripeCustomerId,
        stripeSubscriptionId: subscription.id,
        paymentAttempts,
      });

      later(recordAttempt(supabase, {
        scope: "payment_intent",
        email: meta.email,
        auth_user_id: user.id,
        plan_id: plan.id,
        outcome: "ok",
        stripe_customer_id: stripeCustomerId,
        stripe_subscription_id: subscription.id,
        metadata: { mode, amountCents: plan.amountCents, attempt: paymentAttempts, promo: promo?.code ?? null, trialDays },
      }));

      return jsonResponse({
        success: true,
        clientSecret,
        publishableKey,
        stripeCustomerId,
        stripeSubscriptionId: subscription.id,
        amountCents: amountDueOf(subscription, plan.amountCents),
        listAmountCents: plan.amountCents,
        currency: plan.currency,
        mode,
        alreadyPaid: false,
        promo: promoView,
        intentType: trialDays > 0 ? "setup" : "payment",
        trialDays,
        trialEndsAt: trialEndIso(subscription),
        bill: billFor(subscription.start_date),
      });
    } catch (e) {
      console.error(`${LOG} Stripe call failed:`, e);
      await recordAttempt(supabase, {
        scope: "payment_intent",
        email: meta.email,
        auth_user_id: user.id,
        plan_id: plan.id,
        outcome: "error",
        error_code: "STRIPE_UNAVAILABLE",
        metadata: { message: (e as Error)?.message ?? "unknown" },
      });
      return signupError("STRIPE_UNAVAILABLE", "We couldn't reach our payment provider. No charge was made.", 502);
    }
  } catch (error) {
    console.error(`${LOG} unexpected error:`, error);
    return signupError("INTERNAL", (error as Error)?.message || "Internal server error", 500);
  }
});
