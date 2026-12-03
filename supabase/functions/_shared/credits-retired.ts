// feat-005 D3/D7: credits are no longer sold. What create-credit-checkout
// answers when someone still asks to buy them.
//
// A portal tab opened before the release still shows "Buy credits". Its code
// cannot change, so the server's answer has to work with what that code does:
//   - a 2xx with `url`   -> it loads that page (it expected Stripe Checkout)
//   - a 2xx with `error` -> it shows that sentence in a toast
//   - anything non-2xx   -> it shows "Edge Function returned a non-2xx status
//                           code", which is what an operator saw on 3 Dec 2026
//                           (globalmotiontransport, on its own portal domain).
// So the answer is always a 2xx. When the request came from one of our portals
// (a drive-247.com host, or a company's own portal domain), it sends the tab to
// Billing; that is a full page load, so the tab picks up the current portal,
// where credits are gone. Otherwise it explains in words.

export const CREDITS_RETIRED_MESSAGE =
  "Credits are no longer needed. E-signatures, verifications and messages are now included in your plan.";

/** The bare host of an Origin header, or null when it is not a plain origin. */
export function originHost(origin: string | null | undefined): string | null {
  if (!origin) return null;
  let u: URL;
  try {
    u = new URL(origin);
  } catch {
    return null;
  }
  if (u.pathname !== "/" || u.search || u.hash || u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  if (u.protocol === "http:" && (host === "localhost" || host.endsWith(".localhost"))) return host;
  if (u.protocol !== "https:") return null;
  return host;
}

/** Is this an origin one of our portals is served from? */
export function isPortalOrigin(origin: string | null | undefined, customPortalHosts: string[] = []): boolean {
  const host = originHost(origin);
  if (!host) return false;
  if (host === "localhost" || host.endsWith(".localhost")) return new URL(origin as string).protocol === "http:";
  if (host === "drive-247.com" || host.endsWith(".drive-247.com")) return true;
  return customPortalHosts.some((h) => h.trim().toLowerCase() === host);
}

/** The body create-credit-checkout returns, always with status 200. */
export function creditsRetiredReply(
  origin: string | null | undefined,
  customPortalHosts: string[] = [],
): { url?: string; error?: string; retired: true } {
  if (isPortalOrigin(origin, customPortalHosts)) {
    return { url: `${new URL(origin as string).origin}/subscription`, retired: true };
  }
  return { error: CREDITS_RETIRED_MESSAGE, retired: true };
}
