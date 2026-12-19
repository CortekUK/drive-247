"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";

import { useTenant } from "@nw/contexts/TenantContext";
import { useTenantBranding } from "@nw/hooks/use-tenant-branding";
import { openingRate, RATE_PERIOD_EACH } from "@nw/components/fleet/fleet-vehicle";
import { mileageFacts } from "@nw/lib/booking/mileage-facts";
import { cn } from "@nw/lib/utils";
import { PvDialogContent } from "@nw/portal-v2/dialog";
import { VehicleGallery } from "@nw/site-v2/booking/vehicle-gallery";

import { PRIMARY_BUTTON } from "../book/steps/step-shell";
import { depositOf, rentalPrice, type CarItem } from "./choose-screen";

/** One car's details. A line with nothing saved is left out. */
export function CarDialog({ car, tripLabel, selected, hasDates, minimumAge, onSelect, onPickDates, onClose }: {
  car: CarItem | null;
  /** "Sun 3 Jan to Wed 6 Jan (3 days)" */
  tripLabel: string;
  selected: boolean;
  hasDates: boolean;
  minimumAge: number;
  onSelect: () => void;
  onPickDates: () => void;
  onClose: () => void;
}) {
  const { formatCurrency } = useTenantBranding();
  const { tenant } = useTenant();
  const rate = car ? openingRate(car.fleet) : null;
  return (
    <DialogPrimitive.Root open={car !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      {car ? (
        <PvDialogContent
          variant="site"
          aria-describedby={undefined}
          className="max-h-[92dvh] gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-[34rem] sm:rounded-3xl sm:p-0"
        >
          {/* Fits without scrolling on a normal window; a very short one can still be swiped. */}
          <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {car.vehicle.images.length > 0 ? (
              <VehicleGallery images={car.vehicle.images} alt={car.fleet.name} variant="inset" className="[&_img]:sm:max-h-[38dvh]" />
            ) : null}
            <div className="p-5 sm:px-6">
              <DialogPrimitive.Title className="text-[21px] font-semibold tracking-[-0.02em] text-pv-fg">{car.fleet.name}</DialogPrimitive.Title>
              <p className="mt-1 text-[14px] text-pv-muted-fg">
                {[...new Set([car.fleet.year, car.fleet.categoryLabel, car.fleet.fuelType, car.fleet.colour].filter(Boolean))].join(" · ")}
              </p>
              {car.fleet.description ? <p className="mt-3 text-pretty text-[14px] leading-relaxed text-pv-fg/80">{car.fleet.description}</p> : null}
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                {mileageFacts(car.vehicle, tenant?.distance_unit ?? null, formatCurrency).map((fact) => (
                  <Fact key={fact.label} label={fact.label} value={fact.value} />
                ))}
                {car.quote && (car.quote.chargedSecurityDeposit > 0 || car.quote.depositHeldAmount > 0) ? (
                  <Fact
                    label="Deposit"
                    value={
                      car.quote.chargedSecurityDeposit > 0
                        ? `${formatCurrency(car.quote.chargedSecurityDeposit)}, charged and refunded after`
                        : `${formatCurrency(car.quote.depositHeldAmount)}, ${tenant?.payment_provider === "square" ? "refundable, at pickup" : "held and released"}`
                    }
                  />
                ) : null}
                <Fact label="Minimum age" value={String(minimumAge)} />
              </dl>
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-pv-border px-5 py-4 sm:px-6">
            <div className="min-w-0">
              <p className="text-[20px] font-semibold tabular-nums tracking-[-0.02em] text-pv-fg">
                {car.quote ? `${formatCurrency(rentalPrice(car.quote))} total` : rate ? `${formatCurrency(rate.amount)} ${RATE_PERIOD_EACH[rate.period]}` : null}
              </p>
              {car.quote && depositOf(car.quote) > 0 ? <p className="text-[13px] tabular-nums text-pv-muted-fg">+ {formatCurrency(depositOf(car.quote))} refundable deposit</p> : null}
              {car.quote ? <p className="truncate text-[13px] text-pv-muted-fg">{tripLabel}</p> : null}
            </div>
            <button type="button" onClick={hasDates ? onSelect : onPickDates} disabled={hasDates && selected} className={cn(PRIMARY_BUTTON, "w-auto shrink-0")}>
              {!hasDates ? "Pick your dates" : selected ? "Selected" : "Select car"}
            </button>
          </div>
        </PvDialogContent>
      ) : null}
    </DialogPrimitive.Root>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12.5px] text-pv-muted-fg">{label}</dt>
      <dd className="mt-0.5 text-[14px] font-medium text-pv-fg">{value}</dd>
    </div>
  );
}
