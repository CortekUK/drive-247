import { useTenant } from "@/contexts/TenantContext";

/**
 * The booking site's own flow in New Rental. Every v2 company has it on their
 * site; for staff it is Northwind only, until Ghulam says otherwise. Square
 * companies also need a way for staff to take a card before they can have it.
 */
const STAFF_FLOW_SLUGS: readonly string[] = ["northwind"];

export function useStaffFlow(): boolean {
  const { tenant } = useTenant();
  return !!tenant && STAFF_FLOW_SLUGS.includes(tenant.slug);
}
