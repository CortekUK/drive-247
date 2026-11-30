/**
 * feat-005 F5: the referral link must open the landing page of the SAME place
 * this portal runs on. The server builds it from one setting (PUBLIC_SITE_URL),
 * but staging's functions serve staging, ray1, ray2 and ray3 at once, so every
 * test site handed out drive-247.com links: a referral shared from ray2 signed
 * the new company up on production.
 *
 * The portal knows where it is, so it rewrites the link's origin:
 *   northwind.portal.drive-247.com          -> https://drive-247.com
 *   northwind.portal.ray2.drive-247.com     -> https://ray2.drive-247.com
 *   northwind.portal.staging.drive-247.com  -> https://staging.drive-247.com
 *   northwind.portal.localhost:3001         -> http://localhost:3002 (the website is the next port)
 * Any other host (a custom domain): the link is left as the server made it.
 */
export function landingOriginForPortalHost(hostWithPort: string, protocol = "https:"): string | null {
  const [host, port] = hostWithPort.toLowerCase().split(":");
  if (host === "localhost" || host.endsWith(".localhost")) {
    const p = Number(port);
    return Number.isFinite(p) && p > 0 ? `${protocol}//localhost:${p + 1}` : null;
  }
  const at = host.indexOf(".portal.");
  if (at === -1) return null;
  const site = host.slice(at + ".portal.".length);
  return site.endsWith("drive-247.com") ? `https://${site}` : null;
}

/** The link with its origin moved to this portal's own landing page (see above). */
export function referralLinkForHere(link: string, location: { host: string; protocol: string } | null =
  typeof window === "undefined" ? null : window.location): string {
  if (!link || !location) return link;
  const origin = landingOriginForPortalHost(location.host, location.protocol);
  if (!origin) return link;
  try {
    const u = new URL(link);
    return `${origin}${u.pathname}${u.search}`;
  } catch {
    return link;
  }
}
