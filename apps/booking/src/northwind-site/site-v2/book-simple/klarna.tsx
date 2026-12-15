"use client";

import { PaymentMethodMessagingElement } from "@stripe/react-stripe-js";
import type { StripePaymentMethodMessagingElementOptions } from "@stripe/stripe-js";

/**
 * "or 4 payments of … with Klarna", by the total. The words, the sums and the
 * "See plans" window are Stripe's own: Klarna's rules do not allow ours. It
 * shows nothing to somebody Klarna does not serve. Must sit inside <Elements>.
 */
export function KlarnaLine({ amount, currency }: { amount: number; currency: string }) {
  return (
    <PaymentMethodMessagingElement
      options={{
        amount,
        currency: currency.toUpperCase() as StripePaymentMethodMessagingElementOptions["currency"],
        paymentMethodTypes: ["klarna"],
      }}
    />
  );
}
