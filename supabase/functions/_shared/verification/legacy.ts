// Didit behind the first ID check's links (/verify/<token>), for every company.
//
// Every v1 screen (the booking widget, the customer portal, the invite form, the v1 portal's dialogs, a
// second driver's email) makes an `identity_verifications` row and hands out /verify/<token>. The screens
// then watch that row. So the link now runs Didit, and the answer is written back to the same row in the
// same shape `process-ai-verification` writes: no screen has to know which of the two did the check.
//
// When Didit is not set up on a server (no key), nothing here runs and the page takes photos as before.
//
// The row keeps provider "ai" because the portal's readers filter on it. `verification_token` holds
// "didit:<Didit's session id>" once Didit has the check: that is how the webhook and the sweep know it.

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { bookingOriginFromSite } from "./booking.ts";
import { CONSENT_VERSION, standardConsent } from "./consent.ts";
import { createSession, DiditUnavailable, getDecision, isConfigured } from "./didit.ts";
import { normaliseDocumentNumber, standardResult } from "./standard.ts";
import { photoBytes, sameFaceNames, saveCustomer, todayUtc } from "./store.ts";

type Sb = SupabaseClient;

const MARK = "didit:";
const DECIDED = ["Approved", "Declined", "In Review"];
const DONE = ["completed", "expired"];
const PUBLIC_BUCKET = "customer-documents"; // where the v1 screens read an ID check's photos
const COLUMNS = "id, customer_id, tenant_id, external_user_id, session_id, status, review_result, first_name, last_name, " +
  "qr_session_token, qr_session_expires_at, verification_token, upload_progress";

export function diditIdOf(row: { verification_token?: string | null }): string | null {
  return row.verification_token?.startsWith(MARK) ? row.verification_token.slice(MARK.length) : null;
}

function driverIdOf(row: any): string | null {
  const m = /^additional_driver_([0-9a-f-]{36})$/i.exec(row.external_user_id ?? "");
  return m && !row.customer_id ? m[1] : null;
}

export async function legacyByToken(sb: Sb, token: unknown): Promise<any | null> {
  if (typeof token !== "string" || !/^[0-9a-f-]{36}-[0-9a-z]{6,12}$/i.test(token)) return null;
  const { data } = await sb.from("identity_verifications").select(COLUMNS)
    .eq("qr_session_token", token).eq("verification_provider", "ai").maybeSingle();
  return data;
}

function stateOf(row: any): string {
  if (row.status === "completed") {
    return row.review_result === "GREEN" ? "verified" : row.review_result === "RETRY" ? "needs_review" : "failed";
  }
  if (row.status === "expired") return "ended";
  // Started in time and finished a little late is still finished: Didit has its own end.
  if (diditIdOf(row)) return "open";
  return new Date(row.qr_session_expires_at ?? 0).getTime() > Date.now() ? "open" : "ended";
}

async function personName(sb: Sb, row: any): Promise<string> {
  const driver = driverIdOf(row);
  const { data } = driver
    ? await sb.from("rental_additional_drivers").select("name").eq("id", driver).maybeSingle()
    : row.customer_id
      ? await sb.from("customers").select("name").eq("id", row.customer_id).maybeSingle()
      : { data: null };
  return String(data?.name ?? `${row.first_name ?? ""} ${row.last_name ?? ""}`).trim();
}

async function pageModel(sb: Sb, row: any) {
  const [{ data: tenant }, name] = await Promise.all([
    sb.from("tenants").select("company_name, logo_url").eq("id", row.tenant_id).maybeSingle(),
    personName(sb, row),
  ]);
  const company = (tenant?.company_name || "Drive 247").trim();
  return {
    state: stateOf(row),
    standalone: true, // no booking page to go back to on this phone
    company: { name: company, logoUrl: tenant?.logo_url ?? null },
    firstName: name.split(/\s+/)[0] || null,
    expiresAt: row.qr_session_expires_at,
    consentGiven: row.upload_progress?.didit_consent === CONSENT_VERSION,
    checkStarted: !!diditIdOf(row),
    standardConsent: standardConsent(company),
    premiumConsents: [],
    checks: [{
      key: "standard", name: "Driving licence and selfie",
      description: "That the licence is real and in date, and that it is yours.",
    }],
    consentVersion: CONSENT_VERSION,
  };
}

