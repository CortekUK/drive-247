"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Package, Ticket } from "lucide-react-nw";

import { describeExtra, describePromoDiscount } from "@nw/components/booking/booking-form-logic";
import { formatClockLabel, formatIsoDateLabel } from "@nw/components/booking/time-utils";
import { useVehicleBooking } from "@nw/components/booking/use-vehicle-booking";
import { Input } from "@nw/components/ui/input";
import { Skeleton } from "@nw/components/ui/skeleton";
import { useCustomerAuthStore } from "@nw/lib/stores/customer-auth-store";
import { cn } from "@nw/lib/utils";
import type { RentalExtra } from "@nw/lib/vehicles/types";
import { PriceBlock } from "@nw/site-v2/booking/booking-checkout";
import { PaymentPanel } from "@nw/site-v2/booking/payment-panel";
import { PaidBookingNotice } from "@nw/site-v2/booking/vehicle-booking-page";

import { BirthDateField, CheckboxRow, FLOW_INPUT, FieldError, PhoneField, QuantityStepper, TextField } from "./flow-fields";
import { FLOW_COLUMN, QUIET_LINK, StepActions, StepHeading, StepNotice, type Step } from "./step-shell";

/**
 * Screens 4 and 5: extras, then pay. Both run on `useVehicleBooking`, the
 * same hook the car page always used, so the price, the checks, the booking
 * write, the card form and what happens after payment are unchanged. Only the
 * layout is new. Mounted once for both screens so nothing typed is lost
 * moving between them.
 */
