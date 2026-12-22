/**
 * Prepaid-card emails (Neema, 7 Dec 2026). Two of them, each once per company
 * and card (`prepaid_card_emails`):
 *
 *   saved         when a prepaid card is saved: at signup (signup-provision,
 *                 after the welcome email) and when one is added later from
 *                 the portal (platform-card).
 *   trial_ending  in the trial's last 3 days, while that card is still on file
 *                 (card-reminder-run, hourly).
 *
 * The Change card button is a one-time sign-in link straight to Billing: many
 * people never set a password, so a plain portal link would stop them at the
 * login page. It reuses the Add card emails' links (card_add_links +
 * card-link), with source prepaid_*, which card-link sends to /subscription.
 *
 * From Drive247 (support@), like the signup emails. Never throws: the card is
 * saved whatever happens here.
 */

import { sendResendEmail } from "./resend-service.ts";
import { DRIVE247_SENDER, escapeHtml, renderDrive247Email } from "./drive247-email.ts";

export type PrepaidEmailKind = "saved" | "trial_ending";

export interface PrepaidCardEmail {
  supabase: any;
  kind: PrepaidEmailKind;
  to: string;
  firstName?: string | null;
  company?: string | null;
  /** The company's portal, e.g. https://acme.portal.drive-247.com (the fallback link). */
  portalUrl: string;
  /** "December 9", when the trial's first payment is due; omit when not trialing. */
  trialEndText?: string | null;
  /** The trial end, for how long the sign-in link stays good. */
  trialEndMs?: number | null;
  tenantId: string;
  /** Whose sign-in the button makes: the signup's owner. */
  ownerId?: string | null;
  /** The card's last 4: one email of each kind per company and card. */
  last4?: string | null;
  source: string;
}

const DAY_MS = 86_400_000;

/** "December 9" (Neema: US format). */
export function usDay(ms: number, timeZone?: string | null): string {
  try {
    return new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: timeZone || "UTC" });
  } catch {
    return new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  }
}

export function prepaidCardEmailWords(
  kind: PrepaidEmailKind,
  e: { firstName?: string | null; company?: string | null; trialEndText?: string | null },
): { subject: string; eyebrow: string; paragraphs: string[] } {
  const company = e.company ? ` for ${e.company}` : "";
  if (kind === "trial_ending" && e.trialEndText) {
    const hi = e.firstName ? `Hi ${e.firstName}, your` : "Your";
    return {
      subject: `Your trial ends on ${e.trialEndText}: your card on file is prepaid`,
      eyebrow: "Your free trial",
      paragraphs: [
        `${hi} free trial${company} ends on ${e.trialEndText}, and your first payment is taken from the card on file. That card is prepaid, and prepaid cards often fail on monthly payments.`,
        `Switch to a debit or credit card before ${e.trialEndText} to keep your account and booking site running.`,
        "It takes a minute: press Change card below.",
      ],
    };
  }
  const hi = e.firstName ? `Hi ${e.firstName}, the` : "The";
  return {
    subject: "Your card on file is prepaid",
    eyebrow: "Your Drive247 account",
    paragraphs: [
      `${hi} card you added${company} is a prepaid card. Prepaid cards often fail on monthly payments.`,
      e.trialEndText
        ? `Nothing changes today: your free trial runs until ${e.trialEndText}. To keep your account and booking site running after that, switch to a debit or credit card before then.`
        : "To keep your account and booking site running, switch to a debit or credit card.",
      "It takes a minute: press Change card below.",
    ],
  };
}

/**
 * A one-time sign-in link to Billing (card-link makes a fresh Supabase sign-in
 * on every press). Good until 30 days after the trial ends. Null if it cannot
 * be made; the email then links to the portal's Billing page.
 */
export async function makeBillingSignInLink(
  supabase: any,
  v: { tenantId: string; ownerId: string; source: string; trialEndMs?: number | null },
): Promise<string | null> {
  try {
    const base = Deno.env.get("SUPABASE_URL");
    if (!base) return null;
    const raw = crypto.getRandomValues(new Uint8Array(32));
    const token = btoa(String.fromCharCode(...raw)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    const from = Math.max(Date.now(), v.trialEndMs ?? 0);
    const { error } = await supabase.from("card_add_links").insert({
      token_hash: hash,
      tenant_id: v.tenantId,
      auth_user_id: v.ownerId,
      source: v.source,
      expires_at: new Date(from + 30 * DAY_MS).toISOString(),
    });
    if (error) throw new Error(error.message);
    return `${base.replace(/\/+$/, "")}/functions/v1/card-link?t=${token}`;
  } catch (e) {
    console.error(`[prepaid-card-email] sign-in link for ${v.tenantId} (non-fatal):`, e);
    return null;
  }
}

export async function sendPrepaidCardEmail(e: PrepaidCardEmail): Promise<boolean> {
  const last4 = e.last4 ?? "";
  let claimId: string | null = null;
  try {
    // Claim first: one per company, kind and card. A duplicate means it went.
    const { data: claim, error: claimError } = await e.supabase
      .from("prepaid_card_emails")
      .insert({ tenant_id: e.tenantId, kind: e.kind, card_last4: last4, email: e.to, status: "claimed" })
      .select("id")
      .single();
    if (claimError) {
      if (claimError.code === "23505") return false;
      console.warn(`[prepaid-card-email] claim (sending anyway):`, claimError.message);
    } else {
      claimId = claim?.id ?? null;
    }

    const words = prepaidCardEmailWords(e.kind, e);
    const link =
      (e.ownerId
        ? await makeBillingSignInLink(e.supabase, {
          tenantId: e.tenantId,
          ownerId: e.ownerId,
          source: e.kind === "trial_ending" ? "prepaid_trial_ending" : "prepaid_email",
          trialEndMs: e.trialEndMs ?? null,
        })
        : null) ?? `${e.portalUrl.replace(/\/+$/, "")}/subscription`;
    const html = renderDrive247Email({
      preheader: words.paragraphs[0].slice(0, 120),
      eyebrow: words.eyebrow,
      title: escapeHtml(words.subject),
      intro: words.paragraphs.map(escapeHtml),
      cta: { label: "Change card", href: link },
      outro: ["The Drive247 team"],
    });
    const text = [...words.paragraphs, "", `Change card: ${link}`, "", "The Drive247 team"].join("\n");
    const result: any = await sendResendEmail({
      ...DRIVE247_SENDER,
      to: e.to,
      subject: words.subject,
      html,
      text,
      tenantId: e.tenantId,
      idempotencyKey: `prepaid-${e.kind}-${e.tenantId}-${last4 || "card"}`,
      source: e.source,
    } as any);
    const ok = result?.success !== false && !result?.error;
    if (claimId) {
      await e.supabase
        .from("prepaid_card_emails")
        .update({ status: ok ? "sent" : "failed", sent_at: ok ? new Date().toISOString() : null, detail: ok ? null : String(result?.error ?? "send failed").slice(0, 500) })
        .eq("id", claimId);
    }
    if (!ok) console.error(`[prepaid-card-email] ${e.kind} send failed for ${e.tenantId}:`, result?.error);
    return ok;
  } catch (err) {
    console.error(`[prepaid-card-email] ${e.kind} threw for ${e.tenantId} (non-fatal):`, err);
    return false;
  }
}
