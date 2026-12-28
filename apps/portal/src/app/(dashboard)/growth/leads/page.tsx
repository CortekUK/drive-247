import { notFound } from "next/navigation";
import { serverGrowthEnabled } from "@/lib/v2-server";
import { GrowthLeadsPage } from "@/components/growth/leads-page";

/**
 * Growth > Leads. A v2 route with no v1 counterpart (v1's lead pipeline at
 * /leads is a separate screen and is untouched). Gated on the server like
 * Integrations, so a v1 tenant gets the portal's normal 404.
 */
export default async function GrowthLeadsRoute() {
  if (!(await serverGrowthEnabled())) notFound();
  return <GrowthLeadsPage />;
}
