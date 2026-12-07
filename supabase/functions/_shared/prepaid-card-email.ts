/**
 * "Your card on file is prepaid" email (Neema, 7 Dec 2026).
 *
 * Sent once when a prepaid card is saved: at signup (signup-provision, after
 * the welcome email) and when a card is added later from the portal
 * (platform-card). The portal shows the same news as a bar with Change card.
 * A note, never a block: the trial carries on as normal.
 *
 * From Drive247 (support@), like the signup emails. Never throws: the card is
 * saved whatever happens here.
 */

import { sendResendEmail } from "./resend-service.ts";
import { DRIVE247_SENDER, escapeHtml, renderDrive247Email } from "./drive247-email.ts";

export interface PrepaidCardEmail {
  to: string;
  firstName?: string | null;
  company?: string | null;
  /** The company's portal, e.g. https://acme.portal.drive-247.com */
  portalUrl: string;
  /** "December 21", when the trial's first payment is due; omit when not trialing. */
  trialEndText?: string | null;
  tenantId: string;
  /** The card's last 4: with the company, one email per card. */
  last4?: string | null;
  source: string;
}

export function prepaidCardEmailWords(e: Pick<PrepaidCardEmail, "firstName" | "company" | "trialEndText">): {
  subject: string;
  paragraphs: string[];
} {
  const hi = e.firstName ? `Hi ${e.firstName}, the` : "The";
  const company = e.company ? ` for ${e.company}` : "";
  return {
    subject: "Your card on file is prepaid",
    paragraphs: [
      `${hi} card you added${company} is a prepaid card. Prepaid cards often fail on monthly payments.`,
      e.trialEndText
        ? `Nothing changes today: your free trial runs until ${e.trialEndText}. To keep your account and booking site running after that, switch to a debit or credit card before then.`
        : "To keep your account and booking site running, switch to a debit or credit card.",
      "It takes a minute: open Billing in your portal and press Change card.",
    ],
  };
}

export async function sendPrepaidCardEmail(e: PrepaidCardEmail): Promise<boolean> {
  try {
    const words = prepaidCardEmailWords(e);
    const link = `${e.portalUrl.replace(/\/+$/, "")}/subscription`;
    const html = renderDrive247Email({
      preheader: words.paragraphs[0].slice(0, 120),
      eyebrow: "Your Drive247 account",
      title: escapeHtml(words.subject),
      intro: [...words.paragraphs.map(escapeHtml), "The Drive247 team"],
      cta: { label: "Change card", href: link },
    });
    const text = [...words.paragraphs, "", `Change card: ${link}`, "", "The Drive247 team"].join("\n");
    const result: any = await sendResendEmail({
      ...DRIVE247_SENDER,
      to: e.to,
      subject: words.subject,
      html,
      text,
      tenantId: e.tenantId,
      idempotencyKey: `prepaid-card-${e.tenantId}-${e.last4 ?? "card"}`,
      source: e.source,
    } as any);
    const ok = result?.success !== false && !result?.error;
    if (!ok) console.error(`[prepaid-card-email] send failed for ${e.tenantId}:`, result?.error);
    return ok;
  } catch (err) {
    console.error(`[prepaid-card-email] threw for ${e.tenantId} (non-fatal):`, err);
    return false;
  }
}
