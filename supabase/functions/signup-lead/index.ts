// =============================================================================
// signup-lead — save a drive-247.com signup's answers from the first page on.
//
// Neema, 2026-11-25: the account (and the Stripe customer) is only created once
// the business page is submitted, so someone who typed their name, email and
// phone and then stopped left no record, and Bryan could not call them. The
// browser now holds a random lead token (32 bytes, hex) and calls this:
//
//   { action: "save", token, step, details? }  → upsert the lead row; `details`
//        (name, email, phone, fleet size, how they heard, city and state, plan)
//        are written when present. `last_step` only ever moves forward.
//        `posthog` { distinctId, sessionId } is kept too (Leads, 21 Dec 2026).
//   { action: "read", token }                  → the details back, so a visitor
//        whose in-app browser (Instagram, Facebook) reloaded the page picks up
//        where they left off. Only the token's holder can read it.
//   { action: "resume", token }                → Neema, 6 Dec 2026: the token
//        rides in the address bar (`/?r=<token>`), so "Open in Safari" from
//        inside the Facebook or Instagram app carries the signup over. Good
//        for 7 days from the lead's first save, for one unfinished signup:
//          no account yet   → { step: "business", lead } to refill the form
//          account, open    → { step: "card", tokenHash, … }, a one-time
//                             sign-in (magic-link hash, spent with verifyOtp)
//                             for the account linked below, never by email
//          finished/expired → { resume: null, reason }, start as normal
//
// `save` with the user's own session as the bearer (not the anon key) also
// links the lead to that account (`auth_user_id`), which is what lets `resume`
// sign them in. The account is read from the verified session only.
//
// Stored: SHA-256 of the token, never the token. No session needed (the lead
// is not an account yet), so verify_jwt is off like every signup function, and
// a per-IP throttle plus the usual honeypot keep it from being a free write.
// =============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { checkThrottle, clientIp, readSignupMeta, recordAttempt, signupError } from "../_shared/signup-state.ts";
import { finishLaterSignupState } from "../_shared/signup-finish-later.ts";
import { clean, EMAIL_RE, MAX } from "../_shared/tenant-provisioning.ts";
import { normalizeSignupPhone } from "../_shared/signup-attribution.ts";

const LOG = "[signup-lead]";
const HOUR_MS = 60 * 60 * 1000;

/**
 * The signup's screens in the order people meet them: the 3-step signup
 * (feat-001 spec 09). The email code and the password moved into the portal.
 */
const STEP_ORDER: Record<string, number> = {
  details: 1,
  business: 2,
  card: 3,
  done: 4,
};

/**
 * Steps of the old 5-step form. A browser still holding that page may send
 * them for a while; they sat between the business page and the card, so they
 * count as the business step and never move a lead backwards or forwards past
 * it. Matches the migration that renumbered older rows (20261127000000).
 */
const OLD_STEPS: Record<string, string> = { email_code: "business", password: "business" };

const FLEET = new Set(["1-5", "6-20", "21+"]);
/** A resume token works for 7 days from the lead's first save (Neema, 6 Dec). */
const RESUME_TTL_MS = 7 * 24 * HOUR_MS;
/** Resumes per IP per hour. Generous: a shared office is one IP. */
const RESUMES_PER_IP_PER_HOUR = 30;
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];

/**
 * Only the five UTM tags, each a short plain string, plus two kept beside them (Turo alternative
 * page brief, Neema, 7 Dec 2026): `src`, our own page tag ("turo-alt"), and `gclid`, the Google
 * Ads click id. Anything else is dropped.
 */
function cleanUtm(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== "object") return null;
  const out: Record<string, string> = {};
  for (const k of UTM_KEYS) {
    const v = clean((raw as Record<string, unknown>)[k], 200);
    if (v) out[k] = v;
  }
  const src = clean((raw as Record<string, unknown>).src, 40).toLowerCase();
  if (/^[a-z0-9-]{1,40}$/.test(src)) out.src = src;
  const gclid = clean((raw as Record<string, unknown>).gclid, 200);
  if (/^[\w-]{10,200}$/.test(gclid)) out.gclid = gclid;
  return Object.keys(out).length ? out : null;
}

/** A coupon as the signup carries it: letters, digits, - and _, up to 40. */
function cleanCode(raw: unknown): string | null {
  const v = clean(raw, 40).toUpperCase();
  return /^[A-Z0-9_-]{2,40}$/.test(v) ? v : null;
}

function leadView(data: Record<string, any>) {
  return {
    email: data.email ?? "",
    fullName: data.full_name ?? "",
    phone: data.phone ?? "",
    fleetSize: data.fleet_size ?? null,
    heardAbout: data.heard_about ?? "",
    heardAboutOther: data.heard_about_other ?? "",
    cityState: data.city_state ?? "",
    planId: data.plan_id ?? null,
    lastStep: data.last_step,
  };
}
const IN_APP = new Set(["instagram", "facebook", "messenger", "tiktok", "other"]);

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