export function CheckoutSteps({
  vehicleId,
  step,
  go,
  where,
}: {
  vehicleId: string;
  step: Extract<Step, "extras" | "pay">;
  go: (step: Step, options?: { replace?: boolean }) => void;
  /** Where the car is collected, for the trip summary. */
  where: string | null;
}) {
  const booking = useVehicleBooking(vehicleId);
  const { vehicle, form, rules, quote, checkout, formProps, paymentOpen, paidHandoff, formatCurrency } = booking;
  const ready = !booking.vehicleLoading && !booking.tenantLoading && booking.hydrated && !booking.extrasLoading;
  // A car with nothing to add skips the extras screen.
  const noExtras = ready && quote.ready && formProps.extras.length === 0 && !quote.unlimitedMileage.available;
  useEffect(() => {
    if (step === "extras" && noExtras) go("pay", { replace: true });
  }, [step, noExtras, go]);

  if (booking.tenantError) {
    return <Frame step={step} title="This site is not available" body={booking.tenantError} />;
  }
  if (booking.vehicleLoading || booking.tenantLoading || !booking.hydrated || (step === "extras" && (!ready || noExtras))) {
    return (
      <div className="flex flex-col items-center" aria-busy aria-label="Loading">
        <Skeleton className="h-11 w-3/4 max-w-[460px] rounded-xl bg-pv-fg/[0.06]" />
        <Skeleton className="mt-4 h-4 w-full max-w-[380px] bg-pv-fg/[0.06]" />
        <div className={cn(FLOW_COLUMN, "mt-10 space-y-7")}>
          <Skeleton className="h-12 w-full rounded-lg bg-pv-fg/[0.06]" />
          <Skeleton className="h-12 w-full rounded-lg bg-pv-fg/[0.06]" />
          <Skeleton className="h-12 w-full rounded-lg bg-pv-fg/[0.06]" />
        </div>
        <Skeleton className={cn(FLOW_COLUMN, "mt-9 h-12 rounded-full bg-pv-fg/[0.06]")} />
      </div>
    );
  }
  if (booking.notFound || booking.isError || !vehicle) {
    return (
      <Frame
        step={step}
        title="We couldn't load that car"
        body="It may have been taken off the fleet. Please choose another."
        action={{ label: "Choose a car", onClick: () => go("car") }}
      />
    );
  }

  const carLine = (
    <>
      <span className="font-semibold text-pv-fg">{vehicle.displayName}</span>,{" "}
      {quote.ready ? `${formatCurrency(quote.grandTotal)} total` : "working out the price"}
    </>
  );

  if (step === "extras") {
    const extras = formProps.extras;
    const mileage = quote.unlimitedMileage.available;
    return (
      <>
        <div key="extras" className="qb-screen">
          <StepHeading title="Anything else?" lead="Add what you'd like ready with the car. You can skip this." />
          <div className="mx-auto mt-9 w-full max-w-[32rem] space-y-3 sm:mt-10">
            {extras.length > 0 ? (
              <ul className="grid grid-cols-1 gap-3">
                {extras.map((extra) => (
                  <li key={extra.id}>
                    <ExtraRow
                      extra={extra}
                      quantity={form.selectedExtras[extra.id] ?? 0}
                      onChange={(next) => form.setExtraQuantity(extra.id, next)}
                      formatCurrency={formatCurrency}
                    />
                  </li>
                ))}
              </ul>
            ) : null}
            {mileage ? (
              <div className={cn("rounded-2xl border px-4 py-3.5", form.addUnlimitedMileage ? "border-pv-primary bg-pv-primary/[0.05]" : "border-pv-fg/[0.09] bg-pv-card/70")}>
                <CheckboxRow
                  id="unlimited-mileage"
                  checked={form.addUnlimitedMileage}
                  onChange={(checked) => form.set("addUnlimitedMileage", checked)}
                >
                  <span className="font-semibold text-pv-fg">Unlimited mileage</span>, {formatCurrency(quote.unlimitedMileage.price)} for the whole
                  rental.
                </CheckboxRow>
              </div>
            ) : null}
          </div>
          <StepActions onBack={() => go("car")} summary={carLine} action={{ label: "Continue", onClick: () => go("pay") }} />
        </div>
      </>
    );
  }

  /* ── pay ────────────────────────────────────────────────────────────── */

  const block = checkout.block;
  const note = block?.message ?? checkout.checkoutNotice ?? null;
  const dates =
    form.pickupDate && form.dropoffDate
      ? `${formatIsoDateLabel(form.pickupDate)}${form.pickupTime ? `, ${formatClockLabel(form.pickupTime)}` : ""} to ${formatIsoDateLabel(form.dropoffDate)}${
          form.dropoffTime ? `, ${formatClockLabel(form.dropoffTime)}` : ""
        }`
      : null;

  const total = quote.ready ? formatCurrency(quote.grandTotal) : null;
  const summary = (changeable: boolean) => (
    <section className="divide-y divide-pv-fg/[0.08] border-y border-pv-fg/[0.08]">
      <SummaryRow label="Car" value={vehicle.displayName} onChange={changeable ? () => go("car") : undefined} />
      <SummaryRow label="When" value={dates ?? "Not chosen yet"} onChange={changeable ? () => go("when") : undefined} />
      <SummaryRow label="Where" value={where ?? "Not chosen yet"} onChange={changeable ? () => go("where") : undefined} />
    </section>
  );

  // The card, on a screen of its own once the booking is saved (the signup's "Last step").
  if (paymentOpen) {
    const first = form.customerName.trim().split(/\s+/)[0] ?? "";
    return (
      <div key="card" className="qb-screen">
        <StepHeading title={first ? `Last step, ${first}` : "Last step"} lead="Pay by card to confirm your booking." />
        <div className="mx-auto mt-9 grid w-full max-w-[28rem] gap-10 sm:mt-10 lg:max-w-[60rem] lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:items-start lg:gap-16">
          <div className="min-w-0 space-y-5 lg:order-2">
            {summary(false)}
            <TotalWithBreakdown total={total} breakdown={<PriceBlock {...booking.priceBlockProps} className="rounded-none border-0 bg-transparent p-0 pt-2" />} />
          </div>
          <div className="min-w-0 lg:order-1">
            <PaymentPanel {...booking.paymentPanelProps} inline />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div key="pay" className="qb-screen">
      <StepHeading
        title="Your details"
        lead={
          rules.collectPaymentUpfront
            ? "Tell us who is driving, then pay by card on the next screen."
            : "Tell us who is driving. Nothing is charged now."
        }
      />

      {/* Two columns on a laptop so the whole screen fits: who is driving, then the trip and the bill. */}
      <div className="mx-auto mt-9 grid w-full max-w-[28rem] gap-9 sm:mt-10 lg:max-w-[62rem] lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:items-start lg:gap-14">
        {/* The trip and the total: on top on a phone, on the right from a laptop up. */}
        <div className="min-w-0 space-y-5 lg:order-2">
          {paidHandoff !== null ? <PaidBookingNotice handoff={paidHandoff} /> : null}
          {summary(true)}
          <TotalWithBreakdown total={total} breakdown={<PriceBlock {...booking.priceBlockProps} className="rounded-none border-0 bg-transparent p-0 pt-2" />} />
        </div>

        <div className="min-w-0 space-y-6 lg:order-1">
          <div onBlur={booking.handleFormBlur}>
            <DetailsFields booking={booking} />
          </div>

          <PromoField booking={booking} />

          {rules.installmentsEnabled ? (
            <CheckboxRow id="wants-installments" checked={form.wantsInstallments} onChange={(checked) => form.set("wantsInstallments", checked)}>
              I&apos;d like to pay in installments. The team will set up the plan after the booking is confirmed.
            </CheckboxRow>
          ) : null}

          <div className="space-y-3" onBlur={booking.handleFormBlur}>
            <CheckboxRow
              id="agree-terms"
              checked={form.agreeTerms}
              onChange={(checked) => form.set("agreeTerms", checked)}
              required
              error={formProps.errorFor("agreeTerms")}
            >
              I agree to the rental terms and conditions and the privacy policy.
            </CheckboxRow>
            <CheckboxRow
              id="agree-charges"
              checked={form.agreeCharges}
              onChange={(checked) => form.set("agreeCharges", checked)}
              required
              error={formProps.errorFor("agreeCharges")}
            >
              I authorise charges after the rental for fuel, extra mileage, tolls, fines or damage, as in the rental agreement.
            </CheckboxRow>
            {rules.smsConsentRequired ? (
              <CheckboxRow id="sms-consent" checked={form.smsConsent} onChange={(checked) => form.set("smsConsent", checked)} optional>
                Text me booking updates. Message and data rates may apply; reply STOP to opt out.
              </CheckboxRow>
            ) : null}
          </div>

          <StepActions
            className="mt-2 max-w-none"
            onBack={() => go(noExtras ? "car" : "extras")}
            note={note}
            action={{
              label: rules.collectPaymentUpfront ? (total ? `Continue to payment, ${total}` : "Continue to payment") : "Send enquiry",
              onClick: checkout.onCheckout,
              disabled: block !== null,
            }}
          />
        </div>
      </div>
    </div>
  );
}

/** The total in one line, with every charge folded behind a link. */
function TotalWithBreakdown({ total, breakdown }: { total: string | null; breakdown: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] text-pv-muted-fg">Total</span>
        <span className="text-[22px] font-semibold tabular-nums tracking-[-0.02em] text-pv-fg">{total ?? "…"}</span>
      </div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(QUIET_LINK, "mt-1 text-[13px] text-pv-primary hover:text-pv-primary-hover")}
      >
        {open ? "Hide the breakdown" : "See what's included"}
      </button>
      {open ? <div className="mt-2">{breakdown}</div> : null}
    </div>
  );
}

