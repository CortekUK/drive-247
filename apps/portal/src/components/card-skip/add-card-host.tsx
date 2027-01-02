"use client";

/**
 * feat-021 · "Add card": the card form for someone who skipped it at signup.
 *
 * Mounted once in the dashboard layout. It opens when:
 *   - the no-card banner's "Add card" is pressed,
 *   - "Publish" is pressed on a booking site that is on hold (useCardForPublish),
 *   - the address carries `?addCard=1&src=…` (the reminder emails' button).
 *
 * Two screens (Ghulam, 24 Dec 2026). The first gives the choice: Google Pay,
 * Apple Pay or a card. A wallet runs its own flow from its button; "Pay with
 * card" opens the card fields. A wallet the device can't run is left out, and
 * with none at all the card fields open at once.
 * `platform-card` makes or reuses the setup intent and, once Stripe says the
 * card is saved, sets it as the default on the customer and the subscription
 * without touching the trial end date. A declined card or a failed 3-D Secure
 * shows Stripe's message on the form; the trial carries on.
 *
 * Ghulam, 22 Dec 2026: wider, with the Drive247 panel beside the form (above it
 * on a phone). The whole window scrolls when the screen is short.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
// `/pure`: Stripe's script loads when a card form asks for it, not on every page.
// An early load that failed left every later card form waiting for it.
import { loadStripe } from "@stripe/stripe-js/pure";
import type { Stripe as StripeJs } from "@stripe/stripe-js";
import { Elements, ExpressCheckoutElement, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { ArrowLeft, CreditCard, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Drive247Panel } from "@/components/shared/drive247-panel";
import { markSubscriptionGreeted } from "@/components/subscription/subscription-activated-dialog";
import { supabase } from "@/integrations/supabase/client";
import { setAddCardOpen } from "@/lib/add-card-open";
import { useTenant } from "@/contexts/TenantContext";
import { useSignupDiscount } from "@/hooks/use-signup-discount";
import { useTenantSubscription } from "@/hooks/use-tenant-subscription";
import {
  addCardOfferLine,
  addCardWords,
  cardSourceFromQuery,
  choosePayWords,
  hasWallet,
  needsCard,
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

// Run beside the database, not beside the person: this function asks it several
// questions, and each one crossed the world (the signup does the same).
const PLATFORM_CARD = "platform-card?forceFunctionRegion=eu-west-2";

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
  /** "choose": Google Pay, Apple Pay or a card. "card": the card fields. */
  const [view, setView] = useState<"choose" | "card">("choose");
  /** No wallet runs on this device: there is no choice to go back to. */
  const [cardOnly, setCardOnly] = useState(false);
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
      setView("choose");
      setCardOnly(false);
      addedRef.current = false;
      setOpen(true);
      const { data, error } = await supabase.functions.invoke(PLATFORM_CARD, {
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
  const endsMs = Number.isFinite(trialEndMs as number) ? (trialEndMs as number) : null;
  const words = view === "choose" && !start?.hasCard ? choosePayWords(source, endsMs) : addCardWords(source, endsMs);
  // feat-048: this window is the card step, and the offer saved at signup is
  // earned by adding the card in the trial, so both screens say so.
  const savedDiscount = useSignupDiscount();
  const offerLine = !start?.hasCard && needsCard(subscription, Date.now()) ? addCardOfferLine(savedDiscount) : null;

  const stripePromise = useMemo(
    () => (start?.publishableKey ? stripeFor(start.publishableKey) : null),
    [start?.publishableKey],
  );

  const saveProps = {
    source,
    tenantId: tenant?.id ?? null,
    subscriptionId: subscription?.stripe_subscription_id ?? null,
    clientSecret: start?.clientSecret ?? null,
    onSaved: () => {
      addedRef.current = true;
      refetch();
      // The trial countdown's next-bill figure was read with no card
      // (Stripe answers then without the discount): read it again.
      void queryClient.invalidateQueries({ queryKey: ["trial-next-invoice"] });
      void queryClient.invalidateQueries({ queryKey: ["booking-site-held"] });
      toast.success(source === "publish" ? "Card added. Your booking site is going live." : "Card added. You're all set.");
      close(true);
    },
  };
  const dark = resolvedTheme === "dark";

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close(addedRef.current)}>
      <DialogContent
        // The soft blur the other v2 windows have, not the dark cover.
        overlayClassName="bg-black/30 supports-[backdrop-filter]:backdrop-blur-md"
        className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden rounded-3xl border-0 p-0 sm:max-w-md sm:rounded-3xl md:max-w-[840px]"
        data-testid="add-card-dialog"
      >
        {/* auto-rows-max: on a short phone the panel keeps its height and the window scrolls; without it the panel is squeezed. */}
        <div className="grid min-h-0 auto-rows-max grid-cols-[minmax(0,1fr)] overflow-y-auto overscroll-contain md:auto-rows-auto md:grid-cols-[320px_minmax(0,1fr)]">
          <Drive247Panel className="gap-5 p-6 md:justify-between md:p-9">
            <div className="space-y-2">
              <DialogTitle className="text-[22px] font-semibold leading-tight tracking-tight md:text-[26px]">{words.title}</DialogTitle>
              <DialogDescription className="text-[14px] leading-relaxed text-[#1e1b4b]/70 dark:text-white/70">{words.line}</DialogDescription>
              {offerLine && (
                <p className="text-[14px] font-semibold leading-relaxed text-[#4338ca] dark:text-indigo-300" data-testid="add-card-offer">
                  {offerLine}
                </p>
              )}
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
            ) : (
              <>
                {/* Kept while the card fields show, so going back is instant. */}
                {!cardOnly && (
                  <div hidden={view !== "choose"}>
                    {!start?.clientSecret || !stripePromise ? (
                      <Choices wallets={<WalletPlaceholders />} onCard={() => setView("card")} />
                    ) : (
                      // Its own Stripe form, with the currency stated: a setup intent
                      // carries none, and the wallet's sheet would then show the UAE
                      // account's dirhams (the signup's card step does the same).
                      <Elements
                        key={`choose-${start.clientSecret}`}
                        stripe={stripePromise}
                        options={{
                          mode: "setup",
                          currency: "usd",
                          paymentMethodTypes: ["card"],
                          appearance: { theme: dark ? "night" : "stripe", variables: { borderRadius: "12px" } },
                        }}
                      >
                        <ChooseHowToPay
                          {...saveProps}
                          dark={dark}
                          onCard={() => setView("card")}
                          onNoWallet={() => {
                            setCardOnly(true);
                            setView("card");
                          }}
                        />
                      </Elements>
                    )}
                  </div>
                )}
                {view === "card" &&
                  (!start?.clientSecret || !stripePromise ? (
                    <Opening />
                  ) : (
                    <Elements
                      key={start.clientSecret}
                      stripe={stripePromise}
                      options={{ clientSecret: start.clientSecret, appearance: { theme: dark ? "night" : "stripe" } }}
                    >
                      <CardForm {...saveProps} onBack={cardOnly ? undefined : () => setView("choose")} />
                    </Elements>
                  ))}
              </>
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

interface SaveProps {
  source: CardSource;
  tenantId: string | null;
  subscriptionId: string | null;
  clientSecret: string | null;
  onSaved: () => void;
}

/** Saves the card with Stripe, then with us. The same for a wallet and for typed card details. */
function useSaveCard({ source, tenantId, subscriptionId, clientSecret, onSaved }: SaveProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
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
        ...(clientSecret ? { clientSecret } : {}),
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
      const { error: finishError } = await supabase.functions.invoke(PLATFORM_CARD, {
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

  return { ready: !!stripe, busy, error, setError, save };
}

/** Where the wallet buttons will be, until Stripe has drawn them. Android has no Apple Pay. */
const WalletPlaceholders = () => (
  <div className="space-y-2" aria-hidden="true">
    <div className="h-12 animate-pulse rounded-xl bg-muted" />
    {!/Android/i.test(navigator.userAgent) && <div className="h-12 animate-pulse rounded-xl bg-muted" />}
  </div>
);

/** The wallets, then "Pay with card", which works before the wallets are there. */
const Choices = ({ wallets, onCard, busy = false, error = null }: { wallets: ReactNode; onCard: () => void; busy?: boolean; error?: string | null }) => (
  <div className="space-y-2" data-testid="choose-how-to-pay">
    {wallets}
    <Button type="button" variant="outline" className="h-12 w-full gap-2 rounded-xl text-[15px]" disabled={busy} onClick={onCard}>
      {busy ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
      {busy ? "Saving your card…" : "Pay with card"}
    </Button>
    {error && (
      <p className="text-sm text-destructive" role="alert" data-testid="add-card-error">
        {error}
      </p>
    )}
  </div>
);

/** The first screen: a button each for Google Pay, Apple Pay and a card. */
function ChooseHowToPay({
  dark,
  onCard,
  onNoWallet,
  ...saveProps
}: SaveProps & { dark: boolean; onCard: () => void; onNoWallet: () => void }) {
  const { busy, error, save } = useSaveCard(saveProps);
  const [ready, setReady] = useState(false);
  /** Stripe has not answered for a long while: stop promising wallets. A late answer still shows them. */
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setGaveUp(true), 15000);
    return () => clearTimeout(timer);
  }, []);

  // One options object for the life of the screen: Stripe's buttons are not rebuilt.
  const options = useMemo(
    () => ({
      buttonHeight: 48,
      buttonType: { applePay: "plain" as const, googlePay: "plain" as const },
      buttonTheme: { applePay: dark ? ("white" as const) : ("black" as const), googlePay: dark ? ("white" as const) : ("black" as const) },
      // "always": also for someone who has no card in the wallet yet, and Apple
      // Pay outside Safari. Stripe still leaves out a wallet the device can't run.
      paymentMethods: { googlePay: "always" as const, applePay: "always" as const, link: "never" as const, paypal: "never" as const, amazonPay: "never" as const, klarna: "never" as const },
      paymentMethodOrder: ["google_pay", "apple_pay"],
      // Under each other, with no "show more". Never maxRows beside "never": Stripe refuses it.
      layout: { maxColumns: 1, overflow: "never" as const },
    }),
    [dark],
  );

  return (
    <Choices
      busy={busy}
      error={error}
      onCard={onCard}
      wallets={
        <div className="relative">
          {!ready && !gaveUp && <WalletPlaceholders />}
          {/* Out of sight until drawn: Stripe's empty frame shows as a grey line. */}
          <div className={ready ? (busy ? "pointer-events-none opacity-50" : undefined) : "pointer-events-none absolute inset-x-0 top-0 opacity-0"}>
            <ExpressCheckoutElement
              options={options}
              onReady={({ availablePaymentMethods }) => {
                if (hasWallet(availablePaymentMethods)) setReady(true);
                else onNoWallet();
              }}
              onLoadError={onNoWallet}
              onClick={(event) => event.resolve()}
              onConfirm={() => void save()}
            />
          </div>
        </div>
      }
    />
  );
}

/** The second screen: the card fields. */
function CardForm({ onBack, ...saveProps }: SaveProps & { onBack?: () => void }) {
  const { ready, busy, error, setError, save } = useSaveCard(saveProps);
  /** Stripe has drawn its fields, or its own loading boxes for them; until then
   *  the button would stand alone. */
  const [drawn, setDrawn] = useState(false);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="space-y-4"
    >
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          disabled={busy}
          className="-ml-1 inline-flex min-h-9 items-center gap-1.5 rounded-md px-1 text-sm text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          <ArrowLeft className="size-4" /> Other ways to pay
        </button>
      )}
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
          // The wallets are on the first screen; these are the card fields alone.
          wallets: { link: "never", applePay: "never", googlePay: "never" },
          paymentMethodOrder: ["card"],
        }}
      />
      {error && (
        <p className="text-sm text-destructive" role="alert" data-testid="add-card-error">
          {error}
        </p>
      )}
      <Button type="submit" className={drawn ? "min-h-11 w-full" : "hidden"} disabled={!ready || busy}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : null}
        {busy ? "Saving your card…" : saveProps.source === "publish" ? "Add card and go live" : "Add card"}
      </Button>
    </form>
  );
}
