"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react-nw";

import { KLARNA_NOT_PAID, clearReturnStash, readPaymentReturn } from "@nw/components/booking/payment-panel-logic";
import { useStaffBooking } from "@nw/components/booking/staff-booking";
import { useVehicleBooking } from "@nw/components/booking/use-vehicle-booking";
import { useCashCompany } from "@nw/hooks/use-cash-company";
import { settleBookingPayment } from "@nw/hooks/use-payment-intent";
import { useSplitSettings } from "@nw/hooks/use-split-settings";
import { todayDateString } from "@nw/lib/domain";
import { scheduleFromQuote } from "@nw/lib/split/split-rules";
import { getStripeForAccount } from "@nw/lib/stripe/load-stripe";

import { StepNotice } from "../book/steps/step-shell";
import { fetchCardSetup, type CardSetup } from "./api";
import { CardFormFailed } from "./pay-failed";
import { PayForm, PaySkeleton, type PayMethod } from "./pay-form";
import type { PayPlan } from "./pay-plan";
import { SquarePay } from "./pay-square";
import { DECLINED, StripePay } from "./pay-stripe";
import { readBooking, readDraft, type PaidBooking } from "./paid-stash";

/** A company that takes cash for now (staff only): there is no card form to draw or wait for. */
const NO_CARD: PayMethod = {
  ready: true,
  fields: null,
  partner: null,
  keepsCard: false,
  terms: "",
  loadError: null,
  check: async () => null,
  take: async () => ({ message: "Cards are not set up yet." }),
};

/** The same company on its own website: the customer sends a request and pays at pickup (spec 06). */
const REQUEST: PayMethod = {
  ...NO_CARD,
  request: true,
  terms: "You pay nothing now. The company accepts or declines your request, and you pay them directly at pickup.",
  take: async (_request, paid) => ({ paid }),
};

/**
 * Screen 2: who they are and the card, on one screen.
 *
 * One design for every company. Only the card step in the middle differs, by who
 * takes the company's payments: Stripe (card, wallets, Klarna) or Square (card
 * only). The server says which.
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
  const staff = useStaffBooking();
  // On the company's website the site's server says it; in New Rental the portal does.
  const cashSite = useCashCompany(staff === null);
  const noCard = staff ? staff.cashOnly === true : cashSite === true;
  // Priced once: a promo code or an extra reloads the price, and the card form
  // must stay on screen meanwhile (taking it away crashed Stripe, QA 16 Dec).
  // Pay itself waits for the new price.
  const priced = useRef(false);
  if (quote.ready) priced.current = true;

  /* ── Split payments (feat-033) ─────────────────────────────────────────
     Held here, above the card form: the form is rebuilt for each amount, and
     what is taken now is the first part, not the whole total. A customer gets
     the company's setting, or pays all now. Staff (the portal's New Rental)
     start from the same setting and may change it for this one rental. */
  const settings = useSplitSettings(tenant?.id);
  const companyEvery = settings.data?.enabled ? settings.data.everyDays : null;
  // undefined: nobody has chosen yet, so the company's setting stands.
  const [chosen, setChosen] = useState<number | null | undefined>(undefined);
  // Later parts are asked for by card or link, so a company on cash takes it all at once.
  const everyDays = noCard ? null : chosen === undefined ? companyEvery : chosen;
  const { pickupDate, dropoffDate } = booking.form;
  const lastSchedule = useRef<PayPlan["schedule"] | null>(null);
  const schedule = useMemo(() => {
    // While a promo code or an extra is being priced the last plan stays on screen.
    if (!quote.ready) return lastSchedule.current;
    return scheduleFromQuote(quote, { pickupDate, dropoffDate }, everyDays, todayDateString());
  }, [quote, pickupDate, dropoffDate, everyDays]);
  if (schedule) lastSchedule.current = schedule;
  const split = schedule?.split === true;

  const setup = useQuery({
    // Asked again for a split booking: Klarna only pays in full, so the form is drawn without it.
    queryKey: ["simple-booking-card-setup", tenant?.slug, split],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<CardSetup | { provider: null; reason: string }> => {
      const result = await fetchCardSetup(tenant!.slug!, split);
      if (result.ok) return result;
      // The company has not finished setting payments up: trying again will not help.
      if (result.code === "not_set_up") return { provider: null, reason: result.message };
      throw new Error(result.message);
    },
    enabled: !!tenant?.slug && !noCard && (staff !== null || cashSite === false),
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
  if (!noCard && setup.isError) return <CardFormFailed />;
  if (!noCard && setup.data?.provider === null) return <StepNotice title="Online booking isn't open yet" body={setup.data.reason} action={{ label: "Back", onClick: onBack }} />;
  if (!booking.hydrated || !vehicle || (!noCard && !setup.data) || !priced.current || !schedule || settings.isPending) return <PaySkeleton />;

  const plan: PayPlan = {
    schedule,
    everyDays: schedule.split ? schedule.everyDays : everyDays,
    // A customer is only offered the split when the company has it on.
    companyEvery: noCard ? null : companyEvery,
    setEveryDays: setChosen,
  };
  const form = { booking, plan, placeLabel, startError: returnError, onBack, onPaid, onBusyChange };
  if (noCard) return <PayForm card={staff ? NO_CARD : REQUEST} {...form} />;
  if (!setup.data?.provider) return <PaySkeleton />;
  return setup.data.provider === "square" ? <SquarePay setup={setup.data} {...form} /> : <StripePay setup={setup.data} {...form} />;
}
