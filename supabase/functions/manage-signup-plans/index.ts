// =============================================================================
// manage-signup-plans — super-admin CRUD for the PUBLIC signup plans.
//
// These are the plans on drive-247.com/#pricing that a stranger can subscribe
// to. They are NOT the per-tenant `subscription_plans` rows (that is
// `manage-subscription-plans`, a different function against a different table).
//
// THE ONE RULE: the DATABASE decides what is DISPLAYED; STRIPE decides what is
// CHARGED. Those must never disagree, which is why a price change writes Stripe
// FIRST and the row SECOND — see `handleUpdatePrice`.
//
// Everything here is service_role. `signup_plans` grants anon SELECT on visible
// rows only and no write of any kind, so the browser cannot reach this data
// except through this function.
// =============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import {
  getSignupStripeClient,
  getSignupStripeMode,
  getOrCreateSignupProduct,
} from "../_shared/signup-stripe.ts";
import { MAX_SIGNUP_PLAN_TRIAL_DAYS } from "../_shared/signup-trial.ts";

const LOG = "[manage-signup-plans]";

/** Stripe rejects unit_amount outside this range. */
const MIN_AMOUNT_CENTS = 50;
const MAX_AMOUNT_CENTS = 99_999_999;

/** A signup on a plan within this window may still resume by its plan_key. */
const SIGNUP_IN_FLIGHT_MS = 48 * 60 * 60 * 1000;

const PLAN_COLUMNS =
  "id, plan_key, name, tagline, fleet_band, max_vehicles, amount_cents, currency, " +
  '"interval", bullets, is_highlighted, is_visible, sort_order, stripe_price_id, ' +
  "stripe_lookup_key, price_version, created_at, updated_at";

/** Structured failure so the admin UI can branch on `code`, not on prose. */
function fail(code: string, message: string, status: number, detail?: unknown) {
  return jsonResponse({ error: message, code, ...(detail ? { detail } : {}) }, status);
}

/**
 * The caller must be a SUPER admin, not merely signed in.
 *
 * `verify_jwt` proves only that SOME project JWT was presented, and the public
 * anon key satisfies that — so without this check the pricing of the entire
 * platform would be editable by anyone who opened the marketing site.
 * Mirrors manage-subscription-plans' `isSuperAdmin`.
 */
async function requireSuperAdmin(
  supabase: any,
  authHeader: string | null,
): Promise<{ ok: true; userId: string } | { ok: false; res: Response }> {
  if (!authHeader?.startsWith("Bearer ")) {
    return { ok: false, res: fail("UNAUTHENTICATED", "Missing authorization header", 401) };
  }
  const token = authHeader.replace("Bearer ", "");
  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) {
    return { ok: false, res: fail("UNAUTHENTICATED", "Unauthorized", 401) };
  }
  const { data: appUser, error: auErr } = await supabase
    .from("app_users")
    .select("is_super_admin, is_active, tenant_id")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  // A failed probe must fail CLOSED — a transient DB error must never be
  // mistaken for "yes, this person may reprice the platform".
  if (auErr) {
    console.error(`${LOG} app_users probe failed:`, auErr.message);
    return { ok: false, res: fail("FORBIDDEN", "Not permitted", 403) };
  }
  if (appUser?.is_super_admin !== true || appUser?.is_active === false) {
    return { ok: false, res: fail("FORBIDDEN", "Super admin access required", 403) };
  }
  return { ok: true, userId: user.id };
}

/** Millisecond-precision compare — Postgres and JS render timestamptz differently. */
function sameInstant(a: unknown, b: unknown): boolean {
  const ta = Date.parse(String(a));
  const tb = Date.parse(String(b));
  return Number.isFinite(ta) && Number.isFinite(tb) && ta === tb;
}

/**
 * Optimistic concurrency. The client sends back the `updated_at` it loaded; if
 * the row has moved on, someone else edited it and we refuse rather than
 * silently overwriting their change (a lost update on a PRICE is money).
 */
async function loadForWrite(supabase: any, id: string, expectedUpdatedAt: unknown) {
  const { data, error } = await supabase
    .from("signup_plans")
    .select(PLAN_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`load failed: ${error.message}`);
  if (!data) return { err: fail("NOT_FOUND", "That plan no longer exists.", 404) };
  if (expectedUpdatedAt && !sameInstant(data.updated_at, expectedUpdatedAt)) {
    return {
      err: fail(
        "STALE_WRITE",
        "Another admin changed this plan while you were editing. Reload to see their version.",
        409,
      ),
    };
  }
  return { row: data };
}

