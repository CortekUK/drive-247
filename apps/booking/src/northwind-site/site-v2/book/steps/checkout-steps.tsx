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
import {
  CheckboxRow,
  FIELD_INPUT_CLASS,
  FieldError,
  NativeDateField,
  QuantityStepper,
  TextField,
} from "@nw/site-v2/booking/field-primitives";
import { PaymentPanel } from "@nw/site-v2/booking/payment-panel";
import { PaidBookingNotice } from "@nw/site-v2/booking/vehicle-booking-page";

import { StepBar, StepHeading, StepNotice, StepProgress, type Step } from "./step-shell";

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
      <>
        <StepProgress step={step} />
        <div className="mx-auto mt-10 w-full max-w-xl space-y-4" aria-busy aria-label="Loading">
          <Skeleton className="mx-auto h-10 w-2/3 rounded-xl bg-pv-muted" />
          <Skeleton className="h-24 w-full rounded-2xl bg-pv-muted" />
          <Skeleton className="h-24 w-full rounded-2xl bg-pv-muted" />
        </div>
      </>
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
      <span className="block truncate font-semibold text-pv-fg">{vehicle.displayName}</span>
      <span className="block truncate">
        {quote.ready ? `${formatCurrency(quote.grandTotal)} total` : "Working out the price"}
      </span>
    </>
  );

  if (step === "extras") {
    const extras = formProps.extras;
    const mileage = quote.unlimitedMileage.available;
    return (
      <>
        <StepProgress step="extras" />
        <div key="extras" className="qb-screen">
          <StepHeading title="Anything else?" lead="Add what you'd like ready with the car. You can skip this." />
          <div className="mx-auto mt-8 w-full max-w-xl space-y-3 sm:mt-10">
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
              <div className={cn("rounded-2xl border p-4", form.addUnlimitedMileage ? "border-pv-primary bg-pv-tint" : "border-pv-border bg-pv-card")}>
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
        </div>
        <StepBar onBack={() => go("car")} summary={carLine} action={{ label: "Continue", onClick: () => go("pay") }} />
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

  return (
    <>
      <StepProgress step="pay" />
      <div key="pay" className="qb-screen">
        <StepHeading
          title={rules.collectPaymentUpfront ? "Your details and payment" : "Your details"}
          lead={
            rules.collectPaymentUpfront
              ? "Check your trip, tell us who is driving, then pay by card."
              : "Check your trip and tell us who is driving. Nothing is charged now."
          }
        />

        <div className="mx-auto mt-8 w-full max-w-xl space-y-5 sm:mt-10">
          {paidHandoff !== null ? <PaidBookingNotice handoff={paidHandoff} /> : null}

          <section className="divide-y divide-pv-border rounded-2xl border border-pv-border bg-pv-card">
            <SummaryRow label="Car" value={vehicle.displayName} onChange={() => go("car")} />
            <SummaryRow label="When" value={dates ?? "Not chosen yet"} onChange={() => go("when")} />
            <SummaryRow label="Where" value={where ?? "Not chosen yet"} onChange={() => go("where")} />
          </section>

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

          <PriceBlock {...booking.priceBlockProps} />
        </div>
      </div>

      {paymentOpen ? null : (
        <StepBar
          onBack={() => go(noExtras ? "car" : "extras")}
          summary={
            <>
              <span className="block text-[11px]">Total</span>
              <span className="block text-[17px] font-bold tabular-nums text-pv-fg">{quote.ready ? formatCurrency(quote.grandTotal) : "—"}</span>
            </>
          }
          note={note}
          action={{
            label: rules.collectPaymentUpfront ? "Go to payment" : "Send enquiry",
            onClick: checkout.onCheckout,
            disabled: block !== null,
          }}
        />
      )}

      <PaymentPanel {...booking.paymentPanelProps} />
    </>
  );
}

type Booking = ReturnType<typeof useVehicleBooking>;

function Frame({ step, title, body, action }: { step: Step; title: string; body: string; action?: { label: string; onClick: () => void } }) {
  return (
    <>
      <StepProgress step={step} />
      <div className="mt-10">
        <StepNotice title={title} body={body} action={action} />
      </div>
    </>
  );
}

function SummaryRow({ label, value, onChange }: { label: string; value: string; onChange: () => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="w-14 shrink-0 text-[12px] font-medium text-pv-muted-fg">{label}</span>
      <span className="min-w-0 flex-1 text-[14px] font-medium text-pv-fg">{value}</span>
      <button type="button" onClick={onChange} className="shrink-0 cursor-pointer rounded-full px-2 py-1 text-[13px] font-semibold text-pv-link hover:underline">
        Change
      </button>
    </div>
  );
}

function DetailsFields({ booking }: { booking: Booking }) {
  const { form, rules, formProps } = booking;
  const signedIn = useCustomerAuthStore((s) => !!s.membership?.customer?.email);
  const errorFor = formProps.errorFor;
  return (
    <section className="space-y-4">
      <h2 className="text-[15px] font-semibold text-pv-fg">Who is driving</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField
          id="customer-name"
          label="Full name"
          value={form.customerName}
          onChange={(value) => form.set("customerName", value)}
          placeholder="As on your licence"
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
        <TextField
          id="customer-phone"
          label="Phone"
          type="tel"
          inputMode="tel"
          value={form.customerPhone}
          onChange={(value) => form.set("customerPhone", value)}
          placeholder="+1 555 000 0000"
          autoComplete="tel"
          required
          error={errorFor("customerPhone")}
        />
        <NativeDateField
          id="driver-dob"
          label="Date of birth"
          value={form.driverDOB}
          onChange={(value) => form.set("driverDOB", value)}
          autoComplete="bday"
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
        <button type="button" onClick={() => setOpen(true)} className="cursor-pointer text-[13px] font-semibold text-pv-link hover:underline">
          Have a promo code?
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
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
          className={cn(FIELD_INPUT_CLASS, "min-w-0 flex-1 uppercase placeholder:normal-case")}
        />
        {promo.promo ? (
          <button
            type="button"
            onClick={() => {
              promo.clear();
              form.set("promoCode", "");
            }}
            className="h-11 shrink-0 cursor-pointer rounded-full bg-pv-muted px-5 text-[14px] font-semibold text-pv-fg hover:bg-pv-tint"
          >
            Clear
          </button>
        ) : (
          <button
            type="button"
            disabled={promo.isValidating || form.promoCode.trim() === ""}
            onClick={() => void promo.apply(form.promoCode)}
            className="inline-flex h-11 min-w-[88px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-pv-muted px-5 text-[14px] font-semibold text-pv-fg hover:bg-pv-tint disabled:cursor-not-allowed disabled:opacity-50"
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
        added ? "border-pv-primary bg-pv-tint" : "border-pv-border bg-pv-card",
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
