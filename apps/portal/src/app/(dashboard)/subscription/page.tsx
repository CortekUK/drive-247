"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useTenantSubscription,
  TenantSubscriptionInvoice,
} from "@/hooks/use-tenant-subscription";
import { useSubscriptionPlans } from "@/hooks/use-subscription-plans";
import { useTenant } from "@/contexts/TenantContext";
import { useIsLean } from "@/lib/lean-context";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PricingCard } from "@/components/subscription/pricing-card";
import { CreditsPanel } from "@/components/billing/credits-panel";
import { CancelSubscriptionCard } from "@/components/subscription/cancel-subscription-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
// Shared with Settings so both surfaces render the same billing history and the
// same Stripe-style receipt, instead of drifting into two implementations.
import { UsageDashboard, UsageSummary } from "@/components/settings/usage-dashboard";
import { LocalInvoiceView } from "@/components/settings/subscription-settings";
import { CardBrandIcon, CardOnFile } from "@/components/subscription/card-brand-icon";
import { PaymentMethods, type SavedCard } from "@/components/subscription/payment-methods";
import { PaymentMethodsDialog } from "@/components/subscription/payment-methods-dialog";
// Canary-only sample billing data. See the header of billing-preview.tsx for
// why the gate is written on the SLUG and not as a `V2Area`.
import {
  useIsBillingPreviewTenant,
  useBillingPreview,
  usePreviewInvoices,
  usePreviewSubscription,
  PreviewDataPill,
  PreviewDataNotice,
  PreviewDisabledNote,
} from "@/components/billing/billing-preview";
import {
  CreditCard,
  Download,
  ExternalLink,
  Loader2,
  CalendarDays,
  RefreshCw,
  Crown,
  Shield,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
// v2 chrome (northwind only): the read-error, confirming and empty states below.
import { useV2 } from "@/lib/v2-context";
import {
  SettingsEmptyState,
  SettingsLoadError,
  SettingsReadOnlyFieldset,
  SettingsReadOnlyNotice,
} from "@/components/settings-v2/section-states";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import {
  BILLING_READ_ONLY_COPY,
  clearCheckoutNote,
  guessCheckoutKind,
  noteCheckoutStarted,
  readCheckoutNote,
  type CheckoutKind,
} from "@/components/settings-v2/billing-states-v2";
// Integration billing (northwind only): no Credits section, a line-by-line Next
// invoice, and receipts line by line. docs/integration-billing/build-spec.md.
import { useIntegrationBilling, useCreditsRetired, useInvoiceLines } from "@/lib/integration-billing/hooks";
import { NextInvoiceCard } from "@/components/integration-billing/next-invoice-card";
import { BillingPageV2 } from "@/components/billing-v2/billing-page-v2";

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amount / 100);
}

