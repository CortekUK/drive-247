"use client";

import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { StripeElementsOptions } from "@stripe/stripe-js";
import { useEffect, useMemo, useState } from "react";

import { KLARNA_NOT_PAID, KLARNA_TERMS, clearReturnStash, stashForReturn } from "@nw/components/booking/payment-panel-logic";
import { settleBookingPayment } from "@nw/hooks/use-payment-intent";
import { getStripeForAccount } from "@nw/lib/stripe/load-stripe";
import { V2_ELEMENTS_FONTS, buildFlowAppearance } from "@nw/site-v2/booking/payment-panel";

import { createPayment, type StripeSetup } from "./api";
import { KlarnaLine } from "./klarna";
import { CardFormFailed } from "./pay-failed";
import { PayForm, PaySkeleton, type PayFormProps, type PayMethod } from "./pay-form";
import { writeBooking, type PaidBooking } from "./paid-stash";

export const DECLINED = "Your card was declined. Nothing has been charged. Try another card.";

/**
 * Paying a company that takes its money through Stripe: the card, the wallets,
 * and Klarna when the company has it on.
 *
 * The card form is on screen before any booking exists (Stripe's deferred
 * setup): Pay checks the card, writes the booking, asks the server for the
 * payment, then confirms it. The server works the amount out from the booking's
 * own charges and refuses if it differs from the one on the button.
 */
export function StripePay({ setup, ...form }: PayFormProps & { setup: StripeSetup }) {
  const { quote } = form.booking;
  // Painted from the page's own colours, so it is built in the browser only.
  const appearance = useMemo(() => buildFlowAppearance(), []);
  const stripe = useMemo(() => getStripeForAccount(setup.publishableKey, setup.connectAccountId), [setup]);
  // Stripe's own script can fail to arrive (a dropped connection, a blocker).
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    stripe.then(
      (loaded) => !gone && setFailed(loaded === null),
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [stripe]);
  const amount = quote.ready ? quote.grandTotalCents : 0;
  // Built once, from the first real price. Stripe destroys the card form when
  // its options are thrown away and made again, which is what crashed the page
  // when a promo code reloaded the price. A new price only updates the amount.
  const [options, setOptions] = useState<StripeElementsOptions | null>(null);
  useEffect(() => {
    if (options || amount <= 0) return;
    setOptions({
      mode: "payment",
      amount,
      currency: setup.currency,
      // The card is kept for charges after the rental. Sent by the server,
      // because the payment it makes must be set up the same way.
      ...(setup.elements ?? { setupFutureUsage: "off_session" }),
      appearance,
      fonts: [...V2_ELEMENTS_FONTS],
    });
  }, [options, amount, setup, appearance]);

  if (failed) return <CardFormFailed />;
  if (!options) return <PaySkeleton />;
  return (
    <Elements stripe={stripe} options={options}>
      <StripeForm setup={setup} amount={amount} {...form} />
    </Elements>
  );
}

function StripeForm({ setup, amount, ...props }: PayFormProps & { setup: StripeSetup; amount: number }) {
  const stripe = useStripe();
  const elements = useElements();
  // A promo code or an extra changes the price: the amount is updated in place.
  // While the price reloads the old amount stays; the server checks the amount
  // against the booking anyway before anything is charged.
  useEffect(() => {
    if (elements && amount > 0) elements.update({ amount });
  }, [elements, amount]);
  const { quote, tenant } = props.booking;
  const [shown, setShown] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [method, setMethod] = useState("card");
  const withKlarna = method === "klarna";

  const take: PayMethod["take"] = async (request, base) => {
    if (!stripe || !elements) return { message: "The card form is still loading. Try again." };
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

    const paid: PaidBooking = { ...base, rentalNumber: payment.rentalNumber ?? base.rentalNumber, token: payment.documentsToken ?? null };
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

  const card: PayMethod = {
    ready: shown && stripe !== null && elements !== null,
    partner: withKlarna ? "Klarna" : null,
    keepsCard: true,
    loadError,
    terms: withKlarna
      ? KLARNA_TERMS
      : `By paying you authorise ${tenant?.company_name ?? "the rental company"} to store this card securely and to charge it later for the amounts you agreed to above. You can ask them to remove it once the rental is closed and settled.`,
    aside: setup.klarna ? <KlarnaLine amount={quote.grandTotalCents} currency={setup.currency} /> : null,
    fields: (
      <PaymentElement
        options={{
          layout: "tabs",
          // Link asks for the email, name and phone again, in its own form.
          wallets: { link: "never" },
          // The same permission is asked for in our own words by the button.
          terms: { card: "never" },
        }}
        onReady={() => setShown(true)}
        onChange={(event) => setMethod(event.value.type)}
        onLoadError={() => setLoadError("We could not show the card form. Nothing has been charged. Reload the page and try again.")}
      />
    ),
    check: async () => {
      if (!elements) return "The card form is still loading. Try again.";
      const checked = await elements.submit();
      return checked.error ? (checked.error.message ?? "Please check your card details.") : null;
    },
    take,
  };

  return <PayForm {...props} card={card} />;
}
