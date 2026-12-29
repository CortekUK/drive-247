import { siteMayLetGo } from "@/lib/server/booking-requests";
import { json, serverDb, tenantFromRequest } from "@/lib/server/public-booking";
import { vehiclePublicColumns } from "@/lib/vehicle-identity";

export const dynamic = "force-dynamic";

/**
 * feat-024 privacy · what the pages a visitor lands on after the card step need
 * (app/(legacy)/booking-success, -pending, -cancelled, -enquiry-submitted). They used to read
 * and write rentals and payments from the browser, including setting a rental paid, inserting
 * a payment row with an amount from localStorage, and deleting a rental by id.
 *
 *   details                 the booking summary the page shows (no other customer fields)
 *   confirm                 after Stripe: mark the rental paid, ONLY when the Stripe session in
 *                           the address is a payment recorded for this rental
 *   cancel                  remove an unpaid Pending rental after the visitor abandoned the card
 *   release                 mark that same kind of rental Cancelled (customer_requested) instead of
 *                           deleting it: the simple booking page, when the visitor leaves the card step
 *   latest-pending-session  the invoice-payment page's fallback when Stripe sent no session id
 *
 * The company is always the site's; a rental of another company is "not found".
 */

type Body = Record<string, any>;
type Db = ReturnType<typeof serverDb>;

function uuid(v: unknown): string | null {
  return typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null;
}

async function details(db: Db, tenantId: string, rentalId: string) {
  const { data: tenant } = await db.from("tenants").select("hide_vehicle_registration").eq("id", tenantId).maybeSingle();
  const { data } = await db
    .from("rentals")
    .select(
      `id, start_date, end_date, rental_period_type, monthly_amount, status, bonzah_policy_id, tenant_id,
       customer:customers(id, name, email, phone),
       vehicle:vehicles(${vehiclePublicColumns(tenant as never)})`,
    )
    .eq("id", rentalId)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  return data as any;
}

/** The display summary: what the pages render, nothing else (no phone, no ids beyond the rental). */
function summary(r: any) {
  if (!r) return null;
  return {
    id: r.id,
    start_date: r.start_date,
    end_date: r.end_date,
    rental_period_type: r.rental_period_type,
    monthly_amount: r.monthly_amount,
    status: r.status,
    bonzah_policy_id: r.bonzah_policy_id,
    customer: r.customer ? { name: r.customer.name, email: r.customer.email } : null,
    vehicle: r.vehicle ?? null,
  };
}

export async function POST(req: Request) {
  const tenant = await tenantFromRequest(req);
  if (!tenant) return json({ error: "unknown site" }, 404);

  let b: Body;
  try {
    b = (await req.json()) as Body;
  } catch {
    return json({ error: "bad request" }, 400);
  }
  const db = serverDb();
  const action = typeof b?.action === "string" ? b.action : "";

  if (action === "latest-pending-session") {
    // Unchanged behaviour (see the comment in booking-success): this company's most recent
    // pending Stripe checkout. Only the session id leaves the server.
    const { data } = await db
      .from("payments")
      .select("stripe_checkout_session_id")
      .eq("tenant_id", tenant.id)
      .eq("payment_provider", "stripe")
      .eq("status", "Pending")
      .not("stripe_checkout_session_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return json({ sessionId: data?.stripe_checkout_session_id ?? null });
  }

  const rentalId = uuid(b.rentalId);
  if (!rentalId) return json({ error: "bad request" }, 400);

  if (action === "details") {
    const r = summary(await details(db, tenant.id, rentalId));
    return r ? json({ rental: r }) : json({ error: "not found" }, 404);
  }

  if (action === "confirm") {
    const sessionId = typeof b.sessionId === "string" ? b.sessionId.slice(0, 300) : "";
    if (!sessionId) return json({ error: "bad request" }, 400);
    // The Stripe session must be a payment recorded for THIS rental of THIS company. Nothing
    // else may set a rental paid. (The browser used to insert a payment itself, with an amount
    // from localStorage, when it could not find one; the Stripe webhook does that now.)
    const { data: payment } = await db
      .from("payments")
      .select("id, stripe_payment_intent_id, stripe_checkout_session_id")
      .eq("rental_id", rentalId)
      .eq("tenant_id", tenant.id)
      .eq("stripe_checkout_session_id", sessionId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!payment) return json({ payment: null, rental: summary(await details(db, tenant.id, rentalId)) });

    await db
      .from("rentals")
      .update({ payment_status: "fulfilled", updated_at: new Date().toISOString() })
      .eq("id", rentalId)
      .eq("tenant_id", tenant.id);

    const full = await details(db, tenant.id, rentalId);
    return json({
      payment,
      rental: summary(full),
      // For notify-booking-pending, which the page calls next, as it did before.
      notify: full?.customer
        ? { customerId: full.customer.id, customerName: full.customer.name, customerEmail: full.customer.email, customerPhone: full.customer.phone }
        : null,
    });
  }

  if (action === "cancel") {
    // Only an unpaid, Pending rental with no payment taken, made in the last day.
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: paid } = await db
      .from("payments")
      .select("id")
      .eq("rental_id", rentalId)
      .in("status", ["Applied", "Partial", "Completed", "Credit"])
      .limit(1);
    if ((paid && paid.length > 0) || !(await siteMayLetGo(db, rentalId))) return json({ deleted: false });
    const { data } = await db
      .from("rentals")
      .delete()
      .eq("id", rentalId)
      .eq("tenant_id", tenant.id)
      .eq("status", "Pending")
      .eq("payment_status", "pending")
      .gte("created_at", since)
      .select("id");
    return json({ deleted: (data ?? []).length > 0 });
  }

  if (action === "release") {
    // Same limits as cancel: unpaid, Pending, no payment taken, this company, made in the last day.
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: paid } = await db
      .from("payments")
      .select("id")
      .eq("rental_id", rentalId)
      .in("status", ["Applied", "Partial", "Completed", "Credit"])
      .limit(1);
    if ((paid && paid.length > 0) || !(await siteMayLetGo(db, rentalId))) return json({ released: false });
    const { data } = await db
      .from("rentals")
      .update({ status: "Cancelled", cancellation_reason: "customer_requested" })
      .eq("id", rentalId)
      .eq("tenant_id", tenant.id)
      .eq("status", "Pending")
      .eq("payment_status", "pending")
      .gte("created_at", since)
      .select("id");
    return json({ released: (data ?? []).length > 0 });
  }

  return json({ error: "unknown action" }, 400);
}