/** Opening, agreeing to and starting the check. The same three actions, and answers, as the newer page. */
export async function legacyAction(sb: Sb, row: any, body: any, req: Request): Promise<{ status: number; data: unknown }> {
  const bad = (status: number, error: string) => ({ status, data: { error } });
  // `photos` tells the page to take the photos itself, as it always has.
  if (!isConfigured()) return { status: 200, data: { engine: "photos" } };
  const now = new Date().toISOString();

  if (body.action === "open") {
    const didit = diditIdOf(row);
    if (body.done === true && didit && !DONE.includes(row.status)) {
      // Back from Didit: ask for the answer now instead of waiting for the webhook.
      const decision = await getDecision(didit).catch(() => null);
      if (decision) await finishLegacy(sb, row.id, decision);
      row = (await sb.from("identity_verifications").select(COLUMNS).eq("id", row.id).maybeSingle()).data ?? row;
    } else if (row.status === "init" && stateOf(row) === "open") {
      // The screen showing the code follows `verification_step`.
      await sb.from("identity_verifications")
        .update({ status: "pending", review_status: "pending", verification_step: "qr_scanned", updated_at: now }).eq("id", row.id).eq("status", "init");
    }
    return { status: 200, data: await pageModel(sb, row) };
  }

  if (stateOf(row) !== "open") return bad(409, "not_open");
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || null;
  const ua = (req.headers.get("user-agent") ?? "").slice(0, 300) || null;

  if (body.action === "consent") {
    const agreed = body.standard === true;
    const { error } = await sb.from("audit_logs").insert({
      tenant_id: row.tenant_id, actor_id: null, action: agreed ? "verification_consent_given" : "verification_consent_refused",
      entity_type: row.customer_id ? "customer" : "identity_verification", entity_id: row.customer_id ?? row.id,
      details: { identity_verification_id: row.id, version: CONSENT_VERSION, ip, ua }, activity_source: "system",
    });
    if (error) {
      // No record of the consent, no check.
      console.error("[verification-legacy] consent not recorded", error.message);
      return bad(503, "try_again");
    }
    if (!agreed) {
      await settle(sb, row, { status: "failed", reason: "The customer did not agree to the check", update: {} });
      return { status: 200, data: { ok: true, state: "failed" } };
    }
    await sb.from("identity_verifications")
      .update({ upload_progress: { ...(row.upload_progress ?? {}), didit_consent: CONSENT_VERSION }, updated_at: now }).eq("id", row.id);
    return { status: 200, data: { ok: true } };
  }

  if (body.action === "start-didit") {
    if (row.upload_progress?.didit_consent !== CONSENT_VERSION) return bad(409, "no_consent");
    const { data: tenant } = await sb.from("tenants").select("slug, custom_booking_domain").eq("id", row.tenant_id).maybeSingle();
    const origin = bookingOriginFromSite(tenant?.slug ?? "", tenant?.custom_booking_domain ?? null, req);
    try {
      const didit = await createSession({
        sessionId: row.id, tenantId: row.tenant_id, customerId: row.customer_id ?? row.id,
        callback: `${origin}/verify/${row.qr_session_token}?done=1`,
        secondsLeft: (new Date(row.qr_session_expires_at).getTime() - Date.now()) / 1000,
        sandboxScenario: typeof body.sandboxScenario === "string" ? body.sandboxScenario.slice(0, 80) : undefined,
      });
      const { error } = await sb.from("identity_verifications").update({
        verification_token: MARK + didit.session_id, status: "pending", review_status: "pending",
        verification_step: "document_front", updated_at: now,
      }).eq("id", row.id);
      if (error) return bad(503, "try_again");
      return { status: 200, data: { url: didit.url } };
    } catch (e) {
      if (e instanceof DiditUnavailable) return bad(503, "provider_unavailable");
      throw e;
    }
  }
  return bad(400, "unknown_action");
}

