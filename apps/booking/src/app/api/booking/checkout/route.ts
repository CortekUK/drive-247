import { json, serverDb, tenantFromRequest } from "@/lib/server/public-booking";
import { makePass, readPass } from "@/lib/server/booking-pass";
import { VEHICLE_BOOKABLE_COLUMNS, isVehicleBookable } from "@/lib/vehicle-bookable";

export const dynamic = "force-dynamic";

/**
 * feat-024 privacy · the checkout's writes for a visitor with no login (components/
 * BookingCheckoutStep.tsx and the old app/(legacy)/booking/checkout page). They used to go
 * straight from the browser to customers, rentals, invoices, the ledger and the document
 * tables, which needed those tables open to everyone. Each step is now one named action here.
 *
 *   customer            find or create the customer by email → { customerId, pass }
 *   link-verification   attach a finished ID check to that customer
 *   rental              write the Pending rental                → { rentalId, rentalNumber }
 *   ledger-unlimited    the unlimited-mileage charge
 *   extras              the extras chosen
 *   set-amount          correct the rental total after an insurance quote failed
 *   invoice             the invoice                             → the invoice row
 *   charges             generate_first_charge_for_rental
 *   documents           attach uploaded insurance documents
 *   gig                 mark a gig driver and attach their proof pictures
 *
 * Every action after `customer` needs the pass it returned (lib/server/booking-pass.ts), and
 * every rental action checks the rental is that customer's, this company's, and still Pending.
 * What is written is what the browser wrote before; this changes who may write, not what.
 */

type Body = Record<string, any>;
type Db = ReturnType<typeof serverDb>;

const NOT_YOURS = { error: "not found" };

function text(v: unknown, max = 500): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t.slice(0, max);
}
function num(v: unknown): number {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : 0;
}
function dateOnly(v: unknown): string | null {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}
function uuid(v: unknown): string | null {
  return typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null;
}

/** The rental, if it is this pass's customer's, this company's, and still Pending. */
async function ownRental(db: Db, tenantId: string, customerId: string, rentalId: unknown) {
  const id = uuid(rentalId);
  if (!id) return null;
  const { data } = await db
    .from("rentals")
    .select("id, customer_id, vehicle_id, tenant_id, status")
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .eq("customer_id", customerId)
    .eq("status", "Pending")
    .maybeSingle();
  return data;
}

async function findOrCreateCustomer(db: Db, tenantId: string, b: Body) {
  const email = (text(b.email, 320) ?? "").toLowerCase();
  const name = text(b.name, 200);
  const phone = text(b.phone, 50);
  if (!email || !email.includes("@") || !name) return json({ error: "name and email are required" }, 400);

  const smsConsent = b.smsConsent === true;
  const smsConsentAt = smsConsent ? new Date().toISOString() : null;
  const dob = dateOnly(b.dateOfBirth);
  const escaped = email.replace(/[\\%_]/g, (c) => "\\" + c);

  let existing =
    (await db.from("customers").select("id, tenant_id, date_of_birth").ilike("email", escaped).eq("tenant_id", tenantId).maybeSingle()).data ??
    (await db.from("customers").select("id, tenant_id, date_of_birth").ilike("email", escaped).is("tenant_id", null).maybeSingle()).data;

  let customerId: string;
  if (existing) {
    const update: Record<string, unknown> = { name, status: "Active" };
    // The phone is optional on the booking form: left blank, the saved number stays.
    if (phone) update.phone = phone;
    if (existing.tenant_id === null) update.tenant_id = tenantId;
    if (dob && !existing.date_of_birth) update.date_of_birth = dob;
    // Never clear a consent given before.
    if (smsConsent) {
      update.sms_consent = true;
      update.sms_consent_at = smsConsentAt;
    }
    const { error } = await db.from("customers").update(update).eq("id", existing.id);
    if (error) return json({ error: `Customer update failed: ${error.message}` }, 500);
    customerId = existing.id;
  } else {
    const { data, error } = await db
      .from("customers")
      .insert({
        name,
        email,
        phone,
        type: "Individual",
        customer_type: "Individual",
        status: "Active",
        is_blocked: false,
        sms_consent: smsConsent,
        sms_consent_at: smsConsentAt,
        date_of_birth: dob,
        tenant_id: tenantId,
      } as never)
      .select("id")
      .single();
    if (error) {
      const dup = error.code === "23505" || /duplicate key|unique constraint|already exists/i.test(error.message ?? "");
      const refound = dup
        ? (await db.from("customers").select("id").ilike("email", escaped).eq("tenant_id", tenantId).maybeSingle()).data
        : null;
      if (!refound) return json({ error: `Customer create failed: ${error.message}` }, 500);
      customerId = refound.id;
    } else {
      customerId = (data as { id: string }).id;
    }
  }
  return json({ customerId, pass: makePass(tenantId, customerId) });
}