/**
 * `trial_days` is attached in a SECOND read rather than added to PLAN_COLUMNS.
 * The column arrives by a hand-applied migration; folding it into the main
 * select would make every read on this page fail until then. Missing = 0.
 */
async function withTrialDays(supabase: any, rows: any[]): Promise<any[]> {
  const days = new Map<string, number>();
  if (rows.length) {
    const { data, error } = await supabase
      .from("signup_plans")
      .select("id, trial_days")
      .in("id", rows.map((r: any) => r.id));
    if (!error) for (const r of data ?? []) days.set(r.id, Number(r.trial_days) || 0);
  }
  return rows.map((r: any) => ({ ...r, trial_days: days.get(r.id) ?? 0 }));
}

async function withTrial(supabase: any, row: any) {
  return (await withTrialDays(supabase, [row]))[0];
}

async function listPlans(supabase: any) {
  // Service role, so this deliberately returns INVISIBLE plans too — the whole
  // point of the admin page is to manage the ones the public cannot see.
  const { data, error } = await supabase
    .from("signup_plans")
    .select(PLAN_COLUMNS)
    .order("sort_order", { ascending: true });
  if (error) throw new Error(`list failed: ${error.message}`);
  return await withTrialDays(supabase, data ?? []);
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return errorResponse("Method not allowed", 405);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const auth = await requireSuperAdmin(supabase, req.headers.get("Authorization"));
  if (!auth.ok) return auth.res;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_BODY", "Malformed request.", 400);
  }

  try {
    switch (body?.action) {
      // ---------------------------------------------------------------------
      case "list":
        return jsonResponse({ plans: await listPlans(supabase) });

      // ---------------------------------------------------------------------
      // A NEW plan (Oct 17 2026). Stripe first, row second — same order and
      // reason as update-price. It starts HIDDEN so the admin can finish the
      // card before anyone can buy it; the card's switch puts it live.
      // ---------------------------------------------------------------------
      case "create": {
        const name = String(body.name ?? "").trim();
        if (name.length < 2 || name.length > 40) {
          return fail("VALIDATION_FAILED", "Name must be 2–40 characters.", 400, { field: "name" });
        }
        const amount = Number(body.amount_cents);
        if (!Number.isInteger(amount) || amount < MIN_AMOUNT_CENTS || amount > MAX_AMOUNT_CENTS) {
          return fail(
            "VALIDATION_FAILED",
            `Price must be between $${(MIN_AMOUNT_CENTS / 100).toFixed(2)} and $${(MAX_AMOUNT_CENTS / 100).toLocaleString()}.`,
            400,
            { field: "amount_cents" },
          );
        }
        const maxVehicles = Number(body.max_vehicles);
        if (!Number.isInteger(maxVehicles) || maxVehicles < 1 || maxVehicles > 10_000) {
          return fail("VALIDATION_FAILED", "Max vehicles must be a whole number between 1 and 10,000.", 400, { field: "max_vehicles" });
        }
        // Optional (Nov 1 2026): the dialog now asks for the range and the
        // one-line description the pricing page shows, e.g. "1–5 vehicles" /
        // "For smaller independent operators". Older clients omit both.
        const minVehicles = body.min_vehicles === undefined || body.min_vehicles === null ? null : Number(body.min_vehicles);
        if (minVehicles !== null && (!Number.isInteger(minVehicles) || minVehicles < 1 || minVehicles > maxVehicles)) {
          return fail("VALIDATION_FAILED", "Min vehicles must be a whole number from 1 up to max vehicles.", 400, { field: "min_vehicles" });
        }
        const tagline = String(body.tagline ?? "").trim();
        if (tagline.length > 160) {
          return fail("VALIDATION_FAILED", "Description must be 160 characters or fewer.", 400, { field: "tagline" });
        }

        const { data: existing, error: exErr } = await supabase
          .from("signup_plans")
          .select("plan_key, sort_order");
        if (exErr) throw new Error(`create preload failed: ${exErr.message}`);
        const taken = new Set((existing ?? []).map((r: any) => String(r.plan_key)));

        // plan_key is what signup, Stripe metadata and the subscription row
        // carry, so it is a stable slug of the name, never edited afterwards.
        const base =
          name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 24) || "plan";
        const slug = /^[a-z]/.test(base) ? base : `plan_${base}`.slice(0, 24);
        let planKey = slug;
        for (let n = 2; taken.has(planKey); n++) planKey = `${slug}_${n}`;

        const sortOrder =
          Math.max(0, ...(existing ?? []).map((r: any) => Number(r.sort_order) || 0)) + 1;

        const mode = getSignupStripeMode();
        const stripe = getSignupStripeClient(mode);
        const lookupKey = `d247_signup_${planKey}_usd_${amount}_v1`;
        const productId = await getOrCreateSignupProduct(stripe);
        const price = await stripe.prices.create(
          {
            product: productId,
            unit_amount: amount,
            currency: "usd",
            recurring: { interval: "month" },
            lookup_key: lookupKey,
            nickname: `Drive247 ${name} (self-serve)`,
            metadata: { d247_signup_plan: planKey, plan_name: name },
          },
          { idempotencyKey: `d247-signup-create-${planKey}-${amount}-v1` },
        );

        const band =
          minVehicles === null
            ? `Up to ${maxVehicles} vehicles`
            : minVehicles === maxVehicles
              ? `${maxVehicles} vehicle${maxVehicles === 1 ? "" : "s"}`
              : `${minVehicles}–${maxVehicles} vehicles`;
        const { data, error } = await supabase
          .from("signup_plans")
          .insert({
            plan_key: planKey,
            name,
            tagline,
            fleet_band: band,
            max_vehicles: maxVehicles,
            amount_cents: amount,
            currency: "usd",
            interval: "month",
            bullets: [
              minVehicles === null
                ? `Sized for fleets of up to ${maxVehicles} vehicles`
                : `Sized for fleets of ${band}`,
              "Unlimited bookings and customer records",
              "Unlimited staff logins with role-based access",
              "The full platform — nothing is held back",
            ],
            is_highlighted: false,
            is_visible: false,
            sort_order: sortOrder,
            stripe_price_id: price.id,
            stripe_lookup_key: lookupKey,
            price_version: 1,
            updated_by: auth.userId,
          })
          .select(PLAN_COLUMNS)
          .single();
        if (error) {
          console.error(`${LOG} create row FAILED after creating ${price.id}:`, error.message);
          return fail("CREATE_FAILED", "Stripe accepted the price but the plan could not be saved. Please retry.", 500);
        }
        console.log(`${LOG} created ${planKey} at ${amount} (price ${price.id})`);
        return jsonResponse({ plan: await withTrial(supabase, data) });
      }

      // ---------------------------------------------------------------------
      // Card content. Deliberately CANNOT touch amount_cents, currency,
      // interval, plan_key or visibility — each of those has its own action
      // with its own guard, so a content save can never move money by accident.
      // ---------------------------------------------------------------------
      case "update": {
        const loaded = await loadForWrite(supabase, body.id, body.updated_at);
        if (loaded.err) return loaded.err;

        const p = body.patch ?? {};
        const patch: Record<string, unknown> = {};

        if (p.name !== undefined) {
          const v = String(p.name).trim();
          if (v.length < 2 || v.length > 40) {
            return fail("VALIDATION_FAILED", "Name must be 2–40 characters.", 400, { field: "name" });
          }
          patch.name = v;
        }
        if (p.tagline !== undefined) {
          const v = String(p.tagline).trim();
          if (v.length > 160) {
            return fail("VALIDATION_FAILED", "Tagline must be 160 characters or fewer.", 400, { field: "tagline" });
          }
          patch.tagline = v;
        }
        if (p.fleet_band !== undefined) {
          const v = String(p.fleet_band).trim();
          if (v.length > 40) {
            return fail("VALIDATION_FAILED", "Fleet band must be 40 characters or fewer.", 400, { field: "fleet_band" });
          }
          patch.fleet_band = v;
        }
        if (p.max_vehicles !== undefined) {
          const n = Number(p.max_vehicles);
          if (!Number.isInteger(n) || n < 1 || n > 10_000) {
            return fail("VALIDATION_FAILED", "Max vehicles must be a whole number between 1 and 10,000.", 400, { field: "max_vehicles" });
          }
          patch.max_vehicles = n;
        }
        if (p.bullets !== undefined) {
          if (!Array.isArray(p.bullets) || p.bullets.length < 1 || p.bullets.length > 8) {
            return fail("VALIDATION_FAILED", "A plan needs between 1 and 8 bullet points.", 400, { field: "bullets" });
          }
          const cleaned = p.bullets.map((b: unknown) => String(b).trim()).filter(Boolean);
          if (cleaned.length !== p.bullets.length) {
            return fail("VALIDATION_FAILED", "Bullet points cannot be empty.", 400, { field: "bullets" });
          }
          if (cleaned.some((b: string) => b.length > 120)) {
            return fail("VALIDATION_FAILED", "Each bullet must be 120 characters or fewer.", 400, { field: "bullets" });
          }
          patch.bullets = cleaned;
        }

        if (!Object.keys(patch).length) {
          return jsonResponse({ plan: await withTrial(supabase, loaded.row) });
        }
        patch.updated_by = auth.userId;

        const { data, error } = await supabase
          .from("signup_plans")
          .update(patch)
          .eq("id", body.id)
          .select(PLAN_COLUMNS)
          .single();
        if (error) throw new Error(`update failed: ${error.message}`);
        return jsonResponse({ plan: await withTrial(supabase, data) });
      }

      // ---------------------------------------------------------------------
      // PRICE. The consequential one.
      // ---------------------------------------------------------------------
      case "update-price": {
        const loaded = await loadForWrite(supabase, body.id, body.updated_at);
        if (loaded.err) return loaded.err;
        const row: any = loaded.row;

        const amount = Number(body.amount_cents);
        if (!Number.isInteger(amount) || amount < MIN_AMOUNT_CENTS || amount > MAX_AMOUNT_CENTS) {
          return fail(
            "VALIDATION_FAILED",
            `Price must be between $${(MIN_AMOUNT_CENTS / 100).toFixed(2)} and $${(MAX_AMOUNT_CENTS / 100).toLocaleString()}.`,
            400,
            { field: "amount_cents" },
          );
        }
        if (amount === row.amount_cents) return jsonResponse({ plan: await withTrial(supabase, row) });

        const mode = getSignupStripeMode();
        const stripe = getSignupStripeClient(mode);

        // A NEVER-REUSED lookup_key. Stripe Prices are immutable and lookup_key
        // is unique per account, so the key must rotate on every change. We do
        // NOT use `transfer_lookup_key`: transferring leaves the old Price
        // active while moving the key, which is exactly what would let a warm
        // edge isolate keep resolving the OLD price after an edit.
        const nextVersion = (Number(row.price_version) || 1) + 1;
        const lookupKey = `d247_signup_${row.plan_key}_${row.currency}_${amount}_v${nextVersion}`;

        const productId = await getOrCreateSignupProduct(stripe);
        const newPrice = await stripe.prices.create(
          {
            product: productId,
            unit_amount: amount,
            currency: row.currency,
            recurring: { interval: row.interval as "month" | "year" },
            lookup_key: lookupKey,
            nickname: `Drive247 ${row.name} (self-serve)`,
            metadata: { d247_signup_plan: row.plan_key, plan_name: row.name },
          },
          { idempotencyKey: `d247-signup-price-${row.plan_key}-${amount}-v${nextVersion}` },
        );

        // STRIPE FIRST, ROW SECOND, and never the other way round.
        //
        // If the row were written first and the Stripe call then failed, the
        // pricing page would advertise the new amount while every signup was
        // still charged the old one. In this order the worst case is an orphan
        // Stripe Price that nothing references — invisible to customers and
        // harmless, versus advertising a price we do not charge.
        const { data, error } = await supabase
          .from("signup_plans")
          .update({
            amount_cents: amount,
            stripe_price_id: newPrice.id,
            stripe_lookup_key: lookupKey,
            price_version: nextVersion,
            updated_by: auth.userId,
          })
          .eq("id", body.id)
          .select(PLAN_COLUMNS)
          .single();
        if (error) {
          console.error(`${LOG} price row write FAILED after creating ${newPrice.id}:`, error.message);
          return fail(
            "PRICE_HALF_APPLIED",
            "Stripe accepted the new price but we could not save it. Nothing has changed for customers — please retry.",
            500,
          );
        }

        // Archive the superseded Price. Best-effort ONLY: it does not affect
        // anyone already subscribed (Stripe bills the price pinned on the
        // subscription item, and archiving does not touch live subscriptions),
        // so a failure here must not fail the change the admin just made.
        if (row.stripe_price_id) {
          try {
            await stripe.prices.update(row.stripe_price_id, { active: false });
          } catch (e) {
            console.warn(`${LOG} could not archive old price ${row.stripe_price_id} (non-fatal):`, e);
          }
        }

        console.log(`${LOG} ${row.plan_key} ${row.amount_cents} -> ${amount} (price ${newPrice.id}, ${lookupKey})`);
        return jsonResponse({ plan: await withTrial(supabase, data) });
      }

      // ---------------------------------------------------------------------
      // FREE TRIAL. Its own action, like price and visibility: it changes what
      // a new signup is charged today, so a content save must never carry it.
      // Affects NEW signups only — a trial lives on each Stripe subscription,
      // so changing or removing it here never touches anyone already signed up.
      // ---------------------------------------------------------------------
      case "set-trial": {
        const loaded = await loadForWrite(supabase, body.id, body.updated_at);
        if (loaded.err) return loaded.err;

        const days = Number(body.trial_days);
        if (!Number.isInteger(days) || days < 0 || days > MAX_SIGNUP_PLAN_TRIAL_DAYS) {
          return fail(
            "VALIDATION_FAILED",
            days > MAX_SIGNUP_PLAN_TRIAL_DAYS
              ? "A signup trial must be 27 days or fewer (1 to 27)."
              : `Trial must be a whole number of days from 0 to ${MAX_SIGNUP_PLAN_TRIAL_DAYS}.`,
            400,
            { field: "trial_days" },
          );
        }

        const { error } = await supabase
          .from("signup_plans")
          .update({ trial_days: days, updated_by: auth.userId })
          .eq("id", body.id);
        if (error) {
          // 42703: the column is not there yet — the migration is applied by hand.
          if ((error as any).code === "42703") {
            return fail(
              "NOT_INSTALLED",
              "Free trials need a database update first (20261007120000_signup_plan_trial_days.sql).",
              409,
            );
          }
          throw new Error(`trial update failed: ${error.message}`);
        }

        const { data, error: readErr } = await supabase
          .from("signup_plans")
          .select(PLAN_COLUMNS)
          .eq("id", body.id)
          .single();
        if (readErr) throw new Error(`trial reload failed: ${readErr.message}`);
        console.log(`${LOG} ${(loaded.row as any).plan_key} trial -> ${days} day(s)`);
        return jsonResponse({ plan: await withTrial(supabase, data) });
      }

      // ---------------------------------------------------------------------
      case "set-visibility": {
        const loaded = await loadForWrite(supabase, body.id, body.updated_at);
        if (loaded.err) return loaded.err;
        const row: any = loaded.row;
        const next = body.is_visible === true;

        // Hiding the last visible plan would render the public pricing grid
        // empty and stop every signup. Enforced HERE, not just in the UI, so a
        // direct API call cannot take the product offline.
        if (!next && row.is_visible) {
          const { count, error: cErr } = await supabase
            .from("signup_plans")
            .select("id", { count: "exact", head: true })
            .eq("is_visible", true);
          if (cErr) throw new Error(`visibility count failed: ${cErr.message}`);
          if ((count ?? 0) <= 1) {
            return fail(
              "LAST_VISIBLE",
              "At least one plan must stay visible — hiding this one would empty the pricing page.",
              409,
            );
          }
        }

        const { data, error } = await supabase
          .from("signup_plans")
          .update({ is_visible: next, updated_by: auth.userId })
          .eq("id", body.id)
          .select(PLAN_COLUMNS)
          .single();
        if (error) throw new Error(`visibility update failed: ${error.message}`);
        return jsonResponse({ plan: await withTrial(supabase, data) });
      }

      // ---------------------------------------------------------------------
      // "Most popular" — at most one, and CLEARABLE.
      //
      // This used to hardcode `is_highlighted: true`, so the badge could be
      // moved between plans but never removed: once any plan was marked, the
      // pricing page was stuck with a "Most popular" badge forever. Zero
      // highlighted plans is a legitimate state — the partial unique index
      // (signup_plans_one_highlighted) constrains it to AT MOST one, not
      // exactly one.
      //
      // `is_highlighted` is optional so an older client that omits it keeps its
      // old set-only behaviour rather than silently toggling something off.
      // ---------------------------------------------------------------------
      case "set-highlighted": {
        const loaded = await loadForWrite(supabase, body.id, body.updated_at);
        if (loaded.err) return loaded.err;
        const row: any = loaded.row;

        const next =
          typeof body.is_highlighted === "boolean"
            ? body.is_highlighted
            : true;

        if (!next) {
          const { error } = await supabase
            .from("signup_plans")
            .update({ is_highlighted: false, updated_by: auth.userId })
            .eq("id", body.id);
          if (error) throw new Error(`clear highlight failed: ${error.message}`);
          return jsonResponse({ plans: await listPlans(supabase) });
        }

        if (row.is_highlighted) {
          // Already the highlighted plan — nothing to do, and re-running the
          // clear/set pair below would briefly leave zero highlighted rows.
          return jsonResponse({ plans: await listPlans(supabase) });
        }

        // The clear MUST precede the set: the partial unique index rejects a
        // second highlighted row, so setting first would violate it (23505).
        const { error: clearErr } = await supabase
          .from("signup_plans")
          .update({ is_highlighted: false, updated_by: auth.userId })
          .eq("is_highlighted", true)
          .neq("id", body.id);
        if (clearErr) throw new Error(`clear highlight failed: ${clearErr.message}`);

        const { error: setErr } = await supabase
          .from("signup_plans")
          .update({ is_highlighted: true, updated_by: auth.userId })
          .eq("id", body.id);
        if (setErr) throw new Error(`set highlight failed: ${setErr.message}`);

        return jsonResponse({ plans: await listPlans(supabase) });
      }

      // ---------------------------------------------------------------------
      // DELETE (Nov 1 2026). Removes the card for good. Safe for anyone
      // already subscribed: Stripe bills the Price pinned on their
      // subscription, and archiving a Price never touches live subscriptions.
      // Two guards, both server-side so a direct call cannot get round them:
      //   - not the last visible plan (same rule as set-visibility);
      //   - not while someone may be mid-signup on it — signup resumes after
      //     payment by plan_key, and an admin-created key has no hardcoded
      //     fallback, so deleting under them would strand a paid signup.
      // ---------------------------------------------------------------------
      case "delete": {
        const loaded = await loadForWrite(supabase, body.id, body.updated_at);
        if (loaded.err) return loaded.err;
        const row: any = loaded.row;

        if (row.is_visible) {
          const { count, error: cErr } = await supabase
            .from("signup_plans")
            .select("id", { count: "exact", head: true })
            .eq("is_visible", true);
          if (cErr) throw new Error(`delete count failed: ${cErr.message}`);
          if ((count ?? 0) <= 1) {
            return fail(
              "LAST_VISIBLE",
              "This is the only plan on the pricing page — turn another plan on before deleting it.",
              409,
            );
          }
        }

        const since = new Date(Date.now() - SIGNUP_IN_FLIGHT_MS).toISOString();
        const { count: recent, error: aErr } = await supabase
          .from("signup_attempts")
          .select("id", { count: "exact", head: true })
          .eq("plan_id", row.plan_key)
          .gte("created_at", since);
        if (aErr) throw new Error(`delete in-flight check failed: ${aErr.message}`);
        if ((recent ?? 0) > 0) {
          return fail(
            "IN_USE",
            "Someone started signing up on this plan in the last 48 hours. Turn it off now and delete it once that window has passed.",
            409,
          );
        }

        const { error } = await supabase.from("signup_plans").delete().eq("id", body.id);
        if (error) throw new Error(`delete failed: ${error.message}`);

        // Best-effort, as in update-price: stops the lookup key resolving for
        // a new checkout, never affects anyone already billed on it.
        if (row.stripe_price_id) {
          try {
            const stripe = getSignupStripeClient(getSignupStripeMode());
            await stripe.prices.update(row.stripe_price_id, { active: false });
          } catch (e) {
            console.warn(`${LOG} could not archive price ${row.stripe_price_id} (non-fatal):`, e);
          }
        }

        console.log(`${LOG} deleted ${row.plan_key} (${row.id}) by ${auth.userId}`);
        return jsonResponse({ deleted: row.id, plans: await listPlans(supabase) });
      }

      // ---------------------------------------------------------------------
      default:
        return fail("INVALID_BODY", "Unknown action.", 400);
    }
  } catch (e) {
    console.error(`${LOG} ${body?.action} failed:`, e);
    return fail("INTERNAL", "Something went wrong. Please try again.", 500);
  }
});
