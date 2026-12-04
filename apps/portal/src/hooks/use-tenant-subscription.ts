import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { useAuth } from "@/stores/auth-store";
import { useSubscriptionGraceDays } from "@/hooks/use-subscription-grace-days";
import { useBillingScenarioOverride } from "@/hooks/use-billing-scenario";
import { toast } from "sonner";
import { usePortalOnV2 } from "@/lib/v2-context";

export interface TenantSubscription {
  id: string;
  tenant_id: string;
  stripe_subscription_id: string;
  stripe_customer_id: string;
  status: string;
  plan_name: string;
  amount: number;
  currency: string;
  interval: string;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at: string | null;
  canceled_at: string | null;
  ended_at: string | null;
  card_brand: string | null;
  card_last4: string | null;
  card_exp_month: number | null;
  card_exp_year: number | null;
  trial_end: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenantSubscriptionInvoice {
  id: string;
  tenant_id: string;
  subscription_id: string | null;
  stripe_invoice_id: string;
  stripe_invoice_pdf: string | null;
  stripe_hosted_invoice_url: string | null;
  /**
   * The RECEIPT — proof the invoice was paid, and a different document from
   * the two above, which are the bill.
   *
   * Stripe puts `receipt_url` on the CHARGE, so `subscription-webhook` fetches
   * it when `invoice.paid` arrives. NULL means no successful payment was
   * recorded, and the UI must not offer a receipt: an unpaid or failed invoice
   * has a bill and nothing else.
   */
  stripe_receipt_url: string | null;
  stripe_charge_id: string | null;
  stripe_payment_intent_id: string | null;
  status: string;
  amount_due: number;
  amount_paid: number;
  currency: string;
  period_start: string | null;
  period_end: string | null;
  due_date: string | null;
  paid_at: string | null;
  invoice_number: string | null;
  base_amount: number | null;
  usage_amount: number | null;
  usage_quantity: number | null;
  attempt_count: number | null;
  /** When Stripe tries the card again; null once the last try has failed. */
  next_payment_attempt?: string | null;
  /**
   * Stripe's date for the invoice.
   *
   * NOT the same as created_at, which is when OUR row was inserted — a value the
   * reconciler stamps whenever it backfills. Ordering history by created_at
   * therefore showed a backfilled batch as the most recent activity, with dates
   * that never happened, and could push the tenant's currently-unpaid invoice
   * off the visible list.
   */
  invoice_date: string | null;
  /** Cents refunded. Stripe leaves a refunded invoice at status 'paid'. */
  amount_refunded: number | null;
  refunded_at: string | null;
  dispute_status: string | null;
  created_at: string;
  updated_at: string;
}

/** Stripe's invoice date, falling back to our insert time for un-backfilled rows. */
export function invoiceDateOf(i: {
  invoice_date?: string | null;
  period_end?: string | null;
  created_at: string;
}): string {
  return i.invoice_date || i.period_end || i.created_at;
}

export function useTenantSubscription() {
  const { tenant } = useTenant();
  const onV2 = usePortalOnV2();
  const queryClient = useQueryClient();
  // See the long note in use-subscription-plans.ts. `tenant` resolves before
  // anyone is signed in (TenantProvider sits above AuthInitializer and `tenants`
  // is anon-readable), so gating only on `!!tenant` let these three billing
  // queries run with the anon key. RLS filters instead of erroring, so the
  // signed-out answer ("no subscription") was cached as a success and reused
  // after login — the same class of bug that hid the paywall. The user id is
  // appended to each key so one identity's billing state is never served to
  // another; it goes last so the prefix invalidations in `refetch()` below and
  // in use-tenant-subscription-realtime.ts keep matching.
  const { session, user } = useAuth();
  const authed = !!tenant && !!session;
  const userKey = user?.id ?? "anon";

  const subscriptionQuery = useQuery({
    queryKey: ["tenant-subscription", tenant?.id, userKey],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("tenant_subscriptions")
        .select("*")
        .eq("tenant_id", tenant!.id)
        .in("status", ["active", "trialing", "past_due"])
        .maybeSingle();

      if (error) throw error;
      return data as TenantSubscription | null;
    },
    enabled: authed,
    // Short enough that a poll is never serving a stale cached answer.
    staleTime: 2_000,
    retry: false,
    // ADAPTIVE POLL — fast when something is actually pending, slow when idle.
    //
    // Grace expiry is a pure CLOCK event: no row changes when the window closes,
    // so Realtime never fires and nothing re-renders. A tab left open across the
    // boundary would keep showing a stale day count AND keep full dashboard
    // access. So a poll is required regardless of Realtime.
    //
    // HOT (5s) whenever the tenant is in a state they are actively waiting on —
    // past_due, or an incomplete checkout. That is exactly when someone is
    // sitting on the screen after paying, and a minute of "still blocked" reads
    // as broken. IDLE (30s) otherwise, because a healthy subscription changing
    // state arrives instantly over Realtime
    // (use-tenant-subscription-realtime.ts subscribes to this table), so a fast
    // poll on a healthy tenant would be pure load for no benefit.
    refetchInterval: (query) => {
      const status = (query.state.data as TenantSubscription | null)?.status;
      return status === "past_due" || status === "incomplete" ? 5_000 : 30_000;
    },
    refetchIntervalInBackground: false,
    // OVERRIDES the global refetchOnWindowFocus:false in providers.tsx, and it
    // is the single most important line here for the "I paid, why am I still
    // blocked" complaint.
    //
    // "Pay now" opens Stripe in a NEW TAB. React Query treats a hidden tab as
    // unfocused, and refetchIntervalInBackground:false makes every poll tick a
    // no-op while the tenant is away paying. With the global setting left in
    // place, coming BACK also refetched nothing — so the first fresh data
    // arrived on the next interval tick, not on return. Refetching on focus
    // makes the dashboard correct the instant they switch back.
    refetchOnWindowFocus: true,
  });