async function linkVerification(db: Db, tenantId: string, customerId: string, b: Body) {
  const key = text(b.sessionId, 200);
  if (!key) return json({ linked: false });
  let v =
    (await db.from("identity_verifications").select("id, customer_id, tenant_id, review_result").eq("session_id", key).maybeSingle()).data ?? null;
  if (!v && uuid(key)) {
    v = (await db.from("identity_verifications").select("id, customer_id, tenant_id, review_result").eq("id", key).maybeSingle()).data ?? null;
  }
  if (!v) return json({ linked: false });
  // Only a check that belongs to nobody yet, or already to this customer, and not to another company.
  if ((v.customer_id && v.customer_id !== customerId) || (v.tenant_id && v.tenant_id !== tenantId)) {
    return json({ linked: false });
  }
  const { error } = await db
    .from("identity_verifications")
    .update({ customer_id: customerId, tenant_id: tenantId })
    .eq("id", v.id);
  if (error) return json({ linked: false });
  const status = v.review_result === "GREEN" ? "verified" : v.review_result === "RED" ? "rejected" : "pending";
  await db.from("customers").update({ identity_verification_status: status }).eq("id", customerId);
  return json({ linked: true });
}

const PERIODS = new Set(["Daily", "Weekly", "Monthly"]);

async function createRental(db: Db, tenantId: string, customerId: string, b: Body) {
  const r: Body = b.rental ?? {};
  const vehicleId = uuid(r.vehicle_id);
  const start = dateOnly(r.start_date);
  const end = dateOnly(r.end_date);
  if (!vehicleId || !start || !end) return json({ error: "vehicle and dates are required" }, 400);

  const { data: vehicle } = await db
    .from("vehicles")
    .select(`id, ${VEHICLE_BOOKABLE_COLUMNS}`)
    .eq("id", vehicleId)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (!isVehicleBookable(vehicle as never)) {
    return json({ error: "This vehicle is no longer available for the selected dates. Please go back and choose different dates or a different vehicle." }, 409);
  }

  const { data: clash } = await db
    .from("rentals")
    .select("id")
    .eq("vehicle_id", vehicleId)
    .eq("tenant_id", tenantId)
    .not("status", "in", "(Cancelled,Rejected,Closed)")
    .lte("start_date", end)
    .or(`end_date.gte.${start},end_date.is.null`)
    .limit(1);
  if (clash && clash.length > 0) {
    return json({ error: "This vehicle is no longer available for the selected dates. Please go back and choose different dates or a different vehicle." }, 409);
  }

  const row = {
    customer_id: customerId,
    vehicle_id: vehicleId,
    tenant_id: tenantId,
    start_date: start,
    end_date: end,
    rental_period_type: PERIODS.has(r.rental_period_type) ? r.rental_period_type : "Daily",
    monthly_amount: num(r.monthly_amount),
    status: "Pending",
    approval_status: "pending",
    payment_mode: r.payment_mode === "manual" ? "manual" : "auto",
    // An enquiry with no deposit needs no payment; everything else waits for the card.
    payment_status: r.payment_status === "fulfilled" && r.payment_mode === "manual" ? "fulfilled" : "pending",
    pickup_location: text(r.pickup_location),
    pickup_location_id: uuid(r.pickup_location_id),
    return_location: text(r.return_location),
    return_location_id: uuid(r.return_location_id),
    delivery_fee: num(r.delivery_fee),
    collection_fee: num(r.collection_fee),
    is_gig_driver: r.is_gig_driver === true,
    is_unlimited_mileage: r.is_unlimited_mileage === true,
    unlimited_mileage_tier: r.is_unlimited_mileage === true ? text(r.unlimited_mileage_tier, 20) : null,
    unlimited_mileage_total: r.is_unlimited_mileage === true ? num(r.unlimited_mileage_total) : null,
    sms_consent: r.sms_consent === true,
    sms_consent_at: r.sms_consent === true ? new Date().toISOString() : null,
    ...(text(r.promo_code, 64) ? { promo_code: text(r.promo_code, 64) } : {}),
  };

  const { data, error } = await db.from("rentals").insert(row as never).select("id, rental_number").single();
  if (error) {
    if (/vehicle rental overlap/i.test(error.message ?? "")) {
      return json({ error: "This vehicle was just booked for the selected dates. Please go back and choose different dates or a different vehicle." }, 409);
    }
    return json({ error: error.message }, 500);
  }
  const created = data as { id: string; rental_number: string | null };
  return json({ rentalId: created.id, rentalNumber: created.rental_number });
}

