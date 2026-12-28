import { notFound } from "next/navigation";
import { serverGrowthEnabled } from "@/lib/v2-server";
import { GrowthLeadsChrome } from "@/components/growth/growth-leads-chrome";

/**
 * Growth > Leads layout: the title and the Board / Sources switch, wrapped once
 * for both routes. Gated here too (northwind only, v2 only) so a tenant without
 * Growth gets a clean not-found instead of the chrome around a 404.
 */
export default async function GrowthLeadsLayout({ children }: { children: React.ReactNode }) {
  if (!(await serverGrowthEnabled())) notFound();
  return <GrowthLeadsChrome>{children}</GrowthLeadsChrome>;
}
