// A company's v2 link (Ghulam, 18 Dec 2026).
//
// Every company still on v1 also has v2, at an address of its own beside the one
// it has always had. Same company, same data, the v2 screens:
//
//   v1  https://ghulam.portal.drive-247.com      https://ghulam.drive-247.com
//   v2  https://v2-ghulam.portal.drive-247.com   https://v2-ghulam.drive-247.com
//
// A company whose row already says v2 needs no prefix: its own address is v2.
//
// Pure: no Deno, no env, no imports. The booking site, the portal, the super
// admin and the edge functions all read this one file.

export const V2_LINK_PREFIX = "v2-";

/** "v2-ghulam" -> { slug: "ghulam", v2Link: true }; "ghulam" -> { slug: "ghulam", v2Link: false }. */
export function readSiteLabel(label: string | null | undefined): { slug: string | null; v2Link: boolean } {
  const clean = String(label ?? "").trim().toLowerCase();
  if (clean === "") return { slug: null, v2Link: false };
  if (clean.startsWith(V2_LINK_PREFIX) && clean.length > V2_LINK_PREFIX.length) {
    return { slug: clean.slice(V2_LINK_PREFIX.length), v2Link: true };
  }
  return { slug: clean, v2Link: false };
}

/** The first label of a host: "v2-ghulam.portal.drive-247.com:443" -> "v2-ghulam". */
export function firstLabel(host: string | null | undefined): string {
  return String(host ?? "").trim().toLowerCase().split(":")[0].split(".")[0] ?? "";
}

/** Is this host a company's v2 link? */
export function isV2LinkHost(host: string | null | undefined): boolean {
  return readSiteLabel(firstLabel(host)).v2Link;
}

/** The label a company's v2 sites start with: its slug when it is on v2, `v2-<slug>` when it is still on v1. */
export function v2SiteLabel(slug: string, onV2: boolean): string {
  return onV2 ? slug : `${V2_LINK_PREFIX}${slug}`;
}

/**
 * Did this request come from this company's own v2 link? `origin` is the
 * request's Origin (or Referer). Only our own hosts for this company's slug
 * count: v2-<slug>.<anything under drive-247.com>, or v2-<slug>[.portal].localhost.
 */
export function fromV2Link(origin: string | null | undefined, slug: string | null | undefined): boolean {
  if (!origin || !slug) return false;
  let host: string;
  try {
    host = new URL(origin).hostname.toLowerCase();
  } catch {
    return false;
  }
  const label = readSiteLabel(firstLabel(host));
  if (!label.v2Link || label.slug !== String(slug).toLowerCase()) return false;
  return host.endsWith(".drive-247.com") || host === `${V2_LINK_PREFIX}${slug}.localhost` || host.endsWith(".localhost");
}

/** The company's two v2 addresses, for the super admin. `root` is "drive-247.com", "staging.drive-247.com"… */
export function v2Addresses(slug: string, onV2: boolean, root = "drive-247.com"): { portal: string; booking: string } {
  const label = v2SiteLabel(slug, onV2);
  return { portal: `https://${label}.portal.${root}`, booking: `https://${label}.${root}` };
}
