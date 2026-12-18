import { createBooking } from "@nw/lib/booking/create-booking";
import type { CreateBookingParams } from "@nw/lib/booking/types";
import { json, serverDb, tenantFromRequest } from "@/lib/server/public-booking";

export const dynamic = "force-dynamic";

/**
 * feat-024 privacy · Northwind v2 checkout. Writes the customer, rental, extras, invoice and
 * ledger for a visitor with no login, on the server, for the company whose site this is.
 *
 * The price still comes from the page's quote, as it did when the browser wrote these rows
 * itself; create-booking-payment-intent charges what the ledger says. Moving the write here
 * changes WHO can write, not what is written.
 */
export async function POST(req: Request) {
  const tenant = await tenantFromRequest(req);
  if (!tenant) return json({ error: "unknown site" }, 404);

  let params: CreateBookingParams;
  try {
    params = (await req.json()) as CreateBookingParams;
  } catch {
    return json({ error: "bad request" }, 400);
  }
  if (!params || typeof params !== "object" || !params.form || !params.quote) {
    return json({ error: "bad request" }, 400);
  }
  // A visitor is never staff: "staff" lets the caller pick any customer of the company and
  // reuse any draft, which only the portal's signed-in New Rental may do (it writes as itself).
  delete (params as { staff?: unknown }).staff;
  // The company is the site's, whatever the page says.
  if (params.tenantId !== tenant.id) return json({ error: "wrong site" }, 403);

  // The vehicle must belong to this company: the rental's tenant_id is taken from the site,
  // so a car id from another company would otherwise be booked under this one.
  const db = serverDb();
  const { data: vehicle } = await db
    .from("vehicles")
    .select("id")
    .eq("id", params.vehicleId)
    .eq("tenant_id", tenant.id)
    .maybeSingle();
  if (!vehicle) return json({ error: "unknown vehicle" }, 404);

  // feat-033 Split payments: a visitor pays in the parts the company has set, or
  // everything at once. The number of days is the company's, never the page's,
  // and only staff choose another way than the card on the screen.
  const { data: setting } = await (db as unknown as { from: (t: string) => any }) // eslint-disable-line @typescript-eslint/no-explicit-any
    .from("tenant_payment_settings")
    .select("split_payments_enabled, split_every_days")
    .eq("tenant_id", tenant.id)
    .maybeSingle();
  const companyEvery: number | null = setting?.split_payments_enabled ? Number(setting.split_every_days) : null;
  params.split = params.split?.everyDays != null && companyEvery ? { everyDays: companyEvery } : null;
  delete (params as { payWay?: unknown }).payWay;

  // The two generated type files differ slightly; the client is the same.
  const result = await createBooking(db as never, params);
  return json(result);
}
