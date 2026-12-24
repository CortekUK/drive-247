import { notFound } from "next/navigation";
import { serverGrowthEnabled } from "@/lib/v2-server";
import { GrowthSourcesPage } from "@/components/growth/growth-sources-page";

/** Growth > Leads > Sources. v2 + northwind only, like the board. */
export default async function GrowthSourcesRoute() {
  if (!(await serverGrowthEnabled())) notFound();
  return <GrowthSourcesPage />;
}
