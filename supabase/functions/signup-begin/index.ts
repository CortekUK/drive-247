// =============================================================================
// signup-begin — step 1 of the self-serve inbound onboarding flow.
//
// Creates the operator's auth.users row and stamps the in-flight signup blob
// onto `app_metadata.d247_signup`. Nothing else: no tenant, no Stripe object,
// no money. The browser then signs in with the password it just chose, and
// every LATER step runs with that user's own JWT.
//
// This is the ONLY signup function with `verify_jwt = false`, because by
// definition the caller has no user JWT yet. Its gate is therefore in code:
// honeypot, minimum form dwell time, an IP + email throttle, a disposable
// domain list, and four identity probes that make a second attempt for the same
// address resumable rather than duplicative.
//
// IRREVERSIBLE: once this returns 200 the auth user exists and nothing in the
// UI can delete it. Everything that can fail is therefore checked BEFORE the
// createUser call.
// =============================================================================

import { isTeamEmail } from "../_shared/team-email.ts";
import { handleCors, errorResponse, jsonResponse } from "../_shared/cors.ts";
import {
  sendCompleteRegistration,
  shouldTrackSignup,
  type MetaBrowserSignals,
} from "../_shared/meta-conversions.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { fetchSignupPlan } from "../_shared/signup-plans.ts";
import { isParkedRow, readRehearsalFor, signupModeFor } from "../_shared/signup-rehearsal.ts";
import { mintOtp, otpEmailHtml, otpEmailText, otpSubject } from "../_shared/signup-otp.ts";
import { DRIVE247_SENDER } from "../_shared/drive247-email.ts";
import { sendResendEmail } from "../_shared/resend-service.ts";
import {
  checkThrottle,
  clientIp,
  isDisposableEmail,
  recordAttempt,
  signupError,
  SIGNUP_META_KEY,
  SIGNUP_META_VERSION,
  type SignupMetadata,
} from "../_shared/signup-state.ts";
import { clean, EMAIL_RE, MAX } from "../_shared/tenant-provisioning.ts";
import { PENDING_EMAIL, PENDING_PASSWORD } from "../_shared/signup-account-rules.ts";
import {
  phoneForMeta,
  readSignupAttribution,
  saveSignupAttribution,
  readSignupAdSource,
  saveSignupAdSource,
  signupSourceFields,
} from "../_shared/signup-attribution.ts";

const LOG = "[signup-begin]";

// Supabase keeps the worker alive for work handed to waitUntil after the reply.
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
const later = (p: Promise<unknown>) => {
  const safe = p.catch((e) => console.error(`${LOG} background work failed:`, e));
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(safe);
};

/** A human cannot type a name, an email and a 10-char password this fast. */
const MIN_DWELL_MS = 1500;

const HOUR_MS = 60 * 60 * 1000;

interface BeginRequest {
  /**
   * "Is this email free?", asked when step 1 is submitted (Hamza, 22 Dec), so
   * nobody fills in their business only to learn they already have an account.
   * Same probes and answers as a real signup; nothing is created or emailed.
   */
  checkOnly?: boolean;
  fullName?: string;
  email?: string;
  password?: string;
  planId?: string;
  /** Honeypot. Rendered off-screen; any value means a bot filled the form. */
  companyWebsite?: string;
  /** Date.now() captured when the account step mounted. */
  formStartedAt?: number;
  /** Meta's browser cookies, so the server's event is tied to the ad click. */
  tracking?: MetaBrowserSignals;
  /** "How did you hear about us?" See _shared/signup-attribution.ts. */
  heardAbout?: string;
  heardAboutOther?: string;
  /** "How many cars do you rent out?" — "1-5" | "6-20" | "21+". */
  fleetSize?: string;
  /** Optional. */
  phone?: string;
  /** "City and state" from the business page. Kept with the answers, never as the tenant's address. */
  cityState?: string;
}

/**
 * Every auth user whose address matches, via the GoTrue admin API.
 *
 * Done as a raw fetch rather than `auth.admin.listUsers()` because that method
 * pages through EVERY user on the project — tens of thousands of booking
 * customers — to find one address. `?filter=` is server-side.
 *
 * The result is treated as a NARROWING hint: GoTrue's filter is a partial
 * match, so we re-check the address exactly in JS.
 */
