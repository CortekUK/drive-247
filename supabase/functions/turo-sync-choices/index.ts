/**
 * turo-sync-choices — the operator decides what Turo Sync brings in.
 *
 * Ghulam, 5 Dec 2026: "if he wants to sync 9 out of 10 things and not 1, that's
 * up to him". Three choices, each per company (see
 * supabase/migrations/20261205130000_turo_sync_choices.sql):
 *
 *   set_auto_import { on }                 tenants.turo_auto_import
 *   set_car         { turo_vehicle_id, sync }   switch one Turo car on or off
 *   set_trip        { reservation_row_id, skip } skip or include one trip
 *
 * What it never does: delete a trip, cancel or change a rental, or touch a trip
 * that is already imported. Switching a car off sets its WAITING trips aside;
 * rentals already imported stay exactly as they are (cancel them from the
 * rental if that is what you want).
 *
 * Tenant comes from the signed-in user's app_users row, never the body; a
 * super admin (tenant_id NULL) names one. Viewers can look but not choose.
 */
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";

type Actor = { appUserId: string; tenantId: string | null; isSuperAdmin: boolean; role: string | null };

/** Trip states a choice may move. Imported and cancellation rows are never touched. */
const WAITING = ["pending_match", "staged", "conflict"];
const CAR_OFF_REASON = "car not synced";
const SKIP_REASON = "skipped by operator";

function asText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t && t.length <= max ? t : null;
}

async function resolveActor(supabase: SupabaseClient, authHeader: string | null): Promise<Actor | null> {
  if (!authHeader) return null;
  const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return null;
  const { data: userData } = await supabase.auth.getUser(jwt);
  const authUserId = userData?.user?.id;
  if (!authUserId) return null;
  const { data: appUser } = await supabase
    .from("app_users")
    .select("id, tenant_id, is_active, is_super_admin, role")
    .eq("auth_user_id", authUserId)
    .maybeSingle();
  if (!appUser || appUser.is_active === false) return null;
  return {
    appUserId: appUser.id as string,
    tenantId: (appUser.tenant_id as string | null) ?? null,
    isSuperAdmin: appUser.is_super_admin === true,
    role: (appUser.role as string | null) ?? null,
  };
}

/** Put set-aside rows back in the queue: ignored -> pending_match, then stage the
 *  ones whose car is matched (the trigger attaches the mapping on the first
 *  update; ignored -> staged is not one legal step). */
async function reopen(supabase: SupabaseClient, tenantId: string, rowIds: string[]): Promise<number> {
  if (rowIds.length === 0) return 0;
  const nowIso = new Date().toISOString();
  const { data: reopened, error } = await supabase
    .from("turo_bridge_reservations")
    .update({ sync_state: "pending_match", state_reason: "put back by operator", updated_at: nowIso })
    .eq("tenant_id", tenantId)
    .eq("sync_state", "ignored")
    .in("id", rowIds)
    .select("id, sync_state, vehicle_map_id, matched_vehicle_id");
  if (error) throw new Error(error.message);
  const toStage = (reopened ?? [])
    .filter((r) => r.sync_state === "pending_match" && r.vehicle_map_id && r.matched_vehicle_id)
    .map((r) => r.id as string);
  if (toStage.length) {
    const { error: stageErr } = await supabase
      .from("turo_bridge_reservations")
      .update({ sync_state: "staged", state_reason: "put back by operator; car already matched", updated_at: nowIso })
      .eq("tenant_id", tenantId)
      .eq("sync_state", "pending_match")
      .in("id", toStage);
    if (stageErr) throw new Error(stageErr.message);
  }
  return (reopened ?? []).length;
}

async function audit(supabase: SupabaseClient, tenantId: string, actor: Actor, action: string, details: Record<string, unknown>) {
  await supabase.from("audit_logs").insert({
    actor_id: actor.appUserId,
    action,
    entity_type: "turo_sync",
    tenant_id: tenantId,
    details,
    is_super_admin_action: actor.isSuperAdmin,
  }).then(() => {}, () => {});
}

