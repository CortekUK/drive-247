// =============================================================================
// signup-provision — step 3, the one-shot provisioner for self-serve signups.
//
// Turns a paid signup into a live tenant: validates the business form, verifies
// the payment against Stripe, derives a brand palette, inserts the tenant, the
// owner's app_user and the subscription plan, links the Stripe subscription to
// the new tenant, and publishes the booking-site CMS content.
//
// The provisioning ORDER and the helpers are the ones create-sales-onboarding
// has been running in production; the portable parts of that function are
// copied into _shared/tenant-provisioning.ts and _shared/tenant-cms-content.ts
// (see the banner in those files for why by copy and not by extraction).
//
// TWO CONCERNS THAT MUST NEVER BE CONFLATED
// -----------------------------------------
//  * PROVISIONING is rolled back on failure. A half-built tenant — one with a
//    login but no plan, or a plan but no subscription row — is worse than no
//    tenant at all, because the owner can sign in and find a broken product.
//  * THE PAYMENT IS NEVER ROLLED BACK. The card has been charged and the
//    subscription is live. Cancelling it to "clean up" would take the
//    operator's money and leave them with nothing. On every failure the Stripe
//    objects are left exactly as they are, and the user retries into the same
//    subscription.
//
// The auth user is likewise NEVER deleted at any point: they hold a paid
// subscription, and deleting the login would lock them out of the thing they
// just bought.
// =============================================================================

import { handleCors, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { extractBrandColorsFromText, buildTenantPalette } from "../_shared/brand-colors.ts";
import { readBrandColor, readSiteTheme } from "../_shared/signup-look.ts";
import { fetchSignupPlan } from "../_shared/signup-plans.ts";
import { portalBaseUrl } from "../_shared/subscription-link.ts";
import { portalUrlForReturn, portalUrlForSignup, signInUrlFor } from "../_shared/drive247-sites.ts";
import {
  getOrCreateSignupPrice,
  getSignupStripeClient,
  getSignupStripeMode,
  periodPatch,
  cardFundingOf,
  resolveCard,
  resolveSubscriptionPeriod,
  SIGNUP_STRIPE_ACCOUNT,
  SignupConfigError,
} from "../_shared/signup-stripe.ts";
import {
  checkThrottle,
  clientIp,
  PROVISION_LOCK_MS,
  PROVISION_MILESTONES,
  readSignupMeta,
  recordAttempt,
  signupError,
  writeSignupMeta,
  type ProvisionMilestone,
  type SignupBusinessSnapshot,
  type SignupMetadata,
} from "../_shared/signup-state.ts";
import {
  clean,
  cleanOrNull,
  deriveTimezone,
  isHttpUrl,
  deriveSlugFromName,
  isReservedSlug,
  isUniqueViolation,
  MAX,
  normalizePhone,
  normalizeSlug,
  parseOperatingHours,
  scheduleToHourCols,
  suggestSlugs,
  type HourCols,
} from "../_shared/tenant-provisioning.ts";
import { sendResendEmail } from "../_shared/resend-service.ts";
import { sendPrepaidCardEmail, usDay } from "../_shared/prepaid-card-email.ts";
import { DRIVE247_SENDER, emailLink, renderDrive247Email } from "../_shared/drive247-email.ts";
import { bookingLink as onboardingCallLink } from "../_shared/onboarding-call-journey.ts";
import { buildCmsContent, seedTenantCmsContent } from "../_shared/tenant-cms-content.ts";
import { readRehearsalFor, REHEARSAL_TENANT_SLUG } from "../_shared/signup-rehearsal.ts";
import { adOptedOut, STRIPE_AD_OPT_OUT_KEY, withAdOptOut } from "../_shared/ad-opt-out.ts";
import { isSecured, markTrialGrantUsed, restartedTrialEnd, savedPaymentMethodOf } from "../_shared/signup-trial.ts";
import { maySkipCard } from "../_shared/card-skip.ts";
import { googleTrialAllowed, googleTrialConversion, type GoogleTrialConversion } from "../_shared/google-trial.ts";
import {
  isTeamTestEmail,
  metaTestCode,
  sendAddPaymentInfo,
  sendStartTrial,
  startTrialEventId,
  type MetaBrowserSignals,
  type TrialDetails,
} from "../_shared/meta-conversions.ts";
import {
  isFleetSize,
  linkSignupAttributionTenant,
  phoneForMeta,
  stripeAttributionMetadata,
  type SignupAttribution,
} from "../_shared/signup-attribution.ts";
import { discoverRedemption } from "../_shared/platform-promo.ts";

const LOG = "[signup-provision]";

// Supabase keeps the worker alive for work handed to waitUntil after the reply.
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
const later = (p: Promise<unknown>) => {
  const safe = p.catch((e) => console.error(`${LOG} background work failed:`, e));
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(safe);
};

/** A trial younger than this at the end of signup is left as it is. */
const TRIAL_JUST_STARTED_SEC = 120;

/**
 * The v2 portal's default brand colour — #442DD7, hsl(248 68% 51%).
 *
 * Kept in step with `V2_DEFAULT_BRAND_COLOR` in
 * apps/portal/src/lib/appearance/presets.ts: it is the v2 stylesheet's default,
 * the "Indigo" preset, and what Settings → Branding → "Restore default colour"
 * writes. A tenant provisioned with this colour is painted exactly like
 * northwind, the first v2 sale.
 */
const V2_DEFAULT_BRAND_COLOR = "#442DD7";

/**
 * The brand colours a tenant can only have because PROVISIONING chose them.
 *
 * `#1E293B` is `DEFAULT_PALETTE` in `_shared/brand-colors.ts` — what the old
 * code wrote when it could not extract a colour from the operator's website.
 * An empty value is the same situation with nothing written at all. Repainting
 * is limited to these, so an operator who has already picked their own colour
 * in Settings → Branding keeps it.
 */
const PROVISIONING_DEFAULT_COLORS = new Set(["#1E293B", ""]);

/**
 * Make sure a tenant this run ADOPTED is on v2, like one it created.
 *
 * Two paths hand back an existing tenant instead of inserting one: the
 * idempotency hit (`meta.tenantId` already set) and the recovery promotion
 * (`meta.pendingTenantId` past the point of no return). Both existed before
 * this function set `portal_experience` at all, and neither re-inserts — so a
 * signup whose row was written by an OLDER DEPLOY of this function and then
 * retried or recovered would be handed back a v1 tenant permanently, with the
 * slate palette, and reported to the operator as a success. That is exactly how
 * `nasir` reached a team-lead demo on the v1 login screen (2026-09-18), and the
 * window reopens on every future deploy of this function, so it is closed here
 * rather than left to a one-off SQL repair.
 *
 * Deliberately non-fatal in every direction: an adoption that already worked
 * must not start failing because a cosmetic follow-up write did. A failure is
 * logged loudly instead, since the visible symptom otherwise is just "the new
 * portal did not apply".
 */
async function ensureV2Experience(
  supabase: ReturnType<typeof createClient>,
  tenantId: string,
  log: string,
  /**
   * The colour the operator picked on the business page, if any. Graphite
   * (#1E293B) is one of the picks AND the old provisioning default, so a
   * picked Graphite must not be repainted as if nobody had chosen it.
   */
  chosenColor?: string | null,
): Promise<void> {
  try {
    const { data, error } = await supabase
      .from("tenants")
      .select("portal_experience, primary_color, light_primary_color")
      .eq("id", tenantId)
      .maybeSingle();

    if (error || !data) {
      console.error(`${log} could not read tenant ${tenantId} to confirm its portal experience:`, error);
      return;
    }

    const row = data as {
      portal_experience?: string | null;
      primary_color?: string | null;
      light_primary_color?: string | null;
    };

    const patch: Record<string, string> = {};
    if (row.portal_experience !== "v2") patch.portal_experience = "v2";

    // The flag alone yields a structurally-correct v2 portal painted slate,
    // which is indistinguishable from "v2 did not apply" to the person looking
    // at it — so the paint travels with the flag, under the same guard the
    // manual repair uses.
    const current = (row.light_primary_color ?? row.primary_color ?? "").toUpperCase();
    if (PROVISIONING_DEFAULT_COLORS.has(current) && current !== (chosenColor ?? "").toUpperCase()) {
      patch.primary_color = V2_DEFAULT_BRAND_COLOR;
      patch.light_primary_color = V2_DEFAULT_BRAND_COLOR;
    }

    if (Object.keys(patch).length === 0) return;

    const { error: updateError } = await supabase.from("tenants").update(patch).eq("id", tenantId);
    if (updateError) {
      console.error(
        `${log} ADOPTED tenant ${tenantId} is still on ${row.portal_experience ?? "(unset)"} — the v2 follow-up write failed:`,
        updateError,
      );
      return;
    }
    console.log(`${log} adopted tenant ${tenantId} brought up to v2: ${JSON.stringify(patch)}`);
  } catch (e) {
    console.error(`${log} unexpected failure confirming the portal experience for ${tenantId}:`, e);
  }
}

/**
 * Does this write error mean "that column does not exist"?
 *
 * PostgREST answers PGRST204 with a message naming the column when its schema
 * cache has no such column (42703 is the equivalent straight from Postgres).
 * The column name is matched as well, so an unrelated schema fault is never
 * quietly retried as if it were this one.
 */
function isMissingColumnError(error: unknown, column: string): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string | null; message?: string | null };
  if (e.code !== "PGRST204" && e.code !== "42703") return false;
  return typeof e.message === "string" && e.message.includes(column);
}

/**
 * Escape user-supplied text before it goes into the welcome email's HTML.
 *
 * `companyName` is free text the operator typed on a public form. Interpolating
 * it raw would let a business name containing markup rewrite the email body —
 * and an email is a place where a forged "click here to verify" block is
 * unusually convincing.
 */
function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const HOUR_MS = 60 * 60 * 1000;

/** Stripe statuses that mean this signup has been paid for. */
// "Paid" is `isSecured` (_shared/signup-trial.ts): active, or a free trial
// whose card is saved. A trial is `trialing` before the card is entered.

const DAY_LABELS: Record<string, string> = {
  monday: "Mon",
  tuesday: "Tue",
  wednesday: "Wed",
  thursday: "Thu",
  friday: "Fri",
  saturday: "Sat",
  sunday: "Sun",
};
const DAY_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/**
 * A human-readable `tenants.business_hours` line from the structured schedule.
 *
 * The sales path gets this for free because its form collects free text. Ours
 * only collects checkboxes and time selects, and leaving business_hours NULL is
 * not cosmetic: the booking site's About and Contact pages render it, and the
 * generated CMS copy falls back to "Get in touch to arrange a pickup time" when
 * it is empty. Contiguous days are collapsed into a range ("Mon–Fri"), which is
 * how every operator writes them.
 */
function scheduleDisplayText(
  schedule: { alwaysOpen?: boolean; days?: string[]; opensAt?: string; closesAt?: string } | undefined,
): string {
  if (!schedule) return "";
  if (schedule.alwaysOpen === true) return "Open 24/7";

  const picked = DAY_ORDER.filter((d) => (schedule.days ?? []).includes(d));
  if (!picked.length || !schedule.opensAt || !schedule.closesAt) return "";

  const runs: string[][] = [];
  for (const day of picked) {
    const last = runs[runs.length - 1];
    const prevIndex = last ? DAY_ORDER.indexOf(last[last.length - 1]) : -2;
    if (last && DAY_ORDER.indexOf(day) === prevIndex + 1) last.push(day);
    else runs.push([day]);
  }

  const dayText = runs
    .map((run) =>
      run.length > 1
        ? `${DAY_LABELS[run[0]]}–${DAY_LABELS[run[run.length - 1]]}`
        : DAY_LABELS[run[0]]
    )
    .join(", ");

  return `${dayText} ${schedule.opensAt}–${schedule.closesAt}`;
}

