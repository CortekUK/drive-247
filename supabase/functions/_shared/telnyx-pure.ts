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