Deno.serve(async (req) => {
  const preflight = handleCors(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return errorResponse("Method not allowed. POST a JSON body.", 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!supabaseUrl || !serviceRoleKey) return errorResponse("Server is not configured.", 500);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return errorResponse("Body must be JSON.", 400); }
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const actor = await resolveActor(supabase, req.headers.get("Authorization"));
  if (!actor) return errorResponse("Please sign in to Drive247 again.", 401);
  if (!actor.isSuperAdmin && actor.role === "viewer") {
    return errorResponse("Your role can view Turo Sync but not change what it brings in.", 403);
  }

  const claimedTenant = asText(body.tenant_id ?? body.tenantId, 64);
  let tenantId = actor.tenantId;
  if (actor.isSuperAdmin) {
    tenantId = claimedTenant ?? actor.tenantId;
    if (!tenantId) return errorResponse("Super admins must name a tenant_id.", 400);
  } else if (claimedTenant && claimedTenant !== actor.tenantId) {
    return errorResponse("That account is not the one you are signed into.", 403);
  }
  if (!tenantId) return errorResponse("No Drive247 account is linked to this user.", 403);

  const action = asText(body.action, 30);
  const nowIso = new Date().toISOString();

  try {
    // ---- import automatically ------------------------------------------------
    if (action === "set_auto_import") {
      if (typeof body.on !== "boolean") return errorResponse("Say on: true or on: false.", 400);
      const { error } = await supabase.from("tenants").update({ turo_auto_import: body.on }).eq("id", tenantId);
      if (error) return errorResponse(error.message, 400);
      await audit(supabase, tenantId, actor, "turo_auto_import_set", { on: body.on });
      return jsonResponse({ ok: true, auto_import: body.on });
    }

    // ---- one Turo car on or off ----------------------------------------------
    if (action === "set_car") {
      const turoVehicleId = asText(body.turo_vehicle_id, 120);
      if (!turoVehicleId || typeof body.sync !== "boolean") {
        return errorResponse("Send turo_vehicle_id and sync: true or false.", 400);
      }
      const { data: carRows, error: rowsErr } = await supabase
        .from("turo_bridge_reservations")
        .select("id, sync_state, state_reason, turo_vehicle_id, promoted_rental_id")
        .eq("tenant_id", tenantId)
        .ilike("turo_vehicle_id", turoVehicleId);
      if (rowsErr) return errorResponse(rowsErr.message, 400);

      if (body.sync === false) {
        const { error } = await supabase.from("turo_sync_car_exclusions").upsert(
          { tenant_id: tenantId, turo_vehicle_id: turoVehicleId, excluded_by: actor.appUserId, excluded_at: nowIso },
          { onConflict: "tenant_id,turo_vehicle_id" },
        );
        if (error) return errorResponse(error.message, 400);
        // A trip that already has a rental is never set aside, even when it is
        // flagged "Needs a look" (Turo moved it, or its new dates clash).
        const waiting = (carRows ?? [])
          .filter((r) => WAITING.includes(r.sync_state as string) && !r.promoted_rental_id)
          .map((r) => r.id as string);
        if (waiting.length) {
          const { error: setAsideErr } = await supabase
            .from("turo_bridge_reservations")
            .update({ sync_state: "ignored", ignored_by: actor.appUserId, ignored_at: nowIso, state_reason: CAR_OFF_REASON, updated_at: nowIso })
            .eq("tenant_id", tenantId)
            .is("promoted_rental_id", null)
            .in("id", waiting);
          if (setAsideErr) return errorResponse(setAsideErr.message, 400);
        }
        await audit(supabase, tenantId, actor, "turo_car_sync_off", { turo_vehicle_id: turoVehicleId, trips_set_aside: waiting.length });
        return jsonResponse({ ok: true, sync: false, trips_set_aside: waiting.length });
      }

      const { error: delErr } = await supabase
        .from("turo_sync_car_exclusions")
        .delete()
        .eq("tenant_id", tenantId)
        .ilike("turo_vehicle_id", turoVehicleId);
      if (delErr) return errorResponse(delErr.message, 400);
      // Only trips set aside BECAUSE the car was off come back; a trip the
      // operator skipped on its own stays skipped.
      const setAside = (carRows ?? [])
        .filter((r) => r.sync_state === "ignored" && r.state_reason === CAR_OFF_REASON)
        .map((r) => r.id as string);
      const back = await reopen(supabase, tenantId, setAside);
      await audit(supabase, tenantId, actor, "turo_car_sync_on", { turo_vehicle_id: turoVehicleId, trips_back: back });
      return jsonResponse({ ok: true, sync: true, trips_back: back });
    }

    // ---- one trip skipped or included ----------------------------------------
    if (action === "set_trip") {
      const rowId = asText(body.reservation_row_id, 64);
      if (!rowId || typeof body.skip !== "boolean") return errorResponse("Send reservation_row_id and skip: true or false.", 400);
      const { data: row, error: rowErr } = await supabase
        .from("turo_bridge_reservations")
        .select("id, sync_state, state_reason, reservation_id, turo_vehicle_id, promoted_rental_id")
        .eq("tenant_id", tenantId)
        .eq("id", rowId)
        .maybeSingle();
      if (rowErr) return errorResponse(rowErr.message, 400);
      if (!row) return errorResponse("That trip is not on this account.", 404);

      if (body.skip) {
        if (row.sync_state === "promoted" || row.promoted_rental_id) {
          return errorResponse("This trip is already imported. To undo it, cancel its rental.", 409);
        }
        if (!WAITING.includes(row.sync_state as string)) {
          return errorResponse("This trip can't be skipped in its current state.", 409);
        }
        const { error } = await supabase
          .from("turo_bridge_reservations")
          .update({ sync_state: "ignored", ignored_by: actor.appUserId, ignored_at: nowIso, state_reason: SKIP_REASON, updated_at: nowIso })
          .eq("tenant_id", tenantId)
          .eq("id", rowId);
        if (error) return errorResponse(error.message, 400);
        await audit(supabase, tenantId, actor, "turo_trip_skipped", { reservation_id: row.reservation_id });
        return jsonResponse({ ok: true, skipped: true });
      }

      if (row.sync_state !== "ignored") return jsonResponse({ ok: true, skipped: false, unchanged: true });
      if (row.turo_vehicle_id) {
        const { data: excl } = await supabase
          .from("turo_sync_car_exclusions")
          .select("turo_vehicle_id")
          .eq("tenant_id", tenantId)
          .ilike("turo_vehicle_id", row.turo_vehicle_id as string)
          .maybeSingle();
        if (excl) return errorResponse("This trip's car is switched off in Turo Sync. Switch the car on first.", 409);
      }
      await reopen(supabase, tenantId, [rowId]);
      await audit(supabase, tenantId, actor, "turo_trip_included", { reservation_id: row.reservation_id });
      return jsonResponse({ ok: true, skipped: false });
    }

    return errorResponse("Unknown action. Use set_auto_import, set_car or set_trip.", 400);
  } catch (e) {
    console.error("[TURO-CHOICES]", e instanceof Error ? e.message : e);
    return errorResponse(e instanceof Error ? e.message : "Something went wrong.", 500);
  }
});