interface LeadBody {
  action?: string;
  token?: string;
  step?: string;
  inAppBrowser?: string;
  companyWebsite?: string;
  promoCode?: string;
  utm?: Record<string, unknown>;
  /** PostHog ids of this browser (Leads, 21 Dec 2026): admin opens the person's recording. */
  posthog?: { distinctId?: unknown; sessionId?: unknown };
  details?: {
    fullName?: string;
    email?: string;
    phone?: string;
    fleetSize?: string;
    heardAbout?: string;
    heardAboutOther?: string;
    cityState?: string;
    planId?: string;
  };
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return signupError("METHOD_NOT_ALLOWED", "Use POST", 405);

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return signupError("CONFIG_MISSING", "Signup is temporarily unavailable.", 500);
  const supabase = createClient(url, key);
  const ip = clientIp(req);

  let body: LeadBody;
  try {
    body = (await req.json()) as LeadBody;
  } catch {
    return signupError("INVALID_BODY", "Invalid JSON body", 400);
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (!/^[a-f0-9]{64}$/.test(token)) return signupError("INVALID_BODY", "Invalid lead token", 400);
  const tokenHash = await sha256Hex(token);

  // Honeypot: a silent success, nothing written.
  if (clean(body.companyWebsite, 200)) return jsonResponse({ success: true });

  // ── read: the holder of the token gets their own answers back ─────────────
  if (body.action === "read") {
    const { data, error } = await supabase
      .from("signup_leads")
      .select("email, full_name, phone, fleet_size, heard_about, heard_about_other, city_state, plan_id, last_step")
      .eq("token_hash", tokenHash)
      .maybeSingle();
    if (error) {
      console.error(`${LOG} read failed:`, error.message);
      return signupError("LEAD_UNAVAILABLE", "Could not read the saved answers.", 500);
    }
    return jsonResponse({ success: true, lead: data ? leadView(data) : null });
  }

  if (body.action === "resume") {
    try {
      return await resume(supabase, ip, tokenHash);
    } catch (e) {
      console.error(`${LOG} resume failed:`, e);
      return signupError("LEAD_UNAVAILABLE", "Could not pick up the signup.", 500);
    }
  }

  // ── save ────────────────────────────────────────────────────────────────
  const asked = typeof body.step === "string" ? (OLD_STEPS[body.step] ?? body.step) : null;
  const step = asked && STEP_ORDER[asked] ? asked : null;
  if (!step) return signupError("INVALID_BODY", "Unknown step", 400);

  // 60 saves an hour per IP: a person makes a handful, a script many more.
  const rules = ip ? [{ scope: "signup_lead_ip", key: ip, limit: 60, windowMs: HOUR_MS }] : [];
  const allowed = await checkThrottle(supabase, rules);
  await recordAttempt(supabase, {
    scope: "lead",
    ip_address: ip,
    outcome: allowed ? "allowed" : "blocked",
    metadata: { step },
    throttleRules: rules.map((r) => ({ scope: r.scope, key: r.key })),
  });
  if (!allowed) return signupError("RATE_LIMITED", "Too many attempts. Please try again later.", 429);

  const d = body.details ?? {};
  const email = clean(d.email, MAX.email).toLowerCase();
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (email && EMAIL_RE.test(email)) patch.email = email;
  const fullName = clean(d.fullName, MAX.firstName * 2);
  if (fullName) patch.full_name = fullName;
  const phone = normalizeSignupPhone(d.phone);
  if (phone) patch.phone = phone;
  if (typeof d.fleetSize === "string" && FLEET.has(d.fleetSize)) patch.fleet_size = d.fleetSize;
  const heard = clean(d.heardAbout, 40);
  if (heard) patch.heard_about = heard;
  const heardOther = clean(d.heardAboutOther, 120);
  if (heardOther) patch.heard_about_other = heardOther;
  const cityState = clean(d.cityState, 120);
  if (cityState) patch.city_state = cityState;
  const planId = clean(d.planId, 40);
  if (planId) patch.plan_id = planId;
  const inApp = typeof body.inAppBrowser === "string" && IN_APP.has(body.inAppBrowser) ? body.inAppBrowser : null;
  if (inApp) patch.in_app_browser = inApp;
  if (ip) patch.ip_address = ip;
  const ua = clean(req.headers.get("user-agent"), 300);
  if (ua) patch.user_agent = ua;
  const promoCode = cleanCode(body.promoCode);
  if (promoCode) patch.promo_code = promoCode;
  const utm = cleanUtm(body.utm);
  if (utm) patch.utm = utm;

  // The account, from the caller's own verified session only. The anon key
  // (every save before the account exists) is not a user and links nothing.
  const bearer = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (bearer && bearer !== Deno.env.get("SUPABASE_ANON_KEY")) {
    const { data: { user } } = await supabase.auth.getUser(bearer).catch(() => ({ data: { user: null } }));
    if (user?.id) patch.auth_user_id = user.id;
  }

  const { data: existing, error: readError } = await supabase
    .from("signup_leads")
    .select("id, last_step_order, posthog_session_ids")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (readError) {
    console.error(`${LOG} lookup failed:`, readError.message);
    return signupError("LEAD_UNAVAILABLE", "Could not save the answers.", 500);
  }

  // PostHog ids (Leads, Ghulam 21 Dec 2026): the distinct id and every session
  // (replay) id this lead was saved from, so admin opens that person's own
  // recording. Opaque ids only, nothing typed.
  const phId = clean(body.posthog?.distinctId, 200);
  if (/^[\w.:@$-]{1,200}$/.test(phId)) patch.posthog_distinct_id = phId;
  const phSession = clean(body.posthog?.sessionId, 100);
  if (/^[\w-]{8,100}$/.test(phSession)) {
    const seen: string[] = Array.isArray(existing?.posthog_session_ids) ? existing.posthog_session_ids : [];
    if (!seen.includes(phSession)) patch.posthog_session_ids = [...seen, phSession].slice(-20);
  }

  const order = STEP_ORDER[step];
  if (!existing || order > (existing.last_step_order ?? 0)) {
    patch.last_step = step;
    patch.last_step_order = order;
  }

  const { data: saved, error } = existing
    ? await supabase.from("signup_leads").update(patch).eq("id", existing.id).select("id").single()
    : await supabase.from("signup_leads").insert({ token_hash: tokenHash, ...patch }).select("id").single();
  if (error) {
    console.error(`${LOG} save failed:`, error.message);
    return signupError("LEAD_UNAVAILABLE", "Could not save the answers.", 500);
  }
  return jsonResponse({ success: true, leadId: saved.id });
});