/** Copies Didit's short-lived pictures to where the v1 screens look for them. */
async function copyPhotos(sb: Sb, sessionId: string, images: { front: string | null; back: string | null; selfie: string | null }) {
  const names = { front: "document-front", back: "document-back", selfie: "selfie" } as const;
  const out: Record<string, string | null> = { front: null, back: null, selfie: null };
  for (const key of ["front", "back", "selfie"] as const) {
    const photo = await photoBytes(images[key]);
    if (!photo) continue;
    const path = `ai-verification/${sessionId}/${names[key]}.jpg`;
    const { error } = await sb.storage.from(PUBLIC_BUCKET).upload(path, photo.bytes, { contentType: photo.type, upsert: true });
    if (error) console.error("[verification-legacy] photo upload failed", key, error.message);
    else out[key] = sb.storage.from(PUBLIC_BUCKET).getPublicUrl(path).data.publicUrl;
  }
  return out;
}

/** The one write of a verdict: the row, then whoever it was about. A finished row is left alone. */
async function settle(sb: Sb, row: any, a: {
  status: "verified" | "needs_review" | "failed"; reason: string | null;
  update: Record<string, unknown>; details?: any; blockedReason?: string | null;
}): Promise<boolean> {
  const now = new Date().toISOString();
  const driver = driverIdOf(row);
  // Nobody reviews a second driver by hand, so "have a look" is a check they do again.
  const status = driver && a.status === "needs_review" ? "failed" : a.status;
  const reason = driver && a.status === "needs_review"
    ? "We could not confirm this licence. Please try again with clearer photos." : a.reason;

  const { data: claimed, error } = await sb.from("identity_verifications").update({
    ...a.update,
    status: "completed", review_status: "completed", verification_step: "completed",
    review_result: status === "verified" ? "GREEN" : status === "needs_review" ? "RETRY" : "RED",
    rejection_reason: status === "verified" ? null : reason,
    verification_completed_at: now, updated_at: now,
  }).eq("id", row.id).not("status", "in", `(${DONE.join(",")})`).select("id, customer_id");
  if (error) throw new Error(`legacy verdict: ${error.message}`);
  if (!claimed?.length) return false;

  const d = a.details;
  if (driver) {
    // Only the newest link speaks for the driver.
    await sb.from("rental_additional_drivers")
      .update({ verification_status: status === "verified" ? "verified" : "rejected", ...(d?.document_number ? { license_number: d.document_number } : {}) })
      .eq("id", driver).or(`identity_verification_id.is.null,identity_verification_id.eq.${row.id}`);
    return true;
  }
  const customerId = claimed[0].customer_id; // read now: a booking may have been made while they were checking
  if (!customerId) return true;

  const customer: Record<string, unknown> = {
    identity_verification_status: status === "verified" ? "verified" : status === "failed" ? "rejected" : "pending",
    verification_status: status, // the v2 portal's own column, so both portals say the same
    ...(a.blockedReason ? { is_blocked: true, blocked_at: now, blocked_reason: a.blockedReason } : {}),
  };
  if (status === "verified" && d) {
    Object.assign(customer, licenceColumns(d));
  }
  await saveCustomer(sb, customerId, customer);
  return true;
}

/** What a passed check puts on the customer. */
function licenceColumns(d: any): Record<string, unknown> {
  return {
    ...(d.date_of_birth ? { date_of_birth: d.date_of_birth } : {}),
    ...(d.document_number ? { license_number: d.document_number } : {}),
    ...(d.region ? { license_state: d.region } : {}),
    ...(d.expiry ? { licence_expiry_date: d.expiry } : {}),
    ...(d.full_name ? { licence_name: d.full_name } : {}),
    ...(d.issued ? { licence_issue_date: d.issued } : {}),
    licence_document_type: d.document_type,
    licence_document_subtype: d.document_subtype,
    licence_issuing_country: d.country,
    identity_details_source: "verified",
  };
}

