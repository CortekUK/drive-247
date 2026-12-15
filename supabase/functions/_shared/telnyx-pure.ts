/**
 * feat-023: small pure helpers for the Telnyx webhooks, kept apart so they can
 * be unit-tested without starting a server (telnyx-pure.test.ts).
 */
import { normalizeE164 } from './telnyx-client.ts';

/** Telnyx recipient status → the status the inbox shows. */
export function mapTelnyxStatus(eventType: string, recipientStatus: string | undefined): string {
  const s = String(recipientStatus ?? '').toLowerCase();
  if (s === 'delivered') return 'delivered';
  if (s === 'delivery_failed' || s === 'sending_failed' || s === 'failed') return 'failed';
  if (s === 'delivery_unconfirmed') return 'sent';
  if (s === 'sent') return 'sent';
  if (s === 'queued' || s === 'sending') return 'queued';
  return eventType === 'message.finalized' ? 'sent' : 'queued';
}

export function formatDuration(seconds: number): string {
  if (!seconds) return '0s';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s}s`;
  if (s === 0) return `${m}m`;
  return `${m}m ${s}s`;
}

export function isTerminalStatus(s: string): boolean {
  return ['completed', 'busy', 'no-answer', 'canceled', 'failed'].includes(s);
}

/** Same number, allowing for a missing + or country code. */
export function sameLine(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = String(a ?? '').replace(/[^\d]/g, '');
  const y = String(b ?? '').replace(/[^\d]/g, '');
  if (!x || !y) return false;
  return x === y || x.endsWith(y) || y.endsWith(x);
}

/** sip:+15551234567@d247abc.sip.telnyx.com → +15551234567 (null when not a phone number). */
export function numberFromSipUri(uri: string): string | null {
  const m = /^sips?:([^@;]+)@/i.exec(uri.trim());
  if (!m) return null;
  const user = decodeURIComponent(m[1]);
  const digits = user.replace(/[^\d+]/g, '');
  return /^\+?\d{7,15}$/.test(digits) ? normalizeE164(digits) : null;
}

/** Marks a call_logs row for a call staff are placing, until Telnyx tells us its id. */
export const PENDING_CALL = 'pending:';

/**
 * The number a browser phone is calling, or null when this is a customer calling in.
 * Telnyx sends either form (seen 12 Dec 2026: both ends as plain numbers):
 *   To "sip:+1…@<company>.sip.telnyx.com"
 *   From <business number>, To <customer's number>
 * A real incoming call always has the business number as To.
 */
export function outboundDestination(from: string, to: string, business: string): string | null {
  const viaSip = numberFromSipUri(to);
  if (viaSip) return viaSip;
  if (/^sips?:/i.test(to.trim())) return null;
  const dest = normalizeE164(to);
  const line = normalizeE164(business);
  if (!dest || !line || dest === line || !/^\+\d{7,15}$/.test(dest)) return null;
  return normalizeE164(from) === line ? dest : null;
}

/** sip:gencredABC@sip.telnyx.com → gencredABC */
export function sipUser(uri: string): string | null {
  const m = /^sips?:([^@;]+)@/i.exec(uri.trim());
  return m ? decodeURIComponent(m[1]) : null;
}


/**
 * Which provider a company texts and calls through (Ghulam, 10 Dec 2026: everyone
 * moves to Telnyx, and a company still on Twilio keeps working until it connects
 * Telnyx). Telnyx once connected; else Twilio while an old Twilio connection is
 * still stored; else Telnyx, so every new connection is Telnyx.
 * The portal has the same rule in apps/portal/src/lib/comms-provider.ts.
 */
export type CommsProvider = 'telnyx' | 'twilio';
export function commsProvider(row: { telnyx_account_label?: string | null; twilio_account_sid?: string | null } | null | undefined): CommsProvider {
  if (row?.telnyx_account_label) return 'telnyx';
  if (row?.twilio_account_sid) return 'twilio';
  return 'telnyx';
}

/**
 * The sender name UK texts go out under. Telnyx will not send a UK text from a
 * US number ("Alpha sender not configured", 40306): it needs a name of up to 11
 * letters, digits and spaces with at least one letter. Whole words of the company
 * name while they fit, else its first 11 characters, else "Drive247".
 * A text from a name can't be replied to.
 */
export function alphaSender(companyName: string | null | undefined): string {
  const words = String(companyName ?? '').replace(/['’]/g, '').replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  let out = '';
  for (const w of words) {
    const next = out ? `${out} ${w}` : w;
    if (next.length > 11) break;
    out = next;
  }
  if (!out && words[0]) out = words[0].slice(0, 11);
  return /[A-Za-z]/.test(out) ? out : 'Drive247';
}

/** US and Canada (+1) take a text from the company's number; elsewhere needs the sender name. */
export function needsAlphaSender(to: string): boolean {
  return !/^\+1\d/.test(to);
}
