import { json, serverDb, tenantFromRequest } from "@/lib/server/public-booking";
import { DOCUMENT_BUCKET, toDocumentPath } from "@/lib/document-path";

export const dynamic = "force-dynamic";

/**
 * feat-024 privacy · following an ID check that a visitor with no login started.
 *
 *   status  how far the check is, and what it read, for the page that started it
 *   step    the phone page saying which picture it is on
 *
 * The random session id is the key: only the browser that started the check and the phone that
 * scanned its code have it. There is no lookup by email (there used to be one, and it returned
 * a person's name, licence number and ID pictures to anyone who typed their address).
 */

const STEPS = new Set([
  "init", "qr_scanned", "document_front", "document_back", "selfie", "uploading", "processing", "completed",
]);

const FIELDS =
  "status, review_status, review_result, first_name, last_name, document_number, date_of_birth, ai_face_match_score, verification_step, upload_progress, created_at, document_front_url, document_back_url, selfie_image_url";

const PICTURES = ["document_front_url", "document_back_url", "selfie_image_url"] as const;

export async function POST(req: Request) {
  const tenant = await tenantFromRequest(req);
  if (!tenant) return json({ error: "unknown site" }, 404);

  const b = (await req.json().catch(() => null)) as Record<string, any> | null;
  const sessionId = b?.sessionId;
  if (typeof sessionId !== "string" || !/^[0-9a-f-]{36}$/i.test(sessionId)) return json({ error: "bad request" }, 400);

  const db = serverDb();
  const ours = `tenant_id.eq.${tenant.id},tenant_id.is.null`;

  if (b?.action === "status") {
    const { data } = await db
      .from("identity_verifications")
      .select(FIELDS)
      .eq("session_id", sessionId)
      .or(ours)
      .maybeSingle();
    if (!data) return json({ verification: null });
    const { created_at, ...row } = data as Record<string, any>;
    // The pictures this browser just sent, as ten-minute links, and only on the day of the check.
    const fresh = Date.now() - new Date(created_at).getTime() < 24 * 60 * 60 * 1000;
    for (const key of PICTURES) {
      const path = fresh ? toDocumentPath(row[key]) : null;
      row[key] = path ? (await db.storage.from(DOCUMENT_BUCKET).createSignedUrl(path, 600)).data?.signedUrl ?? null : null;
    }
    return json({ verification: row });
  }

  if (b?.action === "step") {
    if (!STEPS.has(b.step)) return json({ error: "bad request" }, 400);
    const p = b.uploadProgress;
    const { error } = await db
      .from("identity_verifications")
      .update({
        verification_step: b.step,
        updated_at: new Date().toISOString(),
        ...(p && typeof p === "object"
          ? { upload_progress: { document_front: !!p.document_front, document_back: !!p.document_back, selfie: !!p.selfie } }
          : {}),
      } as never)
      .eq("session_id", sessionId)
      .or(ours)
      .neq("status", "completed");
    return error ? json({ error: "could not save" }, 500) : json({ ok: true });
  }

  return json({ error: "unknown action" }, 400);
}