/** Didit's decision → the row, as the first check would have written it. Safe to call twice. */
export async function finishLegacy(sb: Sb, rowId: string, decision: any): Promise<boolean> {
  if (!decision || !DECIDED.includes(String(decision.status))) return false;
  if (decision.vendor_data && String(decision.vendor_data) !== rowId) return false; // somebody else's check
  const { data: row } = await sb.from("identity_verifications").select(COLUMNS).eq("id", rowId).maybeSingle() as { data: any };
  if (!row || DONE.includes(row.status)) return false;

  const [{ data: tenant }, name, sameFace] = await Promise.all([
    sb.from("tenants").select("minimum_rental_age, accepted_verification_document").eq("id", row.tenant_id).maybeSingle(),
    personName(sb, row),
    sameFaceNames(sb, decision, row.tenant_id, row.customer_id ?? "00000000-0000-0000-0000-000000000000"),
  ]);
  const number = normaliseDocumentNumber(decision?.id_verifications?.[0]?.document_number);
  let blocked: string | null = null;
  if (number) {
    const { data: rows } = await sb.from("blocked_identities").select("identity_number, reason")
      .eq("tenant_id", row.tenant_id).eq("is_active", true).in("identity_type", ["license", "id_card", "passport"]);
    const hit = (rows ?? []).find((r: any) => normaliseDocumentNumber(r.identity_number) === number);
    blocked = hit ? hit.reason ?? "Blocked" : null;
  }
  const result = standardResult(decision, {
    customerName: name, minimumAge: tenant?.minimum_rental_age ?? null,
    acceptedDocument: tenant?.accepted_verification_document ?? "drivers_license",
    today: todayUtc(), blockedReason: blocked, sameFaceNames: sameFace,
  });
  const d = result.details;
  const face = decision?.face_matches?.[0] ?? {};
  const faceLine = result.lines.find((l) => l.check === "face_match")?.result;
  const photos = await copyPhotos(sb, row.session_id ?? row.id, d.images);
  const type = (d.document_type ?? "").toLowerCase();

  return await settle(sb, row, {
    status: result.outcome, reason: result.reason, details: d,
    blockedReason: blocked ? `Blocked identity: ${blocked}` : null,
    update: {
      ...(d.first_name || d.last_name ? { first_name: d.first_name, last_name: d.last_name } : {}),
      date_of_birth: d.date_of_birth,
      document_type: type.includes("driver") ? "drivers_license" : type.includes("passport") ? "passport" : type ? "id_card" : null,
      document_number: d.document_number, document_country: d.country,
      document_issuing_date: d.issued, document_expiry_date: d.expiry,
      address: d.address ? [d.address.street, d.address.city, d.address.state, d.address.zip].filter(Boolean).join(", ") || null : null,
      ai_ocr_data: {
        firstName: d.first_name, lastName: d.last_name, dateOfBirth: d.date_of_birth, documentType: d.document_type,
        documentNumber: d.document_number, documentCountry: d.country, documentExpiry: d.expiry, engine: "didit", lines: result.lines,
      },
      ai_face_match_score: typeof face.score === "number" ? face.score / 100 : null,
      ai_face_match_result: faceLine === "pass" ? "match" : faceLine === "fail" ? "no_match" : "pending",
      document_front_url: photos.front, document_back_url: photos.back, selfie_image_url: photos.selfie,
    },
  });
}

/** The webhook's answer for one of these rows. False when the id is not one of ours. */
export async function legacyWebhook(sb: Sb, ourId: string, diditId: string, status: string): Promise<boolean> {
  const { data: row } = await sb.from("identity_verifications").select(COLUMNS).eq("id", ourId).maybeSingle() as { data: any };
  if (!row) return false;
  if (diditIdOf(row) !== diditId || DONE.includes(row.status)) return true;
  if (status === "In Progress") {
    await sb.from("identity_verifications").update({ verification_step: "processing", updated_at: new Date().toISOString() }).eq("id", row.id);
  } else if (DECIDED.includes(status)) {
    await finishLegacy(sb, row.id, await getDecision(diditId));
  }
  return true;
}

/** Checks whose webhook never came. Looks back one day, then leaves them. */
export async function sweepLegacy(sb: Sb, safe: (fn: () => Promise<void>) => Promise<void>): Promise<number> {
  if (!isConfigured()) return 0;
  const { data } = await sb.from("identity_verifications").select("id, verification_token")
    .like("verification_token", `${MARK}%`).not("status", "in", `(${DONE.join(",")})`)
    .gte("created_at", new Date(Date.now() - 24 * 3_600_000).toISOString())
    .lt("updated_at", new Date(Date.now() - 3 * 60_000).toISOString()).limit(50);
  let finished = 0;
  for (const row of data ?? []) {
    await safe(async () => { if (await finishLegacy(sb, row.id, await getDecision(diditIdOf(row)!))) finished++; });
  }
  return finished;
}
