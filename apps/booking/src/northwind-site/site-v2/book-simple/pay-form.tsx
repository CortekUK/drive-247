"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Loader2, Lock } from "lucide-react-nw";

import { describePromoDiscount } from "@nw/components/booking/booking-form-logic";
import type { BookingPaymentRequest } from "@nw/components/booking/payment-panel-logic";
import { useStaffBooking } from "@nw/components/booking/staff-booking";
import { formatClockLabel } from "@nw/components/booking/time-utils";
import type { VehicleBooking } from "@nw/components/booking/use-vehicle-booking";
import { Input } from "@nw/components/ui/input";
import { Skeleton } from "@nw/components/ui/skeleton";
import { useCustomerAuthStore } from "@nw/lib/stores/customer-auth-store";
import { cn } from "@nw/lib/utils";
import { PriceBlock } from "@nw/site-v2/booking/booking-checkout";

import { CheckboxRow, FLOW_INPUT, PhoneField, TextField } from "../book/steps/flow-fields";
import { PRIMARY_BUTTON, QUIET_LINK } from "../book/steps/step-shell";
import { prettyDate } from "../book/trip-calendar";
import { emailProved } from "./email-proof";
import { suggestEmail } from "./email-typo";
import { readDraft, writeDraft, type PaidBooking } from "./paid-stash";
import { PayAllLink, PlanLines, StaffSplitControl, type PayPlan } from "./pay-plan";
import { StaffCashChoice, StaffExtras, StaffPayChoice, takeStaffPayment, type PaidWith, type PayWay } from "./staff-pay-choice";

/** The booking is paid, or these are the words that say why not. */
export type PayOutcome = { paid: PaidBooking } | { message: string; carGone?: boolean };

/**
 * How one payment company takes the money. The screen around it is the same for
 * every company on the site; Stripe (`pay-stripe.tsx`) and Square
 * (`pay-square.tsx`) each fill this in.
 */
export interface PayMethod {
  /** The fields are drawn and can take a card. */
  ready: boolean;
  fields: ReactNode;
  /** A line under the trip: what it costs in parts. */
  aside?: ReactNode;
  /** Set when they leave for somebody else's page to pay, like Klarna. */
  partner: string | null;
  /** The card stays with the company for charges after the rental. */
  keepsCard: boolean;
  /** Staff may email a payment page instead (Stripe only). */
  linkable?: boolean;
  /** Nothing is taken: the booking is sent to the company as a request (feat-030, spec 06). */
  request?: boolean;
  /** The small print under the button. */
  terms: string;
  loadError: string | null;
  /**
   * The card's own checks, straight from the press: a wallet or a partner's
   * window may only open then. `complete` is false when the details above are not
   * filled in yet. Answers the words to show, or null to go on.
   */
  check: (complete: boolean) => Promise<string | null>;
  /** Take the money for a booking that now exists. `paid` still lacks what only the server knows. */
  take: (request: BookingPaymentRequest, paid: PaidBooking) => Promise<PayOutcome>;
}

export interface PayFormProps {
  booking: VehicleBooking;
  /** Split payments (feat-033): what is taken now, what later, and how to change it. */
  plan: PayPlan;
  placeLabel: string;
  startError: string | null;
  onBack: () => void;
  onPaid: (paid: PaidBooking) => void;
  onBusyChange: (busy: boolean) => void;
}

/** The trip is set on an earlier step: an error there is named, not pointed at. */
const TRIP_FIELDS = ["pickupDate", "pickupTime", "dropoffDate", "dropoffTime", "pickupLocation", "returnLocation"] as const;
function notReadyMessage(errors: Partial<Record<string, string>>): string {
  const trip = TRIP_FIELDS.map((f) => errors[f]).find(Boolean);
  return trip ? trip + " Go back and change your trip." : "Please fill in what's marked above.";
}

