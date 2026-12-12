import { useTenant } from "@/contexts/TenantContext";
import { isSimpleBookingTenant } from "@nw/site-v2/book-simple/tenants";

/** The booking site's own flow in New Rental: the same companies that have it on their site. */
export function useStaffFlow(): boolean {
  const { tenant } = useTenant();
  return isSimpleBookingTenant(tenant?.slug);
}