interface ProvisionRequest {
  companyName?: string;
  slug?: string;
  location?: string;
  businessPhone?: string;
  fleetSize?: string;
  vehicleType?: string;
  businessColours?: string;
  /** Picked on the business page: one of SIGNUP_BRAND_COLORS (_shared/signup-look.ts). */
  brandColor?: string;
  /** Picked on the business page: the booking site's starting theme. */
  siteTheme?: string;
  logoUrl?: string;
  operatingSchedule?: {
    alwaysOpen?: boolean;
    days?: string[];
    opensAt?: string;
    closesAt?: string;
  };
  acceptedTerms?: boolean;
  /** Meta's browser cookies, so the server's StartTrial event can be tied to the ad click. */
  tracking?: MetaBrowserSignals;
  /**
   * feat-021: "Skip for now, I'll add it later" on the card step. Honoured only
   * while the super-admin switch is on and the subscription is a live trial;
   * otherwise the card is required as before.
   */
  skipCard?: boolean;
}

/** feat-021: the super-admin switch (admin_settings.card_skip_enabled, "on if any row says on"). */
async function readCardSkipSwitch(supabase: any): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc("card_skip_enabled");
    if (error) {
      console.error(`${LOG} card_skip_enabled() failed — treating the switch as off:`, error.message);
      return false;
    }
    return data === true;
  } catch {
    return false;
  }
}

