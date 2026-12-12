"use client";

import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { StripeElementsOptions } from "@stripe/stripe-js";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Loader2, Lock } from "lucide-react-nw";

import { describePromoDiscount } from "@nw/components/booking/booking-form-logic";
import { KLARNA_NOT_PAID, KLARNA_TERMS, clearReturnStash, readPaymentReturn, stashForReturn } from "@nw/components/booking/payment-panel-logic";
import { useStaffBooking } from "@nw/components/booking/staff-booking";
import { formatClockLabel } from "@nw/components/booking/time-utils";
import { useVehicleBooking, type VehicleBooking } from "@nw/components/booking/use-vehicle-booking";
import { Input } from "@nw/components/ui/input";
import { Skeleton } from "@nw/components/ui/skeleton";
import { settleBookingPayment } from "@nw/hooks/use-payment-intent";
import { useCustomerAuthStore } from "@nw/lib/stores/customer-auth-store";
import { getStripeForAccount } from "@nw/lib/stripe/load-stripe";
import { cn } from "@nw/lib/utils";
import { PriceBlock } from "@nw/site-v2/booking/booking-checkout";
import { V2_ELEMENTS_FONTS, buildFlowAppearance } from "@nw/site-v2/booking/payment-panel";

import { CheckboxRow, FLOW_INPUT, PhoneField, TextField } from "../book/steps/flow-fields";
import { PRIMARY_BUTTON, QUIET_LINK, StepNotice } from "../book/steps/step-shell";
import { prettyDate } from "../book/trip-calendar";
import { createPayment, fetchCardSetup, type CardSetup } from "./api";
import { emailProved } from "./email-proof";
import { suggestEmail } from "./email-typo";
import { KlarnaLine } from "./klarna";
import { readBooking, readDraft, writeBooking, writeDraft, type PaidBooking } from "./paid-stash";

const DECLINED = "Your card was declined. Nothing has been charged. Try another card.";

/**
 * Screen 2: who they are and the card, on one screen.
 *
 * The card form is on screen before any booking exists (Stripe's deferred
 * setup): Pay checks the card, writes the booking, asks the server for the
 * payment, then confirms it. The server works the amount out from the booking's
 * own charges and refuses if it differs from the one on the button.
 */
