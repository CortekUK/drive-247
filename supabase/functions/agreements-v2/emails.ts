/**
 * agreements-v2 — the two emails an individual agreement gets from US, in the
 * rental company's name: "please sign" and "here is your signed copy".
 * PURE: the sending itself is passed in by the caller.
 *
 * BoldSign used to send both. A customer who signed from BoldSign's own email
 * ended on BoldSign's page advertising a free BoldSign account, and that email
 * cannot carry a return address (feat-031 Q6). Ours links to the portal's
 * /api/esign/signing-redirect, which does, as rental agreements already do.
 */

export interface AgreementEmail {
  to: string;
  subject: string;
  /** The inside of the branded template (table rows). */
  content: string;
  attachment?: { filename: string; base64: string };
  idempotencyKey: string;
}

export type SendAgreementEmail = (tenantId: string, email: AgreementEmail) => Promise<{ ok: boolean; error?: string }>;

export const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** A subject is one line. */
const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();

const P = 'color:#444;line-height:1.7;font-size:15px;';

/**
 * The portal the sender is on, from the Origin header, so a test sent from ray2
 * opens on ray2. Only our own portal hosts (or a developer's own machine) are
 * accepted; anything else falls back to the company's production portal.
 */
export function portalOrigin(origin: string | null | undefined, slug: string | null): string | null {
  if (origin && slug) {
    try {
      const url = new URL(origin);
      const ours = url.protocol === 'https:' && url.host.startsWith(`${slug}.portal.`) && url.host.endsWith('.drive-247.com');
      const local = url.hostname === 'localhost' || url.hostname.endsWith('.localhost');
      if (ours || url.origin === `https://${slug}.portal.drive-247.com` || local) return url.origin;
    } catch {
      // not a URL: fall through
    }
  }
  return slug ? `https://${slug}.portal.drive-247.com` : null;
}

export function signingEmail(input: {
  id: string;
  origin: string;
  companyName: string;
  recipientName: string;
  recipientEmail: string;
  title: string;
  message: string | null;
}): AgreementEmail {
  const company = escapeHtml(input.companyName);
  const link = `${input.origin}/api/esign/signing-redirect?id=${encodeURIComponent(input.id)}`;
  const message = (input.message ?? '').trim();
  return {
    to: input.recipientEmail,
    subject: oneLine(`${input.title} - ready to sign | ${input.companyName}`),
    idempotencyKey: `individual-agreement-sign-${input.id}`,
    content: `<tr><td style="padding:40px 35px;">
<h1 style="color:#1a1a1a;margin:0 0 20px;font-size:24px;">${escapeHtml(input.title)}</h1>
<p style="${P}">Dear ${escapeHtml(input.recipientName)},</p>
<p style="${P}"><strong>${company}</strong> has sent you an agreement to read and sign.</p>
${message ? `<p style="${P}border-left:3px solid #ddd;padding-left:14px;">${escapeHtml(message).replace(/\r?\n/g, '<br>')}</p>` : ''}
<div style="text-align:center;margin:28px 0;"><a href="${escapeHtml(link)}" style="display:inline-block;background:#1a1a1a;color:#ffffff;padding:14px 32px;text-decoration:none;border-radius:8px;font-weight:600;font-size:16px;">Review and sign</a></div>
<p style="color:#666;font-size:13px;line-height:1.6;">This link is for you only. If you have any questions, contact ${company}.</p>
</td></tr>`,
  };
}

/** To the rental company, once an agreement is signed: the proof of who signed it, when and from where. */
export function signingRecordEmail(input: {
  documentId: string;
  to: string;
  customerName: string;
  title: string;
  pdfBase64: string;
}): AgreementEmail {
  const who = input.customerName || 'Your customer';
  return {
    to: input.to,
    subject: oneLine(`Signing record: ${input.title}, ${who}`),
    idempotencyKey: `signing-record-${input.documentId}`,
    attachment: { filename: 'Signing record.pdf', base64: input.pdfBase64 },
    content: `<tr><td style="padding:40px 35px;">
<h1 style="color:#1a1a1a;margin:0 0 20px;font-size:24px;">Agreement signed</h1>
<p style="${P}">${escapeHtml(who)} has signed: <strong>${escapeHtml(input.title)}</strong>.</p>
<p style="${P}">The signing record is attached. It shows who signed, when, and from where. Keep it with the agreement: it is your proof if the signature is ever questioned.</p>
<p style="${P}">You can also download it in your portal: open Agreements, then the agreement, then Signing record.</p>
</td></tr>`,
  };
}

/** One email per person, so nobody sees who else was copied in. */
export function signedCopyEmails(input: {
  id: string;
  companyName: string;
  recipientName: string;
  recipientEmail: string;
  cc: string[];
  title: string;
  pdfBase64: string;
}): AgreementEmail[] {
  const company = escapeHtml(input.companyName);
  const title = escapeHtml(input.title);
  const make = (to: string, greeting: string, line: string): AgreementEmail => ({
    to,
    subject: oneLine(`${input.title} - signed copy | ${input.companyName}`),
    idempotencyKey: `individual-agreement-signed-${input.id}-${to.toLowerCase()}`,
    attachment: { filename: 'Signed agreement.pdf', base64: input.pdfBase64 },
    content: `<tr><td style="padding:40px 35px;">
<h1 style="color:#1a1a1a;margin:0 0 20px;font-size:24px;">Agreement signed</h1>
<p style="${P}">${greeting}</p>
<p style="${P}">${line} The signed copy is attached to this email.</p>
</td></tr>`,
  });
  const seen = new Set([input.recipientEmail.toLowerCase()]);
  const copies = input.cc.filter((e) => {
    const key = e.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [
    make(input.recipientEmail, `Dear ${escapeHtml(input.recipientName)},`, `You have signed <strong>${title}</strong> with <strong>${company}</strong>.`),
    ...copies.map((to) => make(to, 'Hello,', `${escapeHtml(input.recipientName)} has signed <strong>${title}</strong> with <strong>${company}</strong>.`)),
  ];
}
