import { notFound, redirect } from "next/navigation";
import { serverGrowthEnabled } from "@/lib/v2-server";

/**
 * Growth — the third side of the v2 rail (Portal / Website / Growth).
 *
 * Its dashboard is not built yet, so the side opens on Leads. When the
 * dashboard lands it replaces this redirect. v2 only, gated the same way as
 * Integrations: a v1 tenant gets the portal's normal 404.
 */
export default async function GrowthPage() {
  if (!(await serverGrowthEnabled())) notFound();
  redirect("/growth/leads");
}