export function PayScreen({ vehicleId, placeLabel, onBack, onPaid, onBusyChange }: {
  vehicleId: string;
  placeLabel: string;
  onBack: () => void;
  onPaid: (paid: PaidBooking) => void;
  /** True while a charge may be under way: the page must not leave this screen. */
  onBusyChange: (busy: boolean) => void;
}) {
  const [draft] = useState(readDraft);
  const booking = useVehicleBooking(vehicleId, { simple: true, hasOwnDraft: draft?.vehicleId === vehicleId });
  const { tenant, vehicle, quote } = booking;

  const setup = useQuery({
    queryKey: ["simple-booking-card-setup", tenant?.slug],
    queryFn: async (): Promise<CardSetup> => {
      const result = await fetchCardSetup(tenant!.slug!);
      if (!result.ok) throw new Error(result.message);
      return result;
    },
    enabled: !!tenant?.slug,
    staleTime: Infinity,
    retry: 1,
  });

  // Back from the bank's own page: find out what happened before showing a form.
  const [returned] = useState(readPaymentReturn);
  const [checkingReturn, setCheckingReturn] = useState(returned !== null);
  const [returnError, setReturnError] = useState<string | null>(null);
  const onPaidRef = useRef(onPaid);
  onPaidRef.current = onPaid;
  useEffect(() => {
    if (!returned) return;
    let gone = false;
    const unsure = "We could not check that payment. Please contact the rental company before you try again.";
    const finish = (message: string) => {
      setReturnError(message);
      setCheckingReturn(false);
    };
    void getStripeForAccount(returned.publishableKey, returned.connectAccountId)
      .then((stripe) => stripe?.retrievePaymentIntent(returned.clientSecret))
      .then((result) => {
        if (gone) return;
        const intent = result?.paymentIntent;
        if (!intent) return finish(unsure);
        if (intent.status === "succeeded" || intent.status === "processing") {
          const pending = readBooking("pending");
          if (!pending) return finish("Your payment went through. Use the link in your booking email to finish.");
          clearReturnStash();
          void settleBookingPayment(returned.rentalId, intent.id);
          return onPaidRef.current({ ...pending, settling: intent.status === "processing" });
        }
        window.history.replaceState(null, "", `${window.location.pathname}?step=pay`);
        return finish(intent.last_payment_error?.payment_method?.type === "klarna" ? KLARNA_NOT_PAID : DECLINED);
      })
      .catch(() => {
        if (!gone) finish(unsure);
      });
    return () => {
      gone = true;
    };
  }, [returned]);

  // Painted from the page's own colours, so it is built in the browser only.
  const appearance = useMemo(() => (setup.data ? buildFlowAppearance() : undefined), [setup.data]);
  const stripe = useMemo(
    () => (setup.data ? getStripeForAccount(setup.data.publishableKey, setup.data.connectAccountId) : null),
    [setup.data],
  );
  // Stripe's own script can fail to arrive (a dropped connection, a blocker).
  const [stripeFailed, setStripeFailed] = useState(false);
  useEffect(() => {
    if (!stripe) return;
    let gone = false;
    stripe.then(
      (loaded) => !gone && setStripeFailed(loaded === null),
      () => !gone && setStripeFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [stripe]);
  const amount = quote.ready ? quote.grandTotalCents : 0;
  const options = useMemo<StripeElementsOptions | null>(
    () =>
      setup.data && amount > 0
        ? {
            mode: "payment",
            amount,
            currency: setup.data.currency,
            // The card is kept for charges after the rental. Sent by the server,
            // because the payment it makes must be set up the same way.
            ...(setup.data.elements ?? { setupFutureUsage: "off_session" }),
            appearance,
            fonts: [...V2_ELEMENTS_FONTS],
          }
        : null,
    [setup.data, amount, appearance],
  );

  if (checkingReturn) {
    return (
      <div className="flex flex-col items-center gap-4 pt-24 text-center" role="status">
        <Loader2 aria-hidden className="size-6 animate-spin text-pv-primary motion-reduce:animate-none" />
        <p className="text-[16px] font-medium text-pv-fg">Checking your payment…</p>
      </div>
    );
  }
  if (booking.notFound || vehicle?.isPaused) {
    return <StepNotice title="That car isn't available any more" body="Choose another one for your dates." action={{ label: "Choose another car", onClick: onBack }} />;
  }
  if (setup.isError || stripeFailed) {
    return (
      <StepNotice
        title="We couldn't open the card form"
        body="Nothing has been charged. Check your connection and try again."
        action={{ label: "Try again", onClick: () => window.location.reload() }}
      />
    );
  }
  if (!booking.hydrated || !vehicle || !setup.data || !options || !stripe) return <PaySkeleton />;

  return (
    <Elements stripe={stripe} options={options}>
      <PayForm
        booking={booking}
        setup={setup.data}
        placeLabel={placeLabel}
        startError={returnError}
        onBack={onBack}
        onPaid={onPaid}
        onBusyChange={onBusyChange}
      />
    </Elements>
  );
}

function PayForm({ booking, setup, placeLabel, startError, onBack, onPaid, onBusyChange }: {
  booking: VehicleBooking;
  setup: CardSetup;
  placeLabel: string;
  startError: string | null;
  onBack: () => void;
  onPaid: (paid: PaidBooking) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const { form, rules, quote, formProps, vehicle, formatCurrency, tenant } = booking;
  const staff = useStaffBooking();
  const signedIn = useCustomerAuthStore((s) => s.membership?.customer.email ?? null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const [error, setError] = useState<string | null>(startError);
  const [carGone, setCarGone] = useState(false);
  const [cardReady, setCardReady] = useState(false);
  const [tried, setTried] = useState(false);
  const [method, setMethod] = useState("card");
  const withKlarna = method === "klarna";
  const total = formatCurrency(quote.grandTotal);
  const typo = signedIn || staff ? null : suggestEmail(form.customerEmail);
  const agreed = form.agreeTerms && form.agreeCharges;

  const setRunning = (next: boolean) => {
    running.current = next;
    setBusy(next);
    onBusyChange(next);
  };

  // Back from Klarna's page with the browser's own Back: the page wakes up as it
  // was left, still "Paying…".
  useEffect(() => {
    const woken = (event: PageTransitionEvent) => {
      if (event.persisted) setRunning(false);
    };
    window.addEventListener("pageshow", woken);
    return () => window.removeEventListener("pageshow", woken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Resolves to the paid booking, or to the words that say why not. */
  const charge = async (): Promise<{ paid: PaidBooking } | { message: string; carGone?: boolean }> => {
    if (!stripe || !elements || !vehicle) return { message: "The card form is still loading. Try again." };

    // First, and straight from the press: the card's own checks, and the wallets.
    const card = elements.submit();
    if (!booking.validation.isComplete) {
      // Writes nothing; it only turns the messages under the fields on.
      void booking.prepareCheckout();
      return { message: "Please fill in what's marked above." };
    }
    const checked = await card;
    if (checked.error) return { message: checked.error.message ?? "Please check your card details." };
    const prepared = await booking.prepareCheckout();
    if (!prepared.ok) {
      return prepared.kind === "vehicle-taken"
        ? { message: "That car was just booked. Nothing has been charged.", carGone: true }
        : { message: prepared.message ?? "We could not start the payment. Nothing has been charged. Please try again." };
    }
    const { request } = prepared;
    writeDraft({ rentalId: request.rentalId, vehicleId: vehicle.id });

    const payment = await createPayment(request);
    if (!payment.ok) {
      return {
        message:
          payment.code === "amount_mismatch"
            ? "The price has changed. Nothing has been charged. Go back and choose the car again to see the new price."
            : `${payment.message} Nothing has been charged.`,
      };
    }
    if (payment.publishableKey !== setup.publishableKey || (payment.connectAccountId ?? null) !== (setup.connectAccountId ?? null) || payment.methodRules !== setup.methodRules) {
      return { message: "The card form is out of date. Nothing has been charged. Reload the page and try again." };
    }

    const paid: PaidBooking = {
      rentalId: request.rentalId,
      rentalNumber: payment.rentalNumber ?? prepared.rentalNumber,
      token: payment.documentsToken ?? null,
      email: request.customerEmail.trim().toLowerCase(),
      vehicleName: vehicle.displayName,
      amountLabel: total,
      settling: false,
      confirmed: false,
    };
    // Written before confirming: the bank may take over the whole page.
    stashForReturn(payment, request.rentalId);
    writeBooking("pending", paid);

    const result = await stripe.confirmPayment({
      elements,
      clientSecret: payment.clientSecret,
      confirmParams: { return_url: `${window.location.origin}${window.location.pathname}?step=pay` },
      redirect: "if_required",
    });
    if (result.error) {
      if (withKlarna) return { message: KLARNA_NOT_PAID };
      const said = result.error.message ?? "The payment did not go through.";
      return { message: result.error.code === "card_declined" ? DECLINED : `${said} Nothing has been charged.` };
    }
    const { status, id } = result.paymentIntent;
    if (status !== "succeeded" && status !== "processing") {
      return { message: "The payment did not go through. Nothing has been charged. Try again." };
    }
    clearReturnStash();
    void settleBookingPayment(request.rentalId, id);
    return { paid: { ...paid, settling: status === "processing" } };
  };

  const pay = async () => {
    // A ref, not the state: two presses in one frame must still be one payment.
    if (running.current) return;
    setRunning(true);
    setTried(true);
    setError(null);
    setCarGone(false);
    try {
      const outcome = await charge();
      if ("paid" in outcome) onPaid(outcome.paid);
      else {
        setError(outcome.message);
        setCarGone(outcome.carGone === true);
      }
    } catch (cause) {
      console.error("[simple-booking] payment", cause instanceof Error ? cause.message : "failed");
      setError("We lost the connection while paying. Check your email for a receipt before you try again.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[54rem]">
      <h1 className="pr-12 text-[24px] font-medium tracking-[-0.03em] text-pv-fg sm:text-[28px]">
        {staff ? "Customer and payment" : "Your details and payment"}
      </h1>
      <div className="mt-5 grid gap-7 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-10">
        <div className="lg:order-2">
          <TripSummary booking={booking} placeLabel={placeLabel} onChange={busy ? undefined : onBack} />
          {setup.klarna ? (
            <div className="mt-3 lg:pl-10">
              <KlarnaLine amount={quote.grandTotalCents} currency={setup.currency} />
            </div>
          ) : null}
        </div>

        <div className="space-y-5 lg:order-1" onBlur={booking.handleFormBlur}>
          {staff ? staff.details(formProps.errorFor("customerEmail")) : (
          <>
          <TextField
            id="customer-email"
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={form.customerEmail}
            onChange={(value) => form.set("customerEmail", value)}
            required
            readOnly={signedIn !== null}
            hint={signedIn && emailProved(signedIn) ? undefined : "We'll send a code here after you pay."}
            error={formProps.errorFor("customerEmail")}
          />
          {typo ? (
            <p className="!mt-1.5 text-[13px] text-pv-muted-fg">
              Did you mean{" "}
              <button type="button" onClick={() => form.set("customerEmail", typo)} className={cn(QUIET_LINK, "text-[13px] font-medium text-pv-primary underline")}>
                {typo}
              </button>
              ?
            </p>
          ) : null}
          <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            <TextField
              id="customer-name"
              label="Full name, as on your licence"
              autoComplete="name"
              value={form.customerName}
              onChange={(value) => form.set("customerName", value)}
              required
              error={formProps.errorFor("customerName")}
            />
            <PhoneField
              id="customer-phone"
              label="Phone (optional)"
              value={form.customerPhone}
              onChange={(value) => form.set("customerPhone", value)}
              error={formProps.errorFor("customerPhone")}
            />
          </div>
          </>
          )}

          <div className="relative min-h-[150px]">
            <PaymentElement
              options={{
                layout: "tabs",
                // Link asks for the email, name and phone again, in its own form.
                wallets: { link: "never" },
                // The same permission is asked for in our own words by the button.
                terms: { card: "never" },
              }}
              onReady={() => setCardReady(true)}
              onChange={(event) => setMethod(event.value.type)}
              onLoadError={() => setError("We could not show the card form. Nothing has been charged. Reload the page and try again.")}
            />
            {!cardReady ? <Skeleton className="absolute inset-0 rounded-2xl bg-pv-fg/[0.06]" /> : null}
          </div>

          <div className="space-y-3">
            <CheckboxRow
              id="agree-all"
              checked={agreed}
              onChange={(checked) => form.patch({ agreeTerms: checked, agreeCharges: checked })}
              required
              error={tried && !agreed ? "Please tick this to go on." : undefined}
            >
              I&apos;m {rules.minimumAge} or older. I agree to the{" "}
              <a href={staff?.termsUrl ?? "/terms"} target="_blank" rel="noreferrer" className="text-pv-primary underline underline-offset-2">
                rental terms and cancellation policy
              </a>
              , and I authorise charges after the rental for fuel, extra mileage, tolls, fines or damage, as in the rental agreement.
            </CheckboxRow>
            {/* Only the customer can agree to be texted. */}
            {rules.smsConsentRequired && !staff ? (
              <CheckboxRow id="sms-consent" checked={form.smsConsent} onChange={(checked) => form.set("smsConsent", checked)} optional>
                Text me booking updates. Message and data rates may apply; reply STOP to opt out.
              </CheckboxRow>
            ) : null}
          </div>

          {error ? (
            <div role="alert" className="rounded-2xl border border-pv-danger/30 bg-pv-danger-light px-4 py-3 text-[14px] text-pv-danger">
              {error}
              {carGone ? (
                <button type="button" onClick={onBack} className="ml-2 cursor-pointer font-semibold underline underline-offset-2">
                  Choose another car
                </button>
              ) : null}
            </div>
          ) : null}

          <div>
            <button type="button" onClick={() => void pay()} disabled={busy || !stripe || !cardReady} className={PRIMARY_BUTTON}>
              {busy ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : <Lock aria-hidden className="size-4" />}
              {busy ? (withKlarna ? "Opening Klarna…" : "Paying…") : withKlarna ? "Continue to Klarna" : `Pay ${total}`}
            </button>
            <p className="mt-3 text-pretty text-center text-[12px] leading-relaxed text-pv-muted-fg">
              {withKlarna
                ? KLARNA_TERMS
                : `By paying you authorise ${tenant?.company_name ?? "the rental company"} to store this card securely and to charge it later for the amounts you agreed to above. You can ask them to remove it once the rental is closed and settled.`}
            </p>
            <div className="mt-2 flex justify-center">
              <button type="button" onClick={onBack} disabled={busy} className={cn(QUIET_LINK, "px-2 py-1 disabled:opacity-40")}>
                Back
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The trip and the bill, straight on the page with no box. Closed to one line on a phone. */
function TripSummary({ booking, placeLabel, onChange }: { booking: VehicleBooking; placeLabel: string; onChange?: () => void }) {
  const { form, vehicle, quote, formatCurrency, priceBlockProps } = booking;
  const [open, setOpen] = useState(false);
  return (
    <section aria-label="Your trip" className="border-b border-pv-fg/[0.08] pb-4 lg:border-b-0 lg:border-l lg:pb-0 lg:pl-10">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full cursor-pointer items-center gap-3 text-left lg:pointer-events-none">
        {vehicle?.primaryPhotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- operator-supplied hosts
          <img src={vehicle.primaryPhotoUrl} alt="" className="h-12 w-16 shrink-0 rounded-xl object-cover" />
        ) : null}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-pv-fg">{vehicle?.displayName}</span>
          <span className="block text-[13px] text-pv-muted-fg">
            {quote.rentalDays} {quote.rentalDays === 1 ? "day" : "days"}
          </span>
        </span>
        <span className="text-[17px] font-semibold tabular-nums text-pv-fg">{formatCurrency(quote.grandTotal)}</span>
        <ChevronDown aria-hidden className={cn("size-4 text-pv-muted-fg transition-transform duration-200 lg:hidden", open && "rotate-180")} />
      </button>
      <div className={cn("mt-4 space-y-4", !open && "max-lg:hidden")}>
        <dl className="space-y-2 text-[13.5px]">
          <SummaryLine label="Pick up" value={`${prettyDate(form.pickupDate)}, ${formatClockLabel(form.pickupTime)}`} />
          <SummaryLine label="Return" value={`${prettyDate(form.dropoffDate)}, ${formatClockLabel(form.dropoffTime)}`} />
          <SummaryLine label="Place" value={placeLabel} />
        </dl>
        {onChange ? (
          <button type="button" onClick={onChange} className={cn(QUIET_LINK, "text-[13px] font-medium text-pv-primary")}>
            Change
          </button>
        ) : null}
        <PriceBlock
          {...priceBlockProps}
          className="border-0 bg-transparent p-0 shadow-none ring-0 [&_h2+p]:hidden [&_.bg-pv-muted]:bg-transparent [&_.bg-pv-muted]:px-0"
        />
        <Promo booking={booking} />
      </div>
    </section>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0 text-pv-muted-fg">{label}</dt>
      <dd className="text-right font-medium text-pv-fg">{value}</dd>
    </div>
  );
}

function Promo({ booking }: { booking: VehicleBooking }) {
  const { form, promo, formatCurrency } = booking;
  const [open, setOpen] = useState(form.promoCode !== "");
  if (promo.promo) {
    return (
      <p className="flex items-center justify-between gap-3 rounded-xl bg-pv-success-light px-3 py-2 text-[12.5px] font-medium text-pv-success">
        {promo.promo.code} applied, {describePromoDiscount(promo.promo, formatCurrency)} the rental.
        <button
          type="button"
          className="cursor-pointer underline"
          onClick={() => {
            promo.clear();
            form.set("promoCode", "");
          }}
        >
          Clear
        </button>
      </p>
    );
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={cn(QUIET_LINK, "text-[13px] text-pv-primary")}>
        Have a promo code?
      </button>
    );
  }
  return (
    <div>
      <div className="flex items-end gap-3">
        <Input
          id="promo-code"
          aria-label="Promo code"
          placeholder="Promo code"
          spellCheck={false}
          value={form.promoCode}
          onChange={(event) => form.set("promoCode", event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            void promo.apply(form.promoCode);
          }}
          className={cn(FLOW_INPUT, "min-w-0 flex-1 uppercase placeholder:normal-case")}
        />
        <button
          type="button"
          onClick={() => void promo.apply(form.promoCode)}
          className="h-10 shrink-0 cursor-pointer rounded-full px-4 text-[14px] font-medium text-pv-primary ring-1 ring-pv-primary/30"
        >
          Apply
        </button>
      </div>
      {promo.error ? <p role="alert" className="mt-1.5 text-[13px] text-pv-danger">{promo.error}</p> : null}
    </div>
  );
}

export function PaySkeleton() {
  return (
    <div className="mx-auto w-full max-w-[54rem]" aria-busy aria-label="Loading">
      <Skeleton className="h-9 w-72 max-w-full rounded-xl bg-pv-fg/[0.06]" />
      <div className="mt-5 grid gap-7 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-10">
        <div className="space-y-5">
          {[0, 1, 2, 3].map((n) => <Skeleton key={n} className="h-12 w-full rounded-lg bg-pv-fg/[0.06]" />)}
        </div>
        <Skeleton className="h-56 w-full rounded-2xl bg-pv-fg/[0.06] max-lg:hidden" />
      </div>
    </div>
  );
}
