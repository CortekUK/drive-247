"use client";

/**
 * Cars the booking site is not showing because a date has passed.
 *
 * The site leaves out a car whose inspection or registration date is behind us
 * (`certificatesExpired` in apps/booking/src/northwind-site/lib/vehicles/sellable.ts;
 * the two must agree). The list still called it "Available", so an owner could not
 * know why a car had stopped getting bookings.
 */

import Link from "next/link";
import { EyeOff } from "lucide-react";
import { fmtDate } from "@/components/rentals-v2/rental-detail/_kit";
import { vehicleHref } from "./vehicle-view";

type Dated = {
  id: string;
  make?: string | null;
  model?: string | null;
  reg?: string | null;
  mot_due_date?: string | null;
  tax_due_date?: string | null;
  is_disposed?: boolean | null;
  is_paused?: boolean | null;
};

/** "inspection date passed Oct 12, 2026", or null when the website shows the car. */
export function hiddenBecause(car: Dated, today: string): string | null {
  // Retired and paused cars are off the site because the owner said so.
  if (car.is_disposed || car.is_paused) return null;
  const passed = (d: string | null | undefined) => (d && d.slice(0, 10) < today ? d.slice(0, 10) : null);
  const inspection = passed(car.mot_due_date);
  if (inspection) return `inspection date passed ${fmtDate(inspection)}`;
  const registration = passed(car.tax_due_date);
  return registration ? `registration date passed ${fmtDate(registration)}` : null;
}

const SHOWN = 3;

export function HiddenFromWebsite({ cars, today }: { cars: Dated[]; today: string }) {
  const hidden = cars.map((car) => ({ car, why: hiddenBecause(car, today) })).filter((x) => x.why !== null);
  if (hidden.length === 0) return null;
  const more = hidden.length - SHOWN;
  return (
    <div className="flex items-start gap-3 rounded-2xl border bg-card px-4 py-3 text-sm" data-hidden-from-website>
      <EyeOff aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
      <div className="min-w-0">
        <p className="font-medium">
          {hidden.length === 1 ? "1 car is" : `${hidden.length} cars are`} hidden from your website
        </p>
        <ul className="mt-1 space-y-0.5 text-muted-foreground">
          {hidden.slice(0, SHOWN).map(({ car, why }) => (
            <li key={car.id}>
              <Link href={vehicleHref(car.id, "details", "service")} className="font-medium text-foreground underline-offset-2 hover:underline">
                {[car.make, car.model].filter(Boolean).join(" ") || car.reg}
              </Link>
              {car.reg ? ` (${car.reg})` : ""}: {why}
            </li>
          ))}
          {more > 0 ? <li>and {more} more, marked in the list below</li> : null}
        </ul>
        <p className="mt-1 text-muted-foreground">Put in the new date and the car shows again.</p>
      </div>
    </div>
  );
}