async function findAuthUserByEmail(
  supabaseUrl: string,
  serviceKey: string,
  email: string,
): Promise<any | null> {
  const url = `${supabaseUrl}/auth/v1/admin/users?filter=${encodeURIComponent(email)}&per_page=20`;
  const res = await fetch(url, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
  });
  if (!res.ok) {
    // A failed probe must not create a duplicate account, and must not leak the
    // outage to the user as "email taken". Throw so the caller 500s honestly.
    throw new Error(`GoTrue admin lookup failed (${res.status})`);
  }
  const body = await res.json().catch(() => null);
  const users: any[] = Array.isArray(body?.users) ? body.users : [];
  return users.find((u) => String(u?.email ?? "").toLowerCase() === email) ?? null;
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
  const ip = clientIp(req);

  try {
    let body: BeginRequest;
    try {
      body = (await req.json()) as BeginRequest;
    } catch {
      return signupError("INVALID_BODY", "Invalid JSON body", 400);
    }
    if (!body || typeof body !== "object") {
      return signupError("INVALID_BODY", "Invalid request body", 400);
    }

    const fullName = clean(body.fullName, MAX.firstName);
    const email = clean(body.email, MAX.email).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const checkOnly = body.checkOnly === true;
    const plan = checkOnly ? null : await fetchSignupPlan(supabase, body.planId);

    // -----------------------------------------------------------------------
    // Honeypot. Repo precedent: submit-application returns a silent success so
    // the bot records a win and moves on, instead of learning which field is
    // the trap. Nothing is created and nothing is throttled.
    // -----------------------------------------------------------------------
    if (clean(body.companyWebsite, 200)) {
      console.log(`${LOG} honeypot tripped from ip=${ip ?? "unknown"} — silently ignored`);
      return jsonResponse({
        success: true,
        email,
        planId: plan?.id ?? clean(body.planId, 32),
        stage: "account_created",
      });
    }

    // -----------------------------------------------------------------------
    // Minimum dwell time.
    //
    // SOFT by design. A missing `formStartedAt`, or a NEGATIVE delta (the
    // client's clock is ahead of ours — extremely common), is logged and
    // allowed: a skewed clock is not evidence of abuse, and blocking on it
    // would lock a real operator out of signing up entirely with no way to
    // self-diagnose. Only a real, positive, impossibly-short dwell is rejected,
    // and it is rejected as RATE_LIMITED so the copy the user sees ("wait and
    // try again") is a true and recoverable instruction — two seconds later the
    // same submission passes.
    // -----------------------------------------------------------------------
    const startedAt = typeof body.formStartedAt === "number" ? body.formStartedAt : null;
    if (checkOnly) {
      // The question itself: no dwell time to judge.
    } else if (startedAt === null) {
      console.log(`${LOG} no formStartedAt supplied — dwell check skipped`);
    } else {
      const dwell = Date.now() - startedAt;
      if (dwell < 0) {
        console.log(`${LOG} negative dwell (${dwell}ms) — client clock skew, allowed`);
      } else if (dwell < MIN_DWELL_MS) {
        console.warn(`${LOG} rejected: dwell ${dwell}ms < ${MIN_DWELL_MS}ms, ip=${ip ?? "unknown"}`);
        return signupError("RATE_LIMITED", "That was too quick — please try again.", 429, {
          reason: "too_fast",
        });
      }
    }

    // -----------------------------------------------------------------------
    // Validation. Everything the client already checked, re-checked here — the
    // client is not a trust boundary.
    // -----------------------------------------------------------------------
    if (!checkOnly && !plan) {
      return signupError("PLAN_UNKNOWN", "Unknown plan", 400);
    }
    if (!checkOnly && fullName.length < 2) {
      return signupError("VALIDATION_FAILED", "Please enter your full name", 400, {
        field: "fullName",
      });
    }
    if (!email || !EMAIL_RE.test(email)) {
      return signupError("EMAIL_INVALID", "That is not a valid email address", 400, {
        field: "email",
      });
    }
    if (isDisposableEmail(email)) {
      return signupError("EMAIL_DISPOSABLE", "Please use a permanent business email", 400, {
        field: "email",
      });
    }
    // Length and composition only. No maximum-complexity theatre: this password
    // is typed once and then used to sign into a portal, and every extra rule
    // pushes operators towards reusing one they already have.
    // 8 since 2026-11-25, the same rule as the signup form's password screen.
    if (!checkOnly && (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))) {
      return signupError("WEAK_PASSWORD", "Password does not meet the requirements", 400, {
        field: "password",
      });
    }

    // -----------------------------------------------------------------------
    // Throttle. IP first (the cheap, broad control), then email.
    // -----------------------------------------------------------------------
    // The question has its own count, so asking never uses up a real signup's tries.
    const rules = checkOnly ? [
      ...(ip ? [{ scope: "signup_check_ip", key: ip, limit: 30, windowMs: HOUR_MS }] : []),
      { scope: "signup_check_email", key: email, limit: 20, windowMs: HOUR_MS },
    ] : [
      // Raised by 10 each on 2026-10-28 (5 -> 15, 3 -> 13): three tries an hour
      // locked out a real person who restarted a few times.
      ...(ip ? [{ scope: "signup_begin_ip", key: ip, limit: 15, windowMs: HOUR_MS }] : []),
      { scope: "signup_begin_email", key: email, limit: 13, windowMs: HOUR_MS },
    ];
    const allowed = await checkThrottle(supabase, rules);

    // The gate row is what the NEXT caller counts, so it is written for a block
    // as well as an allow — otherwise a blocked flood would never accumulate.
    await recordAttempt(supabase, {
      scope: checkOnly ? "check" : "begin",
      ip_address: ip,
      email,
      plan_id: plan?.id ?? null,
      outcome: allowed ? "allowed" : "blocked",
      metadata: checkOnly ? {} : { fullNameLength: fullName.length },
      // EVERY rule, not just one. On the `login_attempts` fallback ledger each
      // rule is counted under its own `signup:<scope>:<key>` username, so
      // recording only the IP rule left the per-email rule counting zero for
      // ever — no limit at all for an attacker rotating IPs.
      throttleRules: rules.map((r) => ({ scope: r.scope, key: r.key })),
    });

    if (!allowed) {
      return signupError("RATE_LIMITED", "Too many attempts. Please try again later.", 429);
    }

    // -----------------------------------------------------------------------
    // Identity probes, in cost order.
    //
    // They all answer the SAME 409 — `EMAIL_EXISTS_SIGN_IN` — and the reason is
    // privacy, not laziness. This endpoint is unauthenticated, so a distinct
    // code per relationship would let anyone POST an arbitrary address and read
    // back whether that person is Drive247 portal staff, a car renter on some
    // tenant's booking site, or neither. The renter answer in particular is
    // third-party personal information that this flow never needs, and the
    // "neither" answer is worse still: it comes with a freshly created auth
    // user, permanently squatting the address.
    //
    // The user-facing next action is identical for all three ("sign in
    // instead"), so nothing is lost in the UI. The distinction is logged for
    // support instead.
    //
    // EMAIL_IN_SIGNUP stays separate: it drives the resume panel, and it says
    // nothing about the address beyond "an unfinished signup of ours exists",
    // which is exactly what the caller is claiming to own.
    // -----------------------------------------------------------------------
    const emailTaken = (relationship: string): Response => {
      console.log(`${LOG} refused ${email}: ${relationship} (reported as EMAIL_EXISTS_SIGN_IN)`);
      return signupError("EMAIL_EXISTS_SIGN_IN", "An account already exists for this email", 409, {
        resumable: true,
      });
    };

    // 1. Portal staff. `ilike` narrows in Postgres; JS re-checks exactly so a
    //    legal underscore in the address cannot wildcard-match someone else.
    // The Developer page's rehearsal address, or null for every real signup.
    // Asked together with the sign-in lookup (2/3/4 below); judged in order.
    const [rehearsal, { data: staffMatches, error: staffError }, existingAuthUser] = await Promise.all([
      readRehearsalFor(supabase, email),
      supabase.from("app_users").select("id, email, auth_user_id").ilike("email", email),
      findAuthUserByEmail(supabaseUrl, serviceKey, email),
    ]);
    if (staffError) throw staffError;
    if (
      (staffMatches || []).some(
        (u: { email: string | null; auth_user_id: string | null }) =>
          (u.email || "").toLowerCase() === email &&
          // A rehearsal reset parks the owner row (login deleted, row kept);
          // that row must not block the rehearsal address from signing up again.
          !(rehearsal && isParkedRow(u)),
      )
    ) {
      return emailTaken("already a portal staff account");
    }

    // 2/3/4. Any existing auth user for this address.
    if (existingAuthUser) {
      const { data: renter, error: renterError } = await supabase
        .from("customer_users")
        .select("id")
        .eq("auth_user_id", existingAuthUser.id)
        .limit(1)
        .maybeSingle();
      if (renterError) throw renterError;

      if (renter) {
        // NEVER reset their password to let them "resume" — that would silently
        // break a real renter's login on a tenant's booking site.
        return emailTaken("already a booking-site renter");
      }

      const priorSignup = existingAuthUser.app_metadata?.[SIGNUP_META_KEY];
      if (priorSignup && priorSignup.v === SIGNUP_META_VERSION) {
        return signupError("EMAIL_IN_SIGNUP", "A signup is already in progress", 409, {
          resumable: true,
          status: priorSignup.status ?? "account_created",
        });
      }

      // A stray auth user with no profile of any kind. They still hold the
      // address, and we cannot mint a second account for it.
      return emailTaken("auth user with no profile");
    }

    // Free. The question stops here; only a real signup goes on to create.
    // (`!plan` was refused above for a real one; it narrows the type.)
    if (checkOnly || !plan) return jsonResponse({ success: true, available: true });

    // -----------------------------------------------------------------------
    // Create the account.
    //
    // `email_confirm: true` because apps/web has NO confirmation route to send
    // anyone to, and `custom-auth-email` explicitly skips signup emails — a
    // pending confirmation would be a dead end nobody could clear.
    // -----------------------------------------------------------------------
    const now = new Date().toISOString();
    const attribution = readSignupAttribution(body);
    const adSource = readSignupAdSource(body);
    const meta: SignupMetadata = {
      v: SIGNUP_META_VERSION,
      status: "account_created",
      planId: plan.id,
      fullName,
      email,
      ...attribution,
      // Where they came from, for the Stripe customer (Bryan's daily PDF).
      ...signupSourceFields(adSource),
      // Locked now. Later steps read THIS, not the env var, so flipping
      // SIGNUP_STRIPE_MODE mid-flight cannot strand an in-progress signup on
      // the wrong Stripe account.
      mode: signupModeFor(rehearsal, await isTeamEmail(supabase, email)),
      ...(rehearsal ? { rehearsal: { linkToNorthwind: rehearsal.linkToNorthwind } } : {}),
      createdAt: now,
      updatedAt: now,
      milestones: [],
    };

    /*
     * The code is made first and saved WITH the account, in one write. A second
     * write of this record after the reply could overwrite what the trial step
     * has saved in it by then.
     */
    let otpCode: string | null = null;
    try {
      const minted = await mintOtp();
      otpCode = minted.code;
      meta.otp = minted.otp;
    } catch (e) {
      console.error(`${LOG} could not make a code for ${email} (the portal can send one):`, e);
    }

    const { data: created, error: createError } = await supabase.auth.admin.createUser({
      email,
      password,
      /*
       * feat-001 (spec 01.2, 01.4): THE 3-STEP SIGNUP.
       *
       * The code and the password now come AFTER the card, inside the portal
       * (signup-verify-email, signup-set-password). So the account is created
       * ready to sign in, and two flags say what is still owed. They are the
       * only thing any app reads for "email proved" / "password chosen";
       * `email_confirm` here only lets GoTrue issue the session the browser
       * needs for the business and card steps.
       *
       * The OTP switch no longer decides anything here (it read
       * admin_settings.signup_otp_enabled); a code is always sent below.
       */
      email_confirm: true,
      user_metadata: { name: fullName, role: "head_admin" },
      app_metadata: { [SIGNUP_META_KEY]: meta, [PENDING_EMAIL]: true, [PENDING_PASSWORD]: true },
    });

    if (createError || !created?.user) {
      console.error(`${LOG} auth.admin.createUser failed:`, createError);
      // Closes the check-then-create race: two tabs submitting the same address
      // concurrently both pass the probes above, and only GoTrue stops the
      // second. Report it as the resumable conflict it is, not a 500.
      if (/already (been )?registered|already exists/i.test(createError?.message || "")) {
        return signupError(
          "EMAIL_EXISTS_SIGN_IN",
          "An account already exists for this email",
          409,
          { resumable: true },
        );
      }
      await recordAttempt(supabase, {
        scope: "begin",
        ip_address: ip,
        email,
        plan_id: plan.id,
        outcome: "error",
        error_code: "INTERNAL",
        metadata: { message: createError?.message ?? "unknown" },
      });
      return signupError("INTERNAL", "Could not create your account", 500);
    }

    console.log(`${LOG} created auth user ${created.user.id} for ${email} on plan ${plan.id}`);

    const userId = created.user.id;
    const recordDone = () => recordAttempt(supabase, {
      scope: "begin",
      ip_address: ip,
      email,
      auth_user_id: userId,
      plan_id: plan.id,
      outcome: "ok",
    });

    const saveSource = async () => {
      await saveSignupAttribution(supabase, { authUserId: userId, email, attribution });
      // Google Ads and SEO list, items 4/5/7: the ad click ids, UTMs, page tag and channel.
      await saveSignupAdSource(supabase, { authUserId: userId, email, source: adSource });
    };

    /*
     * THE CODE. Sent from here rather than by GoTrue, so `custom-auth-email`
     * (which skips signup mail) is not in the path at all. Always, for the
     * portal's "check your email" window (spec 01.5).
     *
     * A send failure is NOT fatal and must never be: the account exists. They
     * use Resend in that window, which is the same path as "it went to spam".
     */
    const sendCode = async () => {
      if (!otpCode) return;
      const sent = await sendResendEmail(
        { to: email, subject: otpSubject(otpCode), html: otpEmailHtml(otpCode), text: otpEmailText(otpCode), ...DRIVE247_SENDER, source: "signup-begin" },
        supabase,
      );
      if (!sent?.success) console.error(`${LOG} OTP email not delivered for ${userId}`);
    };

    // The account is real now (the code is checked later, in the portal):
    // tell Meta while the browser's ad-click cookies are still in this request.
    const reportRegistration = async () => {
      if (!shouldTrackSignup(meta)) return;
      await sendCompleteRegistration({
        userId,
        email,
        fullName,
        phone: phoneForMeta(attribution.phone),
        signals: body.tracking ?? null,
        req,
      });
    };

    // Neema and Ghulam, 24 Dec: the person waits for the account, not for these.
    later(recordDone());
    later(saveSource());
    later(sendCode());
    later(reportRegistration());

    // The password is NOT echoed and NOT stored anywhere: the browser already
    // has it and signs in with it immediately.
    return jsonResponse({
      success: true,
      email,
      planId: plan.id,
      stage: "account_created",
      /*
       * ONE SOURCE OF TRUTH for whether a code was sent.
       *
       * The client could read its own NEXT_PUBLIC flag, but then two switches
       * have to agree: a client that believes OTP is on shows a code screen for
       * an email nobody sent, and one that believes it is off walks an
       * unconfirmed user into payment. This server is the only place that knows
       * — it is the one that minted and sent the code.
       */
      // feat-001: never a code screen in signup any more. An older browser
      // reading `false` takes its no-code path (sign in, then the password
      // screen), so it keeps working until the new web is deployed.
      requiresVerification: false,
      threeStep: true,
    });
  } catch (error) {
    console.error(`${LOG} unexpected error:`, error);
    return signupError("INTERNAL", (error as Error)?.message || "Internal server error", 500);
  }
});