async function rentalAction(db: Db, tenantId: string, customerId: string, action: string, b: Body) {
  const rental = await ownRental(db, tenantId, customerId, b.rentalId);
  if (!rental) return json(NOT_YOURS, 404);

  switch (action) {
    case "ledger-unlimited": {
      const amount = num(b.amount);
      const date = dateOnly(b.entryDate);
      if (amount <= 0 || !date) return json({ error: "bad request" }, 400);
      const { data: already } = await db
        .from("ledger_entries")
        .select("id")
        .eq("rental_id", rental.id)
        .eq("type", "Charge")
        .eq("category", "Unlimited Mileage")
        .limit(1);
      if (already && already.length > 0) return json({ ok: true });
      const { error } = await db.from("ledger_entries").insert({
        customer_id: customerId,
        rental_id: rental.id,
        vehicle_id: rental.vehicle_id,
        tenant_id: tenantId,
        entry_date: date,
        due_date: date,
        type: "Charge",
        category: "Unlimited Mileage",
        amount,
        remaining_amount: amount,
        reference: text(b.reference, 200),
      } as never);
      return error ? json({ error: error.message }, 500) : json({ ok: true });
    }

    case "extras": {
      const rows = (Array.isArray(b.rows) ? b.rows : [])
        .filter((x: Body) => uuid(x?.extra_id))
        .slice(0, 50)
        .map((x: Body) => ({
          rental_id: rental.id,
          extra_id: x.extra_id,
          quantity: Math.max(1, Math.floor(num(x.quantity))),
          price_at_booking: num(x.price_at_booking),
          billing_type_at_booking: x.billing_type_at_booking === "per_day" ? "per_day" : "per_trip",
        }));
      if (rows.length === 0) return json({ ok: true });
      // Only extras this company offers.
      const { data: offered } = await db
        .from("rental_extras")
        .select("id")
        .eq("tenant_id", tenantId)
        .in("id", rows.map((x: Body) => x.extra_id));
      const ok = new Set((offered ?? []).map((x: { id: string }) => x.id));
      const mine = rows.filter((x: Body) => ok.has(x.extra_id));
      if (mine.length === 0) return json({ ok: true });
      const { error } = await db.from("rental_extras_selections").insert(mine as never);
      return error ? json({ error: error.message }, 500) : json({ ok: true });
    }

    case "set-amount": {
      const { error } = await db.from("rentals").update({ monthly_amount: num(b.amount) }).eq("id", rental.id);
      return error ? json({ error: error.message }, 500) : json({ ok: true });
    }

    case "invoice": {
      const i: Body = b.invoice ?? {};
      const random = Math.random().toString(36).substring(2, 6).toUpperCase();
      const today = new Date().toISOString().slice(0, 10);
      const row = {
        rental_id: rental.id,
        customer_id: customerId,
        vehicle_id: rental.vehicle_id,
        tenant_id: tenantId,
        invoice_number: `INV-${(dateOnly(i.invoice_date) ?? today).replace(/-/g, "")}-${random}`,
        invoice_date: dateOnly(i.invoice_date) ?? today,
        due_date: dateOnly(i.due_date),
        subtotal: num(i.subtotal),
        rental_fee: num(i.rental_fee) || num(i.subtotal),
        protection_fee: num(i.protection_fee),
        tax_amount: num(i.tax_amount),
        service_fee: num(i.service_fee),
        security_deposit: num(i.security_deposit),
        insurance_premium: num(i.insurance_premium),
        delivery_fee: num(i.delivery_fee),
        extras_total: num(i.extras_total),
        total_amount: num(i.total_amount),
        status: "pending",
        notes: text(i.notes, 1000) ?? undefined,
      };
      const { data, error } = await db.from("invoices").insert(row as never).select().single();
      return error ? json({ error: error.message }, 500) : json({ invoice: data });
    }

    case "charges": {
      const { error } = await db.rpc("generate_first_charge_for_rental", { rental_id_param: rental.id });
      return error ? json({ error: error.message }, 500) : json({ ok: true });
    }

    case "documents":
      return attachDocuments(db, tenantId, customerId, rental.id, b);

    case "gig":
      return attachGig(db, tenantId, customerId, b);
  }
  return json({ error: "unknown action" }, 400);
}

const TEMP_EMAIL = /^pending-.*@temp\.booking$/;

