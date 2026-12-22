"use client";

/**
 * feat-021 · "Add card": the card form for someone who skipped it at signup.
 *
 * Mounted once in the dashboard layout. It opens when:
 *   - the no-card banner's "Add card" is pressed,
 *   - "Publish" is pressed on a booking site that is on hold (useCardForPublish),
 *   - the address carries `?addCard=1&src=…` (the reminder emails' button).
 *
 * The same form as the signup's card step: Stripe's Payment Element with
 * card, Apple Pay and Google Pay (shown only where the device supports them).
 * `platform-card` makes or reuses the setup intent and, once Stripe says the
 * card is saved, sets it as the default on the customer and the subscription
 * without touching the trial end date. A declined card or a failed 3-D Secure
 * shows Stripe's message on the form; the trial carries on.
 *
 * Ghulam, 22 Dec 2026: wider, with the Drive247 panel beside the form (above it
 * on a phone). The whole window scrolls when the screen is short.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
// `/pure`: Stripe's script loads when a card form asks for it, not on every page.
// An early load that failed left every later card form waiting for it.
import { loadStripe } from "@stripe/stripe-js/pure";
import type { Stripe as StripeJs } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Drive247Panel } from "@/components/shared/drive247-panel";
import { markSubscriptionGreeted } from "@/components/subscription/subscription-activated-dialog";
import { supabase } from "@/integrations/supabase/client";
import { setAddCardOpen } from "@/lib/add-card-open";
import { useTenant } from "@/contexts/TenantContext";
import { useTenantSubscription } from "@/hooks/use-tenant-subscription";
import {
  addCardWords,
  cardSourceFromQuery,
  OPEN_ADD_CARD_EVENT,
  type CardSource,
  type OpenAddCardDetail,
} from "@/lib/card-skip";

interface StartAnswer {
  hasCard: boolean;
  clientSecret?: string;
  setupIntentId?: string;
  publishableKey?: string;
  trialEnd?: string | null;
}

const stripeByKey = new Map<string, Promise<StripeJs | null>>();
function stripeFor(key: string): Promise<StripeJs | null> {
  let p = stripeByKey.get(key);
  if (!p) {
    p = loadStripe(key);
    stripeByKey.set(key, p);
  }
  return p;
}

async function functionError(error: unknown): Promise<string> {
  try {
    const ctx = (error as { context?: Response })?.context;
    if (ctx && typeof ctx.json === "function") {
      const body = await ctx.json();
      if (typeof body?.error === "string") return body.error;
    }
  } catch {
    /* fall through */
  }
  return "We couldn't open the card form. Please try again.";
}

