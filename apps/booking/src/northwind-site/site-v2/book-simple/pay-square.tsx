"use client";

import { useEffect, useRef, useState } from "react";

import { loadSquare, type SquareCard, type SquarePayments } from "@nw/lib/square/load-square";
import { resolvePvColours } from "@nw/site-v2/booking/payment-panel";

import { paySquare, type SquareSetup } from "./api";
import { CardFormFailed } from "./pay-failed";
import { PayForm, type PayFormProps, type PayMethod } from "./pay-form";

/** Square asks for the country by name; each of its currencies here belongs to one. */
const COUNTRY: Record<string, string> = { usd: "US", cad: "CA", aud: "AU", gbp: "GB" };

/** The same Square card fields, painted from the page's own colours. */
function cardStyle(): Record<string, Record<string, string>> | undefined {
  const c = resolvePvColours(["--pv-primary", "--pv-fg", "--pv-muted-fg", "--pv-danger"]);
  if (!c) return undefined;
  const rule = c["--pv-fg"].replace(/^rgb\((.*)\)$/, "rgba($1, 0.15)");
  return {
    ".input-container": { borderColor: rule, borderRadius: "12px" },
    ".input-container.is-focus": { borderColor: c["--pv-primary"] },
    ".input-container.is-error": { borderColor: c["--pv-danger"] },
    ".message-text.is-error": { color: c["--pv-danger"] },
    ".message-icon.is-error": { color: c["--pv-danger"] },
    input: { color: c["--pv-fg"], fontSize: "16px" },
    "input::placeholder": { color: c["--pv-muted-fg"] },
    "input.is-error": { color: c["--pv-danger"] },
  };
}

/**
 * Paying a company that takes its money through Square: by card, in full. Same
 * screen as Stripe's (`pay-stripe.tsx`), which is the only one with installments.
 *
 * Square's form turns the card into a one-use token.
 * The booking is written next, and the server charges the token for the amount
 * it works out itself, all inside one request: there is nothing to confirm or to
 * come back for. Square keeps no card for later, so the page never says it does.
 */
export function SquarePay({ setup, ...props }: PayFormProps & { setup: SquareSetup }) {
  const { booking } = props;
  const { form, quote } = booking;
  // Split payments (feat-033): only the first part is taken now.
  const cents = quote.ready ? props.plan.schedule.firstTotalCents : 0;
  const amount = (cents / 100).toFixed(2);
  const country = COUNTRY[setup.currency];

  const [payments, setPayments] = useState<SquarePayments | null>(null);
  const [failed, setFailed] = useState(false);
  const [card, setCard] = useState<SquareCard | null>(null);
  const cardBox = useRef<HTMLDivElement>(null);
  const token = useRef<string | null>(null);

  useEffect(() => {
    let gone = false;
    loadSquare(setup).then(
      (loaded) => !gone && setPayments(loaded),
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [setup]);

  useEffect(() => {
    if (!payments) return;
    let gone = false;
    let made: SquareCard | null = null;
    void (async () => {
      try {
        made = await payments.card({ style: cardStyle() });
        if (gone || !cardBox.current) return void made.destroy();
        await made.attach(cardBox.current);
        if (!gone) setCard(made);
      } catch (cause) {
        console.error("[simple-booking] Square card form", cause instanceof Error ? cause.message : "failed");
        if (!gone) setFailed(true);
      }
    })();
    return () => {
      gone = true;
      setCard(null);
      void made?.destroy().catch(() => {});
    };
  }, [payments]);

  const check: PayMethod["check"] = async (complete) => {
    token.current = null;
    // Asking for a token can open the bank's window: not over empty fields.
    if (!complete) return null;
    if (!card) return "The card form is still loading. Try again.";
    const [givenName, ...family] = form.customerName.trim().split(/\s+/);
    const result = await card.tokenize({
      amount,
      currencyCode: setup.currency.toUpperCase(),
      intent: "CHARGE",
      customerInitiated: true,
      sellerKeyedIn: false,
      billingContact: {
        givenName,
        familyName: family.join(" "),
        email: form.customerEmail.trim(),
        ...(form.customerPhone.trim() ? { phone: form.customerPhone.trim() } : {}),
        ...(country ? { countryCode: country } : {}),
      },
    });
    if (result.status === "OK" && result.token) {
      token.current = result.token;
      return null;
    }
    return result.errors?.map((e) => e.message).filter(Boolean).join(" ") || "Please check your card details.";
  };

  const take: PayMethod["take"] = async (request, base) => {
    const sourceId = token.current;
    // A token is good for one try only.
    token.current = null;
    if (!sourceId) return { message: "The card form is out of date. Nothing has been charged. Try again." };
    const result = await paySquare(request, { sourceId });
    if (!result.ok) {
      if (result.code === "amount_mismatch") {
        return { message: "The price has changed. Nothing has been charged. Go back and choose the car again to see the new price." };
      }
      if (result.charged === false) return { message: `${result.message} Nothing has been charged.` };
      // No answer at all. Pressing again is safe: a booking that is already paid says so.
      return { message: result.code === "failed" ? "We lost the connection while paying. Press Pay again in a moment. You will not be charged twice." : result.message };
    }
    return {
      paid: {
        ...base,
        rentalNumber: result.rentalNumber ?? base.rentalNumber,
        token: result.documentsToken,
        settling: result.settling === true,
      },
    };
  };

  if (failed) return <CardFormFailed />;

  const pay: PayMethod = {
    ready: card !== null,
    partner: null,
    keepsCard: false,
    loadError: null,
    terms: "Your card details go straight to Square, which takes the payment. We never see or keep them.",
    fields: (
      <>
        <div ref={cardBox} className="min-h-[90px]" />
        <p className="text-[14px] leading-relaxed text-pv-muted-fg">Installments are not available for Square payments.</p>
      </>
    ),
    check,
    take,
  };

  return <PayForm {...props} card={pay} />;
}
