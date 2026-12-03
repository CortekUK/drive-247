import { loadFleetSeed } from "@nw/components/fleet/fleet-seed";
import { getTenantSlug } from "@nw/lib/cms/server";
import { shows, type HomeContent } from "@nw/site-v2/home-content";
import { HomeFleet } from "@nw/site-v2/sections/home-fleet";

/**
 * The home page's cars — "Ready to drive". Loaded on the server so the
 * operator's cars are in the first HTML; the live query takes over in the
 * browser (see `home-fleet.tsx`, which also owns the heading, because its
 * arrow buttons drive the row). The seed never throws: an unreachable fleet
 * renders the empty state, not an error page.
 *
 * The words, the order of the cars and which are left off come from
 * `home / home_fleet`. A car's own details always come from the fleet.
 */
export async function FleetSection({ content }: { content: HomeContent }) {
  if (!shows(content.fleet, content.editing)) return null;
  const seed = await loadFleetSeed(await getTenantSlug());
  return <HomeFleet seed={seed} content={content.fleet} editing={content.editing} />;
}