async function attachDocuments(db: Db, tenantId: string, customerId: string, rentalId: string, b: Body) {
  const scans: { id: string; file_url: string }[] = [];

  // Old style: rows already written under a temporary customer, moved to the real one.
  for (const d of (Array.isArray(b.pendingDocs) ? b.pendingDocs : []).slice(0, 20)) {
    const docId = uuid(d?.document_id);
    if (!docId) continue;
    const { data: doc } = await db.from("customer_documents").select("id, tenant_id, customer_id").eq("id", docId).maybeSingle();
    if (!doc || (doc.tenant_id && doc.tenant_id !== tenantId)) continue;
    if (doc.customer_id && doc.customer_id !== customerId) {
      const { data: owner } = await db.from("customers").select("email").eq("id", doc.customer_id).maybeSingle();
      if (!owner || !TEMP_EMAIL.test(owner.email ?? "")) continue;
    }
    await db.from("customer_documents").update({ customer_id: customerId, rental_id: rentalId }).eq("id", docId);
    const temp = uuid(d?.temp_customer_id);
    if (temp && temp !== customerId) {
      await db.from("customers").delete().eq("id", temp).like("email", "pending-%@temp.booking");
    }
  }

  // New style: files uploaded to storage under insurance/, recorded here.
  const seen = new Set<string>();
  for (const f of (Array.isArray(b.pendingFiles) ? b.pendingFiles : []).slice(0, 20)) {
    const path = text(f?.file_path, 500);
    const name = text(f?.file_name, 255);
    if (!path || !name || seen.has(path) || !/^insurance\/[^/]+$/.test(path)) continue;
    seen.add(path);
    const fields = {
      rental_id: rentalId,
      file_url: path,
      file_size: Math.floor(num(f.file_size)) || null,
      mime_type: text(f.mime_type, 100),
      ai_scan_status: "pending",
      uploaded_at: text(f.uploaded_at, 40) ?? new Date().toISOString(),
      status: "Pending",
    };
    const { data: existing } = await db
      .from("customer_documents")
      .select("id")
      .eq("customer_id", customerId)
      .eq("document_type", "Insurance Certificate")
      .eq("file_name", name)
      .is("rental_id", null)
      .maybeSingle();
    const res = existing
      ? await db.from("customer_documents").update(fields as never).eq("id", existing.id).select("id, file_url").single()
      : await db
          .from("customer_documents")
          .insert({
            ...fields,
            customer_id: customerId,
            tenant_id: tenantId,
            document_type: "Insurance Certificate",
            document_name: name,
            file_name: name,
          } as never)
          .select("id, file_url")
          .single();
    if (res.data) scans.push(res.data as { id: string; file_url: string });
  }

  // A document this customer uploaded before, chosen again.
  const reused = uuid(b.reusedDocumentId);
  if (reused) {
    await db
      .from("customer_documents")
      .update({ rental_id: rentalId })
      .eq("id", reused)
      .eq("customer_id", customerId)
      .eq("tenant_id", tenantId);
  }

  // The AI scan, started here rather than from the browser.
  for (const s of scans) {
    db.functions.invoke("scan-insurance-document", { body: { documentId: s.id, fileUrl: s.file_url } }).catch(() => {});
  }
  return json({ ok: true, attached: scans.length });
}

async function attachGig(db: Db, tenantId: string, customerId: string, b: Body) {
  await db.from("customers").update({ is_gig_driver: true } as never).eq("id", customerId);
  const seen = new Set<string>();
  for (const f of (Array.isArray(b.files) ? b.files : []).slice(0, 20)) {
    const path = text(f?.file_path, 500);
    const name = text(f?.file_name, 255);
    if (!path || !name || seen.has(path) || !/^pending\/[^/]+$/.test(path)) continue;
    seen.add(path);
    const finalPath = `${tenantId}/${customerId}/${name.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
    const { error: moveError } = await db.storage.from("gig-driver-images").move(path, finalPath);
    await db.from("gig_driver_images" as never).insert({
      customer_id: customerId,
      tenant_id: tenantId,
      image_url: moveError ? path : finalPath,
      file_name: name,
      file_size: Math.floor(num(f.file_size)) || null,
    } as never);
  }
  return json({ ok: true });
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
  const action = typeof b?.action === "string" ? b.action : "";
  const db = serverDb();

  if (action === "customer") return findOrCreateCustomer(db, tenant.id, b);

  const customerId = readPass(b.pass, tenant.id);
  if (!customerId) return json({ error: "Your checkout has expired. Please start again." }, 401);

  if (action === "link-verification") return linkVerification(db, tenant.id, customerId, b);
  if (action === "rental") return createRental(db, tenant.id, customerId, b);
  return rentalAction(db, tenant.id, customerId, action, b);
}