function formatDate(dateStr: string | null) {
  if (!dateStr) return "\u2014";
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function StatusBadge({ status }: { status: string }) {
  const variant =
    status === "active" || status === "paid"
      ? "default"
      : status === "trialing"
        ? "secondary"
        : status === "past_due" || status === "open"
          ? "destructive"
          : "outline";

  return (
    <Badge variant={variant} className="capitalize">
      {status.replace("_", " ")}
    </Badge>
  );
}

/**
 * The route's only v2 branch (V2_PLAN §3): v2-chrome tenants get the forked
 * v2 Billing page (no Credits, no tabs); everyone else gets the
 * v1 page below, unchanged.
 */
export default function SubscriptionPage() {
  const v2Billing = useV2("chrome");
  return v2Billing ? <BillingPageV2 /> : <SubscriptionPageV1 />;
}

function SubscriptionPageV1() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    subscription,
    isSubscribed,
    isGraceExpired,
    owesOutstandingInvoice,
    outstandingInvoiceUrl,
    isLoading,
    invoices,
    invoicesLoading,
    subscriptionError,
    invoicesError,
    createCheckoutSession,
    createPortalSession,
    refetch,
  } = useTenantSubscription();
  const {
    data: plans,
    isLoading: plansLoading,
    error: plansError,
    refetch: refetchPlans,
    isFetching: plansFetching,
  } = useSubscriptionPlans();
  const { tenant } = useTenant();
  // Hoisted: both uses below are JSX branches, which a hook cannot be
  // called from.
  const leanTenant = useIsLean();

  const [subscribingPlanId, setSubscribingPlanId] = useState<string | null>(null);
  const [viewingInvoice, setViewingInvoice] = useState<TenantSubscriptionInvoice | null>(null);
  const [methodsOpen, setMethodsOpen] = useState(false);

  // v2 chrome (northwind only; every other tenant renders exactly as before).
  const v2Chrome = useV2("chrome");
  /* v2: back from Stripe Checkout, the webhook has not necessarily landed. v1
     toasts "activated" at once and, if the webhook is late, shows that toast
     beside the pricing cards. v2 says it is confirming, says "active" only once
     the subscription row does, and after the 15s poll says it is slow. */
  const [v2Checkout, setV2Checkout] = useState<"idle" | "confirming" | "slow">("idle");
  /* v2: which checkout this `?status=success` is the return from (see
     billing-states-v2.ts). The note is read once, on arrival, and cleared. */
  const [v2ReturnNote] = useState<CheckoutKind | null>(() =>
    v2Chrome && searchParams.get("status") === "success" ? readCheckoutNote("/subscription") : null,
  );
  const [v2ArrivedAt] = useState(() => Date.now());
  const [v2SawUnsubscribed, setV2SawUnsubscribed] = useState(false);
  /* v2: billing belongs to Settings › Subscription. A viewer, or a manager
     without an editor grant on it, reads everything here (plan, invoices,
     receipts) and cannot subscribe, change cards, buy credits or file a
     cancellation. */
  const { canEditSettings } = useManagerPermissions();
  const v2ReadOnly = v2Chrome && !canEditSettings("subscription");
  const v2ReadOnlyWrap = (node: ReactNode) =>
    v2Chrome ? <SettingsReadOnlyFieldset readOnly={v2ReadOnly}>{node}</SettingsReadOnlyFieldset> : node;

  // ── Preview mode (canary tenant only) ──────────────────────────────────────
  //
  // Only ONE of this page's three render paths draws the product — the Plan /
  // Invoices / Credits tab strip below, which sits behind `isSubscribed`. The
  // canary has no subscription, so it lands on the "no plans available" dead end
  // and the screens being built cannot be reviewed. On that tenant, and only
  // while there is nothing real to show, render the subscribed layout against
  // sample data instead.
  //
  // `hasRealData` includes `invoicesLoading` so a real invoice arriving a beat
  // after the subscription query can never flash sample data first, and the
  // whole thing switches itself off the moment northwind has a real
  // subscription or a real invoice — truth always wins.
  const isPreviewTenant = useIsBillingPreviewTenant();
  const previewActive = useBillingPreview(
    !!subscription || invoices.length > 0 || invoicesLoading,
  );
  const previewSubscription = usePreviewSubscription(previewActive);
  const previewInvoices = usePreviewInvoices(previewActive);

  /** What the subscribed layout below renders — real data unless it is absent. */
  const shownSubscription = previewActive ? previewSubscription : subscription;

  /* The saved cards, as a LIST — the UI is built for several, and the product
     currently stores one, denormalised on the subscription row. When Stripe
     payment-method functions exist this becomes their result and nothing above
     it changes. */
  const savedCards: SavedCard[] = shownSubscription?.card_last4
    ? [
        {
          brand: shownSubscription.card_brand,
          last4: shownSubscription.card_last4,
          expMonth: shownSubscription.card_exp_month,
          expYear: shownSubscription.card_exp_year,
          /* The only card on file is by definition the one Stripe charges. */
          isPrimary: true,
        },
      ]
    : [];
  const shownInvoices = previewActive ? previewInvoices : invoices;

  /* Integration billing (northwind): credits are gone (e-signing is on the
     plan), and the bill is shown line by line — "Platform subscription",
     "Inshur subscription" — never one merged amount. Every other tenant: false,
     and nothing below changes for them. Never against sample data. */
  const creditsRetired = useCreditsRetired();
  const lineByLine = creditsRetired && !previewActive;
  const viewingLines = useInvoiceLines(lineByLine ? viewingInvoice?.stripe_invoice_id : null);

  // No tab state: the page is one column now. `?tab=credits` links that
  // predate this still resolve — they land on the same page, and the Credits
  // section is simply further down it rather than behind a click.

  /**
   * Billing history + receipt viewer, shared by every branch of this page and
   * identical to Settings. Replaces a bespoke table that mapped the FULL invoice
   * list with no 3-row limit and no receipt view, so the "last three
   * transactions, styled like Stripe" requirement was met on one surface only.
   *
   * Renders nothing when there are no invoices.
   */
  const billingHistory =
    shownInvoices.length > 0 ? (
      <>
        <UsageDashboard
          invoices={shownInvoices}
          invoicesLoading={previewActive ? false : invoicesLoading}
          onViewInvoice={setViewingInvoice}
          hideBreakdown={lineByLine}
        />
        <LocalInvoiceView
          invoice={viewingInvoice}
          tenantName={tenant?.company_name || "Tenant"}
          cardBrand={shownSubscription?.card_brand}
          cardLast4={shownSubscription?.card_last4}
          open={!!viewingInvoice}
          onClose={() => setViewingInvoice(null)}
          lines={lineByLine ? viewingLines.data?.lines ?? null : undefined}
          linesLoading={lineByLine && !!viewingInvoice && viewingLines.isLoading}
          linesUnavailable={lineByLine && !!viewingInvoice && viewingLines.isError}
        />
      </>
    ) : null;

  // Handle return from Stripe Checkout AND from the Billing Portal.
  //
  // Both return before their webhook has necessarily landed, so a single fetch
  // races Stripe. The portal return previously carried no marker at all, so an
  // updated card could keep showing the OLD brand/last4 indefinitely
  // (refetchOnWindowFocus is disabled globally). Mirrors subscription-settings.tsx.
  useEffect(() => {
    const status = searchParams.get("status");
    if (status !== "success" && status !== "payment-updated") return;

    // v2 announces a checkout only once it is confirmed (v2Checkout below).
    if (!(v2Chrome && status === "success")) {
      toast.success(
        status === "success"
          ? "Subscription activated successfully!"
          : "Payment method updated",
      );
    }
    const interval = setInterval(() => {
      refetch();
    }, 2000);
    const timeout = setTimeout(() => clearInterval(interval), 15000);
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [searchParams]);

  // Keyed on the value, not the URLSearchParams object: a re-render must never
  // restart the 15s clock or put "slow" back to "confirming".
  const v2ReturnStatus = searchParams.get("status");
  useEffect(() => {
    if (v2ReturnNote) clearCheckoutNote();
  }, [v2ReturnNote]);
  useEffect(() => {
    if (v2Chrome && !isLoading && !subscriptionError && !isSubscribed) setV2SawUnsubscribed(true);
  }, [v2Chrome, isLoading, subscriptionError, isSubscribed]);
  // Computed while rendering, not in an effect: the Credits section mounts on
  // the same render the subscription turns active and must already know.
  const v2ReturnKind: CheckoutKind | null =
    v2Chrome && v2ReturnStatus === "success"
      ? v2ReturnNote ??
        (isLoading
          ? null
          : guessCheckoutKind({
              sawUnsubscribed: v2SawUnsubscribed || (!subscriptionError && !isSubscribed),
              subscriptionCreatedAt: subscription?.created_at,
              arrivedAt: v2ArrivedAt,
            }))
      : null;
  useEffect(() => {
    if (!v2Chrome) return;
    if (v2ReturnStatus === "canceled") {
      toast("Checkout canceled", { description: "No charge was made." });
      return;
    }
    // A credits top-up returns here too; it has nothing to confirm.
    if (v2ReturnStatus !== "success" || v2ReturnNote === "credits") return;
    setV2Checkout("confirming");
    // Same 15s as the poll above: once it stops, say so rather than spin forever.
    const slow = setTimeout(() => setV2Checkout((phase) => (phase === "confirming" ? "slow" : phase)), 15000);
    return () => clearTimeout(slow);
  }, [v2Chrome, v2ReturnStatus]);

  useEffect(() => {
    if (!v2Chrome || v2Checkout === "idle" || !isSubscribed) return;
    setV2Checkout("idle");
    // Already subscribed on arrival, with an old subscription: this was a
    // credits return, and the Credits section announces that one.
    if (v2ReturnKind !== "credits") toast.success("Your subscription is active");
  }, [v2Chrome, v2Checkout, isSubscribed]); // eslint-disable-line react-hooks/exhaustive-deps

  /* v2: what the invoices area shows when there is no invoice to list. A failed
     read is not "No invoices yet", and metered usage recorded before the first
     invoice is still shown (the dashboard only mounts once an invoice exists). */
  const v2InvoicesFallback =
    !v2Chrome || previewActive || invoices.length > 0 || invoicesLoading ? null : invoicesError ? (
      // The card, not the "inline" variant: that one says "showing what was last
      // loaded", and nothing was.
      <SettingsLoadError thing="your invoices" error={invoicesError} onRetry={refetch} />
    ) : (
      <div className="space-y-6">
        <UsageSummary />
        <SettingsEmptyState
          variant="compact"
          icon={Download}
          headline="No invoices yet"
          body="Your invoices and receipts appear here after your first billing date."
        />
      </div>
    );

  const handleSubscribe = async (
    planId: string,
    consent?: { termsAccepted: boolean },
  ) => {
    setSubscribingPlanId(planId);
    try {
      const origin = window.location.origin;
      const result = await createCheckoutSession.mutateAsync({
        planId,
        successUrl: `${origin}/subscription?status=success`,
        cancelUrl: `${origin}/subscription?status=canceled`,
        termsAccepted: consent?.termsAccepted === true,
      });

      if (result?.url) {
        if (v2Chrome) noteCheckoutStarted("subscription", "/subscription");
        window.location.href = result.url;
      }
    } finally {
      setSubscribingPlanId(null);
    }
  };

  const handleManagePayment = async () => {
    // Belt and braces: the buttons are disabled in preview, but this opens a
    // real Stripe Billing Portal session against a subscription that does not
    // exist, so it must not be reachable by any path while previewing.
    if (previewActive) return;
    // Explicit marker so the poll above runs on return; window.location.href
    // carried none, so the card change raced the webhook and often never showed.
    const origin = window.location.origin;
    const result = await createPortalSession.mutateAsync({
      returnUrl: `${origin}/subscription?status=payment-updated`,
    });

    if (result?.url) {
      window.location.href = result.url;
    }
  };

  // The extra `invoicesLoading` wait applies to the canary ONLY, so no other
  // tenant's first paint is held up by a query this page did not previously
  // block on. It exists so the preview decision is made once, against settled
  // data, instead of rendering "choose your plan" for a frame and then swapping.
  if (isLoading || plansLoading || (isPreviewTenant && invoicesLoading)) {
    // v2: shaped like the Billing page it becomes (header, plan and payment
    // cards, then Credits), not one narrow centred card.
    if (v2Chrome) {
      return (
        <div role="status" aria-busy="true" className="mx-auto w-full max-w-[1240px] space-y-6 p-6">
          <span className="sr-only">Loading billing</span>
          <div aria-hidden="true" className="flex items-start justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-8 w-40" />
              <Skeleton className="h-4 w-56 max-w-[60vw]" />
            </div>
            <Skeleton className="h-9 w-24 rounded-md" />
          </div>
          <div aria-hidden="true" className="grid items-start gap-6 md:grid-cols-2">
            <Skeleton className="h-64 w-full rounded-lg" />
            <Skeleton className="h-56 w-full rounded-lg" />
          </div>
          <Skeleton aria-hidden="true" className="h-5 w-24" />
          <Skeleton aria-hidden="true" className="h-28 w-full rounded-2xl" />
        </div>
      );
    }
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-[400px] w-full max-w-sm mx-auto rounded-2xl" />
      </div>
    );
  }

  // v2: a failed subscription read is not "not subscribed". v1 falls through to
  // the pricing cards, where Subscribe fails with a 409 for a tenant who pays.
  if (v2Chrome && subscriptionError && !subscription) {
    return (
      <div className="mx-auto w-full max-w-2xl p-6">
        <SettingsLoadError thing="your billing details" error={subscriptionError} onRetry={refetch} />
      </div>
    );
  }

  // Payment required — MUST come before the !isSubscribed branch below.
  //
  // A grace-expired tenant has isSubscribed === false while their Stripe
  // subscription is still past_due. Without this branch they fell through to
  // "Choose your plan" — and create-subscription-checkout rejects them with 409
  // "Tenant already has an active subscription", so every Subscribe click could
  // only ever produce an error toast. This page is BOTH the route the hard
  // paywall whitelists and the one its "pay" links point at, so that dead end
  // was hit by exactly the tenants trying to give us money.
  //
  // Mirrors the same branch in subscription-settings.tsx.
  // Also fires when the subscription is already CANCELED but an invoice is still
  // open. Stripe's default at the end of dunning is to cancel, which moves the
  // row off past_due — so a debtor stopped matching either condition here and
  // fell through to the pricing cards, free to buy a SECOND subscription while
  // the original debt sat unpaid and unmentioned. This page is the one the hard
  // paywall whitelists, so that is exactly where they land.
  //
  // `!previewActive` is defensive rather than load-bearing: preview requires no
  // real subscription AND no real invoices, and each of these three conditions
  // requires one or the other, so they are already mutually exclusive. Written
  // explicitly so a later change to either side cannot quietly put a fabricated
  // "payment required" screen in front of an operator.
  if (
    !previewActive &&
    (isGraceExpired || subscription?.status === "past_due" || owesOutstandingInvoice)
  ) {
    return (
      <div className="p-6 space-y-6">
        <Card className="max-w-2xl mx-auto">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Payment required
            </CardTitle>
            <CardDescription>
              Your last subscription payment did not go through.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {v2ReadOnly && <SettingsReadOnlyNotice copy={BILLING_READ_ONLY_COPY} />}
            <p className="text-sm text-muted-foreground">
              {isGraceExpired
                ? "Your subscription has expired, and your access has been canceled. Please pay your pending invoice to restore access."
                : "Please settle your outstanding invoice to keep your subscription active."}
            </p>
            {outstandingInvoiceUrl && (
              <Button asChild>
                <a href={outstandingInvoiceUrl} target="_blank" rel="noopener noreferrer">
                  <CreditCard className="mr-2 h-4 w-4" />
                  Pay your pending invoice
                </a>
              </Button>
            )}
            {/* Paying is NOT enough on its own — settling a hosted invoice
                clears that one invoice but leaves the same declined card as the
                subscription's default, so the next cycle fails again. The 7-day
                grace window exists so the operator can FIX THE CARD, and this
                branch is the only screen reachable while past_due (every other
                "Update payment method" control lives in the subscribed branch
                that this early-return skips). Mirrors subscription-settings.tsx. */}
            <Button
              variant={outstandingInvoiceUrl ? "outline" : "default"}
              onClick={handleManagePayment}
              disabled={createPortalSession.isPending || v2ReadOnly}
            >
              {createPortalSession.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="mr-2 h-4 w-4" />
              )}
              Update payment method
            </Button>
            {v2Chrome && !outstandingInvoiceUrl && invoicesLoading && (
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Loading your invoice link…
              </p>
            )}
            {!outstandingInvoiceUrl && !(v2Chrome && invoicesLoading) && (
              <p className="text-sm">
                We could not load your invoice link. Please contact{" "}
                <a
                  href="mailto:support@drive-247.com"
                  className="font-medium text-primary hover:underline"
                >
                  support@drive-247.com
                </a>{" "}
                to settle it.
              </p>
            )}
            {v2Chrome && !outstandingInvoiceUrl && !!invoicesError && !invoicesLoading && (
              <Button variant="ghost" size="sm" onClick={refetch}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Try loading it again
              </Button>
            )}
          </CardContent>
        </Card>
        {billingHistory}
      </div>
    );
  }

  // Unsubscribed state.
  //
  // This is the branch the canary hits, and the one that renders "No
  // subscription plans are available yet" for a tenant with no plans — i.e. the
  // dead end preview exists to step around. Every other tenant still lands here
  // exactly as before.
  if (!isSubscribed && !previewActive) {
    const hasPlans = plans && plans.length > 0;

    // v2: just back from Checkout. Pricing cards here would invite a second
    // checkout for a subscription that is already being created.
    if (v2Chrome && v2Checkout !== "idle") {
      return (
        <div className="mx-auto w-full max-w-2xl space-y-6 p-6">
          {v2Checkout === "confirming" ? (
            <div role="status" className="flex flex-col items-center gap-3 rounded-2xl bg-card px-6 py-12 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
              <h1 className="font-heading text-lg font-semibold tracking-tight text-foreground">Confirming your subscription…</h1>
              <p className="max-w-sm text-sm text-muted-foreground">
                Your checkout is complete. Stripe usually confirms it within a few seconds, and this page updates by itself.
              </p>
            </div>
          ) : (
            <SettingsEmptyState
              icon={CalendarDays}
              headline="Activation is taking longer than usual"
              body="Your checkout is complete, but Stripe hasn't confirmed it yet. Check again in a minute. Please don't start a second checkout."
              primaryAction={{ label: "Check again", onClick: refetch, icon: RefreshCw }}
              secondaryAction={{ label: "Contact support", href: "mailto:support@drive-247.com" }}
            />
          )}
        </div>
      );
    }

    return (
      <div className="p-6">
        {/* Header */}
        <div className="mb-10 text-center max-w-2xl mx-auto">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <Crown className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">
            Choose your plan
          </h1>
          <p className="mt-2 text-muted-foreground text-base">
            Subscribe to unlock the full Drive247 platform and grow your rental business
          </p>
          {v2ReadOnly && <SettingsReadOnlyNotice copy={BILLING_READ_ONLY_COPY} className="mt-4" />}
        </div>

        {v2Chrome && plansError && !plans ? (
          <div className="mx-auto max-w-2xl">
            <SettingsLoadError thing="your plans" error={plansError} onRetry={() => refetchPlans()} retrying={plansFetching} />
          </div>
        ) : hasPlans ? (
          <>
            {v2ReadOnlyWrap(
            <div className={`flex flex-wrap justify-center gap-8 ${plans.length === 1 ? '' : 'max-w-5xl mx-auto'}`}>
              {plans.map((plan) => (
                <PricingCard
                  key={plan.id}
                  plan={plan}
                  onSubscribe={handleSubscribe}
                  isLoading={subscribingPlanId === plan.id && createCheckoutSession.isPending}
                  billingAnchor={(tenant as { subscription_billing_anchor?: string | null } | null)?.subscription_billing_anchor}
                />
              ))}
            </div>
            )}

            {/* Trust signals */}
            <div className="mt-10 flex flex-wrap items-center justify-center gap-6 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5" />
                <span>Secure payment via Stripe</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CreditCard className="h-3.5 w-3.5" />
                <span>No hidden fees</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Cancel anytime</span>
              </div>
            </div>
          </>
        ) : (
          <div className="text-center py-12 max-w-md mx-auto">
            <p className="text-muted-foreground">
              No subscription plans are available yet. Please contact us to get started.
            </p>
            <a
              href="mailto:support@drive-247.com"
              className="mt-4 inline-block text-primary hover:underline"
            >
              support@drive-247.com
            </a>
          </div>
        )}
        {/* A cancelled tenant is unsubscribed but still needs their receipts.
            Mirrors subscription-settings.tsx. */}
        {billingHistory}
        {v2Chrome && !!invoicesError && invoices.length === 0 && (
          <div className="mx-auto mt-10 max-w-2xl">
            <SettingsLoadError thing="your invoices" error={invoicesError} onRetry={refetch} />
          </div>
        )}
      </div>
    );
  }

  // Subscribed state
  return (
    /* ONE container for the whole page, at a fixed width rather than Tailwind's
       `container`, whose max-width jumps at each breakpoint — which is what left
       a band of dead space down the right on a wide display and made the
       sections look like they belonged to different pages. Every section below
       sits inside this, so they all share the same left and right edges. */
    <div className="mx-auto w-full max-w-[1240px] p-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {/* "Billing" is the canary's name for this screen, because on the
                canary it also holds Credits. The other 36 still get a page that
                is only the subscription, so renaming it for them would be a
                visible change to a shared screen for no reason. */}
            {leanTenant ? "Billing" : "Subscription"}
          </h1>
            {/* Non-negotiable marker. A fabricated invoice that reads as real is
                worse than an empty page, so the label sits next to the title,
                above the fold, on every tab. */}
            {previewActive && <PreviewDataPill />}
          </div>
          {previewActive ? (
            <PreviewDataNotice className="mt-1.5 max-w-xl" />
          ) : (
            <p className="mt-1 truncate text-muted-foreground">
              Manage your {subscription?.plan_name || "subscription"}
            </p>
          )}
          {v2ReadOnly && <SettingsReadOnlyNotice copy={BILLING_READ_ONLY_COPY} className="mt-2" />}
        </div>
        {/* Refetching is harmless, but in preview it would refresh queries whose
            answers this screen is not showing — an inert control that looks
            live. Disabled instead. */}
        <Button
          variant="outline"
          size="sm"
          onClick={refetch}
          disabled={previewActive}
          title={previewActive ? "Not available while previewing sample data" : undefined}
          className="shrink-0"
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* CANARY GETS ONE PAGE; EVERYONE ELSE KEEPS THEIR TABS.
          Plan / Invoices / Credits used to sit behind a tab strip for every
          tenant. Billing reads better top to bottom — what you are on, what you
          have been charged, what you have left — and the strip hid two thirds of
          that behind a click.

          But that is a visible change to a shared screen, and the other 36
          tenants are not part of this work. They render exactly the layout they
          rendered yesterday. The bodies below are shared, so the two layouts
          cannot drift apart. */}
      {leanTenant ? (
        <div className="space-y-8">
          <section className="mt-6">
          {/* `items-start`: without it the grid stretches both children to the
              taller one, which gave Plan Details a large empty bottom purely
              because Billing Methods happened to be taller. Each card is now
              as tall as its own content. */}
          <div className="grid items-start gap-6 md:grid-cols-2">
            {/* Plan Details — compact. Five label/value pairs were laid out with
                card padding and `space-y-4`, which is form spacing: the card ran
                close to 300px tall for about 90px of text and pushed Credits
                below the fold. Denser rows, and the height now follows the
                content rather than the card beside it. */}
            <div className="rounded-lg border bg-card p-5">
              <h2 className="mb-1 text-[15px] font-semibold tracking-tight">Plan Details</h2>
              <div className="divide-y divide-border/50 [&>div]:py-2.5">
                {/* No invented plan, price or status. Pricing is custom per
                    tenant (agreed on a sales call), so "Pro" / "$0.00" / a
                    hardcoded "active" badge state facts this tenant may never
                    have agreed to, on the screen they check their billing on.
                    Mirrors subscription-settings.tsx.

                    The ONE exception is `previewActive` on the canary, where
                    these values come from billing-preview.tsx — and that state
                    announces itself with the "Preview data" pill in the header
                    and disables every money action on the page. */}
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Plan</span>
                  <span className="font-medium capitalize">
                    {shownSubscription?.plan_name || "—"}
                  </span>
                </div>
                {shownSubscription?.status && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Status</span>
                    <StatusBadge status={shownSubscription.status} />
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Amount</span>
                  <span className="font-medium">
                    {shownSubscription?.amount != null
                      ? `${formatCurrency(shownSubscription.amount, shownSubscription.currency || "usd")}/${shownSubscription.interval || "month"}`
                      : "Custom pricing"}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0 text-sm text-muted-foreground">
                    Current Period
                  </span>
                  {/* A full date range is the longest value in this card and was
                      the first thing to collide with its own label once the
                      grid dropped to one column. */}
                  <span className="min-w-0 text-right text-sm">
                    {formatDate(shownSubscription?.current_period_start ?? null)} –{" "}
                    {formatDate(shownSubscription?.current_period_end ?? null)}
                  </span>
                </div>
                {/* Never present the day access ENDS as the day they will be
                    charged again. A tenant who has cancelled is scheduled to
                    terminate on cancel_at, and labelling that "Next Payment" is
                    a support ticket (or a chargeback) waiting to happen.
                    Mirrors subscription-settings.tsx. */}
                {/* FREE TRIAL UNTIL — shown from the subscription row itself,
                    NOT from `isTrialing`.
                    `isTrialing` is deliberately false for a tenant that has
                    already gone live (`setup_completed_at`), because the UK->UAE
                    migration parks migrated operators at status 'trialing' with a
                    future trial_end and treating that as a real trial re-triggered
                    the Setup Mode UI on established businesses. That guard must
                    stay. But the DATE is a plain billing fact those tenants still
                    need: when support defers someone's billing by extending the
                    trial (NealCo, deferred to 1 Jan 2027), the only thing on
                    screen was a Next Payment date with nothing explaining why it
                    had moved. This row states it without touching Setup Mode. */}
                {shownSubscription?.status === "trialing" &&
                shownSubscription?.trial_end &&
                new Date(shownSubscription.trial_end).getTime() > Date.now() ? (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Free Trial Until</span>
                    <div className="flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">
                        {formatDate(shownSubscription.trial_end)}
                      </span>
                    </div>
                  </div>
                ) : null}
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">
                    {shownSubscription?.cancel_at || shownSubscription?.canceled_at
                      ? "Access Ends"
                      : "Next Payment"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">
                      {formatDate(
                        shownSubscription?.cancel_at ??
                          shownSubscription?.current_period_end ??
                          null,
                      )}
                    </span>
                  </div>
              {/* Was a mailto: and a sentence — the dead end §12 describes.
                  This files a real request into the super admin's queue, emails
                  the team, and then SHOWS the operator that their request is
                  open, so they are never left wondering whether it was heard.
                  Still nothing destructive: Stripe is untouched. */}
              {!v2Chrome && (
              <div className="mt-6 pt-4 border-t">
                <CancelSubscriptionCard />
              </div>
              )}
                </div>
              </div>
              {/* v2: below the list, not inside the Next Payment row, where it
                  squeezed the label and the date into two-line stacks. */}
              {v2Chrome && v2ReadOnlyWrap(
                <div className="mt-4">
                  <CancelSubscriptionCard />
                </div>,
              )}
            </div>

            {/* Billing methods — a card that looks like a card. See
                payment-methods.tsx for why one appears today and why no empty
                "Secondary" slot is drawn for a backend that does not exist. */}
            <div className="rounded-lg border bg-card p-6">
              <h2 className="text-lg font-semibold mb-4">Billing Methods</h2>
              {v2ReadOnlyWrap(<PaymentMethods cards={savedCards} onManage={() => setMethodsOpen(true)} />)}


            </div>
          </div>
          </section>

          {/* Integration billing: no credits any more (e-signing is included), so
              the Credits section — "ek alag vertical" — gives way to the next
              invoice, line by line. Everyone else keeps Credits here. */}
          {lineByLine ? (
            <NextInvoiceCard interval={shownSubscription?.interval || "month"} />
          ) : creditsRetired ? null : (
          <section>
            <h2 className="mb-4 text-lg font-semibold tracking-tight">Credits</h2>
            <CreditsPanel hideReadOnlyNotice={v2ReadOnly} suppressCheckoutToast={v2ReturnKind === "subscription"} />
          </section>
          )}

          {/* One instance for the page. `mocked` while previewing: the dialog is
              fully interactive against sample cards so Primary / Secondary /
              add / remove can be reviewed, and nothing reaches Stripe. */}
          <PaymentMethodsDialog
            open={methodsOpen}
            onOpenChange={setMethodsOpen}
            cards={savedCards}
            mocked={previewActive}
            onAddCard={handleManagePayment}
            isRedirecting={createPortalSession.isPending}
          />

          <section>
            <h2 className="mb-4 text-lg font-semibold tracking-tight">Invoices &amp; Receipts</h2>
          {/* Same component as Settings: last three transactions by default with
              a "Show all" escape hatch, a per-row download, and the Stripe-style
              receipt viewer. The bespoke table that used to live here mapped the
              FULL invoice list and had no receipt view. */}
          {v2InvoicesFallback}
          {!v2InvoicesFallback && (invoicesLoading && !previewActive ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : shownInvoices.length === 0 ? (
            <div className="rounded-lg border bg-card px-6 py-8 text-center">
              <p className="text-sm text-muted-foreground">No invoices yet</p>
            </div>
          ) : (
            billingHistory
          ))}
          </section>
        </div>
      ) : (
        <Tabs defaultValue="plan">
          {/* Two tabs, exactly as before. Credits is deliberately NOT here:
              merging it into this screen is canary work, and `/credits` remains
              its own page in these tenants' sidebar, unchanged. */}
          <TabsList>
            <TabsTrigger value="plan">Plan</TabsTrigger>
            <TabsTrigger value="invoices">Invoices &amp; Receipts</TabsTrigger>
          </TabsList>

          <TabsContent value="plan" className="mt-6">
          <div className="grid gap-6 md:grid-cols-2">
            {/* Plan Details — compact. Five label/value pairs were laid out with
                card padding and `space-y-4`, which is form spacing: the card ran
                close to 300px tall for about 90px of text and pushed Credits
                below the fold. Denser rows, and the height now follows the
                content rather than the card beside it. */}
            <div className="rounded-lg border bg-card p-5">
              <h2 className="mb-1 text-[15px] font-semibold tracking-tight">Plan Details</h2>
              <div className="divide-y divide-border/50 [&>div]:py-2.5">
                {/* No invented plan, price or status. Pricing is custom per
                    tenant (agreed on a sales call), so "Pro" / "$0.00" / a
                    hardcoded "active" badge state facts this tenant may never
                    have agreed to, on the screen they check their billing on.
                    Mirrors subscription-settings.tsx.

                    The ONE exception is `previewActive` on the canary, where
                    these values come from billing-preview.tsx — and that state
                    announces itself with the "Preview data" pill in the header
                    and disables every money action on the page. */}
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Plan</span>
                  <span className="font-medium capitalize">
                    {shownSubscription?.plan_name || "—"}
                  </span>
                </div>
                {shownSubscription?.status && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Status</span>
                    <StatusBadge status={shownSubscription.status} />
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Amount</span>
                  <span className="font-medium">
                    {shownSubscription?.amount != null
                      ? `${formatCurrency(shownSubscription.amount, shownSubscription.currency || "usd")}/${shownSubscription.interval || "month"}`
                      : "Custom pricing"}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0 text-sm text-muted-foreground">
                    Current Period
                  </span>
                  {/* A full date range is the longest value in this card and was
                      the first thing to collide with its own label once the
                      grid dropped to one column. */}
                  <span className="min-w-0 text-right text-sm">
                    {formatDate(shownSubscription?.current_period_start ?? null)} –{" "}
                    {formatDate(shownSubscription?.current_period_end ?? null)}
                  </span>
                </div>
                {/* Never present the day access ENDS as the day they will be
                    charged again. A tenant who has cancelled is scheduled to
                    terminate on cancel_at, and labelling that "Next Payment" is
                    a support ticket (or a chargeback) waiting to happen.
                    Mirrors subscription-settings.tsx. */}
                {/* FREE TRIAL UNTIL — shown from the subscription row itself,
                    NOT from `isTrialing`.
                    `isTrialing` is deliberately false for a tenant that has
                    already gone live (`setup_completed_at`), because the UK->UAE
                    migration parks migrated operators at status 'trialing' with a
                    future trial_end and treating that as a real trial re-triggered
                    the Setup Mode UI on established businesses. That guard must
                    stay. But the DATE is a plain billing fact those tenants still
                    need: when support defers someone's billing by extending the
                    trial (NealCo, deferred to 1 Jan 2027), the only thing on
                    screen was a Next Payment date with nothing explaining why it
                    had moved. This row states it without touching Setup Mode. */}
                {shownSubscription?.status === "trialing" &&
                shownSubscription?.trial_end &&
                new Date(shownSubscription.trial_end).getTime() > Date.now() ? (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Free Trial Until</span>
                    <div className="flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">
                        {formatDate(shownSubscription.trial_end)}
                      </span>
                    </div>
                  </div>
                ) : null}
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">
                    {shownSubscription?.cancel_at || shownSubscription?.canceled_at
                      ? "Access Ends"
                      : "Next Payment"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">
                      {formatDate(
                        shownSubscription?.cancel_at ??
                          shownSubscription?.current_period_end ??
                          null,
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Payment Method */}
            <div className="rounded-lg border bg-card p-6">
              <h2 className="text-lg font-semibold mb-4">Payment Method</h2>
              {shownSubscription?.card_last4 ? (
                <div className="space-y-4">
                  {/* Real network artwork, and the same CardOnFile block Settings
                      renders, so the two billing surfaces cannot drift. The old
                      markup also printed a bare "Expires undefined/undefined"
                      whenever Stripe had not sent expiry back yet. */}
                  <CardOnFile
                    brand={shownSubscription.card_brand}
                    last4={shownSubscription.card_last4}
                    expMonth={shownSubscription.card_exp_month}
                    expYear={shownSubscription.card_exp_year}
                    className="rounded-lg bg-muted/50 p-3"
                  />
                  <Button
                    variant="outline"
                    onClick={handleManagePayment}
                    disabled={createPortalSession.isPending || previewActive || v2ReadOnly}
                    className="w-full"
                  >
                    {createPortalSession.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Redirecting...
                      </>
                    ) : (
                      "Update Payment Method"
                    )}
                  </Button>
                  {previewActive && <PreviewDisabledNote />}
                </div>
              ) : (
                <div className="py-4 text-center">
                  <CardBrandIcon
                    brand={null}
                    className="mx-auto mb-3 h-10 w-[3.75rem] text-muted-foreground"
                  />
                  <p className="mb-3 text-sm text-muted-foreground">
                    No payment method on file
                  </p>
                  <Button
                    variant="outline"
                    onClick={handleManagePayment}
                    disabled={createPortalSession.isPending || previewActive || v2ReadOnly}
                  >
                    Add Payment Method
                  </Button>
                  {previewActive && <PreviewDisabledNote className="mt-3" />}
                </div>
              )}

              {/* Was a mailto: and a sentence — the dead end §12 describes.
                  This files a real request into the super admin's queue, emails
                  the team, and then SHOWS the operator that their request is
                  open, so they are never left wondering whether it was heard.
                  Still nothing destructive: Stripe is untouched. */}
              <div className="mt-6 pt-4 border-t">
                {v2ReadOnlyWrap(<CancelSubscriptionCard />)}
              </div>
            </div>
          </div>
          </TabsContent>

          <TabsContent value="invoices" className="mt-6">
          {/* Same component as Settings: last three transactions by default with
              a "Show all" escape hatch, a per-row download, and the Stripe-style
              receipt viewer. The bespoke table that used to live here mapped the
              FULL invoice list and had no receipt view. */}
          {v2InvoicesFallback}
          {!v2InvoicesFallback && (invoicesLoading && !previewActive ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : shownInvoices.length === 0 ? (
            <div className="rounded-lg border bg-card px-6 py-8 text-center">
              <p className="text-sm text-muted-foreground">No invoices yet</p>
            </div>
          ) : (
            billingHistory
          ))}
          </TabsContent>

        </Tabs>
      )}
    </div>
  );
}
