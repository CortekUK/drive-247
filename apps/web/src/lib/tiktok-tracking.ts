/**
 * TikTok ads tracking, browser side (Neema, 2026-12-07).
 *
 * The pixel itself is loaded in app/layout.tsx, on the live site only, and
 * counts a page view there. This file sends the two signup events next to
 * Meta's (lib/meta-tracking.ts): `CompleteRegistration` once an account
 * exists, and `StartTrial` once its trial has started.
 *
 * There is no server copy yet (TikTok's Events API is not set up), so each
 * event is sent from the browser only. The event id is the same one Meta gets,
 * so a server copy added later is counted as the same event.
 *
 * Every function here is browser-only and never throws: tracking must not be
 * able to break the page or the signup.
 */

export const TIKTOK_PIXEL_ID = "DCBDRR3C77U6K0A49K0G";

const SENT_KEY_PREFIX = "d247_tiktok_sent:";

interface Ttq {
  identify: (who: Record<string, string>) => void;
  track: (event: string, params?: Record<string, unknown>, options?: { event_id: string }) => void;
}

function ttq(): Ttq | null {
  if (typeof window === "undefined") return null;
  const pixel = (window as unknown as { ttq?: Ttq }).ttq;
  return pixel && typeof pixel.track === "function" ? pixel : null;
}

/** TikTok matches on SHA-256 of the lowercased value. Nothing readable leaves the page. */
async function sha256(value: string): Promise<string | null> {
  try {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

/** One pixel event, once per event id on this browser, with the account handed over for matching. */
function sendOnce(
  eventName: string,
  input: { eventId: string; userId: string; email: string },
  params: Record<string, unknown> = {},
): void {
  try {
    const pixel = ttq();
    if (!pixel) return;
    const sentKey = `${SENT_KEY_PREFIX}${input.eventId}`;
    try {
      if (window.localStorage.getItem(sentKey)) return;
      window.localStorage.setItem(sentKey, "1");
    } catch {
      /* storage blocked: TikTok still deduplicates on the event id */
    }
    const email = input.email.trim().toLowerCase();
    void Promise.all([email ? sha256(email) : null, sha256(input.userId)])
      .then(([emailHash, idHash]) => {
        const who: Record<string, string> = {};
        if (emailHash) who.email = emailHash;
        if (idHash) who.external_id = idHash;
        if (Object.keys(who).length) pixel.identify(who);
        pixel.track(eventName, params, { event_id: input.eventId });
      })
      .catch(() => {
        /* never let tracking break the signup */
      });
  } catch {
    /* never let tracking break the signup */
  }
}

/** `StartTrial`, once per account on this browser. `eventId` is the id Meta's copy uses. */
export function trackTikTokStartTrial(input: { eventId: string; userId: string; email: string }): void {
  sendOnce("StartTrial", input, { currency: "USD", value: 0 });
}

/** `CompleteRegistration`, once an account exists with a confirmed email: the step before the card. */
export function trackTikTokRegistration(input: { userId: string; email: string }): void {
  sendOnce("CompleteRegistration", { ...input, eventId: `${input.userId}_signup` });
}
