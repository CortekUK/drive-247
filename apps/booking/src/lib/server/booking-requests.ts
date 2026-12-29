import { CASH_COLUMNS, onCash, siteMayTouch, squareIsLinked } from "@nw/lib/booking/request-rules";
import type { serverDb } from "@/lib/server/public-booking";

/**
 * Booking requests on the site of a company that takes cash for now (feat-030, spec 06).
 * Server only. Whether a company is on cash is decided here, never by the page.
 */

// The columns are newer than the generated types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = { from: (table: string) => any };
const loose = (db: ReturnType<typeof serverDb>) => db as unknown as Loose;

export async function companyOnCash(db: ReturnType<typeof serverDb>, tenantId: string): Promise<boolean> {
  const { data: company } = await loose(db).from("tenants").select(CASH_COLUMNS).eq("id", tenantId).maybeSingle();
  if (!company?.cash_payments_since) return false;
  if (company.payment_provider !== "square") return onCash(company);
  const { data, error } = await loose(db).from("square_connections").select("status, location_id").eq("tenant_id", tenantId);
  return onCash(company, error ? undefined : squareIsLinked(data ?? []));
}

/** May the site let this unpaid booking go by itself? Not once it is a request the company has. */
export async function siteMayLetGo(db: ReturnType<typeof serverDb>, rentalId: string): Promise<boolean> {
  const { data, error } = await loose(db)
    .from("rental_payment_plans")
    .select("status, pay_way, created_by, hold_expires_at, rentals!inner(approval_status)")
    .eq("rental_id", rentalId)
    .maybeSingle();
  if (error) return false;
  if (!data) return true;
  return siteMayTouch({ payWay: data.pay_way, madeByStaff: data.created_by !== null, answerBy: data.hold_expires_at, repriced: data.status === "void", approvalStatus: data.rentals.approval_status });
}

/**
 * Opens this one booking for seven days: what the email code is asked for with. A card
 * booking gets the same from the payment, and a request has no payment.
 */
export async function requestToken(db: ReturnType<typeof serverDb>, tenantId: string, rentalId: string): Promise<string | null> {
  const links = () => loose(db).from("booking_document_links");
  await links().upsert(
    {
      tenant_id: tenantId,
      rental_id: rentalId,
      token: `${crypto.randomUUID()}-${Date.now().toString(36)}`,
      expires_at: new Date(Date.now() + 7 * 24 * 3_600_000).toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "rental_id", ignoreDuplicates: true },
  );
  const { data } = await links().select("token").eq("rental_id", rentalId).maybeSingle();
  return data?.token ?? null;
}