/** feat-021: the owner's private preview link token while their booking site is held. */
function newPreviewToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;
  if (req.method !== "POST") return errorResponse("Method not allowed", 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    const missing = !supabaseUrl ? "SUPABASE_URL" : "SUPABASE_SERVICE_ROLE_KEY";
    console.error(`${LOG} CONFIG_MISSING: ${missing} is not set`);
    return signupError("CONFIG_MISSING", "Signup is temporarily unavailable.", 500, {
      env: missing,
    });
  }

  const supabase = createClient(supabaseUrl, serviceKey);

  try {
    // =====================================================================
    // 0. Auth, idempotency, lock.
    // =====================================================================
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return signupError("UNAUTHENTICATED", "Missing authorization header", 401);
    }
    const { data: { user }, error: userError } = await supabase.auth.getUser(
      authHeader.replace("Bearer ", ""),
    );
    if (userError || !user) return signupError("UNAUTHENTICATED", "Unauthorized", 401);
    const authUserId = user.id;

    let meta = readSignupMeta(user);
    if (!meta) return signupError("SIGNUP_NOT_FOUND", "No signup in progress", 404);

    // ---- Idempotency: already provisioned? -------------------------------
    // Returned as a 200 SUCCESS with the full result, not a 409. A second tab
    // (or a retry after a dropped response) asked "did this work?" and the
    // honest answer is yes — surfacing an error there would show a failure
    // panel over a tenant that exists and works.
    if (meta.tenantId) {
      const { data: existingTenant } = await supabase
        .from("tenants")
        .select("id, slug, company_name")
        .eq("id", meta.tenantId)
        .maybeSingle();

      if (existingTenant) {
        console.log(`${LOG} idempotent hit — tenant ${existingTenant.id} already provisioned`);
        // The row may have been written by an older deploy of this function,
        // before it set portal_experience. See ensureV2Experience.
        await ensureV2Experience(supabase, existingTenant.id, LOG, meta?.business?.brandColor);
        // The site they came back on, not the one it was first set up from
        // (a ray3 business reopened on ray2 went to the ray3 portal).
        const returnPortalUrl = portalUrlForReturn(
          req.headers.get("origin"), existingTenant.slug, meta.portalUrl,
          (s) => `https://${s}.portal.drive-247.com`,
        );
        return jsonResponse({
          success: true,
          tenantId: existingTenant.id,
          slug: existingTenant.slug,
          companyName: existingTenant.company_name ?? meta.business?.companyName ?? "",
          portalUrl: returnPortalUrl,
          bookingUrl: meta.bookingUrl ?? `https://${existingTenant.slug}.drive-247.com`,
          portalSignInUrl: signInUrlFor(meta.portalSignInUrl, meta.portalUrl, returnPortalUrl),
          contentSeeded: meta.contentSeeded !== false,
          milestones: meta.milestones ?? [],
          // Already counted on the run that created the account.
          startTrialEventId: null,
        });
      }
      // The tenant id is stale (a rollback that could not clear the metadata).
      console.warn(`${LOG} meta.tenantId ${meta.tenantId} has no tenant row — treating as a fresh run`);
    }

    // ---- Lock -------------------------------------------------------------
    // Two tabs submitting the business form at the same moment must produce ONE
    // tenant. The loser gets a 409 the UI treats as "keep polling", not as an
    // error, and converges on the winner's result via the milestone poller.
    if (meta.provisionLockAt) {
      const age = Date.now() - new Date(meta.provisionLockAt).getTime();
      if (age >= 0 && age < PROVISION_LOCK_MS) {
        console.log(`${LOG} lock held for ${authUserId} (${age}ms old) — rejecting concurrent run`);
        return signupError("PROVISION_IN_PROGRESS", "Your portal is already being built", 409);
      }
      console.warn(`${LOG} taking over a stale lock (${age}ms old) for ${authUserId}`);
    }

    const allowed = await checkThrottle(supabase, [
      { scope: "signup_provision", key: authUserId, limit: 5, windowMs: HOUR_MS },
    ]);
    await recordAttempt(supabase, {
      scope: "provision",
      ip_address: clientIp(req),
      email: meta.email,
      auth_user_id: authUserId,
      plan_id: meta.planId,
      outcome: allowed ? "allowed" : "blocked",
      throttleScope: "signup_provision",
      throttleKey: authUserId,
    });
    if (!allowed) {
      return signupError("RATE_LIMITED", "Too many attempts. Please try again later.", 429);
    }

    let body: ProvisionRequest;
    try {
      body = (await req.json()) as ProvisionRequest;
    } catch {
      return signupError("INVALID_BODY", "Invalid JSON body", 400);
    }
    if (!body || typeof body !== "object") {
      return signupError("INVALID_BODY", "Invalid request body", 400);
    }

    // Milestones are RESET here, not appended to. A retry after a rolled-back
    // failure must restart the boot screen at 0/8 — leaving the previous run's
    // milestones would show a bar that is already full while nothing has
    // actually been rebuilt.
    const lockStamp = new Date().toISOString();
    meta = await writeSignupMeta(supabase, authUserId, {
      status: "provisioning",
      provisionLockAt: lockStamp,
      provisionAttempts: (meta.provisionAttempts ?? 0) + 1,
      milestones: [],
      lastError: null,
    });

    // Confirm we actually HOLD the lock we just took.
    //
    // The check above and the write are not atomic, so two tabs submitting in
    // the same instant can both pass it. GoTrue serialises the two writes, so
    // re-reading afterwards tells us which one landed last: whoever does not
    // see their own stamp yields. Without this the loser would run on to the
    // tenant INSERT and surface a confusing "that web address is already taken"
    // for a slug their own other tab was in the middle of claiming.
    const { data: lockCheck } = await supabase.auth.admin.getUserById(authUserId);
    const heldBy = readSignupMeta(lockCheck?.user)?.provisionLockAt;
    if (heldBy && heldBy !== lockStamp) {
      console.log(`${LOG} lost the lock race for ${authUserId} (held at ${heldBy}) — yielding`);
      return signupError("PROVISION_IN_PROGRESS", "Your portal is already being built", 409);
    }

    // ---- Developer rehearsal: adopt the canary instead of inserting --------
    //
    // True ONLY for the super-admin Developer page's rehearsal address, when
    // that signup was STARTED with "Link to Northwind" on (stamped into the
    // metadata by signup-begin / signup-begin-oauth) AND the address is still
    // the configured one now. Every real signup has no `rehearsal` stamp and
    // runs the code below exactly as before.
    //
    // Adopting means: the business form updates the existing `northwind` row
    // (never its slug), the parked owner row is re-linked to this login, and
    // the plan + subscription are attached to it. Northwind is NEVER inserted,
    // deleted or rolled back — see `deleteTenant` and the recovery branch.
    const adoptCanary =
      meta.rehearsal?.linkToNorthwind === true &&
      !!(await readRehearsalFor(supabase, meta.email));
    if (adoptCanary) {
      console.log(`${LOG} rehearsal signup for ${meta.email} — adopting "${REHEARSAL_TENANT_SLUG}"`);
    }

    // ---- Recovery: a tenant row from a run that never reported back --------
    //
    // `pendingTenantId` is written the instant the tenant is inserted, so it is
    // the only trace left when an isolate is killed mid-run (wall-clock limit,
    // redeploy, OOM). Without this branch that retry restarts from scratch,
    // hits its OWN tenant in the slug pre-check and returns SLUG_TAKEN — to a
    // customer whose card is already charged, for ever.
    //
    // Which way it goes is decided by ONE question: does a `tenant_subscriptions`
    // row point at that tenant? That row is step 7a, the documented point of no
    // return.
    //
    //   yes → the run got past the point of no return and died before recording
    //         it. The tenant is usable (owner account, plan and subscription all
    //         exist); everything after 7a is non-fatal. Promote and hand it over.
    //   no  → nothing references it and nothing in Stripe points at it. Discard
    //         it completely so the retry is genuinely fresh — including the
    //         owner's app_user, whose UNIQUE(auth_user_id) would otherwise make
    //         every future attempt fail at step 5.
    if (!meta.tenantId && meta.pendingTenantId) {
      const pendingId = meta.pendingTenantId;
      const { data: pendingTenant } = await supabase
        .from("tenants")
        .select("id, slug, company_name")
        .eq("id", pendingId)
        .maybeSingle();

      if (!pendingTenant) {
        console.warn(`${LOG} pendingTenantId ${pendingId} has no tenant row — clearing`);
        meta = await writeSignupMeta(supabase, authUserId, { pendingTenantId: null });
      } else {
        const { data: linkedSub } = await supabase
          .from("tenant_subscriptions")
          .select("id")
          .eq("tenant_id", pendingId)
          .limit(1)
          .maybeSingle();

        if (linkedSub) {
          console.warn(
            `${LOG} recovering tenant ${pendingId} — it is past the point of no return but was never recorded`,
          );
          // Same reason as the idempotency hit above: this tenant was INSERTED by
          // whichever build died mid-run, which may not have set the column.
          await ensureV2Experience(supabase, pendingId, LOG, meta?.business?.brandColor);
          const portalUrl = portalUrlForReturn(req.headers.get("origin"), pendingTenant.slug, meta.portalUrl, portalBaseUrl);
          const bookingUrl = meta.bookingUrl ?? `https://${pendingTenant.slug}.drive-247.com`;
          meta = await writeSignupMeta(supabase, authUserId, {
            status: "provisioned",
            tenantId: pendingId,
            pendingTenantId: null,
            slug: pendingTenant.slug,
            portalUrl,
            bookingUrl,
            provisionLockAt: null,
            lastError: null,
          });
          return jsonResponse({
            success: true,
            tenantId: pendingId,
            slug: pendingTenant.slug,
            companyName: pendingTenant.company_name ?? meta.business?.companyName ?? "",
            portalUrl,
            bookingUrl,
            portalSignInUrl: meta.portalSignInUrl ?? null,
            // We cannot know whether step 8 ran, and claiming it did would hide
            // a booking site still showing platform copy. The success panel's
            // "some pages still show our default copy" note is the honest answer.
            contentSeeded: false,
            milestones: PROVISION_MILESTONES,
          });
        }

        // The canary is never a half-built tenant to discard, whatever pointer
        // says so. Clear the pointer and carry on.
        if (pendingTenant.slug === REHEARSAL_TENANT_SLUG) {
          console.warn(`${LOG} pendingTenantId points at "${REHEARSAL_TENANT_SLUG}" — clearing the pointer, never deleting it`);
          meta = await writeSignupMeta(supabase, authUserId, { pendingTenantId: null, milestones: [] });
        } else {
        console.warn(`${LOG} discarding half-built tenant ${pendingId} before retrying`);
        const discardErrors: string[] = [];
        for (
          const step of [
            () => supabase.from("subscription_plans").delete().eq("tenant_id", pendingId),
            () => supabase.from("app_users").delete().eq("auth_user_id", authUserId),
            () => supabase.from("tenants").delete().eq("id", pendingId),
          ]
        ) {
          const { error } = await step();
          if (error) discardErrors.push(error.message ?? String(error));
        }

        if (discardErrors.length) {
          // Leaving `pendingTenantId` set is deliberate: it is the only pointer
          // support has to the row, and a "fresh" run from here would fail at
          // the slug pre-check or on app_users' unique auth_user_id anyway.
          console.error(`${LOG} could not discard tenant ${pendingId}:`, discardErrors);
          // A tenant we could not remove must never be loggable-into or
          // billable — the same guard `deleteTenant` applies on a failed
          // rollback.
          const { error: suspendError } = await supabase
            .from("tenants")
            .update({ status: "suspended" })
            .eq("id", pendingId);
          if (suspendError) {
            console.error(`${LOG} could not suspend tenant ${pendingId}:`, suspendError);
          }
          return signupError(
            "INTERNAL",
            "We couldn't finish setting up your portal. Please talk to us and we'll finish it for you.",
            500,
            { tenantId: pendingId },
          );
        }

        meta = await writeSignupMeta(supabase, authUserId, {
          pendingTenantId: null,
          milestones: [],
        });
        }
      }
    }

    /**
     * NEEMA AND GHULAM, 24 DEC: one short wait, not eight steps. Nobody reads
     * the steps any more, so they are not saved one by one (three round trips
     * each). What a retry needs is gathered here and saved with the first write
     * that has to happen anyway: the tenant's (step 4), or `fail`'s.
     */
    const startedAt = Date.now();
    const timing: Record<string, number> = {};
    const reached: ProvisionMilestone[] = [];
    const reach = (m: ProvisionMilestone) => {
      reached.push(m);
      timing[m] = Date.now() - startedAt;
    };
    const unsaved: Partial<SignupMetadata> = {};

    /**
     * Terminal failure. Releases the lock, records the reason so a resume can
     * show it, and returns the machine-readable code the UI branches on.
     * Deliberately does NOT touch anything in Stripe.
     */
    const fail = async (
      code: string,
      message: string,
      status: number,
      detail?: Record<string, unknown>,
    ): Promise<Response> => {
      try {
        await writeSignupMeta(supabase, authUserId, {
          ...unsaved,
          milestones: reached,
          status: "failed",
          provisionLockAt: null,
          lastError: { code, message, at: new Date().toISOString() },
        });
      } catch (e) {
        console.error(`${LOG} could not record failure state (non-fatal):`, e);
      }
      await recordAttempt(supabase, {
        scope: "provision",
        email: meta!.email,
        auth_user_id: authUserId,
        plan_id: meta!.planId,
        outcome: "error",
        error_code: code,
        stripe_customer_id: meta!.stripeCustomerId ?? null,
        stripe_subscription_id: meta!.stripeSubscriptionId ?? null,
        metadata: { message, ...(detail ?? {}) },
      });
      return signupError(code, message, status, detail);
    };

    // =====================================================================
    // 1. Validate + normalise EVERYTHING. Front-loaded, exactly as the sales
    //    path does it: a typo must cost a 400, never a provision-then-rollback.
    // =====================================================================
    if (body.acceptedTerms !== true) {
      return await fail("TERMS_NOT_ACCEPTED", "Please accept the Terms and Privacy Policy", 400, {
        field: "acceptedTerms",
      });
    }

    // Apple often sends no name; the business page then asks (Neema, 20 Dec, item 9).
    const typedName = clean(body.fullName, MAX.companyName);
    if (typedName.length >= 2) meta = { ...meta, fullName: typedName };
    const companyName = clean(body.companyName, MAX.companyName);
    if (companyName.length < 2) {
      return await fail("VALIDATION_FAILED", "Please enter your business name", 400, {
        field: "companyName",
      });
    }

    // The business form no longer asks for a subdomain — the operator gives us a
    // name and we derive the address. `body.slug` is still honoured when present
    // so an older client (or a future admin-side caller) keeps working, and so
    // that a deploy in which the browser bundle lags this function does not 400
    // every signup.
    let slug: string;
    const requestedSlug = normalizeSlug(clean(body.slug, 100));

    if (adoptCanary) {
      // The canary's address never changes — every v2 gate is keyed on it.
      slug = REHEARSAL_TENANT_SLUG;
    } else if (requestedSlug) {
      slug = requestedSlug;
      if (
        !/^[a-z][a-z0-9-]*$/.test(slug) ||
        slug.length < 3 ||
        slug.length > 50 ||
        slug.replace(/[^a-z0-9]/g, "").length < 3
      ) {
        return await fail("SLUG_INVALID", "That web address is not valid", 400, {
          field: "slug",
          slug,
        });
      }
      if (isReservedSlug(slug)) {
        return await fail("SLUG_RESERVED", "That web address is reserved", 409, {
          field: "slug",
          slug,
          suggestions: await suggestSlugs(supabase, companyName || slug),
        });
      }
    } else {
      const derived = await deriveSlugFromName(supabase, companyName);
      if (!derived) {
        // Every candidate was illegal or taken. The only thing the operator can
        // act on is their business name, so the error has to point there rather
        // than at a field the form no longer shows.
        return await fail(
          "SLUG_INVALID",
          "We couldn't create a web address from that business name. Try a slightly different name.",
          400,
          { field: "companyName" },
        );
      }
      slug = derived;
      console.log(`${LOG} derived slug "${slug}" from company name "${companyName}"`);
    }

    const location = cleanOrNull(body.location, MAX.location);
    const businessColours = cleanOrNull(body.businessColours, MAX.colours);
    // The look picked on the business page. Only the allowed values count;
    // anything else is "not chosen" and the defaults below stand.
    const brandColor = readBrandColor(body.brandColor);
    const siteTheme = readSiteTheme(body.siteTheme);
    const fleetSize = cleanOrNull(body.fleetSize, MAX.short);
    const vehicleType = cleanOrNull(body.vehicleType, MAX.short);

    // +1 on the cap so an over-long URL OVERFLOWS and is rejected below, rather
    // than being silently truncated into a broken <img src>.
    const logoUrl = clean(body.logoUrl, MAX.url + 1);
    if (logoUrl && (!isHttpUrl(logoUrl) || logoUrl.length > MAX.url)) {
      return await fail("VALIDATION_FAILED", "Logo URL must be a valid http(s) URL", 400, {
        field: "logoUrl",
      });
    }

    const rawPhone = clean(body.businessPhone, MAX.phone);
    const phoneDigits = rawPhone.replace(/\D/g, "");
    if (rawPhone && (phoneDigits.length < 7 || phoneDigits.length > 15)) {
      return await fail("VALIDATION_FAILED", "Business phone must have 7 to 15 digits", 400, {
        field: "businessPhone",
      });
    }
    const phoneDisplay = rawPhone || null;
    const phoneE164 = rawPhone ? normalizePhone(rawPhone) : null;

    // Structured schedule first (nothing to interpret), free text as a fallback.
    // scheduleToHourCols RANGE-checks each "HH:MM": an out-of-range value would
    // not merely store nonsense, it would abort the whole tenant INSERT on the
    // Postgres `time` columns.
    const scheduleText = scheduleDisplayText(body.operatingSchedule);
    const hourCols: HourCols =
      scheduleToHourCols(body.operatingSchedule, scheduleText) ??
      parseOperatingHours(scheduleText);
    const businessHours = (hourCols.business_hours as string | null) ?? null;

    // Company-name uniqueness is DELIBERATELY not enforced here, unlike the
    // sales path which 409s on it. On a public form that is a permanent dead
    // end — a second "Elite Motors" could never sign up at all. The slug is the
    // real unique key; the duplicate is logged for support instead.
    const readDuplicateName = async (): Promise<boolean> => {
      try {
        const { data: nameMatches } = await supabase
          .from("tenants")
          .select("id, company_name")
          .ilike("company_name", companyName);
        const taken = (nameMatches || []).some(
          (t: { company_name: string | null }) =>
            (t.company_name || "").trim().toLowerCase() === companyName.toLowerCase(),
        );
        if (taken) {
          console.warn(`${LOG} company name "${companyName}" is already used by another tenant — allowed, slug "${slug}" disambiguates`);
        }
        return taken;
      } catch (e) {
        console.warn(`${LOG} duplicate-name probe failed (non-fatal):`, e);
        return false;
      }
    };

    // Stripe is read at the same time as the checks below; its answer is only
    // looked at in step 2, after them.
    const mode = meta.mode ?? getSignupStripeMode();
    let stripe: ReturnType<typeof getSignupStripeClient> | null = null;
    let stripeConfigError: SignupConfigError | null = null;
    try {
      stripe = getSignupStripeClient(mode);
    } catch (e) {
      if (!(e instanceof SignupConfigError)) throw e;
      stripeConfigError = e;
    }
    const subscriptionRead = stripe && meta.stripeSubscriptionId
      ? stripe.subscriptions.retrieve(meta.stripeSubscriptionId, {
        expand: ["latest_invoice.payment_intent", "default_payment_method", "pending_setup_intent"],
      }).then(
        (value: any) => ({ value, error: null as unknown }),
        (error: unknown) => ({ value: null as any, error: error ?? new Error("unknown") }),
      )
      : null;

    // Pre-check the slug. This is advisory — the 23505 catch on the INSERT is
    // what actually closes the race — but it turns the common case into a fast
    // 409 with suggestions instead of a rollback.
    // The plan is DB-backed: the fleet cap and the plan NAME in the error copy
    // must be the ones the operator was actually shown, or a raised cap rejects
    // a customer whose card has already been charged.
    const [duplicateName, { data: slugTaken }, plan] = await Promise.all([
      readDuplicateName(),
      adoptCanary
        ? Promise.resolve({ data: null })
        : supabase.from("tenants").select("id").eq("slug", slug).maybeSingle(),
      fetchSignupPlan(supabase, meta.planId),
    ]);
    if (slugTaken) {
      return await fail("SLUG_TAKEN", "That web address is already taken", 409, {
        field: "slug",
        slug,
        suggestions: await suggestSlugs(supabase, slug),
      });
    }

    const businessSnapshot: SignupBusinessSnapshot = {
      companyName,
      slug,
      ...(location ? { location } : {}),
      ...(phoneDisplay ? { businessPhone: phoneDisplay } : {}),
      ...(fleetSize ? { fleetSize } : {}),
      ...(vehicleType ? { vehicleType } : {}),
      ...(businessColours ? { businessColours } : {}),
      ...(brandColor ? { brandColor } : {}),
      ...(siteTheme ? { siteTheme } : {}),
      ...(logoUrl ? { logoUrl } : {}),
      ...(body.operatingSchedule ? { operatingSchedule: body.operatingSchedule } : {}),
    };
    // Saved by `fail` or with the tenant, so a failure at any later step still
    // restores the user's form on resume.
    meta = { ...meta, business: businessSnapshot };
    unsaved.business = businessSnapshot;
    reach("validated");

    // =====================================================================
    // 2. Verify the payment against STRIPE. Never against app_metadata.
    // =====================================================================
    if (!plan) return await fail("PLAN_UNKNOWN", "Unknown plan", 400);

    // Fleet size against the plan's allowance.
    //
    // The browser checks this too, purely so it can name the plan that WOULD
    // fit. This is the check that enforces it: the form is a public surface and
    // the number arrives in the request body, so a client-side rule alone would
    // let anyone provision a 500-vehicle operation on the $99 tier.
    //
    // Only enforced when a parseable count is supplied. `fleetSize` used to be a
    // free-text band ("11–25 vehicles") and older in-flight signups may still
    // carry one; rejecting those would strand a customer who has already paid.
    //
    // Only a plain count ("12") is a count. Stripping the non-digits out of a
    // band read "1-5" as 15 and "6-20" as 620, refusing a fleet that fits.
    if (fleetSize && /^\s*\d+\s*$/.test(String(fleetSize))) {
      const vehicles = Number.parseInt(String(fleetSize), 10);
      if (Number.isFinite(vehicles) && vehicles > 0 && vehicles > plan.maxVehicles) {
        return await fail(
          "VALIDATION_FAILED",
          `${plan.name} covers up to ${plan.maxVehicles} vehicles. You entered ${vehicles}.`,
          400,
          { field: "fleetSize", maxVehicles: plan.maxVehicles, entered: vehicles },
        );
      }
    }

    if (stripeConfigError || !stripe) {
      console.error(`${LOG} CONFIG_MISSING: ${stripeConfigError?.env} is not set`);
      return await fail("CONFIG_MISSING", "Signup is temporarily unavailable.", 500, {
        env: stripeConfigError?.env,
      });
    }

    if (!meta.stripeSubscriptionId || !subscriptionRead) {
      return await fail("PAYMENT_REQUIRED", "No payment has been made for this signup", 402);
    }

    const read = await subscriptionRead;
    if (read.error) {
      console.error(`${LOG} could not retrieve subscription ${meta.stripeSubscriptionId}:`, read.error);
      return await fail("STRIPE_UNAVAILABLE", "We couldn't reach our payment provider", 502);
    }
    let subscription: any = read.value;

    // Ownership. `stripeSubscriptionId` came from the caller's OWN
    // service-role-written metadata and can't be supplied by the client, but
    // asserting the Stripe-side link too means a crafted or corrupted id can
    // never be turned into someone else's paid subscription.
    if (subscription.metadata?.d247_signup_auth_user !== authUserId) {
      console.error(
        `${LOG} subscription ${subscription.id} belongs to ${subscription.metadata?.d247_signup_auth_user}, not ${authUserId}`,
      );
      return await fail("PAYMENT_REQUIRED", "We couldn't verify your payment", 402);
    }

    // feat-021: "Skip for now". A live trial with no card yet may be built when
    // the person asked to skip and the switch is on. Stripe still ends the
    // trial with `missing_payment_method: "cancel"`, exactly as today.
    let cardSkipped = false;
    // A retry after a reload no longer carries the flag; the skip saved below does.
    if (!isSecured(subscription) && (body.skipCard === true || meta.cardSkipped === true)) {
      cardSkipped = maySkipCard({
        skipRequested: true,
        // Signup has no payment page any more (Neema, 20 Dec, item 6): always allowed.
        switchOn: true,
        subscriptionStatus: subscription.status,
      });
      if (cardSkipped) console.log(`${LOG} ${authUserId} skipped the card (trial ${subscription.id})`);
    }

    if (!isSecured(subscription) && !cardSkipped) {
      if (subscription.status === "incomplete_expired" || subscription.status === "canceled") {
        return await fail(
          "PAYMENT_EXPIRED",
          "That payment attempt expired before it completed",
          402,
        );
      }
      return await fail("PAYMENT_INCOMPLETE", "Your payment has not completed yet", 402);
    }

    // A free trial saves the card through the subscription's setup intent.
    // Make sure that card is the subscription's default, so the charge when
    // the trial ends has something to bill — otherwise
    // `missing_payment_method: "cancel"` would end a subscription whose owner
    // did give us a card. Retried on every provision attempt until it sticks.
    if (subscription.status === "trialing" && !subscription.default_payment_method) {
      const pm = savedPaymentMethodOf(subscription);
      if (pm) {
        try {
          subscription = await stripe.subscriptions.update(subscription.id, {
            default_payment_method: pm,
            expand: ["latest_invoice.payment_intent", "default_payment_method", "pending_setup_intent"],
          });
        } catch (e) {
          console.error(`${LOG} could not set default card on trialing ${subscription.id}:`, e);
          return await fail("STRIPE_UNAVAILABLE", "We couldn't reach our payment provider", 502);
        }
      }
    }

    // Ghulam, 3 Dec: the trial starts now, at the end of account creation, not
    // when the card step opened. Done once: a retry finds trialRestartedAt.
    // The trial's own length, before any restart moves its end.
    const trialLengthDays: number | null =
      typeof subscription.trial_start === "number" && typeof subscription.trial_end === "number"
        ? Math.round((subscription.trial_end - subscription.trial_start) / 86_400)
        : null;
    // Nobody waits on a card step now, so it normally started seconds ago: only a
    // trial that has been waiting is moved (someone who came back later).
    const trialWaitedSec = typeof subscription.trial_start === "number"
      ? Date.now() / 1000 - subscription.trial_start
      : 0;
    if (!meta.trialRestartedAt && trialWaitedSec > TRIAL_JUST_STARTED_SEC) {
      const newEnd = restartedTrialEnd(subscription);
      if (newEnd) {
        try {
          subscription = await stripe.subscriptions.update(subscription.id, {
            trial_end: newEnd,
            proration_behavior: "none",
            expand: ["latest_invoice.payment_intent", "default_payment_method", "pending_setup_intent"],
          });
        } catch (e) {
          // Not fatal: the trial keeps its first end, a few minutes earlier.
          console.error(`${LOG} could not restart the trial on ${subscription.id}:`, e);
        }
      }
      try {
        await writeSignupMeta(supabase, authUserId, { trialRestartedAt: new Date().toISOString() });
      } catch (e) {
        console.error(`${LOG} could not record the trial restart (non-fatal):`, e);
      }
    }

    reach("payment_verified");
    // Neema, 6 Dec: what kind of card it is. Prepaid cards often fail on the
    // monthly charge, so the build screen warns (it never blocks) and the
    // subscription is tagged below.
    const card = cardSkipped ? null : await resolveCard(stripe, subscription);
    const cardFunding = cardSkipped ? null : cardFundingOf(card);
    if (cardFunding) unsaved.cardFunding = cardFunding;
    // feat-021: remembered, so a retry after a failure is still a skip.
    if (cardSkipped) {
      Object.assign(unsaved, {
        cardSkipped: true,
        cardSkippedAt: meta.cardSkippedAt ?? new Date().toISOString(),
        // Kept with the opt-out made explicit, for the card added later (platform-card).
        tracking: withAdOptOut(body.tracking, req),
      });
    }

    // =====================================================================
    // 3. Brand palette. extractBrandColorsFromText never throws — it falls back
    //    to a word/hex palette and then to the platform default — so branding
    //    can never block a paid provision.
    // =====================================================================
    const colors = await extractBrandColorsFromText(businessColours, null);
    // The PRIMARY is not negotiable for a self-serve tenant: this path lands on
    // the v2 portal (`portal_experience` at the insert below), and v2 paints its
    // entire chrome from one colour — primary_color / light_primary_color.
    //
    // Leaving the extractor's answer there is what made the newest tenant look
    // nothing like northwind. Its blank-input default is the platform slate
    // #1E293B, and slate is a perfectly USABLE brand colour (hsl 217 33% 17%
    // clears the portal's `isUsableV2Brand` guard at s >= 15, 12 <= l <= 92), so
    // nothing downstream falls back for us — the whole portal simply comes up
    // slate. Write the v2 default instead; the operator can change it in
    // Settings → Branding whenever they like.
    //
    // Written EXPLICITLY rather than left NULL: the portal would fall back to
    // this same colour, but the booking site reads primary_color directly and a
    // NULL there falls back to the old platform green.
    //
    // EXACTLY TWO COLUMNS ARE PINNED, and which two is deliberate. v2 paints the
    // portal from `light_primary_color || primary_color` (apps/portal/src/hooks/
    // use-dynamic-theme.ts:159) and reads nothing else, so those two are all the
    // Northwind match needs. Overriding the primary BEFORE buildTenantPalette
    // instead would also rewrite `light_header_footer_color` and
    // `dark_primary_color`, which it derives from the primary — and
    // light_header_footer_color is the operator's public BOOKING site header and
    // footer (apps/booking/src/hooks/useDynamicTheme.ts:179). Repainting that
    // purple is a different product surface and a separate decision, so the rest
    // of the palette keeps the extractor's colours and renders exactly as it does
    // for a tenant provisioned today.
    //
    // Since 2026-11-23 the operator can pick the colour on the business page
    // (one of the v2 swatches). Their pick goes into the same two columns;
    // without one, the v2 default does, as before.
    const palette = {
      ...buildTenantPalette(colors),
      primary_color: brandColor ?? V2_DEFAULT_BRAND_COLOR,
      light_primary_color: brandColor ?? V2_DEFAULT_BRAND_COLOR,
    };
    reach("brand_ready");

    // =====================================================================
    // Rollback bookkeeping for steps 4–6.
    //
    // Nothing in Stripe points at the tenant until step 7c, so a rollback here
    // is CLEAN: the subscription simply stays unlinked and the retry re-uses
    // it. Each cleanup records whether it actually landed, so a partial
    // rollback is reported instead of silently leaving an orphan.
    // =====================================================================
    const orphans: string[] = [];
    let tenantId: string | null = null;
    let appUserId: string | null = null;
    let planRowId: string | null = null;
    /** Adoption re-linked an EXISTING owner row: roll back by detaching, never deleting. */
    let appUserRelinked = false;

    const rollbackNote = () =>
      orphans.length ? ` | MANUAL CLEANUP REQUIRED: ${orphans.join(", ")}` : "";

    const deleteTenant = async () => {
      // An adopted canary existed before this run and outlives any failure in it.
      if (!tenantId || adoptCanary) return;
      try {
        const { error } = await supabase.from("tenants").delete().eq("id", tenantId);
        if (!error) return;
        throw error;
      } catch (e) {
        console.error(`${LOG} rollback: delete tenant ${tenantId} failed:`, e);
        orphans.push(`tenant ${tenantId} (${slug})`);
        // A tenant we could not delete must never be loggable-into or billable.
        try {
          await supabase.from("tenants").update({ status: "suspended" }).eq("id", tenantId);
        } catch (e2) {
          console.error(`${LOG} rollback: could not suspend tenant ${tenantId}:`, e2);
        }
      }
    };

    const deleteAppUser = async () => {
      if (!appUserId) return;
      if (appUserRelinked) {
        // The row belongs to the canary (and everything that references it);
        // undo only the link this run made.
        const { error } = await supabase
          .from("app_users")
          .update({ auth_user_id: null })
          .eq("id", appUserId)
          .eq("auth_user_id", authUserId);
        if (error) {
          console.error(`${LOG} rollback: detach app_user ${appUserId} failed:`, error);
          orphans.push(`app_user ${appUserId} (still linked)`);
        }
        return;
      }
      try {
        const { error } = await supabase.from("app_users").delete().eq("id", appUserId);
        if (!error) return;
        throw error;
      } catch (e) {
        console.error(`${LOG} rollback: delete app_user ${appUserId} failed:`, e);
        orphans.push(`app_user ${appUserId}`);
      }
    };

    const deletePlanRow = async () => {
      if (!planRowId) return;
      try {
        const { error } = await supabase.from("subscription_plans").delete().eq("id", planRowId);
        if (!error) return;
        throw error;
      } catch (e) {
        console.error(`${LOG} rollback: delete subscription_plan ${planRowId} failed:`, e);
        orphans.push(`subscription_plan ${planRowId}`);
      }
    };

    /** Undo steps 4–6. The auth user and every Stripe object are left alone. */
    const rollback = async () => {
      await deletePlanRow();
      await deleteAppUser();
      await deleteTenant();
      // Drop the pointer too, so the next attempt is genuinely fresh rather
      // than running step 0's recovery against a row that is already gone. It
      // matters most when `deleteTenant` could only SUSPEND the row: leaving
      // the pointer would make the retry adopt a suspended tenant, whereas
      // clearing it produces an honest SLUG_TAKEN with alternatives.
      try {
        await writeSignupMeta(supabase, authUserId, { pendingTenantId: null });
      } catch (e) {
        console.error(`${LOG} rollback: could not clear pendingTenantId (non-fatal):`, e);
      }
    };

    // =====================================================================
    // 4. Tenant.
    // =====================================================================
    // The portal origin for this environment (PORTAL_ROOT_DOMAIN, default the
    // production portal), the same helper payment links use. feat-001 finding:
    // a hard-coded production domain sent staging signups to the live portal.
    // Review 1 (2.2): the portal of the site this signup came from (ray2 ->
    // portal.ray2.drive-247.com), picked from the fixed list in
    // _shared/drive247-sites.ts only; anything else is PORTAL_ROOT_DOMAIN as before.
    const portalUrl = portalUrlForSignup(req.headers.get("origin"), slug, portalBaseUrl);
    // The booking site sits beside the portal: slug.drive-247.com in production,
    // slug.ray2.drive-247.com on a ray site (the portal address minus ".portal").
    const bookingUrl = portalUrl.includes(".portal.")
      ? portalUrl.replace(".portal.", ".").replace(/\/+$/, "")
      : `https://${slug}.drive-247.com`;
    const isProduction = mode === "live";

    // stripe_mode (booking payments) and bonzah_mode stay on their 'test' DB
    // defaults for BOTH tenant types on purpose — live Stripe Connect and live
    // Bonzah each need per-tenant onboarding that has not happened yet, so
    // flipping them here would break checkout on day one. The operator turns
    // them on from Portal → Settings.
    //
    // subscription_account MUST be 'uae': that is the account this signup's
    // Price, Customer and Subscription were all created on.
    const modeCols = isProduction
      ? {
        boldsign_mode: "live",
        subscription_stripe_mode: "live",
        subscription_account: SIGNUP_STRIPE_ACCOUNT,
      }
      : {
        boldsign_mode: "test",
        subscription_stripe_mode: "test",
        subscription_account: SIGNUP_STRIPE_ACCOUNT,
      };

    // favicon included: without it the operator's browser tab keeps our icon.
    const logoCols = logoUrl
      ? { logo_url: logoUrl, dark_logo_url: logoUrl, auth_logo_url: logoUrl, favicon_url: logoUrl }
      : {};

    // WITHOUT these the tenant inherits the platform defaults — tenants.app_name
    // DEFAULTs to the literal 'Drive 917', which the portal sidebar, login and
    // <title> render verbatim (it is not NULL, so the `app_name || company_name`
    // fallbacks never fire).
    const identityCols = {
      app_name: companyName,
      admin_email: meta.email,
      phone: phoneE164,
      meta_title: location
        ? `${companyName} — Car Rentals in ${location}`
        : `${companyName} — Car Rentals`,
      meta_description: location
        ? `Car rental services from ${companyName} in ${location}.`
        : `Car rental services from ${companyName}.`,
    };

    // Only set the timezone when we could actually work it out; otherwise the
    // column default stands rather than us guessing wrong.
    const derivedTimezone = deriveTimezone(location);
    const tzCols = derivedTimezone ? { timezone: derivedTimezone } : {};

    // The owner's given name, for `tenants.admin_name`. First token only — the
    // column is a display name, not a full legal name.
    const firstName = meta.fullName.split(/\s+/)[0] || meta.fullName;

    // WHICH PORTAL UI THIS TENANT GETS. Every tenant that arrives through
    // drive-247.com lands on v2 — the UI northwind, the first v2 sale, is on.
    // The switch is the row, not a deployed slug list, because a self-serve
    // slug does not exist until the moment the operator pays.
    //
    // This is also the ONLY path that sets the column. A tenant a super admin
    // creates in the admin app never names it and keeps the DEFAULT 'v1', which
    // is what keeps the ~56 existing tenants where they are.
    // See ops/portal_experience.sql.
    const previewToken = cardSkipped ? newPreviewToken() : null;
    const tenantRow = {
      company_name: companyName,
      admin_name: firstName,
      slug,
      contact_email: meta.email,
      contact_phone: phoneDisplay,
      address: location,
      business_hours: businessHours,
      status: "active",
      tenant_type: isProduction ? "production" : "test",
      portal_experience: "v2",
      // feat-021: a skipper's booking site shows "Opening soon" until a card
      // is added; the owner previews it with this private token.
      ...(cardSkipped ? { booking_site_held: true, booking_preview_token: previewToken } : {}),
      // The booking site's starting theme, when one was picked; otherwise the
      // column default stands.
      ...(siteTheme ? { customer_theme_mode: siteTheme } : {}),
      ...identityCols,
      ...palette,
      ...logoCols,
      ...modeCols,
      ...hourCols,
      ...tzCols,
    };

    let tenant: { id: string } | null = null;
    let tenantError: any = null;

    if (adoptCanary) {
      // UPDATE the canary with what the form said. Left alone on purpose: the
      // slug (the gate key), status, tenant_type (it stays a test tenant),
      // portal_experience (already v2) and boldsign_mode (lean forces live).
      const {
        slug: _slug,
        status: _status,
        tenant_type: _tenantType,
        portal_experience: _experience,
        boldsign_mode: _boldsign,
        // feat-021: a rehearsal never puts the canary's real site on hold.
        booking_site_held: _held,
        booking_preview_token: _previewToken,
        ...adoptRow
      } = tenantRow as Record<string, unknown>;
      ({ data: tenant, error: tenantError } = await supabase
        .from("tenants")
        .update(adoptRow)
        .eq("slug", REHEARSAL_TENANT_SLUG)
        .select("id")
        .single());
    } else {
    ({ data: tenant, error: tenantError } = await supabase
      .from("tenants")
      .insert(tenantRow)
      .select("id")
      .single());

    /*
     * ops/portal_experience.sql not applied yet? Then PostgREST has no
     * `portal_experience` in its schema cache and rejects the whole INSERT
     * (PGRST204). The card is already charged at this point, and every retry
     * would hit the same wall, so the workspace must not die over the column
     * that decides which CSS the operator sees: insert again without it and let
     * them land on v1.
     *
     * This is a net, not a plan. The deploy order is the SQL first, then this
     * function (the file's header says so), and the log line below is written to
     * be findable afterwards because a tenant that came through here needs one
     * UPDATE to end up where they were meant to be.
     */
    if (tenantError && isMissingColumnError(tenantError, "portal_experience")) {
      console.error(
        `${LOG} tenants.portal_experience does not exist — APPLY ops/portal_experience.sql. ` +
          `Provisioning "${slug}" on the v1 portal instead; afterwards run: ` +
          `UPDATE public.tenants SET portal_experience = 'v2' WHERE slug = '${slug}';`,
      );
      const { portal_experience: _unsupported, ...rowWithoutExperience } = tenantRow;
      ({ data: tenant, error: tenantError } = await supabase
        .from("tenants")
        .insert(rowWithoutExperience)
        .select("id")
        .single());
    }
    }

    if (tenantError || !tenant) {
      console.error(`${LOG} tenant insert failed:`, tenantError);
      // Closes the check-then-insert race: two people who both passed the
      // pre-check a moment ago, and only tenants_slug_key stops the second.
      if (isUniqueViolation(tenantError)) {
        return await fail("SLUG_TAKEN", "That web address is already taken", 409, {
          field: "slug",
          slug,
          suggestions: await suggestSlugs(supabase, slug),
        });
      }
      return await fail("INTERNAL", "We couldn't create your workspace", 500);
    }
    tenantId = tenant.id as string;

    // ONE welcome email. This function sends it (below, with the trial and
    // Bryan's call in it), so the Customer Management "Day 0 welcome" must not
    // send a second one a minute later. Closing its slot here, straight after
    // the insert, beats the 30-second cron to it. Its unique index on
    // (tenant_id, automation, step_key, cycle_key) is what the run checks.
    const closeDay0 = async () => {
      const { error: day0Err } = await supabase.from("customer_management_sends").insert({
        tenant_id: tenantId,
        automation: "signup",
        step_key: "signup_day_0_welcome",
        cycle_key: "once",
        due_at: new Date().toISOString(),
        status: "skipped",
        to_email: meta.email,
        detail: "welcome_sent_by_signup",
      });
      if (day0Err && day0Err.code !== "23505") {
        console.error(`${LOG} could not close the day-0 welcome for ${tenantId}:`, day0Err.message);
      }
    };
    const day0Closed = closeDay0().catch((e) => console.error(`${LOG} day-0 welcome threw (non-fatal):`, e));

    /*
     * Record the row's existence IMMEDIATELY — before the credits RPC, before
     * the owner account, before anything.
     *
     * Everything from here to step 9 is network-heavy (two Stripe calls with a
     * retry, ~10 CMS writes, an optional magic link) and an edge function can
     * be killed at any point in it. Until this write lands, a killed isolate
     * leaves a tenant NOTHING points at: the retry starts from scratch, the
     * slug pre-check finds the row the user themselves just created, and they
     * get "that web address is already taken" for their own address — for ever,
     * with the card already charged.
     *
     * It goes into `pendingTenantId`, not `tenantId`: at this instant the
     * tenant has no owner account and no subscription row, so it is NOT safe to
     * hand over. Step 0 decides what to do with it on the next attempt.
     *
     * A failure here is fatal on purpose. Continuing would recreate exactly the
     * unrecoverable state this write exists to prevent, and rolling back now is
     * clean: nothing references the tenant yet.
     */
    // Not for an adopted canary: it existed before this run, so a killed
    // isolate cannot orphan it, and the pointer must never lead step 0 to it.
    reach("workspace_created");
    try {
      meta = await writeSignupMeta(supabase, authUserId, {
        ...unsaved,
        milestones: reached,
        ...(adoptCanary ? {} : { pendingTenantId: tenantId, slug, portalUrl, bookingUrl }),
      });
    } catch (e) {
      console.error(`${LOG} could not record tenant ${tenantId} in app_metadata:`, e);
      await rollback();
      return await fail("INTERNAL", `We couldn't create your workspace${rollbackNote()}`, 500);
    }

    // 100 live welcome credits. Non-fatal: a tenant without credits works, a
    // rollback over a gift does not.
    // Skipped for a rehearsal: every rerun would gift the canary another 100.
    // feat-005 D3: credits are retired; no welcome credits are given.
    if (false && !adoptCanary) try {
      const { error: creditError } = await supabase.rpc("add_credits", {
        p_tenant_id: tenantId,
        p_amount: 100,
        p_type: "gift",
        p_description: "Welcome bonus: 100 live credits",
        p_is_test_mode: false,
      });
      if (creditError) console.error(`${LOG} add_credits failed (non-fatal):`, creditError);
    } catch (e) {
      console.error(`${LOG} add_credits threw (non-fatal):`, e);
    }

    await day0Closed;

    // =====================================================================
    // 6. Subscription plan row, made beside the owner's account (step 5).
    //
    // The Price is resolved by lookup_key, so every self-serve tenant on this
    // plan shares ONE Stripe Price — we never spawn a Product/Price per signup
    // the way create-sales-onboarding does. It is created on 'uae', matching
    // tenants.subscription_account.
    // =====================================================================
    const signupStripe = stripe;
    const makePlanRow = async () => {
      const { priceId, productId } = await getOrCreateSignupPrice(signupStripe, plan, mode);

      const { data: planRow, error: planError } = await supabase
        .from("subscription_plans")
        .insert({
          tenant_id: tenantId,
          name: plan.name,
          description: plan.tagline,
          features: plan.features,
          amount: plan.amountCents,
          currency: plan.currency,
          interval: plan.interval,
          stripe_price_id: priceId,
          stripe_product_id: productId,
          stripe_account: SIGNUP_STRIPE_ACCOUNT,
          // The trial this subscription was actually created with (the admin
          // may have changed the plan's since), 0 when it paid up front.
          trial_days:
            typeof subscription.trial_start === "number" && typeof subscription.trial_end === "number"
              ? (trialLengthDays ?? Math.round((subscription.trial_end - subscription.trial_start) / 86_400))
              : 0,
          billing_model: "trial",
          is_active: true,
          sort_order: 0,
        })
        .select("id")
        .single();

      if (planError || !planRow) throw planError ?? new Error("no plan row returned");
      planRowId = planRow.id as string;
    };
    // Beside the owner's account, not after it. Awaited before either is judged,
    // so a rollback always knows whether this row exists.
    const planRowMade = makePlanRow().then(() => null, (e: unknown) => e ?? new Error("unknown"));

    // =====================================================================
    // 5. Owner account.
    //
    // `must_change_password: false` — unlike the sales path, this password was
    // chosen by the operator ninety seconds ago. Forcing a change would be a
    // pointless speed bump on their very first login.
    // =====================================================================
    let appUser: { id: string } | null = null;
    let appUserError: any = null;

    // Rehearsal: re-link the canary's PARKED owner row (the Developer page's
    // reset deleted the login; `ON DELETE SET NULL` kept the row and everything
    // that points at it). Falls through to a normal insert if there is none.
    if (adoptCanary) {
      const { data: owners } = await supabase
        .from("app_users")
        .select("id, email, auth_user_id")
        .eq("tenant_id", tenantId)
        .ilike("email", meta.email);
      const parked = (owners || []).find(
        (u: { email: string | null; auth_user_id: string | null }) =>
          (u.email || "").toLowerCase() === meta!.email.toLowerCase() &&
          (!u.auth_user_id || u.auth_user_id === authUserId),
      );
      if (parked) {
        ({ data: appUser, error: appUserError } = await supabase
          .from("app_users")
          .update({
            auth_user_id: authUserId,
            name: meta.fullName,
            role: "head_admin",
            is_active: true,
            must_change_password: false,
          })
          .eq("id", parked.id)
          .select("id")
          .single());
        if (appUser) appUserRelinked = true;
      }
    }

    if (!appUser && !appUserError) {
    ({ data: appUser, error: appUserError } = await supabase
      .from("app_users")
      .insert({
        auth_user_id: authUserId,
        email: meta.email,
        name: meta.fullName,
        role: "head_admin",
        is_active: true,
        must_change_password: false,
        tenant_id: tenantId,
      })
      .select("id")
      .single());
    }

    if (appUser) appUserId = appUser.id as string;
    const planRowError = await planRowMade;
    if (appUserError || !appUser) {
      console.error(`${LOG} app_users insert failed:`, appUserError);
      await rollback();
      return await fail("INTERNAL", `We couldn't set up your owner account${rollbackNote()}`, 500);
    }
    reach("account_linked");
    if (planRowError) {
      console.error(`${LOG} subscription plan creation failed:`, planRowError);
      await rollback();
      return await fail("INTERNAL", `We couldn't set up your billing${rollbackNote()}`, 500);
    }
    reach("billing_ready");

    // =====================================================================
    // 7. Link the paid Stripe subscription to the new tenant.
    //
    // ORDER IS LOAD-BEARING. See the header of signup-payment-intent for why
    // the Stripe objects carry no tenant_id until 7c.
    //
    // This function writes tenant_subscriptions DIRECTLY with the service role,
    // which is a deliberate, documented exception to "subscription-webhook is
    // the only writer of subscription state". The webhook CANNOT write it: the
    // tenant did not exist when the money moved, so every event for this
    // subscription was correctly no-opped.
    // =====================================================================

    // ---- 7a. tenant_subscriptions. HARD FAIL. ----------------------------
    // This row is what the portal's `isSubscribed` reads. Without it a paying
    // owner walks straight into the subscription paywall on first login — so a
    // failure here rolls steps 4–6 back and lets them retry cleanly, rather
    // than handing them a tenant they cannot use.
    // Rehearsal: the canary may still carry a previous run's live-status row,
    // and only one may be live per tenant (unique index). The Developer page's
    // reset cancels those in Stripe; this only stops a leftover row blocking.
    if (adoptCanary) {
      const { error: retireError } = await supabase
        .from("tenant_subscriptions")
        .update({ status: "canceled", canceled_at: new Date().toISOString(), ended_at: new Date().toISOString() })
        .eq("tenant_id", tenantId)
        .in("status", ["active", "trialing", "past_due"])
        .neq("stripe_subscription_id", subscription.id);
      if (retireError) console.error(`${LOG} rehearsal: could not retire old canary subscriptions:`, retireError);
    }

    const { data: subRow, error: subError } = await supabase
      .from("tenant_subscriptions")
      .upsert(
        {
          tenant_id: tenantId,
          stripe_subscription_id: subscription.id,
          stripe_customer_id: subscription.customer as string,
          status: subscription.status,
          plan_name: plan.name,
          plan_id: planRowId,
          amount: subscription.items?.data?.[0]?.price?.unit_amount ?? plan.amountCents,
          currency: subscription.currency ?? plan.currency,
          interval: subscription.items?.data?.[0]?.price?.recurring?.interval ?? plan.interval,
          ...periodPatch(resolveSubscriptionPeriod(subscription)),
          // Omitted rather than nulled when unresolvable — this is an upsert,
          // and writing nulls would wipe a card we had already recorded.
          ...(card
            ? {
              card_brand: card.brand ?? null,
              card_last4: card.last4 ?? null,
              card_exp_month: card.exp_month ?? null,
              card_exp_year: card.exp_year ?? null,
            }
            : {}),
          // Neema, 7 Dec: the portal's prepaid-card bar reads these.
          ...(card && cardFunding
            ? { card_funding: cardFunding, card_funding_last4: card.last4 ?? null }
            : {}),
          trial_end: subscription.trial_end
            ? new Date(subscription.trial_end * 1000).toISOString()
            : null,
          stripe_account: SIGNUP_STRIPE_ACCOUNT,
          last_synced_at: new Date().toISOString(),
          last_sync_source: "backfill",
        },
        { onConflict: "stripe_subscription_id" },
      )
      .select("id")
      .single();

    if (subError || !subRow) {
      console.error(`${LOG} tenant_subscriptions upsert failed:`, subError);
      await rollback();
      return await fail(
        "INTERNAL",
        `We couldn't activate your subscription${rollbackNote()}`,
        500,
      );
    }
    const subscriptionRowId = subRow.id as string;

    // ===== POINT OF NO RETURN FOR THE TENANT ROW ==========================
    // tenant_subscriptions now references this tenant. From here on the tenant
    // is NEVER deleted: every remaining step is recoverable by hand or by
    // reconcile-subscriptions, and deleting a tenant that a live subscription
    // points at would be far worse than any of them failing.
    // ======================================================================

    reach("subscription_linked");

    // ---- 7b. Customer id on the tenant. Non-fatal. -----------------------
    // This is resolver step 1 for invoice.paid / invoice.payment_failed, and it
    // is what lets reconcile-subscriptions find this tenant later.
    const saveCustomerId = async () => {
      const { error } = await supabase
        .from("tenants")
        .update({
          stripe_subscription_customer_id: subscription.customer as string,
          subscription_plan: plan.name,
        })
        .eq("id", tenantId);
      if (error) {
        console.error(
          `${LOG} could not set stripe_subscription_customer_id on tenant ${tenantId} — invoice webhooks will fall back to the subscription resolver:`,
          error,
        );
      }
    };

    // =====================================================================
    // 9. Optional magic link, final state, unlock.
    // =====================================================================
    /*
     * feat-001 (spec 02.1): ALWAYS. The 3-step signup gives the account no
     * password, so this one-time link is how the person reaches their portal.
     * It needs the portal origins on the Supabase Auth redirect allow-list
     * (a project setting, outside this repo); if making it fails, the person
     * is sent to /login?email= and signs in with an emailed code (spec 05).
     * The old SIGNUP_PORTAL_MAGICLINK switch is gone.
     */
    let portalSignInUrl: string | null = null;
    const makeSignInLink = async () => {
      try {
        const { data: link, error: linkError } = await supabase.auth.admin.generateLink({
          type: "magiclink",
          email: meta.email,
          options: { redirectTo: `${portalUrl}/login` },
        });
        if (linkError) throw linkError;
        portalSignInUrl = link?.properties?.action_link ?? null;
      } catch (e) {
        // Needs https://*.portal.drive-247.com/** in the Supabase Auth redirect
        // allow-list, which lives outside this repo. Without it the link is
        // rejected as otp_expired — so falling back to /login?email= is the
        // safe default and produces NO user-visible difference.
        console.warn(`${LOG} magic link generation failed — falling back to /login?email=:`, e);
        portalSignInUrl = null;
      }
    };

    const trackMeta = (mode === "live" && !adoptCanary) || !!metaTestCode();
    // Neema, 6 Dec (replaces the 2 Dec rule): EVERY new trial is a StartTrial,
    // "Skip for now" included, because both campaigns optimise for it and it had
    // almost stopped happening once most people skipped. Neema's 10 Dec brief:
    // StartTrial says card_on_file / plan / promo, TrialNoCard is no longer
    // sent, and a card saved here sends AddPaymentInfo (`card_<subscription>`);
    // a card added later sends it from platform-card. Never a second StartTrial.
    const trackStartTrial = trackMeta;
    const metaTrial: TrialDetails = {
      cardOnFile: !cardSkipped,
      plan: plan.id,
      promo: typeof subscription.metadata?.d247_promo_code === "string" ? subscription.metadata.d247_promo_code : null,
    };
    /**
     * Google Ads "Trial started" (Neema's dev brief, 10 Dec v2): the browser sends it, with the
     * signup's details for enhanced conversions, from what is worked out here. Same moment as Meta's
     * StartTrial; team/QA emails and opted-out visitors are left out (_shared/google-trial.ts).
     * Never fails the signup.
     */
    let googleTrial: GoogleTrialConversion | null = null;
    const prepareGoogleTrial = async () => {
    try {
      const allowed = googleTrialAllowed({
        counted: trackStartTrial,
        teamTestEmail: isTeamTestEmail(meta.email),
        optedOut: adOptedOut(body.tracking, req),
        tagDebug: body.tracking?.tagDebug === true,
      });
      if (allowed) {
        const { data: attr } = await supabase.from("signup_attribution")
          .select("phone, city_state")
          .eq("auth_user_id", authUserId).maybeSingle();
        googleTrial = googleTrialConversion({
          subscriptionId: subscription.id,
          email: meta.email,
          fullName: meta.fullName,
          phone: attr?.phone ?? meta.phone ?? body.businessPhone ?? null,
          cityState: attr?.city_state ?? null,
          debug: allowed === "debug",
        });
        console.log(`${LOG} Google "Trial started" handed to the browser for ${subscription.id}${allowed === "debug" ? " (Tag Assistant test)" : ""}`);
      }
    } catch (e) {
      console.error(`${LOG} Google "Trial started" not prepared (non-fatal):`, e);
    }
    };

    // What the portal needs to open, together. None of the three is fatal.
    await Promise.all([saveCustomerId(), makeSignInLink(), prepareGoogleTrial()]);

    /*
     * The tenant is handed over in ONE write. If it throws, or the worker is
     * killed before it, the retry's step 0 finds `pendingTenantId` WITH a linked
     * subscription row and promotes it there.
     */
    reach("site_published");
    timing.ready = Date.now() - startedAt;
    await writeSignupMeta(supabase, authUserId, {
      status: "provisioned",
      milestones: reached,
      tenantId,
      pendingTenantId: null,
      slug,
      portalUrl,
      bookingUrl,
      portalSignInUrl,
      // Being written now (below); set to false if that fails.
      contentSeeded: true,
      provisionLockAt: null,
      lastError: null,
      // So a card added later sends AddPaymentInfo, not a second StartTrial.
      ...(trackStartTrial && cardSkipped ? { startTrialSentAt: new Date().toISOString() } : {}),
    });

    const recordDone = () => recordAttempt(supabase, {
      scope: "provision",
      email: meta!.email,
      auth_user_id: authUserId,
      plan_id: plan.id,
      outcome: "ok",
      stripe_customer_id: (subscription.customer as string) ?? null,
      stripe_subscription_id: subscription.id,
      tenant_id: tenantId,
      metadata: {
        slug, mode, duplicateName, fleetSize, vehicleType,
        // Milliseconds from the start of the build to each point.
        timing,
        ...(adoptCanary ? { rehearsal: REHEARSAL_TENANT_SLUG } : {}),
      },
    });

    console.log(
      `${LOG} provisioned tenant ${tenantId} (${slug}) for ${meta.email} on ${plan.id}/${mode}`,
    );

    // =====================================================================
    // AFTER THE REPLY (Neema and Ghulam, 24 Dec). The person is already on the way
    // into their portal; nothing below is needed to open it, and every part
    // was non-fatal before too.
    // =====================================================================
    const newTenantId = tenantId;
    const seedBookingSite = async () => {
      // =====================================================================
      // 8. Booking-site content.
      //
      // Non-fatal, but LOUD. The seed_cms_pages_for_tenant trigger creates ten
      // EMPTY draft shells, and the booking site only reads PUBLISHED pages — so
      // an unseeded tenant's site falls through to the app's hard-coded defaults,
      // which are Drive247's own phone number, email and copy under the
      // operator's name. Recoverable from Portal → Website; rolling back a fully
      // paid tenant over it is not.
      // =====================================================================
      let contentSeeded = false;
      if (adoptCanary) {
        // The canary's booking site is real work in progress; a rehearsal must
        // never overwrite it with starter copy.
        contentSeeded = true;
        console.log(`${LOG} rehearsal: kept "${REHEARSAL_TENANT_SLUG}"'s existing booking-site content`);
      } else try {
        const { pages, sections, missing } = await seedTenantCmsContent(
          supabase,
          tenantId,
          buildCmsContent({
            name: companyName,
            location,
            phoneHref: phoneE164 || "",
            phoneLabel: phoneDisplay || "",
            email: meta.email,
            hours: businessHours || "",
            logoUrl: logoUrl || "",
            year: new Date().getFullYear(),
            today: new Date().toISOString().split("T")[0],
          }),
        );
        // Only claim success when the pages carrying customer-facing copy landed,
        // home page included — writing five site-settings sections while every
        // real page was skipped is not a seeded site.
        contentSeeded = sections > 0 && !missing.includes("home") && missing.length === 0;
        console.log(`${LOG} CMS: published ${sections} sections across ${pages} pages for ${slug}`);
        if (missing.length) {
          console.error(
            `${LOG} CMS: no page shell for [${missing.join(", ")}] on ${slug} — those pages still render platform defaults`,
          );
        }
      } catch (e) {
        console.error(`${LOG} CMS content seeding failed (non-fatal) for ${slug}:`, e);
      }
      // Only a failure is written: success is what the final state already says.
      if (!contentSeeded) await writeSignupMeta(supabase, authUserId, { contentSeeded: false });
    };

    const finishBilling = async () => {
      await linkSignupAttributionTenant(supabase, authUserId, newTenantId);

      // ---- 7a'. The code they joined with, recorded straight after the reply. Non-fatal. ---------
      // The portal's Billing page reads the signup discount from this record.
      // Left to the referral engine (every 15 minutes, off on staging), a new
      // company saw the full $129 on Billing while Stripe would take $90.30.
      // Same function the engine uses; it marks the subscription scanned, so the
      // engine skips it. If this fails, the engine still records it later.
      try {
        await discoverRedemption(
          supabase,
          { id: tenantId, subscription_stripe_mode: mode },
          {
            tenant_id: tenantId,
            stripe_subscription_id: subscription.id,
            stripe_account: SIGNUP_STRIPE_ACCOUNT,
            created_at: new Date().toISOString(),
          },
        );
      } catch (e) {
        console.warn(`${LOG} could not record the signup code for ${tenantId} now; the referral engine will (non-fatal):`, e);
      }

      // ---- 7b'. "How many cars do you rent out?" on the tenant. Non-fatal. ---
      // A write of its own, not a field on the update above: until the
      // migration that adds `tenants.fleet_size` is applied this one fails, and
      // it must not take the Stripe customer id down with it.
      if (isFleetSize(meta.fleetSize)) {
        const { error } = await supabase
          .from("tenants")
          .update({ fleet_size: meta.fleetSize })
          .eq("id", tenantId);
        if (error) console.warn(`${LOG} could not set fleet_size on tenant ${tenantId} (non-fatal):`, error);
      }

      // ---- 7c. Attach tenant_id to the Stripe objects. Non-fatal. ----------
      // Without this, customer.subscription.updated will not sync status changes
      // for this tenant. Retried once, then left to reconcile-subscriptions
      // (which finds the tenant via 7a + 7b).
      const attachTenantId = async () => {
        await stripe.subscriptions.update(subscription.id, {
          metadata: {
            ...(subscription.metadata ?? {}),
            d247_signup: "provisioned",
            tenant_id: tenantId!,
            plan_id: planRowId!,
            plan_name: plan.name,
            // feat-021: so card-first trials and skippers can be compared later.
            ...(cardSkipped ? { d247_card_skipped: "true" } : {}),
            // Neema, 6 Dec: Bryan's daily PDF flags d247_card_funding = prepaid.
            ...(cardFunding ? { d247_card_funding: cardFunding } : {}),
            // Privacy policy section 8: the first payment is not uploaded to Google
            // for a person who opted out (subscription-webhook, _shared/ad-opt-out.ts).
            ...(adOptedOut(body.tracking, req) ? { [STRIPE_AD_OPT_OUT_KEY]: "true" } : {}),
          },
        });
        await stripe.customers.update(subscription.customer as string, {
          metadata: {
            d247_signup_auth_user: authUserId,
            tenant_id: tenantId!,
            ...stripeAttributionMetadata(meta as SignupAttribution),
          },
        });
      };
      try {
        await attachTenantId();
      } catch (e) {
        console.warn(`${LOG} attaching tenant_id to Stripe failed, retrying once:`, e);
        try {
          await attachTenantId();
        } catch (e2) {
          console.error(
            `${LOG} could not attach tenant_id to Stripe objects for tenant ${tenantId} — subscription webhooks will no-op until reconcile-subscriptions runs:`,
            e2,
          );
        }
      }

      // ---- 7d. Backfill the first invoice. Non-fatal. ----------------------
      // The `invoice.paid` for this subscription was deliberately dropped by the
      // webhook (no tenant_id existed yet), so without this the operator's very
      // first invoice would be missing from Portal → Settings → Subscription
      // until reconcile-subscriptions re-lists it.
      try {
        const invoice: any = subscription.latest_invoice;
        if (invoice?.id) {
          const { error } = await supabase.from("tenant_subscription_invoices").upsert(
            {
              tenant_id: tenantId,
              subscription_id: subscriptionRowId,
              stripe_invoice_id: invoice.id,
              stripe_invoice_pdf: invoice.invoice_pdf || null,
              stripe_hosted_invoice_url: invoice.hosted_invoice_url || null,
              // Stripe's own status, mapped into the CHECK constraint's set.
              status: invoice.status === "paid" ? "paid" : invoice.status === "open" ? "open" : "draft",
              amount_due: invoice.amount_due || 0,
              amount_paid: invoice.amount_paid || 0,
              currency: invoice.currency || plan.currency,
              period_start: invoice.period_start
                ? new Date(invoice.period_start * 1000).toISOString()
                : null,
              period_end: invoice.period_end
                ? new Date(invoice.period_end * 1000).toISOString()
                : null,
              paid_at: invoice.status === "paid" ? new Date().toISOString() : null,
              invoice_number: invoice.number || null,
              billing_reason: invoice.billing_reason || null,
            },
            { onConflict: "stripe_invoice_id" },
          );
          if (error) throw error;
        }
      } catch (e) {
        console.error(
          `${LOG} first-invoice backfill failed for tenant ${tenantId} (non-fatal) — run reconcile-subscriptions to recover it:`,
          e,
        );
      }

      // A free trial a super admin gave to this email is now spent, and the
      // admin list shows which company it went to. Non-fatal.
      if (subscription.status === "trialing") {
        await markTrialGrantUsed(supabase, meta.email, tenantId, subscription.id ?? null);
      }
    };

    /**
     * Tell Meta a trial started (the ad campaign optimises for this event).
     *
     * Only here, on the run that created the account: the idempotent hit at the
     * top returns before this, so a retry or a second tab never sends it again.
     * Real signups only — a rehearsal or a test-mode signup is not a customer —
     * unless a test code is set, which routes the event to Meta's "Test events"
     * tab and is how the wiring is checked before go-live.
     *
     * The id goes back to the browser so its pixel sends the same event under
     * the same id and Meta counts the pair once. Never fails the signup.
     */
    const reportTrial = async () => {
      if (trackStartTrial) {
        const metaInput = {
          userId: authUserId,
          email: meta.email,
          fullName: meta.fullName,
          phone: body.businessPhone ?? phoneForMeta(meta.phone),
          signals: body.tracking ?? null,
          req,
        };
        await sendStartTrial(metaInput, metaTrial);
        if (!cardSkipped) {
          await sendAddPaymentInfo(metaInput, { subscriptionId: subscription.id, plan: metaTrial.plan, promo: metaTrial.promo });
        }
      }
    };

    const sendEmails = async () => {
      /**
       * Welcome email carrying the addresses we just minted.
       *
       * This became REQUIRED, not a nicety, the moment the business form stopped
       * asking the operator to choose their own subdomain: they now learn their
       * web address for the first time on the success screen, and a closed tab or
       * a dead laptop battery would otherwise leave a paying customer with no way
       * to find the portal they just bought.
       *
       * Fire-and-forget and wrapped: the tenant is fully provisioned by this
       * point, and a Resend outage must not turn a completed signup into an error
       * the client will retry. A failure is logged for support to pick up.
       */
      // feat-021: the preview link carries the token the tenant row holds (a
      // retry that adopted an earlier half-built tenant keeps that one's token).
      let sitePreviewToken: string | null = null;
      if (cardSkipped) {
        const { data: held } = await supabase.from("tenants").select("booking_preview_token").eq("id", tenantId).maybeSingle();
        sitePreviewToken = (held as { booking_preview_token?: string | null } | null)?.booking_preview_token ?? previewToken;
      }
      try {
        const company = escapeHtml(companyName);
        const name = escapeHtml(firstName);
        const trialEndUnix = typeof subscription?.trial_end === "number" ? subscription.trial_end : null;
        const trialDays =
          trialEndUnix && typeof subscription?.trial_start === "number"
            ? (trialLengthDays ?? Math.round((trialEndUnix - subscription.trial_start) / 86_400))
            : 0;
        let trialEndText = "";
        if (trialEndUnix) {
          try {
            trialEndText = new Date(trialEndUnix * 1000).toLocaleDateString("en-US", {
              month: "long",
              day: "numeric",
              timeZone: derivedTimezone || "UTC",
            });
          } catch {
            trialEndText = new Date(trialEndUnix * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric" });
          }
        }
        const oauthProvider = user?.app_metadata?.provider;
        // No password was set at signup (the flag is still on): do not mention one.
        const noPassword = user?.app_metadata?.["d247_signup_password_pending"] === true;
        const viaOauth = oauthProvider === "google" ? " using Google" : oauthProvider === "apple" ? " using Apple" : noPassword ? "" : null;
        const emailHtml = renderDrive247Email({
          preheader: trialEndText
            ? `Your free trial is on. Nothing is charged until ${trialEndText}.`
            : `${company} is set up on Drive247.`,
          eyebrow: "Welcome to Drive247",
          title: `Hi ${name}, your portal is ready`,
          intro: [
            trialEndText && cardSkipped
              // feat-021: no card yet. The site is on hold until one is added.
              ? `${company} is all set up. Your ${trialDays > 0 ? `${trialDays}-day ` : ""}free trial runs until <strong>${trialEndText}</strong>. Add a card in your portal any time before then to keep your account and put your booking site live. No charge until ${trialEndText}.`
              : trialEndText
              ? `${company} is all set up. Your ${trialDays > 0 ? `${trialDays}-day ` : ""}free trial is on, and nothing is charged until <strong>${trialEndText}</strong>. We&rsquo;ll email you 3 days before your trial ends.`
              : `${company} is all set up on the ${escapeHtml(plan.name)} plan.`,
          ],
          cta: { label: "Open your portal", href: portalUrl },
          secondaryCta: cardSkipped && sitePreviewToken
            ? { label: "Preview your booking site", href: `${bookingUrl}/?preview=${sitePreviewToken}` }
            : { label: "See your booking site", href: bookingUrl },
          steps: {
            heading: "Get set up in four steps",
            items: [
              `${emailLink(`${portalUrl}/vehicles`, "Add your first car")}, with photos and a daily price.`,
              cardSkipped && sitePreviewToken
                ? `${emailLink(`${bookingUrl}/?preview=${sitePreviewToken}`, "Preview your booking site")}. It goes live for your customers once you add a card.`
                : `${emailLink(bookingUrl, "See your booking site live")}. This is where your customers book.`,
              `${emailLink(`${portalUrl}/settings?tab=payments`, "Connect Stripe")} to take payments when customers book.`,
              `${emailLink(`${portalUrl}/settings?tab=insurance`, "Turn on insurance with Bonzah")} so customers can add cover.`,
            ],
          },
          callout: {
            title: "Free 30-minute onboarding call with Bryan",
            text: "Bryan will set up the essentials with you, from your cars to payments, so you can take bookings sooner. It&rsquo;s free and optional.",
            link: { label: "Book your free call", href: escapeHtml(`${portalUrl.replace(/\/+$/, "")}/?book-call=1`) },
          },
          note: `You sign in with <strong>${escapeHtml(meta.email)}</strong>${viaOauth ?? " and the password you chose"}. Keep this email so you always have your links.`,
        });
        const sent = await sendResendEmail({
          to: meta.email,
          subject: `Welcome to Drive247, ${firstName}: your portal is ready`,
          html: emailHtml,
          ...DRIVE247_SENDER,
          tenantId,
          source: "signup-provision",
        });
        if (sent?.success && tenantId) {
          // This was the onboarding call's welcome too: the call journey starts
          // with its 24-hour reminder instead of sending a third welcome.
          const { error: welcomeErr } = await supabase
            .from("tenant_onboarding_calls")
            .upsert({ tenant_id: tenantId, welcome_sent_at: new Date().toISOString() }, { onConflict: "tenant_id" });
          if (welcomeErr) console.error(`${LOG} welcome sent but not recorded for the call journey:`, welcomeErr.message);
        }
        if (!sent?.success) {
          console.error(`${LOG} welcome email failed for ${meta.email}:`, sent?.error);
        }
      } catch (e) {
        console.error(`${LOG} welcome email threw for ${meta.email} (non-fatal):`, e);
      }

      // Neema, 7 Dec: a prepaid card gets its own short email after the welcome
      // (the portal shows the same as a bar). Once: this path runs only on the
      // signup's first provision. Never fatal.
      if (cardFunding === "prepaid" && tenantId) {
        const endUnix = typeof subscription?.trial_end === "number" ? subscription.trial_end : null;
        await sendPrepaidCardEmail({
          supabase,
          kind: "saved",
          to: meta.email,
          firstName,
          company: companyName,
          portalUrl,
          trialEndText: endUnix ? usDay(endUnix * 1000, derivedTimezone) : null,
          trialEndMs: endUnix ? endUnix * 1000 : null,
          tenantId,
          ownerId: authUserId,
          last4: card?.last4 ?? null,
          source: "signup-provision",
        });
      }

      // feat-009 (Bryan's document, item 1): an instant notice to the team for every new signup, sent to
      // the same list as Bryan's onboarding-call notices (ONBOARDING_CALL_NOTIFY_EMAILS). Never fatal.
      try {
        const notifyTo = (Deno.env.get("ONBOARDING_CALL_NOTIFY_EMAILS") ?? "").split(",").map((e) => e.trim()).filter(Boolean);
        if (notifyTo.length && tenantId) {
          const { data: attr } = await supabase.from("signup_attribution")
            .select("phone, city_state, fleet_size, heard_about, heard_about_other")
            .eq("auth_user_id", authUserId).maybeSingle();
          const heard = attr?.heard_about === "other" ? (attr?.heard_about_other ?? "Other") : (attr?.heard_about ?? "Not given");
          const rows: Array<[string, string]> = [
            ["Name", meta.fullName], ["Email", meta.email], ["Phone", attr?.phone ?? "Not given"],
            ["Business", companyName], ["City and state", attr?.city_state ?? "Not given"],
            ["Fleet size", attr?.fleet_size ?? "Not given"], ["Heard about us", heard],
            ["Plan", plan.name ?? meta.planId ?? ""], ["Portal", portalUrl],
          ];
          const html = `<p>A new company just signed up and started a trial.</p><table cellpadding="4">${
            rows.map(([k, v]) => `<tr><td style="color:#737373">${escapeHtml(k)}</td><td><strong>${escapeHtml(v)}</strong></td></tr>`).join("")
          }</table>`;
          const notice = await sendResendEmail({
            to: notifyTo,
            subject: `New signup: ${companyName} (${meta.fullName})`,
            html,
            ...DRIVE247_SENDER,
            tenantId,
            source: "signup-provision:new-signup-notice",
          });
          if (!notice?.success) console.error(`${LOG} new-signup notice failed:`, notice?.error);
        } else if (!notifyTo.length) {
          console.warn(`${LOG} ONBOARDING_CALL_NOTIFY_EMAILS is not set, no new-signup notice sent`);
        }
      } catch (e) {
        console.error(`${LOG} new-signup notice threw (non-fatal):`, e);
      }
    };

    later(recordDone());
    later(seedBookingSite());
    later(finishBilling());
    later(reportTrial());
    later(sendEmails());

    return jsonResponse({
      success: true,
      tenantId,
      slug,
      companyName,
      portalUrl,
      bookingUrl,
      portalSignInUrl,
      contentSeeded: true,
      milestones: PROVISION_MILESTONES,
      startTrialEventId: trackStartTrial ? startTrialEventId(authUserId) : null,
      // The pixel's StartTrial carries the same custom_data (10 Dec brief).
      metaTrial,
      // Google Ads "Trial started": null when it is not sent for this signup.
      googleTrial,
      cardSkipped,
      cardFunding,
    });
  } catch (error) {
    // Last resort. The lock is released on a best-effort basis so a crash does
    // not block the retry for two minutes.
    console.error(`${LOG} unexpected error:`, error);
    try {
      const authHeader = req.headers.get("Authorization");
      if (authHeader?.startsWith("Bearer ")) {
        const { data: { user } } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
        if (user) {
          await writeSignupMeta(supabase, user.id, {
            status: "failed",
            provisionLockAt: null,
            lastError: {
              code: "INTERNAL",
              message: (error as Error)?.message || "Internal server error",
              at: new Date().toISOString(),
            },
          });
        }
      }
    } catch (e) {
      console.error(`${LOG} could not release the provisioning lock:`, e);
    }
    return signupError("INTERNAL", (error as Error)?.message || "Internal server error", 500);
  }
});
