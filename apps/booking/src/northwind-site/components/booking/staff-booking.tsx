"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * Who is making the booking: the customer, or staff for them.
 *
 * The customer's booking page and the portal's New Rental are the same screens.
 * With no provider it is the customer's, so nothing on the booking site changes.
 * The portal puts this provider around the same screens, and then:
 *
 *   - the customer is picked, never typed, and their record is left alone
 *   - any time from today on can be picked, and blocked dates do not count
 *   - the email code is skipped: after paying, staff land on the rental
 */
export interface PickedCustomer {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
}

export interface StaffBooking {
  customer: PickedCustomer | null;
  /** What stands where a customer types their email, name and phone. */
  details: (error: string | undefined) => ReactNode;
  /** The company's own rental terms, on its booking site. */
  termsUrl: string;
  onClose: () => void;
  /** `notice`: a line to show on the rental page, for a payment that was not a card. */
  onPaid: (rentalId: string, notice?: string) => void;
  /** The company takes cash for now: no card form and no payment link. */
  cashOnly?: boolean;
  /** Opens payment setup. Left out for staff who cannot connect payments. */
  onSetUpPayments?: () => void;
}

const StaffBookingContext = createContext<StaffBooking | null>(null);

export const StaffBookingProvider = StaffBookingContext.Provider;

/** Null on the customer's own booking page. */
export const useStaffBooking = () => useContext(StaffBookingContext);
