// Booking requests: a company that takes cash for now (feat-030, spec 06).
//
// The customer picks a car on the company's website and sends a request; the
// company accepts or declines it, and is paid by hand at pickup. Nothing new is
// stored for it. A request IS a rental whose payment plan says "paid in person"
// and that no staff member made: only the website writes that pair, and only for
// a company on cash. `hold_expires_at` on the plan is when the answer is due, and
// it is written when the customer has proved their email, so it also means "sent".
//
// Plain sums and no imports, so Vitest runs this very file.

export interface CashFacts {
  cash_payments_since?: string | null;
  payment_provider?: string | null;
  stripe_onboarding_complete?: boolean | null;
  stripe_account_status?: string | null;
  own_stripe_account_id?: string | null;
  own_stripe_test_account_id?: string | null;
}

/** What `onCash` needs from `tenants`. */
export const CASH_COLUMNS =
  "cash_payments_since, payment_provider, stripe_onboarding_complete, stripe_account_status, own_stripe_account_id, own_stripe_test_account_id";

/**
 * Does this company take cash for now? It chose to, and it still has no Stripe or
 * Square that works. The portal answers the same question with the same rule
 * (`isRentalCreationBlocked` and `takingCash`); an eval holds the two together.
 * `squareLinked` undefined means it could not be read: then it counts as linked.
 */
export function onCash(company: CashFacts | null | undefined, squareLinked?: boolean): boolean {
  if (!company?.cash_payments_since) return false;
  if (company.payment_provider === "square") return squareLinked === false;
  if (company.own_stripe_account_id || company.own_stripe_test_account_id) return false;
  return !(company.stripe_onboarding_complete && company.stripe_account_status === "active");
}

/** A Square account that is not disconnected, with a place that takes cards. */
export const squareIsLinked = (rows: ReadonlyArray<{ status: string | null; location_id: string | null }>): boolean =>
  rows.some((row) => row.status !== "revoked" && !!row.location_id);

export interface RequestFacts {
  payWay: string | null;
  madeByStaff: boolean;
  /** When the company's answer is due. Null until the customer has proved their email. */
  answerBy: string | null;
  /** Staff changed the price before it was paid: the database blanks the plan and its `answerBy`. */
  repriced?: boolean;
  status: string | null;
  approvalStatus: string | null;
  paymentStatus: string | null;
}

/**
 * unsent    the customer has not typed the email code yet
 * waiting   sent: the company has to answer
 * accepted  the company said yes, or has already taken the money
 * over      declined, taken back, run out, or past pickup
 * null      not a website request at all
 */
export type RequestState = "unsent" | "waiting" | "accepted" | "over";

export function requestState(r: RequestFacts): RequestState | null {
  if (r.payWay !== "person" || r.madeByStaff) return null;
  if (r.status !== "Pending") return "over";
  if (r.approvalStatus === "approved" || (r.paymentStatus ?? "pending") !== "pending") return "accepted";
  // A price staff changed is a request staff have in hand, whatever became of its answer time.
  return r.answerBy || r.repriced ? "waiting" : "unsent";
}

/**
 * A payment row in one of these is money the company holds. Then the request cannot be taken
 * back, declined or run out: the rental is cancelled instead, which says what happens to the money.
 */
export const MONEY_TAKEN = ["Applied", "Partial", "Completed", "Credit"];

/** An email nobody proves holds the car no longer than an unpaid card form does. */
export const UNSENT_MINUTES = 30;

export const unsentHasRunOut = (createdMs: number, nowMs: number): boolean => nowMs - createdMs >= UNSENT_MINUTES * 60_000;

/**
 * May the website cancel or reuse this unpaid booking by itself? A rental that is
 * paid in person is somebody's real booking once it is sent, accepted or made by staff.
 */
export function siteMayTouch(r: Omit<RequestFacts, "status" | "paymentStatus">): boolean {
  if (r.payWay !== "person") return true;
  return !r.madeByStaff && !r.answerBy && !r.repriced && r.approvalStatus !== "approved";
}
