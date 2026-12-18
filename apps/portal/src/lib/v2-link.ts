// A company's v2 link, in the portal. The rule itself lives ONCE in
// supabase/functions/_shared/v2-link.ts; this hands it to the portal and adds
// the one thing only a browser knows: which address we are on right now.
import { V2_LINK_PREFIX, firstLabel, readSiteLabel } from "../../../../supabase/functions/_shared/v2-link";

export * from "../../../../supabase/functions/_shared/v2-link";

/** Are we on a company's v2 link right now? False on the server. */
export function onV2LinkHere(): boolean {
  return typeof window !== "undefined" && readSiteLabel(firstLabel(window.location.hostname)).v2Link;
}

/**
 * What this company's sites start with, from where we are: `v2-<slug>` when the
 * portal was opened on its v2 link, the slug itself everywhere else. So a link
 * to the booking site made on the v2 link opens the v2 booking site.
 */
export function siteLabelHere(slug: string): string {
  if (typeof window === "undefined") return slug;
  const here = readSiteLabel(firstLabel(window.location.hostname));
  return here.v2Link && here.slug === slug.toLowerCase() ? `${V2_LINK_PREFIX}${slug}` : slug;
}