export function AddCardHost() {
  const { tenant } = useTenant();
  const { subscription, refetch } = useTenantSubscription();
  const queryClient = useQueryClient();
  const { resolvedTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<CardSource>("banner");
  const [start, setStart] = useState<StartAnswer | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const resolverRef = useRef<((added: boolean) => void) | null>(null);
  const addedRef = useRef(false);

  // The email code window waits while this one is open (lib/add-card-open).
  useEffect(() => {
    setAddCardOpen(open);
    return () => setAddCardOpen(false);
  }, [open]);

  const begin = useCallback(
    async (from: CardSource) => {
      setSource(from);
      setStart(null);
      setLoadError(null);
      addedRef.current = false;
      setOpen(true);
      const { data, error } = await supabase.functions.invoke("platform-card", {
        body: { action: "start", tenantId: tenant?.id, origin: window.location.origin },
      });
      if (error) {
        setLoadError(await functionError(error));
        return;
      }
      setStart(data as StartAnswer);
    },
    [tenant?.id],
  );

  // From the banner and Publish.
  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<OpenAddCardDetail>).detail;
      resolverRef.current?.(false);
      resolverRef.current = detail?.resolve ?? null;
      void begin(detail?.source ?? "banner");
    };
    window.addEventListener(OPEN_ADD_CARD_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_ADD_CARD_EVENT, onOpen);
  }, [begin]);

  // From the reminder emails: ?addCard=1&src=email_day7. Taken off the address
  // first, so a reload does not open it again.
  useEffect(() => {
    if (!tenant?.id) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("addCard") !== "1") return;
    const from = cardSourceFromQuery(params.get("src"));
    params.delete("addCard");
    params.delete("src");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
    void begin(from);
  }, [tenant?.id, begin]);

  const close = useCallback((added: boolean) => {
    setOpen(false);
    resolverRef.current?.(added);
    resolverRef.current = null;
  }, []);

  const trialEndMs = start?.trialEnd ? Date.parse(start.trialEnd) : null;
  const words = addCardWords(source, Number.isFinite(trialEndMs as number) ? (trialEndMs as number) : null);

  const stripePromise = useMemo(
    () => (start?.publishableKey ? stripeFor(start.publishableKey) : null),
    [start?.publishableKey],
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close(addedRef.current)}>
      <DialogContent
        // The soft blur the other v2 windows have, not the dark cover.
        overlayClassName="bg-black/30 supports-[backdrop-filter]:backdrop-blur-md"
        className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden rounded-3xl border-0 p-0 sm:max-w-md sm:rounded-3xl md:max-w-[840px]"
        data-testid="add-card-dialog"
      >
        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] overflow-y-auto overscroll-contain md:grid-cols-[320px_minmax(0,1fr)]">
          <Drive247Panel className="gap-5 p-6 md:justify-between md:p-9">
            <div className="space-y-2">
              <DialogTitle className="text-[22px] font-semibold leading-tight tracking-tight md:text-[26px]">{words.title}</DialogTitle>
              <DialogDescription className="text-[14px] leading-relaxed text-[#1e1b4b]/70 dark:text-white/70">{words.line}</DialogDescription>
            </div>
          </Drive247Panel>

          <div className="flex flex-col justify-center p-6 md:min-h-[460px] md:p-9 md:pt-14">
            {loadError ? (
              <p className="text-sm text-destructive" role="alert">{loadError}</p>
            ) : start?.hasCard ? (
              <div className="space-y-3">
                <p className="text-sm">A card is already on file. You're all set.</p>
                <Button onClick={() => close(true)}>Done</Button>
              </div>
            ) : !start || !stripePromise || !start.clientSecret ? (
              <Opening />
            ) : (
              <Elements
                key={start.clientSecret}
                stripe={stripePromise}
                options={{ clientSecret: start.clientSecret, appearance: { theme: resolvedTheme === "dark" ? "night" : "stripe" } }}
              >
                <CardForm
                  source={source}
                  tenantId={tenant?.id ?? null}
                  subscriptionId={subscription?.stripe_subscription_id ?? null}
                  onSaved={() => {
                    addedRef.current = true;
                    refetch();
                    // The trial countdown's next-bill figure was read with no card
                    // (Stripe answers then without the discount): read it again.
                    void queryClient.invalidateQueries({ queryKey: ["trial-next-invoice"] });
                    void queryClient.invalidateQueries({ queryKey: ["booking-site-held"] });
                    toast.success(source === "publish" ? "Card added. Your booking site is going live." : "Card added. You're all set.");
                    close(true);
                  }}
                />
              </Elements>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const Opening = () => (
  <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
    <Loader2 className="size-4 animate-spin" /> Opening the card form…
  </div>
);

function CardForm({
  source,
  tenantId,
  subscriptionId,
  onSaved,
}: {
  source: CardSource;
  tenantId: string | null;
  subscriptionId: string | null;
  onSaved: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  /** Stripe has drawn its fields, or its own loading boxes for them; until then
   *  the button would stand alone. */
  const [drawn, setDrawn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error: submitError } = await elements.submit();
      if (submitError) {
        setError(submitError.message ?? "Check the card details and try again.");
        return;
      }
      const { error: confirmError, setupIntent } = await stripe.confirmSetup({
        elements,
        redirect: "if_required",
        confirmParams: { return_url: window.location.href },
      });
      if (confirmError) {
        // Declined, or 3-D Secure failed: say so here. Nothing is cancelled;
        // the trial carries on with no card.
        setError(confirmError.message ?? "That card didn't go through. Try another card.");
        return;
      }
      if (!setupIntent || (setupIntent.status !== "succeeded" && setupIntent.status !== "processing")) {
        setError("That card didn't go through. Try another card.");
        return;
      }
      // "Card added" is the message for this. `finish` writes the card, and the
      // page hears of it before the answer is back, so "Your free trial is on"
      // would open on top of this window (Hamza, 22 Dec 2026).
      markSubscriptionGreeted(subscriptionId);
      const { error: finishError } = await supabase.functions.invoke("platform-card", {
        body: { action: "finish", tenantId, setupIntentId: setupIntent.id, source },
      });
      if (finishError) {
        setError(await functionError(finishError));
        return;
      }
      onSaved();
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {!drawn && <Opening />}
      <PaymentElement
        onLoaderStart={() => setDrawn(true)}
        onReady={() => setDrawn(true)}
        onLoadError={() => {
          setDrawn(true);
          setError("We couldn't open the card form. Please close this and try again.");
        }}
        options={{
          layout: "tabs",
          wallets: { link: "never", applePay: "auto", googlePay: "auto" },
          paymentMethodOrder: ["card", "apple_pay", "google_pay"],
        }}
      />
      {error && (
        <p className="text-sm text-destructive" role="alert" data-testid="add-card-error">
          {error}
        </p>
      )}
      <Button type="submit" className={drawn ? "min-h-11 w-full" : "hidden"} disabled={!stripe || busy}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : null}
        {busy ? "Saving your card…" : source === "publish" ? "Add card and go live" : "Add card"}
      </Button>
    </form>
  );
}
