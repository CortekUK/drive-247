/**
 * The address a renter's code email is asked to come back to.
 *
 * `?otp=1` on it asks custom-auth-email for a six-digit code instead of a
 * link. Supabase keeps the address (and the marker) only when it is on the
 * project's auth allow list; otherwise it swaps in the site URL and the renter
 * gets a link while the page waits for a code.
 *
 * Each environment's list holds its own drive-247.com hosts and localhost:
 * production has `northwind.drive-247.com`, staging has
 * `northwind.staging.drive-247.com`, `northwind.ray2.drive-247.com`,
 * `northwind.localhost:3000`, and so on. So the page uses the address it is on
 * when that is a drive-247.com or localhost host. A tenant's own custom domain
 * is on no list, so it falls back to the tenant's production drive-247.com
 * address, as before.
 */
export function otpRedirectOrigin(slug: string | null | undefined): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".drive-247.com")) {
      return window.location.origin;
    }
  }
  if (slug) return `https://${slug}.drive-247.com`;
  return typeof window !== "undefined" ? window.location.origin : "";
}
