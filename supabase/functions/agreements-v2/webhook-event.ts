/**
 * A BoldSign message about an INDIVIDUAL agreement (one not tied to a rental).
 * PURE: called by boldsign-webhook when the document is no rental's.
 *
 * Individual agreements had no webhook, so one just signed stayed Pending until
 * somebody reloaded the Agreements page (feat-031). The webhook has no sender
 * check, so the message is only a nudge: the status is read back from BoldSign
 * with our own key, never taken from the message.
 */

import type { DbClient } from './auth.ts';
import { signedCopyEmails, type SendAgreementEmail } from './emails.ts';
import { bytesToBase64 } from './pdf-input.ts';
import {
  TERMINAL_DOCUMENT_STATUSES,
  downloadDocument,
  getBoldSignApiKey,
  getDocumentProperties,
  mapDocumentStatus,
  toIsoTimestamp,
  type ProviderDeps,
} from './provider.ts';
import { INDIVIDUAL_TABLE, isMissingTableError } from './tables.ts';

export interface IndividualEventDeps extends ProviderDeps {
  client: DbClient;
  sendEmail: SendAgreementEmail;
  now?: () => Date;
}

/** null: the document is not an individual agreement of ours. `ok: false` asks BoldSign to send it again. */
export async function handleIndividualEvent(
  documentId: string,
  eventType: string,
  deps: IndividualEventDeps,
): Promise<{ ok: boolean; error?: string; status?: string } | null> {
  const { client } = deps;
  const { data: row, error } = await client
    .from(INDIVIDUAL_TABLE)
    .select('id, tenant_id, recipient_name, recipient_email, cc_emails, title, boldsign_mode, document_status')
    .eq('document_id', documentId)
    .maybeSingle();
  if (error) return isMissingTableError(error) ? null : { ok: false, error: 'The individual agreement could not be read' };
  if (!row) return null;

  const apiKey = getBoldSignApiKey(deps.env, row.boldsign_mode === 'test' ? 'test' : 'live');
  if (!apiKey) return { ok: false, error: 'Signing is not configured' };

  const response = await getDocumentProperties(documentId, apiKey, deps);
  if (!response.ok) return { ok: false, error: `BoldSign properties failed: ${response.status}` };
  // deno-lint-ignore no-explicit-any
  const props: any = await response.json().catch(() => null);
  if (!props?.status) return { ok: false, error: 'BoldSign gave no status' };

  const now = deps.now ?? (() => new Date());
  const next = mapDocumentStatus(String(props.status));
  const current = String(row.document_status ?? '').toLowerCase();
  // A finished agreement stays finished, whatever order the messages arrive in.
  const finished = (TERMINAL_DOCUMENT_STATUSES as readonly string[]).includes(current);
  if (next !== current && !finished) {
    const patch: Record<string, unknown> = { document_status: next, updated_at: now().toISOString() };
    if (next === 'completed') {
      patch.completed_at = toIsoTimestamp(props.completedDate) ?? toIsoTimestamp(props.activityDate) ?? now().toISOString();
    }
    const { error: updateError } = await client.from(INDIVIDUAL_TABLE).update(patch).eq('id', row.id).eq('tenant_id', row.tenant_id);
    if (updateError) return { ok: false, error: 'The individual agreement could not be updated' };
  }

  // The signed copy, when BoldSign was told not to send its own. Not tied to the
  // status change above: the Agreements page may have recorded it first. Each
  // email's idempotency key stops a repeated message sending it twice.
  if (eventType === 'Completed' && next === 'completed' && props.disableEmails === true) {
    const file = await downloadDocument(documentId, apiKey, deps);
    if (!file.ok) return { ok: false, error: `BoldSign download failed: ${file.status}` };
    const { data: tenant } = await client.from('tenants').select('company_name').eq('id', row.tenant_id).maybeSingle();
    const emails = signedCopyEmails({
      id: String(row.id),
      companyName: tenant?.company_name || 'Drive247',
      recipientName: String(row.recipient_name ?? ''),
      recipientEmail: String(row.recipient_email),
      cc: Array.isArray(row.cc_emails) ? row.cc_emails : [],
      title: String(row.title ?? 'Agreement'),
      pdfBase64: bytesToBase64(new Uint8Array(await file.arrayBuffer())),
    });
    let failed = 0;
    for (const email of emails) if (!(await deps.sendEmail(String(row.tenant_id), email)).ok) failed += 1;
    if (failed) return { ok: false, error: `${failed} signed-copy email(s) failed`, status: next };
  }
  return { ok: true, status: next };
}