/**
 * `/?r=<token>` was opened (Neema, 6 Dec 2026). Never an error for a token
 * that is simply no good: the page starts the signup as normal on
 * `resume: null`, with no message.
 */
async function resume(supabase: any, ip: string | null, tokenHash: string): Promise<Response> {
  const none = (reason: "unknown" | "expired" | "finished") => {
    console.log(`${LOG} resume refused: ${reason}`);
    return jsonResponse({ success: true, resume: null, reason });
  };

  if (ip) {
    const rule = { scope: "signup_lead_resume_ip", key: ip, limit: RESUMES_PER_IP_PER_HOUR, windowMs: HOUR_MS };
    const allowed = await checkThrottle(supabase, [rule]);
    await recordAttempt(supabase, {
      scope: "lead_resume",
      ip_address: ip,
      outcome: allowed ? "allowed" : "blocked",
      throttleScope: rule.scope,
      throttleKey: rule.key,
    });
    if (!allowed) return signupError("RATE_LIMITED", "Too many attempts. Please try again later.", 429);
  }

  const { data: lead, error } = await supabase
    .from("signup_leads")
    .select("id, email, full_name, phone, fleet_size, heard_about, heard_about_other, city_state, plan_id, last_step, auth_user_id, created_at, promo_code, utm, resume_count")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (error) throw error;
  if (!lead) return none("unknown");
  if (Date.now() - new Date(lead.created_at).getTime() > RESUME_TTL_MS) return none("expired");
  if (lead.last_step === "done") return none("finished");

  const extras = {
    lead: leadView(lead),
    code: lead.promo_code ?? null,
    utm: lead.utm ?? null,
  };
  const counted = async () => {
    const { error: countError } = await supabase
      .from("signup_leads")
      .update({ resumed_at: new Date().toISOString(), resume_count: (lead.resume_count ?? 0) + 1 })
      .eq("id", lead.id);
    if (countError) console.warn(`${LOG} could not count a resume of lead ${lead.id} (non-fatal):`, countError);
  };

  // No account linked yet: refill the form from the answers.
  if (!lead.auth_user_id) {
    await counted();
    return jsonResponse({ success: true, resume: { step: "business", ...extras } });
  }

  // The account comes from the stored link, never from the request or the email.
  const { data: found, error: userError } = await supabase.auth.admin.getUserById(lead.auth_user_id);
  const user = found?.user;
  if (userError || !user?.email) return none("unknown");
  const meta = readSignupMeta(user);
  // A portal owner (card added or skipped) is never signed in by this token.
  // Checked on the metadata AND on app_users, as the emailed link does.
  const { data: staff } = await supabase
    .from("app_users")
    .select("id")
    .eq("auth_user_id", user.id)
    .limit(1)
    .maybeSingle();
  const state = staff ? "provisioned" : finishLaterSignupState(meta);
  if (state === "provisioned") return none("finished");
  if (state === "missing") return none("unknown");

  const { data: link, error: linkError } = await supabase.auth.admin.generateLink({
    type: "magiclink",
    email: user.email,
  });
  const hashed = link?.properties?.hashed_token;
  if (linkError || !hashed) {
    console.error(`${LOG} could not mint a sign-in for ${user.id}:`, linkError);
    return signupError("LEAD_UNAVAILABLE", "Could not pick up the signup.", 500);
  }
  await counted();
  await recordAttempt(supabase, {
    scope: "lead_resume",
    ip_address: ip,
    email: user.email,
    auth_user_id: user.id,
    plan_id: meta?.planId ?? null,
    outcome: "ok",
  });
  return jsonResponse({
    success: true,
    resume: {
      step: "card",
      tokenHash: hashed,
      planId: meta?.planId ?? lead.plan_id ?? null,
      ...extras,
    },
  });
}
