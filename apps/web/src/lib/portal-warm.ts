/**
 * Opens the new portal faster: while the signup's logo is on screen, the
 * browser already downloads the files the dashboard is made of (Hamza, 24 Dec:
 * the portal spent about ten seconds loading after the signup was done).
 *
 * Nothing here can stop a signup: every step is a hint to the browser, and a
 * miss only means the portal loads its files when it opens, as before.
 */

/** Our own sites only, and the portals under each: ray2.drive-247.com -> portal.ray2.drive-247.com. */
export function portalRootOf(host: string): string | null {
  const m = /^(?:www\.)?((?:staging|ray[1-3])\.)?drive-247\.com$/.exec(host.toLowerCase());
  return m ? `portal.${m[1] ?? ""}drive-247.com` : null;
}

const LOGO = "/icons/apple-touch-icon.png";
const GOOGLE_FONT = "https://fonts.googleapis.com/css2";
let list: Promise<string[]> | null = null;
let warmed = "";

/** Ask which files the portal needs. Early, so the list is there when the company's address is known. */
export function readPortalFiles(): Promise<string[]> {
  if (!portalRootOf(window.location.host)) return Promise.resolve([]);
  list ??= fetch("/api/portal-files")
    .then((r) => (r.ok ? r.json() : { files: [] }))
    .then((d: { files?: unknown }) =>
      Array.isArray(d.files) ? d.files.filter((f): f is string => typeof f === "string" && (f.startsWith("/_next/static/") || f.startsWith(GOOGLE_FONT))) : [],
    )
    .catch(() => []);
  return list;
}

/** Load them from the address this company's portal will have, and wake its server. */
export async function warmPortal(slug: string | null | undefined): Promise<void> {
  try {
    const root = portalRootOf(window.location.host);
    if (!root || !slug || !/^[a-z0-9-]+$/.test(slug) || warmed === slug) return;
    warmed = slug;
    const origin = `https://${slug}.${root}`;
    void fetch(`${origin}/`, { mode: "no-cors", credentials: "omit" }).catch(() => undefined);
    const files = await readPortalFiles();
    // iPhone's Safari has no "prefetch"; "preload" does the same job there.
    const rel = document.createElement("link").relList?.supports?.("prefetch") ? "prefetch" : "preload";
    for (const file of [LOGO, ...files]) {
      const link = document.createElement("link");
      link.rel = rel;
      const path = file.split("?")[0];
      link.as = path.endsWith(".css") || path === GOOGLE_FONT ? "style" : path.endsWith(".woff2") ? "font" : path.endsWith(".js") ? "script" : "image";
      if (link.as === "font") link.crossOrigin = "anonymous";
      link.href = path === GOOGLE_FONT ? file : origin + file;
      document.head.appendChild(link);
    }
  } catch {
    /* a hint only */
  }
}

/** The sign-in link goes to the sign-in page, which only sends them on to the dashboard: go there at once. */
export function straightToDashboard(signInUrl: string): string {
  try {
    const url = new URL(signInUrl);
    const to = url.searchParams.get("redirect_to");
    if (!to || !/^https:\/\/[^/]+\/login$/.test(to)) return signInUrl;
    url.searchParams.set("redirect_to", to.slice(0, -"login".length));
    return url.toString();
  } catch {
    return signInUrl;
  }
}
