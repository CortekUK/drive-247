/**
 * card-reminder-run · feat-021 "Skip for now": the four "Add card" emails.
 *
 * Every hour (pg_cron, migration 20261203120000_card_skip.sql). For each
 * company that skipped the card at signup and still has none on a live trial,
 * send the email that is due: day 1, 7, 12 or 13 (_shared/card-skip.ts says
 * when, and the words). Each has one button, "Add card", which signs the
 * person in to their portal with the card form open (card-link).
 *
 * Stops the moment a card is added: the company drops out of the candidates
 * (tenant_subscriptions.card_last4), and Stripe is asked again before sending.
 * Each email is claimed in card_reminder_sends before it goes, unique per
 * company and per email address, so a retry, an overlapping run or a person
 * with two accounts never gets one twice.
 *
 * Auth: verify_jwt = false. x-platform-secret (pg_cron), a super-admin JWT, or
 * the service role key (evals). Body: { dry_run?: boolean, tenant_id?: string,
 * now?: ISO (staging only, for the eval's clock) }.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { handleCors, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getSubscriptionStripeClientForAccount } from "../_shared/subscription-stripe.ts";
import { readSignupMeta } from "../_shared/signup-state.ts";
import { sendResendEmail } from "../_shared/resend-service.ts";
import { DRIVE247_SENDER, escapeHtml, renderDrive247Email } from "../_shared/drive247-email.ts";
import { captureServer } from "../_shared/posthog-server.ts";
import { dueReminder, reminderWords, type ReminderDay } from "../_shared/card-skip.ts";
import { sendPrepaidCardEmail, usDay } from "../_shared/prepaid-card-email.ts";

const LOG = "[card-reminder-run]";
const STAGING_REF = "csjouxrkblpsoihyejel";

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return errorResponse("Method not allowed", 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceKey);

  try {
    if (!(await authorized(req, supabase, serviceKey))) return errorResponse("Unauthorized", 401);

    let body: { dry_run?: boolean; tenant_id?: string; now?: string } = {};
    try {
      body = await req.json();
    } catch {
      /* empty body = the cron run */
    }
    const dryRun = body.dry_run === true;
    const onlyTenant = typeof body.tenant_id === "string" && body.tenant_id ? body.tenant_id : null;
    // A test clock, on staging only, so the eval can ask "what goes out on day 7?".
    const testNow = supabaseUrl.includes(STAGING_REF) && typeof body.now === "string" ? Date.parse(body.now) : NaN;
    const nowMs = Number.isFinite(testNow) ? testNow : Date.now();

    let q = supabase
      .from("tenant_subscriptions")
      .select("tenant_id, stripe_subscription_id, trial_end, card_last4, status, tenants!inner(id, slug, company_name, subscription_account, subscription_stripe_mode)")
      .eq("status", "trialing")
      .is("card_last4", null)
      .gt("trial_end", new Date(nowMs).toISOString())
      .eq("tenants.subscription_account", "uae");
    if (onlyTenant) q = q.eq("tenant_id", onlyTenant);
    const { data: rows, error } = await q;
    if (error) throw new Error(`candidates: ${error.message}`);

    const results: Array<Record<string, unknown>> = [];
    for (const row of (rows ?? []) as any[]) {
      const t = row.tenants;
      try {
        results.push(await handleOne(supabase, supabaseUrl, row, t, nowMs, dryRun));
      } catch (e) {
        console.error(`${LOG} ${t?.slug}:`, e);
        results.push({ tenant: t?.slug, error: String((e as Error)?.message ?? e) });
      }
    }
    // Neema, 7 Dec: a prepaid card still on file in the trial's last 3 days.
    let prepaid: Array<Record<string, unknown>> = [];
    try {
      prepaid = await prepaidTrialEnding(supabase, nowMs, dryRun, onlyTenant);
    } catch (e) {
      console.error(`${LOG} prepaid pass:`, e);
      prepaid = [{ error: String((e as Error)?.message ?? e) }];
    }
    return jsonResponse({ ok: true, dryRun, now: new Date(nowMs).toISOString(), checked: rows?.length ?? 0, results, prepaid });
  } catch (e) {
    console.error(`${LOG} failed:`, e);
    return errorResponse("card-reminder-run failed", 500);
  }
});

