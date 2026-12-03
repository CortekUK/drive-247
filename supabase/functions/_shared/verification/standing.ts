// feat-003 (spec 13): may a booking skip the licence check? One rule for the portal's rental screen and
// the booking site's documents page.
// No imports: the portal keeps a byte-for-byte copy (apps/portal/src/lib/verification-v2/standing.ts),
// and evals/13-verified-once.mjs fails if the two differ.

export type Standing =
  | "verified"          // verified, and the licence is valid on the day asked about: skip the check
  | "licence_expired"   // was verified, but the licence on file has run out: check again
  | "expiry_unknown"    // was verified, but no expiry date is on file: check again
  | "under_review"      // the renter has done the check; staff are to look at it
  | "in_progress"       // a check has been sent or started and is not finished
  | "failed"            // the last check failed
  | "not_verified";     // never checked, or the last link ended

export interface StandingAnswer {
  standing: Standing;
  /** True only for "verified": the booking may go straight to its next step. */
  canSkip: boolean;
  /** One plain sentence for the screen. */
  reason: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const day = (v: string | null | undefined) => (v && ISO.test(v.slice(0, 10)) ? v.slice(0, 10) : null);

/**
 * @param status  customers.verification_status
 * @param expiry  customers.licence_expiry_date (YYYY-MM-DD), read off the licence or typed
 * @param onDay   the day the licence must still be valid on (YYYY-MM-DD); today when not given
 */
export function verificationStanding(
  status: string | null | undefined,
  expiry: string | null | undefined,
  onDay?: string | null,
): StandingAnswer {
  const on = day(onDay) ?? new Date().toISOString().slice(0, 10);
  const exp = day(expiry);
  switch (status) {
    case "verified":
      if (!exp) return { standing: "expiry_unknown", canSkip: false, reason: "No licence expiry date is on file. The licence has to be checked again." };
      if (exp < on) return { standing: "licence_expired", canSkip: false, reason: `The licence on file expired on ${exp}. The licence has to be checked again.` };
      return { standing: "verified", canSkip: true, reason: `Verified. The licence is valid until ${exp}.` };
    case "needs_review":
      return { standing: "under_review", canSkip: false, reason: "The check is done and needs a look from staff." };
    case "link_sent":
    case "in_progress":
      return { standing: "in_progress", canSkip: false, reason: "A check has been sent and is not finished yet." };
    case "failed":
      return { standing: "failed", canSkip: false, reason: "The last check failed. The licence has to be checked again." };
    default:
      return { standing: "not_verified", canSkip: false, reason: "Not verified yet. The licence has to be checked." };
  }
}