type Booking = ReturnType<typeof useVehicleBooking>;

function Frame({ step, title, body, action }: { step: Step; title: string; body: string; action?: { label: string; onClick: () => void } }) {
  return (
    <>
      <div data-step={step}>
        <StepNotice title={title} body={body} action={action} />
      </div>
    </>
  );
}

function SummaryRow({ label, value, onChange }: { label: string; value: string; onChange?: () => void }) {
  return (
    <div className="flex items-baseline gap-3 py-3">
      <span className="w-14 shrink-0 text-[13px] text-pv-muted-fg">{label}</span>
      <span className="min-w-0 flex-1 text-[14.5px] text-pv-fg">{value}</span>
      {onChange ? (
        <button type="button" onClick={onChange} className={cn(QUIET_LINK, "shrink-0 text-[13px] text-pv-primary hover:text-pv-primary-hover")}>
          Change
        </button>
      ) : null}
    </div>
  );
}

function DetailsFields({ booking }: { booking: Booking }) {
  const { form, rules, formProps } = booking;
  const signedIn = useCustomerAuthStore((s) => !!s.membership?.customer?.email);
  const errorFor = formProps.errorFor;
  return (
    <section aria-label="Who is driving">
      <div className="grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-2">
        <TextField
          id="customer-name"
          label="Name on your licence"
          value={form.customerName}
          onChange={(value) => form.set("customerName", value)}
          placeholder="Jordan Miller"
          autoComplete="name"
          required
          error={errorFor("customerName")}
        />
        <TextField
          id="customer-email"
          label="Email"
          type="email"
          inputMode="email"
          value={form.customerEmail}
          onChange={(value) => form.set("customerEmail", value)}
          readOnly={signedIn}
          hint={signedIn ? "The email you are signed in with." : undefined}
          placeholder="you@example.com"
          autoComplete="email"
          required
          error={errorFor("customerEmail")}
        />
        <PhoneField
          id="customer-phone"
          label="Phone number"
          value={form.customerPhone}
          onChange={(value) => form.set("customerPhone", value)}
          required
          error={errorFor("customerPhone")}
        />
        <BirthDateField
          id="driver-dob"
          label="Date of birth"
          value={form.driverDOB}
          onChange={(value) => form.set("driverDOB", value)}
          required
          hint={`Drivers must be at least ${rules.minimumAge}.`}
          error={errorFor("driverDOB")}
        />
      </div>
    </section>
  );
}

