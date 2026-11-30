/**
 * feat-005 F5 (admin's copy; apps do not share code): a referral link shown in
 * super admin opens the landing page of the SAME place this admin runs on, not
 * always production. Staging's functions serve staging and ray1/2/3 at once, so
 * the server's link always said drive-247.com.
 *   admin.drive-247.com        -> https://drive-247.com
 *   admin.ray2.drive-247.com   -> https://ray2.drive-247.com
 *   localhost:3003             -> http://localhost:3002 (the website is the port before)
 */
export function referralLinkForHere(link: string | null | undefined): string {
  if (!link || typeof window === "undefined") return link ?? "";
  const [host, port] = window.location.host.toLowerCase().split(":");
  let origin: string | null = null;
  if (host === "localhost" || host.endsWith(".localhost")) {
    const p = Number(port);
    origin = Number.isFinite(p) && p > 1 ? `${window.location.protocol}//localhost:${p - 1}` : null;
  } else if (host.startsWith("admin.") && host.endsWith("drive-247.com")) {
    origin = `https://${host.slice("admin.".length)}`;
  }
  if (!origin) return link;
  try {
    const u = new URL(link);
    return `${origin}${u.pathname}${u.search}`;
  } catch {
    return link;
  }
}