export function PayForm({ booking, plan, card, placeLabel, startError, onBack, onPaid, onBusyChange }: PayFormProps & { card: PayMethod }) {
  const { form, rules, quote, formProps, vehicle, formatCurrency } = booking;
  const staff = useStaffBooking();
  const signedIn = useCustomerAuthStore((s) => s.membership?.customer.email ?? null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const [error, setError] = useState<string | null>(startError);
  // A message about the last customer is not about the next one.
  const customerId = staff?.customer?.id ?? null;
  useEffect(() => { setError(null); }, [customerId]);
  const [carGone, setCarGone] = useState(false);
  const [tried, setTried] = useState(false);
  const problem = error ?? card.loadError;
  // What is taken now: the whole total, or the first part of a rental paid in parts.
  const total = formatCurrency(plan.schedule.firstTotalCents / 100);
  const inParts = plan.schedule.split;
  const typo = signedIn || staff ? null : suggestEmail(form.customerEmail);
  const agreed = form.agreeTerms && form.agreeCharges;
  // Staff only (feat-030): the customer may pay on this screen, in person, or by an emailed link.
  // A company that takes cash for now has no card or link: always in person, or not paid yet.
  const cashOnly = staff?.cashOnly === true;
  const [way, setWay] = useState<PayWay>(cashOnly ? "person" : "card");
  const [paidWith, setPaidWith] = useState<PaidWith>("Cash");
  const [notPaidYet, setNotPaidYet] = useState(false);
  const [note, setNote] = useState("");
  const byCard = !staff || way === "card";
  const request = card.request === true;
  // Links are Stripe pages: not offered to a company on Square.
  const linkAllowed = card.linkable === true;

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

  /** Paid in person, or a link emailed: the rental is written, then the server takes it from there. */
  const takeOther = async (other: Exclude<PayWay, "card">): Promise<PayOutcome> => {
    if (!vehicle) return { message: "The car is still loading. Try again." };
    if (!quote.ready) return { message: "The price is updating. Nothing has been recorded. Try again in a moment." };
    // The choice above already says so in words; saying it twice reads as two problems.
    if (other === "link" && !staff?.customer?.email) return { message: "" };
    if (!booking.validation.isComplete || !agreed) {
      void booking.prepareCheckout();
      return { message: notReadyMessage(booking.validation.errors) };
    }
    const prepared = await booking.prepareCheckout({ everyDays: plan.everyDays, payWay: other });
    if (!prepared.ok) {
      return prepared.kind === "vehicle-taken"
        ? { message: "That car was just booked. Nothing has been recorded.", carGone: true }
        : { message: prepared.message ?? "We could not save the rental. Nothing has been recorded. Please try again." };
    }
    const { request } = prepared;
    // Not paid yet: the rental is saved with what it owes, and that is all. It is never a draft,
    // because leaving this screen lets a draft's car go.
    const saveOnly = cashOnly && notPaidYet;
    if (!saveOnly) writeDraft({ rentalId: request.rentalId, vehicleId: vehicle.id });
    const done = saveOnly
      ? { ok: true as const, notice: `Rental saved. ${total} is still owed.` }
      : await takeStaffPayment(other, {
          rentalId: request.rentalId,
          expectedCents: prepared.firstTotalCents,
          paidWith,
          note,
        });
    if (!done.ok) return { message: done.message };
    return {
      paid: {
        rentalId: request.rentalId,
        rentalNumber: prepared.rentalNumber,
        token: null,
        email: request.customerEmail.trim().toLowerCase(),
        vehicleName: vehicle.displayName,
        amountLabel: total,
        settling: false,
        confirmed: true,
        notice: done.notice,
      },
    };
  };

  const charge = async (): Promise<PayOutcome> => {
    if (!byCard) return takeOther(way as Exclude<PayWay, "card">);
    if (!card.ready || !vehicle) return { message: "The card form is still loading. Try again." };
    // A promo code or an extra is still being priced: the card form's amount may be the old one.
    if (!quote.ready) return { message: "The price is updating. Nothing has been charged. Try again in a moment." };

    // First, and straight from the press: the card's own checks, and the wallets.
    const checking = card.check(booking.validation.isComplete);
    if (!booking.validation.isComplete) {
      // Writes nothing; it only turns the messages under the fields on.
      void booking.prepareCheckout();
      return { message: notReadyMessage(booking.validation.errors) };
    }
    const wrong = await checking;
    if (wrong !== null) return { message: wrong };
    const prepared = await booking.prepareCheckout({ everyDays: plan.everyDays, payWay: request ? "person" : "card" });
    if (!prepared.ok) {
      return prepared.kind === "vehicle-taken"
        ? { message: "That car was just booked. Nothing has been charged.", carGone: true }
        : { message: prepared.message ?? (request ? "We could not save your booking. Please try again." : "We could not start the payment. Nothing has been charged. Please try again.") };
    }
    const payment = prepared.request;
    writeDraft({ rentalId: payment.rentalId, vehicleId: vehicle.id });

    return card.take(payment, {
      rentalId: payment.rentalId,
      rentalNumber: prepared.rentalNumber,
      token: request ? prepared.requestToken : null,
      email: payment.customerEmail.trim().toLowerCase(),
      vehicleName: vehicle.displayName,
      amountLabel: total,
      settling: false,
      confirmed: false,
      ...(request ? { request: true } : {}),
    });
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
        setError(outcome.message || null);
        setCarGone(outcome.carGone === true);
      }
    } catch (cause) {
      console.error("[simple-booking] payment", cause instanceof Error ? cause.message : "failed");
      const draft = readDraft();
      // No money can have moved on a request, so its car may still be let go.
      if (draft && !request) writeDraft({ ...draft, unsure: true });
      setError(request
        ? "We lost the connection. Please try again."
        : cashOnly
        ? "We lost the connection. Check the Rentals list before you try again."
        : "We lost the connection while paying. Check your email for a receipt before you try again.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[54rem]">
      <h1 className="pr-12 text-[24px] font-medium tracking-[-0.03em] text-pv-fg sm:text-[28px]">
        {staff ? "Customer and payment" : request ? "Your details" : "Your details and payment"}
      </h1>
      <div className="mt-5 grid gap-7 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-10">
        <div className="lg:order-2">
          <TripSummary booking={booking} placeLabel={placeLabel} onChange={busy ? undefined : onBack} />
          <PlanLines plan={plan} formatCurrency={formatCurrency} keepsCard={card.keepsCard && way !== "person"} className="mt-4 lg:ml-10" />
          {card.aside ? <div className="mt-3 lg:pl-10">{card.aside}</div> : null}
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
            hint={signedIn && emailProved(signedIn) ? undefined : request ? "We'll send a code here, to check it's yours." : "We'll send a code here after you pay."}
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
              label="Full name, as on your license"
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

          {staff ? (
            <StaffExtras
              extras={formProps.extras}
              selected={form.selectedExtras}
              onChange={(next) => form.set("selectedExtras", next)}
              formatCurrency={formatCurrency}
              disabled={busy}
            />
          ) : null}

          {staff && !cashOnly ? <StaffSplitControl plan={plan} days={quote.rentalDays} disabled={busy} /> : null}

          {cashOnly ? (
            <StaffCashChoice
              paidWith={notPaidYet ? null : paidWith}
              onPaidWith={(value) => { setNotPaidYet(value === null); if (value) setPaidWith(value); setError(null); }}
              note={note}
              onNote={setNote}
              total={total}
              onSetUpPayments={staff?.onSetUpPayments}
              disabled={busy}
            />
          ) : staff ? (
            <StaffPayChoice
              inParts={inParts}
              way={way}
              onWay={(next) => { setWay(next); setError(null); }}
              paidWith={paidWith}
              onPaidWith={setPaidWith}
              note={note}
              onNote={setNote}
              total={total}
              email={staff.customer?.email ?? null}
              picked={!!staff.customer}
              linkAllowed={linkAllowed}
              disabled={busy}
            />
          ) : null}

          {/* Hidden, not removed, for the other two ways: the card form keeps what was typed. */}
          <div className={cn("relative min-h-[150px]", (!byCard || request) && "hidden")}>
            {card.fields}
            {!card.ready ? <Skeleton className="absolute inset-0 rounded-2xl bg-pv-fg/[0.06]" /> : null}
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
              , and {card.keepsCard ? "I authorize charges" : "I agree to pay"} after the rental for fuel, extra mileage, tolls, fines or damage, as in the rental agreement.
            </CheckboxRow>
            {/* Only the customer can agree to be texted. */}
            {rules.smsConsentRequired && !staff ? (
              <CheckboxRow id="sms-consent" checked={form.smsConsent} onChange={(checked) => form.set("smsConsent", checked)} optional>
                Text me booking updates. Message and data rates may apply; reply STOP to opt out.
              </CheckboxRow>
            ) : null}
          </div>

          {problem ? (
            <div role="alert" className="rounded-2xl border border-pv-danger/30 bg-pv-danger-light px-4 py-3 text-[14px] text-pv-danger">
              {problem}
              {carGone ? (
                <button type="button" onClick={onBack} className="ml-2 cursor-pointer font-semibold underline underline-offset-2">
                  Choose another car
                </button>
              ) : null}
            </div>
          ) : null}

          <div>
            <button type="button" onClick={() => void pay()} disabled={busy || (byCard && !card.ready)} className={PRIMARY_BUTTON}>
              {busy ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : request ? null : <Lock aria-hidden className="size-4" />}
              {request ? (busy ? "Sending…" : "Send request") : !byCard
                ? busy
                  ? notPaidYet ? "Saving…" : way === "person" ? "Recording…" : "Sending…"
                  : notPaidYet ? "Save rental, not paid yet" : way === "person" ? `Record ${total} paid` : `Email payment link for ${total}`
                : busy ? (card.partner ? `Opening ${card.partner}…` : "Paying…") : card.partner ? `Continue to ${card.partner}` : inParts ? `Pay ${total} today` : `Pay ${total}`}
            </button>
            {byCard ? (
              <p className="mt-3 text-pretty text-center text-[12px] leading-relaxed text-pv-muted-fg">
                {card.terms}
              </p>
            ) : null}
            {/* A customer may pay everything now instead; Klarna is only offered that way. */}
            {!staff ? (
              <div className="mt-2 flex justify-center empty:hidden">
                <PayAllLink plan={plan} disabled={busy} />
              </div>
            ) : null}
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