async function handleOne(supabase: any, supabaseUrl: string, row: any, t: any, nowMs: number, dryRun: boolean) {
  const mode: "test" | "live" = t.subscription_stripe_mode === "live" ? "live" : "test";
  const stripe = getSubscriptionStripeClientForAccount("uae", mode);
  const sub: any = await stripe.subscriptions.retrieve(row.stripe_subscription_id);

  // Only people who pressed Skip, still trialing, still with no card.
  if (sub.metadata?.d247_card_skipped !== "true") return { tenant: t.slug, skip: "not_a_skipper" };
  if (sub.status !== "trialing") return { tenant: t.slug, skip: `status_${sub.status}` };
  if (sub.default_payment_method) return { tenant: t.slug, skip: "card_on_file" };

  const trialStartMs = (sub.trial_start ?? 0) * 1000;
  const trialEndMs = (sub.trial_end ?? 0) * 1000;
  const { data: sentRows } = await supabase.from("card_reminder_sends").select("day").eq("tenant_id", t.id);
  const sent = new Set<number>((sentRows ?? []).map((r: any) => Number(r.day)));
  const day = dueReminder({ nowMs, trialStartMs, trialEndMs, sent });
  if (!day) return { tenant: t.slug, skip: "nothing_due", sent: [...sent] };

  const ownerId = typeof sub.metadata?.d247_signup_auth_user === "string" ? sub.metadata.d247_signup_auth_user : null;
  if (!ownerId) return { tenant: t.slug, skip: "no_owner" };
  const { data: owner } = await supabase.auth.admin.getUserById(ownerId);
  const meta = readSignupMeta(owner?.user);
  const email = (owner?.user?.email ?? meta?.email ?? "").trim();
  if (!email) return { tenant: t.slug, skip: "no_email" };
  const firstName = (meta?.fullName ?? "").trim().split(/\s+/)[0] ?? "";

  const { count: cars } = await supabase
    .from("vehicles")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", t.id);

  const words = reminderWords(day, {
    firstName,
    trialEndMs,
    nowMs,
    cars: cars ?? 0,
    promoCode: sub.metadata?.d247_promo_code ?? null,
  });

  if (dryRun) return { tenant: t.slug, day, email, subject: words.subject, wouldSend: true };

  // Claim first: unique per company+day and per email+day.
  const { data: claim, error: claimError } = await supabase
    .from("card_reminder_sends")
    .insert({ tenant_id: t.id, auth_user_id: ownerId, email, day, status: "claimed" })
    .select("id")
    .single();
  if (claimError) {
    if (claimError.code === "23505") return { tenant: t.slug, day, skip: "already_sent" };
    throw new Error(`claim: ${claimError.message}`);
  }

  const portalUrl = (meta?.portalUrl ?? `https://${t.slug}.portal.drive-247.com`).replace(/\/+$/, "");
  const link = await makeCardLink(supabase, supabaseUrl, { tenantId: t.id, ownerId, day, expiresMs: trialEndMs });
  const html = renderEmail(day, words, link);
  const text = [
    ...words.paragraphs.slice(0, 1),
    ...(words.steps ?? []).map((s, i) => `${i + 1}. ${s}`),
    ...words.paragraphs.slice(1),
    "",
    `Add card: ${link}`,
    "",
    "The Drive247 team",
  ].join("\n");

  const result: any = await sendResendEmail(
    {
      ...DRIVE247_SENDER,
      to: email,
      subject: words.subject,
      html,
      text,
      tenantId: t.id,
      idempotencyKey: `card-reminder-${t.id}-${day}`,
      source: "card-reminder-run",
    } as any,
    // No database client on purpose: with one, sendResendEmail swaps the
    // sender for the company's own {slug}@drive-247.com. These come from
    // Drive247 (support@), like the signup emails (QA, 3 Dec).
  );
  const ok = result?.success !== false && !result?.error;
  await supabase
    .from("card_reminder_sends")
    .update({ status: ok ? "sent" : "failed", sent_at: ok ? new Date().toISOString() : null, detail: ok ? null : String(result?.error ?? "send failed").slice(0, 500) })
    .eq("id", claim.id);

  if (ok) {
    await captureServer("card_reminder_email_sent", ownerId, { day, tenant_slug: t.slug, promo_code: sub.metadata?.d247_promo_code ?? null });
  }
  console.log(`${LOG} day ${day} to ${t.slug}: ${ok ? "sent" : "FAILED"}`);
  return { tenant: t.slug, day, sent: ok, portal: portalUrl };
}

/**
 * Neema, 7 Dec: "Your trial ends on December 9: your card on file is prepaid",
 * once per company and card (prepaid_card_emails), in the trial's last 3 days
 * while the prepaid card recorded at signup is still the one on file. Change
 * card is a one-time sign-in link to Billing (_shared/prepaid-card-email.ts).
 */
const PREPAID_WINDOW_MS = 3 * 86_400_000;