/** A promo code, folded away behind one link until it is wanted. */
function PromoField({ booking }: { booking: Booking }) {
  const { form, promo, formatCurrency } = booking;
  const durationDiscount = booking.formProps.durationDiscount;
  const [open, setOpen] = useState(form.promoCode !== "" || promo.promo !== null);

  const applied = promo.promo ? (
    <p className="flex items-center gap-2 rounded-xl bg-pv-success-light px-3 py-2 text-xs font-medium text-pv-success">
      <Ticket aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0" />
      {promo.promo.code} applied, {describePromoDiscount(promo.promo, formatCurrency)} the rental.
    </p>
  ) : durationDiscount?.promo ? (
    <p className="flex items-center gap-2 rounded-xl bg-pv-success-light px-3 py-2 text-xs font-medium text-pv-success">
      <Ticket aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0" />
      Long-rental discount applied, {describePromoDiscount(durationDiscount.promo, formatCurrency)} the rental. A code you enter replaces it.
    </p>
  ) : null;

  if (!open) {
    return (
      <div className="space-y-2">
        {applied}
        <button type="button" onClick={() => setOpen(true)} className={cn(QUIET_LINK, "text-[13.5px] text-pv-primary hover:text-pv-primary-hover")}>
          Have a promo code?
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-end gap-3">
        <Input
          id="promo-code"
          value={form.promoCode}
          placeholder="Promo code"
          autoCapitalize="characters"
          spellCheck={false}
          disabled={promo.promo !== null}
          aria-label="Promo code"
          aria-invalid={promo.error ? true : undefined}
          onChange={(event) => form.set("promoCode", event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || promo.promo !== null) return;
            event.preventDefault();
            void promo.apply(form.promoCode);
          }}
          className={cn(FLOW_INPUT, "min-w-0 flex-1 uppercase placeholder:normal-case")}
        />
        {promo.promo ? (
          <button
            type="button"
            onClick={() => {
              promo.clear();
              form.set("promoCode", "");
            }}
            className="h-10 shrink-0 cursor-pointer rounded-full px-4 text-[14px] font-medium text-pv-muted-fg ring-1 ring-pv-fg/15 hover:text-pv-fg"
          >
            Clear
          </button>
        ) : (
          <button
            type="button"
            disabled={promo.isValidating || form.promoCode.trim() === ""}
            onClick={() => void promo.apply(form.promoCode)}
            className="inline-flex h-10 min-w-[84px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-pv-primary px-5 text-[14px] font-semibold text-pv-primary-fg hover:bg-pv-primary-hover disabled:cursor-not-allowed disabled:bg-pv-primary/25"
          >
            {promo.isValidating ? <Loader2 className="size-4 animate-spin" aria-label="Checking" /> : "Apply"}
          </button>
        )}
      </div>
      {applied}
      <FieldError message={promo.error ?? undefined} />
    </div>
  );
}

/** One extra: picture, name and price, and how many. */
function ExtraRow({
  extra,
  quantity,
  onChange,
  formatCurrency,
}: {
  extra: RentalExtra;
  quantity: number;
  onChange: (next: number) => void;
  formatCurrency: (amount: number) => string;
}) {
  const { cap, soldOut, shown, image, stock, billing } = describeExtra(extra, quantity);
  const added = shown > 0;
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-2xl border p-3.5 transition-colors duration-200 motion-reduce:transition-none",
        added ? "border-pv-primary bg-pv-primary/[0.05]" : "border-pv-fg/[0.09] bg-pv-card/70",
        soldOut && "opacity-60",
      )}
    >
      <span className="relative shrink-0">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" loading="lazy" className="size-12 rounded-xl border border-pv-border object-cover" />
        ) : (
          <span aria-hidden className="grid size-12 place-items-center rounded-xl bg-pv-tint text-pv-primary">
            <Package strokeWidth={1.75} className="size-5" />
          </span>
        )}
        {added ? (
          <span aria-hidden className="absolute -right-1.5 -top-1.5 grid size-[18px] place-items-center rounded-full bg-pv-primary text-pv-primary-fg ring-2 ring-pv-card">
            <Check strokeWidth={3} className="size-2.5" />
          </span>
        ) : null}
      </span>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[14px] font-semibold leading-snug text-pv-fg">{extra.name}</p>
        <p className="mt-0.5 text-[12px] leading-snug text-pv-muted-fg">
          {formatCurrency(extra.price)}
          {billing}
          {stock}
        </p>
      </div>
      <QuantityStepper label={extra.name} value={shown} max={cap} onChange={onChange} />
    </div>
  );
}
