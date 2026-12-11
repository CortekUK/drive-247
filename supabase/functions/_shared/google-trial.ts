/**
 * Google Ads "Trial started" (Neema's dev brief, 10 Dec 2026 v2): what the browser needs to send the
 * conversion, worked out by signup-provision on the run that created the trial and handed back in its
 * answer. The browser then does `gtag("set", "user_data", …)` and `gtag("event", "conversion", …)`
 * (apps/web/src/lib/google-ads.ts, trackGoogleTrialStarted).
 *
 *   value 1.0 USD, transaction_id = the Stripe subscription id (a refresh never counts twice)
 *   user_data: email, phone (E.164), first/last name, city, state code, country US, plain values
 *   (the tag hashes them); a field that is not known is left out, never sent blank
 *
 * Who it is sent for is decided by `googleTrialAllowed`. Pure and never throws.
 */

export interface GoogleTrialUserData {
  email?: string;
  phone_number?: string;
  address?: {
    first_name?: string;
    last_name?: string;
    city?: string;
    region?: string;
    country?: string;
  };
}

export interface GoogleTrialConversion {
  transactionId: string;
  value: number;
  currency: "USD";
  userData: GoogleTrialUserData;
  /** Sent only because Tag Assistant was connected (a team test), see `googleTrialAllowed`. */
  debug?: true;
}

const US_STATES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO",
  connecticut: "CT", delaware: "DE", "district of columbia": "DC", florida: "FL", georgia: "GA",
  hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY",
  louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH",
  "new jersey": "NJ", "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND",
  ohio: "OH", oklahoma: "OK", oregon: "OR", pennsylvania: "PA", "rhode island": "RI",
  "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT",
  virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
  "puerto rico": "PR",
};
const US_CODES = new Set(Object.values(US_STATES));

function stateCode(raw: string): string | undefined {
  const t = raw.replace(/\./g, "").trim().toLowerCase();
  if (!t) return undefined;
  if (t.length === 2 && US_CODES.has(t.toUpperCase())) return t.toUpperCase();
  return US_STATES[t];
}

/**
 * "City and state" is free text ("Miami, FL", "Miami FL", "Austin, Texas", "Miami, FL, USA").
 * A US state is recognised by code or full name at the end; anything else gives no address.
 */
export function parseCityState(raw: string | null | undefined): { city?: string; region?: string } {
  let text = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!text) return {};
  text = text.replace(/[,\s]+(usa|us|u\.s\.a?\.?|united states( of america)?)$/i, "").trim();
  const comma = text.lastIndexOf(",");
  if (comma > 0) {
    const region = stateCode(text.slice(comma + 1));
    const city = text.slice(0, comma).trim();
    return region ? { ...(city ? { city } : {}), region } : {};
  }
  // No comma: the state is the last one, two or three words ("Miami FL", "Raleigh North Carolina").
  const words = text.split(" ");
  for (let n = Math.min(3, words.length - 1); n >= 1; n--) {
    const region = stateCode(words.slice(-n).join(" "));
    if (region) return { city: words.slice(0, -n).join(" "), region };
  }
  return {};
}

/** E.164 with the "+". US numbers typed without a country code get +1; anything unclear is left out. */
export function phoneE164(raw: string | null | undefined): string | undefined {
  const text = String(raw ?? "").trim();
  if (!text) return undefined;
  const digits = text.replace(/\D/g, "");
  if (text.startsWith("+")) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : undefined;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return undefined;
}

export function splitName(fullName: string | null | undefined): { first_name?: string; last_name?: string } {
  const parts = String(fullName ?? "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!parts.length) return {};
  if (parts.length === 1) return { first_name: parts[0] };
  return { first_name: parts[0], last_name: parts.slice(1).join(" ") };
}

export function googleTrialConversion(input: {
  subscriptionId: string;
  email?: string | null;
  fullName?: string | null;
  phone?: string | null;
  cityState?: string | null;
  debug?: boolean;
}): GoogleTrialConversion {
  const email = String(input.email ?? "").trim().toLowerCase();
  const phone = phoneE164(input.phone);
  const place = parseCityState(input.cityState);
  const address = {
    ...splitName(input.fullName),
    ...(place.city ? { city: place.city } : {}),
    ...(place.region ? { region: place.region, country: "US" } : {}),
  };
  return {
    transactionId: input.subscriptionId,
    value: 1.0,
    currency: "USD",
    userData: {
      ...(email ? { email } : {}),
      ...(phone ? { phone_number: phone } : {}),
      ...(Object.keys(address).length ? { address } : {}),
    },
    ...(input.debug ? { debug: true as const } : {}),
  };
}

/**
 * Who "Trial started" is sent for:
 *  - a real signup: the run that created the trial counted it (live Stripe, not a rehearsal), the
 *    email is not a team/QA one, and the visitor did not opt out of ad sharing;
 *  - a test while Tag Assistant is connected (the browser says `tagDebug`), so a team member can
 *    check the wiring without a real card. Neema marks that one as a test in Google Ads.
 * An opt-out always wins.
 */
export function googleTrialAllowed(input: {
  counted: boolean;
  teamTestEmail: boolean;
  optedOut: boolean;
  tagDebug: boolean;
}): "real" | "debug" | null {
  if (input.optedOut) return null;
  if (input.counted && !input.teamTestEmail) return "real";
  if (input.tagDebug) return "debug";
  return null;
}
