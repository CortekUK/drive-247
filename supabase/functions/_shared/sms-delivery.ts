/**
 * feat-023: delivery status of a text we sent.
 *
 * Telnyx reports a text's progress as separate requests that can arrive late,
 * out of order, or before the sending function has saved the message. So:
 *   - a status only ever moves forward (queued → sent → delivered / failed);
 *   - the webhook writes the log row BEFORE it updates the message, and the
 *     sender reads the log AFTER it saves the message. Whichever comes first,
 *     one of the two always sees the other.
 */

// deno-lint-ignore no-explicit-any
type Db = any;

/** Which saved statuses each new status may replace. Anything else is ignored. */
const REPLACES: Record<string, string> = {
  queued: 'external_status.is.null',
  sent: 'external_status.is.null,external_status.in.(queued,sending)',
  delivered: 'external_status.is.null,external_status.in.(queued,sending,sent)',
  failed: 'external_status.is.null,external_status.in.(queued,sending,sent)',
};

/** Moves the message (customer chat or unknown number) forward to `status`. */
export async function applySmsStatus(db: Db, externalId: string, status: string): Promise<void> {
  const replaces = REPLACES[status];
  if (!externalId || !replaces) return;
  for (const table of ['chat_channel_messages', 'sms_unknown_messages']) {
    const { error } = await db.from(table).update({ external_status: status }).eq('external_id', externalId).or(replaces);
    if (error) console.error(`[sms-delivery] ${table} status update failed:`, error.message);
  }
}

/** Call right after saving a sent text: applies any status that arrived first. */
export async function catchUpSmsStatus(db: Db, externalId: string | null | undefined): Promise<void> {
  if (!externalId) return;
  const { data, error } = await db.from('sms_message_log').select('status').eq('twilio_sid', externalId);
  if (error) {
    console.error('[sms-delivery] could not read the log:', error.message);
    return;
  }
  const seen = new Set((data ?? []).map((r: { status: string }) => r.status));
  for (const status of ['sent', 'delivered', 'failed']) if (seen.has(status)) await applySmsStatus(db, externalId, status);
}
