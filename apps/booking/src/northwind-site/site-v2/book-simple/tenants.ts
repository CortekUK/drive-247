/**
 * Who gets the simple booking (feat-025). Northwind only, until Ghulam says
 * otherwise. Being on the v2 site is NOT the test: about 22 real companies are.
 * The edge function `simple-booking` keeps the same list.
 */
const SIMPLE_BOOKING_SLUGS: readonly string[] = ["northwind"];

export const isSimpleBookingTenant = (slug: string | null | undefined): boolean =>
  !!slug && SIMPLE_BOOKING_SLUGS.includes(slug);