  const invoicesQuery = useQuery({
    queryKey: ["tenant-subscription-invoices", tenant?.id, userKey],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("tenant_subscription_invoices")
        .select("*")
        .eq("tenant_id", tenant!.id)
        // Stripe's invoice date, NOT our created_at. created_at is the row
        // INSERT time, which the reconciler stamps at backfill — so a backfilled
        // batch sorted to the top as "recent transactions" with dates that never
        // happened, and the tenant's actual unpaid invoice could be pushed out
        // of view. Nulls last so any row predating the backfill still sorts
        // sensibly.
        .order("invoice_date", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data || []) as TenantSubscriptionInvoice[];
    },
    enabled: authed,
    staleTime: 2_000,
    retry: false,
    // ADAPTIVE POLL — this is the money-critical one.
    //
    // The grace clock is anchored on the OLDEST OPEN INVOICE, so this query is
    // not display data: it decides whether the tenant is warned or blocked.
    // tenant_subscription_invoices is NOT in the supabase_realtime publication
    // (verified in production), so nothing pushes invoice changes — this poll is
    // the only mechanism. "Pay now" also opens Stripe in a NEW TAB, leaving this
    // tab mounted and unfocused while the payment happens, and
    // refetchOnWindowFocus is disabled globally.
    //
    // HOT (5s) while ANY invoice is outstanding — that is the tenant who just
    // paid and is staring at a "payment is due" banner waiting for it to clear.
    // A minute of that reads as broken. IDLE (30s) once nothing is owed, since
    // a NEW failure flips the subscription row too and arrives instantly over
    // Realtime.
    refetchInterval: (query) => {
      const rows = (query.state.data as TenantSubscriptionInvoice[] | null) ?? [];
      const outstanding = rows.some(
        (i) => i.status === "open" || i.status === "uncollectible",
      );
      return outstanding ? 5_000 : 30_000;
    },
    refetchIntervalInBackground: false,
    // See the matching note on the subscription query: without this, returning
    // from the Stripe tab refetched nothing and the tenant kept seeing "payment
    // is due" until the next tick.
    refetchOnWindowFocus: true,
  });

  // Check for past subscriptions (expired trials / canceled)
  const pastSubscriptionQuery = useQuery({
    queryKey: ["tenant-past-subscription", tenant?.id, userKey],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("tenant_subscriptions")
        .select("id, status, trial_end, ended_at, canceled_at")
        .eq("tenant_id", tenant!.id)
        .in("status", ["canceled", "incomplete_expired", "unpaid"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data;
    },
    enabled: authed && !subscriptionQuery.data,
    staleTime: 60_000,
    // The dashboard gate blocks on this query resolving — don't sit through
    // three exponential-backoff retries before the paywall can render.
    retry: false,
  });

  const createCheckoutSession = useMutation({
    mutationFn: async ({
      planId,
      successUrl,
      cancelUrl,
      termsAccepted,
    }: {
      planId: string;
      successUrl: string;
      cancelUrl: string;
      /**
       * Set by PricingCard's acceptance checkbox. The edge function records the
       * acceptance against the tenant, but derives the VERSION server-side — a
       * version named by the client would attest to nothing, since anyone with a
       * session can invoke the function directly. See
       * supabase/functions/_shared/platform-tos.ts.
       */
      termsAccepted?: boolean;
    }) => {
      const { data, error } = await supabase.functions.invoke(
        "create-subscription-checkout",
        {
          body: {
            tenantId: tenant!.id,
            planId,
            successUrl,
            cancelUrl,
            acceptedTos: termsAccepted === true,
          },
        }
      );

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as { sessionId: string; url: string };
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to create checkout session");
    },
  });

  const createPortalSession = useMutation({
    mutationFn: async ({ returnUrl }: { returnUrl: string }) => {
      const { data, error } = await supabase.functions.invoke(
        "create-subscription-portal-session",
        {
          body: {
            tenantId: tenant!.id,
            returnUrl,
          },
        }
      );

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as { url: string };
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to open billing portal");
    },
  });

  // Deliberately invalidated by BARE prefix, with no tenant id.
  //
  // `refetch` is recreated every render and closes over `tenant?.id`. The
  // post-Stripe-checkout poll on /subscription captures it ONCE (its effect deps
  // are [searchParams], which is identity-stable for a fixed URL) and then calls
  // that same closure every 2s for 15s. /subscription is exempt from the layout's
  // gate hold, so the page can mount while `tenant` is still null — in which case
  // the captured closure invalidates ["tenant-subscription", undefined], and
  // TanStack's partialMatchKey fails at index 1, matching NOTHING. The poll then
  // silently refetches nothing and the freshly-paid tenant keeps seeing the
  // paywall until they reload — the same "only a refresh fixes it" complaint.
  // A bare prefix matches regardless of tenant/user suffix, and the portal only
  // ever holds one tenant per session, so there is nothing else to over-match.
  const refetch = () => {
    queryClient.invalidateQueries({ queryKey: ["tenant-subscription"] });
    queryClient.invalidateQueries({ queryKey: ["tenant-subscription-invoices"] });
  };

  // ── Dunning / grace period ────────────────────────────────────────────────
  // A declined card must NOT lock an operator out of their business on day one.
  // Stripe moves the subscription to `past_due` and keeps retrying; we give the
  // tenant a window to fix it and only hard-block once that window closes.
  //
  // HOW LONG IS A SUPER ADMIN SETTING, not a constant. It used to be
  // `const GRACE_DAYS = 7` — a number deciding when a paying business loses
  // access to its own bookings, changeable only by a deploy. It now comes from
  // `admin_settings.subscription_grace_days`; see use-subscription-grace-days.ts
  // for which row wins and what happens when the read fails.
  //
  // ANCHOR: the oldest still-open invoice, NOT current_period_end. When a charge
  // fails Stripe still rolls current_period_end forward to the next cycle, so
  // anchoring on it would put the deadline a month in the future and the block
  // would never fire. The unpaid invoice is the thing that is actually overdue.
  const GRACE_DAYS = useSubscriptionGraceDays();
  const isPastDue = subscriptionQuery.data?.status === "past_due";

  // A TICK, BECAUSE THE DEADLINE PASSES WITH NO DATA CHANGE.
  //
  // Everything below is derived from Date.now() at render time, so it is only
  // correct if something re-renders. Polling cannot supply that: React Query's
  // structural sharing hands back the SAME object when a refetch returns
  // identical rows, so no state changes and no render happens. Nothing in the
  // database changes when a grace window closes either, so Realtime is silent
  // too.
  //
  // Result without this: a tab left open across the boundary kept showing a
  // stale day count AND kept full dashboard access, indefinitely. The hard
  // paywall only ever fired on a manual refresh.
  //
  // Only runs while the tenant is actually in dunning, so a healthy portal
  // re-renders no more than it did before.
  const [, setGraceTick] = useState(0);
  useEffect(() => {
    if (!isPastDue) return;
    const id = setInterval(() => setGraceTick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, [isPastDue]);

  const openInvoice = (() => {
    const rows = invoicesQuery.data || [];
    const unpaid = rows.filter(
      (i) => i.status === "open" || i.status === "uncollectible"
    );
    if (unpaid.length === 0) return null;

    // SCOPE TO THE CURRENT SUBSCRIPTION.
    //
    // Invoices are stored per TENANT, so an unfiltered read picks up debts that
    // belong to a subscription that is dead and gone. Observed in production: a
    // tenant with a healthy trialing subscription was shown "Payment failed —
    // your invoice of $1.00 is unpaid", where the invoice came from a DIFFERENT,
    // abandoned checkout — and in a different Stripe mode. A tenant cannot pay
    // their way out of that: settling the current subscription changes nothing,
    // because the warning is anchored on someone else's invoice.
    //
    // This is not cosmetic. openInvoice also anchors the 7-day grace clock, so a
    // stale invoice can expire the window instantly and hard-block a tenant who
    // owes nothing.
    //
    // An unlinked invoice (subscription_id NULL — an orphan we could not
    // attribute) is admitted ONLY if it is not older than the subscription
    // itself: an invoice raised before this subscription existed cannot be its
    // debt.
    const current = subscriptionQuery.data;
    const mine = current
      ? unpaid.filter((i) =>
          i.subscription_id
            ? i.subscription_id === current.id
            : new Date(invoiceDateOf(i)).getTime() >=
              new Date(current.created_at).getTime(),
        )
      : // No live subscription: keep every unpaid invoice in play, so a tenant
        // whose subscription Stripe already cancelled still gets a pay link
        // rather than silently losing the debt.
        unpaid;

    if (mine.length === 0) return null;
    // Oldest unpaid — that is the one whose clock started first. Compared on
    // Stripe's date, not our insert time, so a reconciler backfill cannot
    // reorder which invoice anchors the grace window.
    return mine.reduce((a, b) =>
      new Date(invoiceDateOf(a)).getTime() <= new Date(invoiceDateOf(b)).getTime() ? a : b
    );
  })();

  const graceStartedAt = (() => {
    if (!isPastDue) return null;
    // NO open invoice means nothing is actually overdue — do NOT fall back to
    // current_period_start.
    //
    // That fallback silently defeated the whole point of closing an invoice out.
    // When support voids a failed invoice as goodwill, the only open invoice
    // disappears; the fallback then anchored the clock on a
    // current_period_start already weeks in the past, so graceEndsAt was
    // instantly expired and the tenant stayed hard-blocked — over an invoice
    // Stripe considers settled, with a "pay your pending invoice" link they
    // could not act on. It also mis-fired for any past_due tenant whose invoice
    // rows had not synced.
    //
    // Returning null here means graceEndsAt is null, which isSubscribed already
    // treats as fail-open ("past_due with no resolvable anchor must not lock
    // anyone out"). Nothing overdue, no block.
    const anchor = openInvoice?.period_end || (openInvoice ? invoiceDateOf(openInvoice) : null);
    if (!anchor) return null;
    const t = new Date(anchor).getTime();
    return Number.isNaN(t) ? null : t;
  })();

  const graceEndsAt =
    graceStartedAt != null ? graceStartedAt + GRACE_DAYS * 86_400_000 : null;

  /** Whole days left in the window; 0 on the final day. Never negative. */
  const graceDaysRemaining =
    graceEndsAt != null
      ? Math.max(0, Math.ceil((graceEndsAt - Date.now()) / 86_400_000))
      : 0;

  /**
   * Ghulam, 3 Dec 2026: once Stripe's LAST retry has failed, the portal locks at
   * once ("subscription payment failed, pay here") until the dues are paid; it
   * does not wait for the grace window. Stripe marks the last try by leaving no
   * next attempt on an invoice it has already tried.
   */
  const retriesExhausted =
    onV2 && // v2 companies only (Ghulam, 4 Dec): v1 keeps the grace window
    isPastDue &&
    !!openInvoice &&
    Number(openInvoice.attempt_count ?? 0) >= 1 &&
    !openInvoice.next_payment_attempt;

  /** Inside the configured window — warn, do not block. */
  const isInGracePeriod =
    isPastDue && !retriesExhausted && graceEndsAt != null && Date.now() < graceEndsAt;

  /**
   * Past the window — hard block. Fails SAFE: if we cannot establish an anchor
   * (graceEndsAt null, e.g. the invoice never synced) we treat the tenant as
   * still in grace rather than locking them out on missing data.
   */
  const isGraceExpired =
    retriesExhausted || (isPastDue && graceEndsAt != null && Date.now() >= graceEndsAt);

  /** Escalate the warning's urgency over the window. */
  const graceSeverity: "none" | "warning" | "critical" = !isInGracePeriod
    ? "none"
    : graceDaysRemaining <= 3
      ? "critical"
      : "warning";

  /** Where to actually pay the outstanding invoice (not a new checkout). */
  const outstandingInvoiceUrl =
    openInvoice?.stripe_hosted_invoice_url || openInvoice?.stripe_invoice_pdf || null;

  // A tenant inside the grace window keeps full access — they are still a
  // customer with a payment problem, not a stranger who must "finish setup".
  const isSubscribed =
    subscriptionQuery.data?.status === "active" ||
    subscriptionQuery.data?.status === "trialing" ||
    isInGracePeriod ||
    // Fail-open: past_due with no resolvable anchor must not lock anyone out.
    (isPastDue && graceEndsAt == null);

  // Tenant had a subscription that's no longer active (expired trial or canceled),
  // or blew through the grace window on an unpaid invoice.
  const hasExpiredSubscription =
    (!isSubscribed && !!pastSubscriptionQuery.data) || isGraceExpired;

  /**
   * Blocked AND still owing money — show the pay-the-invoice gate, not the
   * "pick a plan" one.
   *
   * Stripe's default at the end of dunning is to CANCEL the subscription. That
   * moves the row off past_due, so isGraceExpired goes false and the tenant fell
   * through to the "expired" gate: a grid of pricing cards inviting them to
   * subscribe afresh, with no mention of the invoice they still owe and no link
   * to pay it. The debt is still outstanding and Stripe will not let a new
   * subscription settle it, so the only recoverable path — the hosted invoice —
   * was the one thing not on screen.
   */
  const owesOutstandingInvoice = !!outstandingInvoiceUrl;

  // A trial whose end date has already passed is NOT actively trialing — the
  // subscription has (or should have) converted to active. Guard against a
  // stale `status = 'trialing'` row left behind by a missed Stripe webhook so
  // we never render a nonsensical "Trial · 0 days left". isSubscribed already
  // covers the "trialing" status, so portal access is preserved regardless.
  const trialEndMs = subscriptionQuery.data?.trial_end
    ? new Date(subscriptionQuery.data.trial_end).getTime()
    : null;
  const trialExpired =
    subscriptionQuery.data?.status === "trialing" &&
    trialEndMs != null &&
    trialEndMs <= Date.now();

  // A tenant that already completed setup / went live is NOT a "new signup in
  // trial". During the UK→UAE migration the new UAE subscription is created with
  // a future trial_end (to defer the first charge to the UK period end), so it
  // sits at status='trialing' for weeks even though the operator has been live
  // for a long time. Treating that as an active trial wrongly re-triggers the
  // Setup Mode UI. setup_completed_at is only ever set once a tenant goes live,
  // so it reliably distinguishes a migrated live operator from a genuine trial.
  const tenantAlreadyLive = !!tenant?.setup_completed_at;

  const isTrialing =
    subscriptionQuery.data?.status === "trialing" && !trialExpired && !tenantAlreadyLive;

  const trialDaysRemaining = (() => {
    if (!isTrialing || !subscriptionQuery.data?.trial_end) return 0;
    const now = new Date();
    const trialEnd = new Date(subscriptionQuery.data.trial_end);
    const diff = Math.ceil((trialEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, diff);
  })();

  // Only consider "loading" when actually fetching, not when errored
  const isLoading = subscriptionQuery.isLoading && !subscriptionQuery.isError;

  // True once the subscription query has actually resolved at least once
  // (even with null data). Use this for gate decisions instead of !isLoading,
  // because isLoading is also false while the query is disabled (no tenant yet).
  //
  // The past-subscription query only runs when there is no active subscription
  // (see `enabled` above), so it only has to be waited on in that case — a
  // tenant WITH an active subscription is resolved the moment the main query
  // settles, even though the past query sits at `pending` (disabled) forever.
  // `pastSubscriptionNeeded` is therefore gated on the main query having
  // settled: while it is still in flight `data` is `undefined`, which must not
  // be read as "no subscription, go wait on the past query".
  const subscriptionSettled =
    subscriptionQuery.isSuccess || subscriptionQuery.isError;
  const pastSubscriptionNeeded = subscriptionSettled && !subscriptionQuery.data;
  const pastSubscriptionSettled =
    pastSubscriptionQuery.isSuccess || pastSubscriptionQuery.isError;
  // The grace decision is driven by the OPEN INVOICE, which lives in the
  // invoices query. Resolving before it lands makes the blocker render its
  // "contact support" fallback instead of the working Pay button, purely
  // because the URL had not arrived yet. So when the tenant is past_due, wait
  // for invoices too.
  const invoicesSettled = invoicesQuery.isSuccess || invoicesQuery.isError;

  const isResolved =
    authed &&
    subscriptionSettled &&
    (!pastSubscriptionNeeded || pastSubscriptionSettled) &&
    (!isPastDue || invoicesSettled);

  /* ── developer state override, LAST ────────────────────────────────────────
     Deliberately the final step, applied to the finished object rather than
     woven through the derivations above: everything before this line is the
     real thing, unchanged and still running, and one place decides what a
     scenario replaces. `off`, a production bundle, or any tenant but the
     canary returns the real values untouched — see use-billing-scenario.ts. */
  const real = {
    subscription: subscriptionQuery.data,
    isSubscribed,
    hasExpiredSubscription,
    isTrialing,
    trialDaysRemaining,
    // Dunning / grace
    isPastDue,
    isInGracePeriod,
    isGraceExpired,
    graceDaysRemaining,
    graceSeverity,
    graceEndsAt,
    openInvoice,
    outstandingInvoiceUrl,
    owesOutstandingInvoice,
    isLoading,
    isResolved,
    invoices: invoicesQuery.data || [],
    invoicesLoading: invoicesQuery.isLoading,
    // Additive, read only by v2 screens: a failed read is not "no subscription"
    // or "no invoices", and the v2 billing page says so instead of guessing.
    subscriptionError: subscriptionQuery.error,
    invoicesError: invoicesQuery.error,
    createCheckoutSession,
    createPortalSession,
    refetch,
  };

  return useBillingScenarioOverride(real);
}
