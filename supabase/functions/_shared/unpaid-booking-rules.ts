// When does an unpaid website booking let go of its car? (feat-045)
//
// The booking site saves the rental before the card is asked, so the car is held
// while the customer pays. If their phone or browser dies on the bank's page,
// nobody comes back to cancel it. These are the only bookings that may be let go
// by themselves. Plain sums and no imports, so Vitest runs this very file.

/** An unpaid website booking holds its car this long after the last try to pay. */
export const UNPAID_HOLD_MINUTES = 30;

/** Older than this is left for staff: the job never sweeps through history. */
export const UNPAID_MAX_AGE_HOURS = 24;

export interface UnpaidBooking {
  status: string;
  paymentStatus: string;
  approvalStatus: string | null;
  createdMs: number;
  /** The rental's payment plan: `draft` until the first payment is in. */
  plan: { status: string; payWay: string | null; madeByStaff: boolean };
  /** Square charges inside one request, so there is no open card form to ask about. */
  onSquare: boolean;
  payments: UnpaidPayment[];
}

export interface UnpaidPayment {
  status: string;
  paidAt: string | null;
  bookingSource: string | null;
  provider: string;
  createdMs: number;
  /** The embedded card form's charge, when there is one. */
  cardForm: boolean;
  /** A Stripe page (an emailed link). It has its own, longer life. */
  hostedPage: boolean;
}

/** A payment that ended without money: it holds nothing and says nothing. */
const dead = (p: UnpaidPayment) => p.status === "Reversed" && p.paidAt === null;

/** The customer's own card form, opened and never paid. */
export const isOpenCardForm = (p: UnpaidPayment) =>
  p.status === "Pending" && p.paidAt === null && p.bookingSource === "website" && p.provider === "stripe" && p.cardForm && !p.hostedPage;

/** From what is stored: may this booking be let go now? The charge itself is asked at Stripe after this. */
export function mayLetGo(b: UnpaidBooking, nowMs: number): boolean {
  if (b.status !== "Pending" || b.paymentStatus !== "pending") return false;
  // Staff have taken it on.
  if ((b.approvalStatus ?? "pending") !== "pending") return false;
  // Only the site's own bookings, paid by card. Staff's bookings, links and cash have their own rules.
  if (b.plan.status !== "draft" || b.plan.payWay !== "card" || b.plan.madeByStaff) return false;
  if (b.onSquare) return false;
  // Any other payment on it means money came in, or somebody is arranging it.
  if (!b.payments.every((p) => dead(p) || isOpenCardForm(p))) return false;
  if (nowMs - b.createdMs > UNPAID_MAX_AGE_HOURS * 3_600_000) return false;
  return waitedLongEnough([b.createdMs, ...b.payments.map((p) => p.createdMs)], nowMs);
}

/** 30 minutes since the last sign of the customer. */
export function waitedLongEnough(signsMs: number[], nowMs: number): boolean {
  return nowMs - Math.max(...signsMs) >= UNPAID_HOLD_MINUTES * 60_000;
}

/** Money that is in, on its way, or held: never cancelled. Anything not known counts as that too. */
export function chargeIsUnpaid(stripeStatus: string): boolean {
  return ["requires_payment_method", "requires_confirmation", "requires_action", "canceled"].includes(stripeStatus);
}
