// feat-024 spec 06.1 / 06.2: an invite or Verify link opens the booking site on
// the SAME environment the portal that made it is on.
//
// Pure: no Deno, no env, no imports, so the evals can run it under Node.
//
//   https://<slug>.portal.drive-247.com          -> https://<slug>.drive-247.com
//   https://<slug>.portal.staging.drive-247.com  -> https://<slug>.staging.drive-247.com
//   https://<slug>.portal.ray2.drive-247.com     -> https://<slug>.ray2.drive-247.com
//   http://<slug>.portal.localhost:4002          -> http://<slug>.localhost:3000
//   https://v2-<slug>.portal.drive-247.com       -> https://v2-<slug>.drive-247.com   (the company's v2 link)
//   the booking site itself, same shapes without `.portal`
//                                                -> that same address
//   anything else (no Origin, another slug, another host, http on a real
//   domain)                                      -> https://<slug>.drive-247.com
//
// The Origin header is the caller's, and the result is mailed to a customer
// with a token in it, so only our own hosts for this company's own slug pass.

/** Port the booking app runs on locally (`npm run dev:booking`). */
export const LOCAL_BOOKING_PORT = 3000;

export function bookingSiteOrigin(origin: string | null | undefined, tenantSlug: string): string {
  const slug = String(tenantSlug || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
  const live = `https://${slug}.drive-247.com`;
  if (!origin || !slug) return live;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return live;
  }
  const host = url.hostname.toLowerCase();
  const esc = slug.replace(/-/g, "\\-");

  // The company's own address, or its v2 link (v2-<slug>…): the link stays on the one it was made from.
  const real = new RegExp(`^(v2-)?${esc}\\.(?:portal\\.)?((?:staging|ray\\d{1,2})\\.)?drive-247\\.com$`).exec(host);
  if (real && url.protocol === "https:") return `https://${real[1] ?? ""}${slug}.${real[2] ?? ""}drive-247.com`;
  const local = new RegExp(`^(v2-)?${esc}\\.(?:portal\\.)?localhost$`).exec(host);
  if (local && (url.protocol === "http:" || url.protocol === "https:")) {
    return `http://${local[1] ?? ""}${slug}.localhost:${LOCAL_BOOKING_PORT}`;
  }
  return live;
}

/** The Origin a request came from (falls back to Referer's origin). */
export function requestOrigin(req: Request): string | null {
  const o = req.headers.get("origin");
  if (o && o !== "null") return o;
  const ref = req.headers.get("referer");
  if (!ref) return null;
  try {
    return new URL(ref).origin;
  } catch {
    return null;
  }
}
