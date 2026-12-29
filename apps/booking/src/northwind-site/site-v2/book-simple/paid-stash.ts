"use client";

/**
 * What this tab knows about a booking being paid for (feat-025).
 *
 * `pending` is written just before the card is charged, so a trip to the bank's
 * own page and back still knows which booking it was. `paid` is written once the
 * money moved: while it is there, /booking shows the code screen and never a
 * card form, whatever the address says. It proves nothing to the server.
 */
export interface PaidBooking {
  rentalId: string;
  rentalNumber: string | null;
  /** Opens this one booking: what the code and "wrong email" are asked for with. */
  token: string | null;
  email: string;
  vehicleName: string;
  amountLabel: string;
  /** Taken, but the bank has not settled it yet. */
  settling: boolean;
  /** The code was right: only the list is left to show. */
  confirmed: boolean;
  /** Nothing was paid: a request the company still has to accept (feat-030, spec 06). */
  request?: boolean;
  /** Staff only: what to tell them on the rental page (paid in person, link emailed). */
  notice?: string;
}

const KEYS = { pending: "drive247.simple-booking.pending", paid: "drive247.simple-booking.paid" } as const;
const DRAFT_KEY = "drive247.simple-booking.draft";

export function readBooking(kind: keyof typeof KEYS): PaidBooking | null {
  try {
    const raw = window.sessionStorage.getItem(KEYS[kind]);
    const parsed = raw ? (JSON.parse(raw) as Partial<PaidBooking>) : null;
    if (!parsed || typeof parsed.rentalId !== "string" || typeof parsed.email !== "string") return null;
    // Kept 30 minutes: long enough for the bank's page and the email code, not
    // so long that the tab is stuck on an old booking.
    const at = (parsed as { savedAt?: number }).savedAt;
    if (typeof at === "number" && Date.now() - at > 30 * 60_000) {
      window.sessionStorage.removeItem(KEYS[kind]);
      return null;
    }
    return parsed as PaidBooking;
  } catch {
    return null;
  }
}

export function writeBooking(kind: keyof typeof KEYS, value: PaidBooking | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(KEYS[kind]);
    else window.sessionStorage.setItem(KEYS[kind], JSON.stringify({ ...value, savedAt: Date.now() }));
  } catch {
    // Storage blocked: the screens still work, a reload just forgets.
  }
}

/** The unpaid booking this tab made: it holds the car for this customer, not against them. */
interface Draft {
  rentalId: string;
  vehicleId: string;
  /** The connection dropped while paying: the money may have moved, so it is never let go. */
  unsure?: boolean;
}

export function readDraft(): Draft | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    const parsed = raw ? (JSON.parse(raw) as { rentalId?: unknown; vehicleId?: unknown; unsure?: unknown }) : null;
    return parsed && typeof parsed.rentalId === "string" && typeof parsed.vehicleId === "string"
      ? { rentalId: parsed.rentalId, vehicleId: parsed.vehicleId, unsure: parsed.unsure === true }
      : null;
  } catch {
    return null;
  }
}

export function writeDraft(value: Draft | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(DRAFT_KEY);
    else window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(value));
  } catch {
    // As above.
  }
}
