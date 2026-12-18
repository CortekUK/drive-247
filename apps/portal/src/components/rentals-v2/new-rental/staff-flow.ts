import { useTenant } from "@/contexts/TenantContext";
import { usePortalOnV2 } from "@/lib/v2-context";

/**
 * The booking site's own flow in New Rental, with the three ways to pay and
 * Split payments (feat-033).
 *
 * Every company on v2 has it (Ghulam, 18 Dec 2026): a company whose row says
 * v2, and a v1 company working from its v2 link (`v2-<slug>.portal…`), which
 * the server reads as v2 for that visit. Northwind is named so the canary keeps
 * it whatever its row says. A v1 portal never sees it.
 */
export function useStaffFlow(): boolean {
  const { tenant } = useTenant();
  const onV2 = usePortalOnV2();
  return !!tenant && (onV2 || tenant.slug === "northwind");
}
