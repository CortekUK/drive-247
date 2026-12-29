import { companyOnCash } from "@/lib/server/booking-requests";
import { json, serverDb, tenantFromRequest } from "@/lib/server/public-booking";

export const dynamic = "force-dynamic";

/**
 * Is the company whose site this is taking cash for now (feat-030, spec 06)? Then a visitor
 * sends a request instead of paying, and a customer pays the company directly. A yes or a no
 * and nothing else: which payment accounts a company has is not for visitors.
 */
export async function GET(req: Request) {
  const tenant = await tenantFromRequest(req);
  if (!tenant) return json({ error: "unknown site" }, 404);
  return json({ cash: await companyOnCash(serverDb(), tenant.id) });
}