async function prepaidTrialEnding(supabase: any, nowMs: number, dryRun: boolean, onlyTenant: string | null) {
  let q = supabase
    .from("tenant_subscriptions")
    .select("tenant_id, trial_end, card_last4, card_funding, card_funding_last4, tenants!inner(id, slug, company_name)")
    .eq("status", "trialing")
    .eq("card_funding", "prepaid")
    .gt("trial_end", new Date(nowMs).toISOString())
    .lte("trial_end", new Date(nowMs + PREPAID_WINDOW_MS).toISOString());
  if (onlyTenant) q = q.eq("tenant_id", onlyTenant);
  const { data: rows, error } = await q;
  if (error) throw new Error(`prepaid candidates: ${error.message}`);

  const out: Array<Record<string, unknown>> = [];
  for (const row of (rows ?? []) as any[]) {
    const t = row.tenants;
    try {
      // Changed since: the card on file is not the prepaid one any more.
      if (!row.card_last4 || row.card_funding_last4 !== row.card_last4) {
        out.push({ tenant: t.slug, skip: "card_changed" });
        continue;
      }
      const { data: already } = await supabase
        .from("prepaid_card_emails")
        .select("id")
        .eq("tenant_id", t.id)
        .eq("kind", "trial_ending")
        .eq("card_last4", row.card_last4)
        .maybeSingle();
      if (already) {
        out.push({ tenant: t.slug, skip: "already_sent" });
        continue;
      }
      // The company's owner: its first head admin.
      const { data: admin } = await supabase
        .from("app_users")
        .select("auth_user_id, email, name")
        .eq("tenant_id", t.id)
        .eq("role", "head_admin")
        .eq("is_active", true)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      const ownerId = admin?.auth_user_id ?? null;
      let meta: any = null;
      if (ownerId) {
        const { data: owner } = await supabase.auth.admin.getUserById(ownerId);
        meta = readSignupMeta(owner?.user);
      }
      const email = String(meta?.email ?? admin?.email ?? "").trim();
      if (!email) {
        out.push({ tenant: t.slug, skip: "no_email" });
        continue;
      }
      const endMs = Date.parse(row.trial_end);
      const endText = usDay(endMs);
      if (dryRun) {
        out.push({ tenant: t.slug, email, trialEnds: endText, wouldSend: true });
        continue;
      }
      const sent = await sendPrepaidCardEmail({
        supabase,
        kind: "trial_ending",
        to: email,
        firstName: String(meta?.fullName ?? admin?.name ?? "").trim().split(/\s+/)[0] || null,
        company: t.company_name ?? null,
        portalUrl: meta?.portalUrl ?? `https://${t.slug}.portal.drive-247.com`,
        trialEndText: endText,
        trialEndMs: endMs,
        tenantId: t.id,
        ownerId,
        last4: row.card_last4,
        source: "card-reminder-run",
      });
      console.log(`${LOG} prepaid trial-ending to ${t.slug}: ${sent ? "sent" : "not sent"}`);
      out.push({ tenant: t.slug, sent });
    } catch (e) {
      console.error(`${LOG} prepaid ${t?.slug}:`, e);
      out.push({ tenant: t?.slug, error: String((e as Error)?.message ?? e) });
    }
  }
  return out;
}

/** A hashed one-off token; the button signs them in and opens the card form. */
async function makeCardLink(
  supabase: any,
  supabaseUrl: string,
  v: { tenantId: string; ownerId: string; day: ReminderDay; expiresMs: number },
): Promise<string> {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...raw)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const hash = await sha256Hex(token);
  const { error } = await supabase.from("card_add_links").insert({
    token_hash: hash,
    tenant_id: v.tenantId,
    auth_user_id: v.ownerId,
    source: `email_day${v.day}`,
    // Good until the trial ends (plus a day's grace for a late click to land on the closed page).
    expires_at: new Date(v.expiresMs + 86_400_000).toISOString(),
  });
  if (error) throw new Error(`card link: ${error.message}`);
  return `${supabaseUrl}/functions/v1/card-link?t=${token}`;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function renderEmail(day: ReminderDay, words: ReturnType<typeof reminderWords>, link: string): string {
  const [first, ...rest] = words.paragraphs.map(escapeHtml);
  const steps = (words.steps ?? []).map((s, i) => `${i + 1}. ${escapeHtml(s)}`).join("<br>");
  return renderDrive247Email({
    preheader: words.paragraphs[0].slice(0, 120),
    eyebrow: day === 13 ? "Last day tomorrow" : "Your free trial",
    title: escapeHtml(words.subject),
    intro: [first, ...(steps ? [steps] : []), ...rest],
    cta: { label: "Add card", href: link },
    outro: ["The Drive247 team"],
  });
}

async function authorized(req: Request, supabase: any, serviceKey: string): Promise<boolean> {
  const secret = req.headers.get("x-platform-secret");
  if (secret) {
    const { data: ok, error } = await supabase.rpc("platform_verify_secret", { p_secret: secret });
    if (error) console.error(`${LOG} platform_verify_secret failed`, error);
    if (ok === true) return true;
  }
  const bearer = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  if (!bearer) return false;
  if (bearer === serviceKey) return true;
  // The service role key in another format (legacy JWT vs sb_secret_): proved by
  // using it for something only the service role may do.
  try {
    const asBearer = createClient(Deno.env.get("SUPABASE_URL")!, bearer, { auth: { persistSession: false } });
    const { error } = await asBearer.auth.admin.listUsers({ page: 1, perPage: 1 });
    if (!error) return true;
  } catch {
    /* not a service key */
  }
  const { data: { user } } = await supabase.auth.getUser(bearer);
  if (!user) return false;
  const { data: appUser } = await supabase
    .from("app_users")
    .select("is_super_admin, is_active")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  return appUser?.is_super_admin === true && appUser?.is_active !== false;
}
