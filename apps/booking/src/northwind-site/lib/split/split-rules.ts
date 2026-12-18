// Split payments (feat-033). The sums live ONCE in supabase/functions/_shared;
// this file only hands them to the booking site and the portal, and turns a
// quote into the numbers they need.
import type { QuoteResult } from "@nw/lib/quote/types";

import { amountToCents, buildSchedule, daysBetween, type SplitSchedule } from "../../../../../../supabase/functions/_shared/split-payments-rules";

export * from "../../../../../../supabase/functions/_shared/split-payments-rules";

/**
 * The payments of a booking, from its quote. What is split is the rental price
 * and its tax; every other line of the quote is taken with the first payment.
 * `everyDays` null is paying everything at once.
 */
export function scheduleFromQuote(
  quote: QuoteResult,
  trip: { pickupDate: string; dropoffDate: string },
  everyDays: number | null,
  today: string,
): SplitSchedule {
  const rentalCents = amountToCents(quote.discountedVehicleTotal);
  const taxCents = amountToCents(quote.taxAmount);
  const depositCents = amountToCents(quote.chargedSecurityDeposit);
  return buildSchedule({
    startDate: trip.pickupDate,
    days: Math.max(daysBetween(trip.pickupDate, trip.dropoffDate), 0),
    everyDays,
    rentalCents,
    taxCents,
    // Whatever is left of the total is taken once, so the parts always add up to the quote.
    oneOffCents: quote.grandTotalCents - rentalCents - taxCents - depositCents,
    depositCents,
    today,
  });
}

/** The plan as `v2_bill_rental` reads it. */
export function planForBilling(schedule: SplitSchedule, extra: { payWay: "card" | "person" | "link" }) {
  return {
    every_days: schedule.everyDays,
    pay_way: extra.payWay,
    daily_rate: schedule.dailyRateCents / 100,
    first_total: schedule.firstTotalCents / 100,
    periods: schedule.periods.map((p) => ({
      seq: p.seq,
      start: p.start,
      end: p.end,
      charge_on: p.chargeOn,
      rental: p.rentalCents / 100,
      tax: p.taxCents / 100,
    })),
  };
}
