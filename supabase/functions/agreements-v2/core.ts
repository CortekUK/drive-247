/**
 * agreements-v2 edge function — everything it does, with no Deno APIs and no
 * URL imports, so vitest drives it directly (tests/integrations/agreements-v2).
 * index.ts is only the Deno.serve wrapper that builds the client and passes
 * `fetch` and the environment in.
 *
 * POST, JSON body `{ action, … }`, `Authorization: Bearer <user JWT>`:
 *   ready     → 200 { ok, ready: true, mode } | 200 { ok, ready: false, reason: 'database'|'signing', message }
 *   send      → 200 { ok, id, status: 'sent' }
 *               402 { ok: false, id, status: 'credit_failed', error }
 *               502 { ok: false, id, status: 'send_failed', error }
 *               400 { ok: false, error, field? } · 401/403 { ok: false, error } · 503 { ok: false, error }
 *   sync      → 200 { ok, updated }
 *   document  → 200 { ok, kind: 'pdf', base64, signed } | 200 { ok, kind: 'html', html }
 *   history   → 200 { ok, events: [{ at, type, label, detail? }] }  (body: { id, kind: 'rental'|'individual' })
 *
 * Ported from the Next routes it replaces (apps/portal/src/app/api/agreements-v2/
 * {send,sync,document,ready}/route.ts and lib/agreements-v2/server/send.ts),
 * which could never run: the portal's server holds no secrets. The one real
 * change is that the BROWSER now renders the html and the PDF (the same code
 * as its preview) and sends both; this function checks them and never
 * rewrites them.
 *
 * THE SEND ORDER IS THE POINT
 *   1. validate everything (the fields, the PDF, the signature tag, the
 *      resend's original row, the template's owner). Nothing is written.
 *   2. INSERT the row, 'pending', carrying the exact html. If it cannot be
 *      written (the table is not there yet), NOTHING is charged and NOTHING is
 *      sent: a paid, legally binding document with no row is one nobody sees.
 *   3. deduct_credits (category 'esign', reference = the row, reference type
 *      'individual_agreement', test flag per mode). No credits: the row is
 *      credit_failed, 402.
 *      Skipped entirely for the integration-billing tenant (northwind), whose
 *      plan includes e-signing (docs/integration-billing/build-spec.md, D2).
 *   4. send to the provider. With `ourEmail: true` in the body (the current
 *      portal) the provider sends no email and step 5b does; without it (a
 *      portal not yet updated) the provider emails the recipient and CC. A
 *      refusal or a network failure refunds with add_credits exactly as
 *      /api/esign does, and marks the row send_failed, 502.
 *   5. success: document_id, boldsign_mode, document_status 'sent', sent_at.
 *  5b. our signing email. If it cannot be sent nobody could ever sign, so the
 *      document is revoked and the row is send_failed, 502.
 */

import { authenticateAgreementsV2, type AgreementsContextV2, type DbClient, type Outcome } from './auth.ts';
import { raiseEsignCreditAlert } from './credit-alert.ts';
import { portalOrigin, signingEmail, type SendAgreementEmail } from './emails.ts';
import { bytesToBase64, decodePdfBase64 } from './pdf-input.ts';
import {
  TERMINAL_DOCUMENT_STATUSES,
  buildSendForm,
  downloadDocument,
  getBoldSignApiKey,
  getEmbeddedSignLink,
  getDocumentProperties,
  mapDocumentStatus,
  providerErrorMessage,
  downloadSigningRecord,
  revokeDocument,
  sendDocument,
  toIsoTimestamp,
  type EnvReader,
  type FetchLike,
  type ProviderDeps,
} from './provider.ts';
import { INDIVIDUAL_TABLE, isMissingTableError } from './tables.ts';
import { isIntegrationBillingTenant } from '../integration-billing/gate.ts';
import { isUuidV2, validateIndividualSendV2 } from './validation.ts';

export interface AgreementsDepsV2 {
  /** The service-role client. */
  client: DbClient;
  fetch: FetchLike;
  env: EnvReader;
  now?: () => Date;
  /** Injected so tests do not wait out the 429 back-off. */
  sleep?: (ms: number) => Promise<void>;
  /** Keeps a fire-and-forget call (the auto-refill trigger) alive after the response. */
  waitUntil?: (promise: Promise<unknown>) => void;
  /** Sends one of our own emails, in the company's name. */
  sendEmail?: SendAgreementEmail;
}

const reply = (status: number, body: Record<string, unknown>): Outcome => ({ status, body });
const bad = (error: string, field?: string): Outcome => reply(400, field ? { ok: false, error, field } : { ok: false, error });

const NOT_SWITCHED_ON = 'Individual agreements are not switched on yet, so nothing was sent.';
const NOT_FOUND = 'That agreement was not found.';

/** The one entry point. `req` is the incoming request (its method, headers and JSON body). */
export async function handleAgreementsV2(req: Request, deps: AgreementsDepsV2): Promise<Outcome> {
  if (req.method !== 'POST') return reply(405, { ok: false, error: 'Use POST.' });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return bad('The request could not be read.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('The request could not be read.');

  const action = body.action;
  if (action !== 'ready' && action !== 'send' && action !== 'sync' && action !== 'document' && action !== 'history' && action !== 'sign-link' && action !== 'void' && action !== 'signing-record') {
    return bad('Unknown action.');
  }

  // `ready` asks "may I send?", so it applies the send gate.
  // A signed-in customer may read their own agreements' document and history
  // (the customer portal's Agreements page), and nothing else.
  const auth = await authenticateAgreementsV2(req.headers, deps.client, {
    write: action === 'send' || action === 'ready' || action === 'void',
    customer: action === 'document' || action === 'history' || action === 'sign-link' || action === 'sync',
  });
  if (!auth.ok || !auth.context) return auth.outcome!;
  const ctx = auth.context;

  try {
    switch (action) {
      case 'ready':
        return await ready(ctx, deps);
      case 'send':
        return await send(ctx, body, deps, req.headers.get('origin'));
      case 'sync':
        return await sync(ctx, deps);
      case 'document':
        return await documentOf(ctx, body.id, deps);
      case 'history':
        return await historyOf(ctx, body.id, body.kind, deps);
      case 'signing-record':
        return await signingRecordOf(ctx, body.id, body.kind, deps);
      case 'void':
        return await voidOf(ctx, body.id, deps);
      case 'sign-link':
        return await signLinkOf(ctx, body, deps);
    }
  } catch (e) {
    console.error(`[agreements-v2/${action}] unexpected error:`, e);
    return reply(500, {
      ok: false,
      error: action === 'send'
        ? 'Something went wrong while sending. Check the agreements list before trying again.'
        : 'Something went wrong. Try again.',
    });
  }
  return bad('Unknown action.');
}

/* ── ready ─────────────────────────────────────────────────────────────── */

/**
 * Can THIS caller send an individual agreement right now? Asked when the send
 * dialog opens. Checks the caller (the send gate, above), the one-time database
 * update, and e-signing for the tenant's mode. Never contacts the provider.
 */
async function ready(ctx: AgreementsContextV2, deps: AgreementsDepsV2): Promise<Outcome> {
  const { error } = await deps.client.from(INDIVIDUAL_TABLE).select('id').eq('tenant_id', ctx.tenant.id).limit(1);
  if (error) {
    if (isMissingTableError(error)) {
      return reply(200, {
        ok: true,
        ready: false,
        reason: 'database',
        message: "Sending agreements that aren't linked to a rental needs a one-time database update that hasn't been applied yet.",
      });
    }
    return reply(500, { ok: false, error: 'Could not check whether sending is available. Try again.' });
  }
  if (!getBoldSignApiKey(deps.env, ctx.boldsignMode)) {
    return reply(200, { ok: true, ready: false, reason: 'signing', message: "E-signing isn't set up on this server yet." });
  }
  return reply(200, { ok: true, ready: true, mode: ctx.boldsignMode });
}

/* ── send ──────────────────────────────────────────────────────────────── */

const ref = (id: string) => id.substring(0, 8).toUpperCase();

async function send(ctx: AgreementsContextV2, body: Record<string, unknown>, deps: AgreementsDepsV2, origin: string | null): Promise<Outcome> {
  const { client } = deps;
  const { tenant, caller, boldsignMode } = ctx;
  const now = deps.now ?? (() => new Date());
  const isTestMode = boldsignMode === 'test';
  const ourPortal = body.ourEmail === true && deps.sendEmail ? portalOrigin(origin, tenant.slug) : null;

  // ── 1. validate: nothing below writes until every check has passed ──
  const checked = validateIndividualSendV2(body);
  if (!checked.ok || !checked.value) return bad(checked.error ?? 'The agreement could not be sent.', checked.field);
  let value = checked.value;

  // The browser drew the PDF from this html, so the html must carry the
  // customer's signature tag: sig1 is always defined for the provider, and a
  // PDF without it is refused by the provider after the credits are taken.
  if (!value.contentHtml.includes('{{@sig1}}')) {
    return bad('The agreement has no signature field for the recipient.', 'contentHtml');
  }

  const pdf = decodePdfBase64(body.pdfBase64);
  if (!pdf.ok || !pdf.bytes) return bad(pdf.error ?? 'The agreement PDF could not be read.', 'pdfBase64');

  // A resend points back at one of THIS tenant's rows. "Another row is made"
  // (D17) — and, once the new copy is out, the old one is VOIDED (owner's
  // decision, Nov 8 2026, QA sheet A8.8): leaving it live meant the customer
  // held two signable copies of the same agreement. See step 6.
  let resentFromId: string | null = null;
  let resentFrom: { id: string; document_id: string | null; document_status: string | null; boldsign_mode: string | null } | null = null;
  if (body.resendOf !== undefined && body.resendOf !== null && body.resendOf !== '') {
    if (!isUuidV2(body.resendOf)) return reply(404, { ok: false, error: NOT_FOUND });
    const { data: old, error } = await client
      .from(INDIVIDUAL_TABLE)
      .select('id, document_id, document_status, boldsign_mode')
      .eq('id', body.resendOf)
      .eq('tenant_id', tenant.id)
      .maybeSingle();
    if (error) {
      if (isMissingTableError(error)) return reply(503, { ok: false, error: NOT_SWITCHED_ON });
      return reply(500, { ok: false, error: 'The agreement could not be loaded. Try again.' });
    }
    if (!old?.id) return reply(404, { ok: false, error: NOT_FOUND });
    resentFromId = String(old.id);
    resentFrom = {
      id: String(old.id),
      document_id: old.document_id ? String(old.document_id) : null,
      document_status: old.document_status ? String(old.document_status) : null,
      boldsign_mode: old.boldsign_mode ? String(old.boldsign_mode) : null,
    };
  }

  // templateId is only PROVENANCE: the content sent is the operator's own
  // approved copy. A template that is not this tenant's (deleted since the
  // dialog opened, or someone else's id) is dropped rather than refusing the
  // send, and another tenant's id is never stored.
  if (value.templateId) {
    const { data: template, error } = await client
      .from('agreement_templates')
      .select('id')
      .eq('id', value.templateId)
      .eq('tenant_id', tenant.id)
      .maybeSingle();
    if (error) return reply(500, { ok: false, error: 'The template could not be checked. Try again.' });
    if (!template) value = { ...value, templateId: null };
  }

  // The customer it was sent to, when the email is exactly one of THIS
  // tenant's customers. The customer portal lists an individual agreement by
  // customer_id (individual_agreements_v2_customer_select), and nothing set it,
  // so no customer ever saw one sent to them (test sheet A9.1). An email that
  // matches no customer (or more than one) stays unlinked and shows to no one.
  // Best effort: a failed lookup never stops the send, it only leaves it unlinked.
  let customerId: string | null = null;
  try {
    const pattern = value.recipientEmail.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
    const { data: matches, error } = await client
      .from('customers')
      .select('id')
      .eq('tenant_id', tenant.id)
      .ilike('email', pattern)
      .limit(2);
    if (!error && Array.isArray(matches) && matches.length === 1) customerId = String(matches[0].id);
  } catch (e) {
    console.warn('[agreements-v2/send] customer lookup skipped:', e instanceof Error ? e.message : e);
  }

  // ── 2. the row, before anything is charged ──
  const { data: inserted, error: insertError } = await client
    .from(INDIVIDUAL_TABLE)
    .insert({
      tenant_id: tenant.id,
      customer_id: customerId,
      recipient_name: value.recipientName,
      recipient_email: value.recipientEmail,
      cc_emails: value.cc,
      title: value.title,
      message: value.message,
      template_id: value.templateId,
      content_html: value.contentHtml,
      document_status: 'pending',
      boldsign_mode: boldsignMode,
      resent_from_id: resentFromId,
      created_by: caller.appUserId,
    })
    .select('id')
    .single();
  if (insertError || !inserted?.id) {
    if (isMissingTableError(insertError)) return reply(503, { ok: false, error: NOT_SWITCHED_ON });
    console.error('[agreements-v2/send] insert failed:', insertError);
    return reply(500, { ok: false, error: 'The agreement could not be recorded, so nothing was sent.' });
  }
  const id = String(inserted.id);

  const mark = async (patch: Record<string, unknown>) => {
    const { error } = await client.from(INDIVIDUAL_TABLE).update(patch).eq('id', id).eq('tenant_id', tenant.id);
    if (error) console.error('[agreements-v2/send] could not update row', id, patch.document_status, error);
  };
  const failed = async (status: number, documentStatus: 'send_failed' | 'credit_failed', error: string): Promise<Outcome> => {
    await mark({ document_status: documentStatus, error });
    return reply(status, { ok: false, id, status: documentStatus, error });
  };

  const apiKey = getBoldSignApiKey(deps.env, boldsignMode);
  if (!apiKey) return failed(502, 'send_failed', 'Signing is not configured on this server.');

  // ── 3. credits (exact params as /api/esign, the reference being this row) ──
  //
  // Not for the integration-billing tenant (northwind): e-signing is included
  // in its plan and it has no credits at all (docs/integration-billing, D2).
  // `tenant` is the caller's own, from their app_users row, never the body.
  // With nothing deducted, the refund and the auto-refill below do nothing.
  // deno-lint-ignore no-explicit-any
  let deducted: any = null;
  // feat-005 D3: credits are retired for every company; nothing is deducted.
  if (false && !isIntegrationBillingTenant(tenant.slug)) {
    const { data, error: deductError } = await client.rpc('deduct_credits', {
      p_tenant_id: tenant.id,
      p_category: 'esign',
      p_description: `E-sign agreement: ${value.recipientName} (Ref: ${ref(id)})`,
      p_reference_id: id,
      p_reference_type: 'individual_agreement',
      p_is_test_mode: isTestMode,
    });
    if (deductError) {
      console.error('[agreements-v2/send] deduct_credits failed:', deductError.message);
      return failed(502, 'send_failed', 'The e-sign credit check failed, so nothing was sent. Try again.');
    }
    if (data?.success === false) {
      await raiseEsignCreditAlert(client, tenant.id, { balance: Number(data.balance ?? 0), insufficient: true, isTestMode });
      return failed(402, 'credit_failed', 'There are not enough e-sign credits to send this agreement.');
    }
    deducted = data;
    await raiseEsignCreditAlert(client, tenant.id, { balance: Number(data?.balance_after ?? 0), isTestMode });
  }

  const refund = async () => {
    if (!deducted?.success) return;
    try {
      const { error } = await client.rpc('add_credits', {
        p_tenant_id: tenant.id,
        p_amount: deducted.amount_deducted,
        p_type: 'refund',
        p_description: `Refund: BoldSign send failed (Ref: ${ref(id)})`,
        p_category: 'esign',
        p_is_test_mode: isTestMode,
      });
      if (error) console.error('[agreements-v2/send] refund failed for', id, error);
    } catch (e) {
      console.error('[agreements-v2/send] refund failed for', id, e);
    }
  };

  // ── 4. send ──
  const brandId = (boldsignMode === 'test' ? tenant.boldsign_test_brand_id : tenant.boldsign_live_brand_id) || null;
  const form = buildSendForm({
    title: value.title,
    message: value.message,
    brandId,
    recipientName: value.recipientName,
    recipientEmail: value.recipientEmail,
    cc: value.cc,
    html: value.contentHtml,
    pdf: pdf.bytes,
    disableEmails: !!ourPortal,
  });

  const provider: ProviderDeps = { fetch: deps.fetch, env: deps.env, sleep: deps.sleep };
  let response: Response;
  try {
    response = await sendDocument(form, apiKey, provider);
  } catch (e) {
    console.error('[agreements-v2/send] provider unreachable for', id, e);
    await refund();
    return failed(502, 'send_failed', 'The signing service could not be reached. Try again.');
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    console.error('[agreements-v2/send] provider refused', id, response.status, text.slice(0, 500));
    await refund();
    return failed(502, 'send_failed', providerErrorMessage(response.status, text));
  }

  // deno-lint-ignore no-explicit-any
  const result: any = await response.json().catch(() => null);
  const documentId: string | null = typeof result?.documentId === 'string' ? result.documentId : null;
  if (!documentId) {
    // Accepted with no id: the document may exist, so the credits stand and
    // the row says so rather than claiming a clean failure.
    console.error('[agreements-v2/send] provider answered without a documentId for', id, result);
    return failed(502, 'send_failed', 'The signing service did not confirm the document.');
  }

  // ── 5. success ──
  const { error: updateError } = await client
    .from(INDIVIDUAL_TABLE)
    .update({ document_id: documentId, boldsign_mode: boldsignMode, document_status: 'sent', sent_at: now().toISOString(), error: null })
    .eq('id', id)
    .eq('tenant_id', tenant.id);
  if (updateError) {
    // The document is out and paid for; say where it is so it can be linked by hand.
    console.error('[agreements-v2/send] SENT but could not record document', documentId, 'on row', id, updateError);
  }

  // ── 5b. our own email, carrying the link that comes back to the company's site ──
  if (ourPortal && deps.sendEmail) {
    let sent: { ok: boolean; error?: string };
    try {
      const { data: company } = await client.from('tenants').select('company_name').eq('id', tenant.id).maybeSingle();
      sent = await deps.sendEmail(tenant.id, signingEmail({
        id,
        origin: ourPortal,
        companyName: company?.company_name || 'Drive247',
        recipientName: value.recipientName,
        recipientEmail: value.recipientEmail,
        title: value.title,
        message: value.message,
      }));
    } catch (e) {
      sent = { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
    if (!sent.ok) {
      console.error('[agreements-v2/send] signing email failed for', id, sent.error);
      try {
        const revoked = await revokeDocument(documentId, 'The signing email could not be sent.', apiKey, provider);
        if (!revoked.ok) console.error('[agreements-v2/send] could not revoke the unsent document', documentId, revoked.status);
      } catch (e) {
        console.error('[agreements-v2/send] could not revoke the unsent document', documentId, e);
      }
      await refund();
      return failed(502, 'send_failed', 'The signing email could not be sent. Check the email address and try again.');
    }
  }

  // ── 6. a resend voids the copy it replaces ──
  // Only a copy still out for signing, and only marked voided once the
  // provider has agreed: a row saying voided while the document is live is
  // worse than one saying live (the rental path learned this the hard way).
  // A failure here does not undo the send — the new copy is out either way.
  if (resentFrom?.document_id && !(TERMINAL_DOCUMENT_STATUSES as readonly string[]).includes((resentFrom.document_status ?? '').toLowerCase())) {
    try {
      const oldMode: 'test' | 'live' = resentFrom.boldsign_mode === 'test' || resentFrom.boldsign_mode === 'live' ? resentFrom.boldsign_mode : boldsignMode;
      const revoked = await revokeDocument(resentFrom.document_id, 'Replaced by a newer copy of this agreement.', getBoldSignApiKey(deps.env, oldMode), provider);
      if (revoked.ok) {
        await client.from(INDIVIDUAL_TABLE).update({ document_status: 'voided' }).eq('id', resentFrom.id).eq('tenant_id', tenant.id);
      } else {
        console.error('[agreements-v2/send] could not void the replaced copy', resentFrom.document_id, revoked.status, (await revoked.text().catch(() => '')).slice(0, 300));
      }
    } catch (e) {
      console.error('[agreements-v2/send] could not void the replaced copy', resentFrom.document_id, e);
    }
  }

  if (deducted?.auto_refill_needed) {
    const url = deps.env('SUPABASE_URL');
    const key = deps.env('SUPABASE_SERVICE_ROLE_KEY');
    if (url && key) {
      const refill = deps
        .fetch(`${url}/functions/v1/manage-credit-wallet`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ action: 'auto_refill', tenantId: tenant.id }),
        })
        .catch((e) => console.warn('[agreements-v2/send] auto-refill trigger error:', e));
      deps.waitUntil?.(refill);
    }
  }

  return reply(200, { ok: true, id, status: 'sent' });
}

/* ── sync ──────────────────────────────────────────────────────────────── */

/**
 * Bring the tenant's individual agreements up to date with the provider.
 * The webhook does this as it happens (webhook-event.ts); this is the backup
 * for a message that never came. Bounded:
 *  - only rows with a provider document and a non-terminal status;
 *  - only rows not touched in the last 60 seconds;
 *  - at most 50 per call, oldest first. A row asked about and unchanged is
 *    still touched, so the next call moves on to the next 50.
 * Each row is read with the key of the mode it was CREATED in, else the
 * tenant's (lean-gated) mode: a sandbox document read with the live key 404s.
 */
const STALE_AFTER_MS = 60_000;
const MAX_PER_CALL = 50;
const CONCURRENCY = 5;

interface SyncRow {
  id: string;
  document_id: string;
  boldsign_mode: string | null;
  document_status: string | null;
}

const rowMode = (mode: string | null | undefined, fallback: 'test' | 'live'): 'test' | 'live' =>
  mode === 'live' || mode === 'test' ? mode : fallback;

async function sync(ctx: AgreementsContextV2, deps: AgreementsDepsV2): Promise<Outcome> {
  const { client } = deps;
  const { tenant, boldsignMode } = ctx;
  const now = deps.now ?? (() => new Date());
  const cutoff = new Date(now().getTime() - STALE_AFTER_MS).toISOString();

  let query = client
    .from(INDIVIDUAL_TABLE)
    .select('id, document_id, boldsign_mode, document_status')
    .eq('tenant_id', tenant.id)
    .not('document_id', 'is', null)
    .not('document_status', 'in', `(${TERMINAL_DOCUMENT_STATUSES.join(',')})`)
    .lt('updated_at', cutoff);
  // A signed-in customer refreshes only agreements sent to them (test sheet A9.4).
  if (ctx.caller.customerId) query = query.eq('customer_id', ctx.caller.customerId);
  const { data, error } = await query
    .order('updated_at', { ascending: true })
    .limit(MAX_PER_CALL);
  if (error) {
    if (isMissingTableError(error)) return reply(200, { ok: true, updated: 0 });
    return reply(500, { ok: false, error: 'The agreements could not be loaded.' });
  }

  const rows = (data ?? []) as SyncRow[];
  const provider: ProviderDeps = { fetch: deps.fetch, env: deps.env };
  let updated = 0;

  const syncOne = async (row: SyncRow) => {
    const apiKey = getBoldSignApiKey(deps.env, rowMode(row.boldsign_mode, boldsignMode));
    if (!apiKey || !row.document_id) return;
    // deno-lint-ignore no-explicit-any
    let props: any = null;
    try {
      const response = await getDocumentProperties(row.document_id, apiKey, provider);
      if (!response.ok) return;
      props = await response.json();
    } catch {
      return;
    }
    if (!props?.status) return;

    const next = mapDocumentStatus(String(props.status));
    const changed = next !== row.document_status;
    const patch: Record<string, unknown> = { document_status: next, updated_at: now().toISOString() };
    if (changed && (next === 'completed' || next === 'signed')) {
      patch.completed_at = toIsoTimestamp(props.completedDate) ?? toIsoTimestamp(props.activityDate) ?? now().toISOString();
    }
    const { error: updateError } = await client.from(INDIVIDUAL_TABLE).update(patch).eq('id', row.id).eq('tenant_id', tenant.id);
    if (!updateError && changed) updated += 1;
  };

  for (let i = 0; i < rows.length; i += CONCURRENCY) {
    await Promise.all(rows.slice(i, i + CONCURRENCY).map(syncOne));
  }
  return reply(200, { ok: true, updated });
}

/* ── sign-link ───────────────────────────────────────────────────────────
 * Test sheet A9.3: a customer opening an unsigned agreement in their portal
 * had no way to sign it there (only the provider's email). This hands the
 * signed-in customer a one-time signing link for an agreement sent to THEM
 * (customer_id is theirs, same tenant) that is still waiting. Staff never get
 * one: signing is the recipient's act.
 */
const NOT_SIGNABLE = new Set(['declined', 'expired', 'voided', 'revoked', 'send_failed', 'credit_failed', 'failed']);

async function signLinkOf(ctx: AgreementsContextV2, body: Record<string, unknown>, deps: AgreementsDepsV2): Promise<Outcome> {
  const { client } = deps;
  const { tenant, boldsignMode } = ctx;
  if (!ctx.caller.customerId) return reply(403, { ok: false, error: 'Only the person the agreement was sent to can sign it.' });
  if (!isUuidV2(body.id)) return reply(404, { ok: false, error: NOT_FOUND });

  const { data: row, error } = await client
    .from(INDIVIDUAL_TABLE)
    .select('id, document_id, boldsign_mode, document_status, recipient_email')
    .eq('id', body.id)
    .eq('tenant_id', tenant.id)
    .eq('customer_id', ctx.caller.customerId)
    .maybeSingle();
  if (error && !isMissingTableError(error)) return reply(500, { ok: false, error: 'The agreement could not be loaded. Try again.' });
  if (!row) return reply(404, { ok: false, error: NOT_FOUND });

  const status = String(row.document_status ?? '').toLowerCase();
  if (SIGNED.has(status)) return reply(409, { ok: false, error: 'This agreement is already signed.' });
  if (NOT_SIGNABLE.has(status)) {
    return reply(409, { ok: false, error: 'This agreement can no longer be signed. Ask the company to send it again.' });
  }
  if (!row.document_id) return reply(409, { ok: false, error: "This agreement hasn't gone out for signing yet." });

  const apiKey = getBoldSignApiKey(deps.env, rowMode(row.boldsign_mode, boldsignMode));
  if (!apiKey) return reply(500, { ok: false, error: 'Signing is not configured on this server.' });

  // Back to the customer's own Agreements page on this tenant's site, nowhere else.
  const back = typeof body.returnUrl === 'string' ? body.returnUrl : '';
  // Staging and the ray sites too: refusing them left the customer on BoldSign's
  // own page, with its advert (feat-031 Q6).
  const sites = ['', 'staging.', 'ray1.', 'ray2.', 'ray3.'].map((env) => `https://${tenant.slug}.${env}drive-247.com/portal/agreements`);
  const redirectUrl = tenant.slug && sites.some((site) => back === site || back.startsWith(`${site}?`)) ? back : null;

  let response: Response;
  try {
    response = await getEmbeddedSignLink(String(row.document_id), String(row.recipient_email), redirectUrl, apiKey, { fetch: deps.fetch, env: deps.env });
  } catch {
    return reply(502, { ok: false, error: "The signing service couldn't be reached. Try again in a moment." });
  }
  if (!response.ok) return reply(502, { ok: false, error: providerErrorMessage(response.status, await response.text().catch(() => '')) });
  const json = await response.json().catch(() => null);
  const signLink = typeof json?.signLink === 'string' ? json.signLink : null;
  if (!signLink) return reply(502, { ok: false, error: "The signing service didn't return a link. Try again." });
  return reply(200, { ok: true, signLink });
}

/* ── void ──────────────────────────────────────────────────────────────── */

/**
 * Withdraw an agreement still out for signing. Marked voided only once the
 * provider has agreed, so a row never says voided while it can still be signed.
 */
async function voidOf(ctx: AgreementsContextV2, rawId: unknown, deps: AgreementsDepsV2): Promise<Outcome> {
  const { client } = deps;
  const { tenant, boldsignMode } = ctx;
  if (!isUuidV2(rawId)) return reply(404, { ok: false, error: NOT_FOUND });

  const { data: row, error } = await client
    .from(INDIVIDUAL_TABLE)
    .select('id, document_id, boldsign_mode, document_status')
    .eq('id', rawId)
    .eq('tenant_id', tenant.id)
    .maybeSingle();
  if (error && !isMissingTableError(error)) return reply(500, { ok: false, error: 'The agreement could not be loaded. Try again.' });
  if (!row) return reply(404, { ok: false, error: NOT_FOUND });

  const status = String(row.document_status ?? '').toLowerCase();
  if (SIGNED.has(status)) return reply(409, { ok: false, error: "This agreement is already signed, so it can't be voided." });
  if ((TERMINAL_DOCUMENT_STATUSES as readonly string[]).includes(status) || !row.document_id) {
    return reply(409, { ok: false, error: 'This agreement is not waiting for a signature, so there is nothing to void.' });
  }

  const apiKey = getBoldSignApiKey(deps.env, rowMode(row.boldsign_mode, boldsignMode));
  if (!apiKey) return reply(500, { ok: false, error: 'Signing is not configured on this server.' });

  let revoked: Response;
  try {
    revoked = await revokeDocument(String(row.document_id), 'Voided by the company.', apiKey, { fetch: deps.fetch, env: deps.env });
  } catch {
    return reply(502, { ok: false, error: "The signing service couldn't be reached. Try again in a moment." });
  }
  if (!revoked.ok) {
    console.error('[agreements-v2/void] refused', row.document_id, revoked.status, (await revoked.text().catch(() => '')).slice(0, 300));
    return reply(502, { ok: false, error: 'The signing service would not void it. If it was just signed, reload the list.' });
  }

  const { error: updateError } = await client
    .from(INDIVIDUAL_TABLE)
    .update({ document_status: 'voided', updated_at: new Date().toISOString() })
    .eq('id', row.id)
    .eq('tenant_id', tenant.id);
  if (updateError) return reply(500, { ok: false, error: 'It was voided, but the list could not be updated. Reload the page.' });
  return reply(200, { ok: true, id: row.id, status: 'voided' });
}

/* ── document ──────────────────────────────────────────────────────────── */

/**
 * The document behind one of the tenant's individual agreements (D17).
 *  - With a provider document: its PDF as `{ kind: 'pdf', base64, signed }`.
 *    For a row NOT signed, a provider that cannot produce it (a sandbox
 *    document is deleted after 14 days) falls back to the snapshot below; for a
 *    signed row that is an error instead, so an unsigned copy is never passed
 *    off as the signed one.
 *  - Without one (the send failed, or has not gone out): the exact html that
 *    was recorded, as `{ kind: 'html', html }`.
 */
const SIGNED = new Set(['completed', 'signed']);

async function documentOf(ctx: AgreementsContextV2, rawId: unknown, deps: AgreementsDepsV2): Promise<Outcome> {
  const { client } = deps;
  const { tenant, boldsignMode } = ctx;
  if (!isUuidV2(rawId)) return reply(404, { ok: false, error: NOT_FOUND });

  let documentQuery = client
    .from(INDIVIDUAL_TABLE)
    .select('id, document_id, boldsign_mode, document_status, content_html')
    .eq('id', rawId)
    .eq('tenant_id', tenant.id);
  // A customer sees only an agreement sent to them; anything else is not found.
  if (ctx.caller.customerId) documentQuery = documentQuery.eq('customer_id', ctx.caller.customerId);
  const { data: row, error } = await documentQuery.maybeSingle();
  if (error && !isMissingTableError(error)) {
    return reply(500, { ok: false, error: 'The agreement could not be loaded. Try again.' });
  }
  if (!row) return reply(404, { ok: false, error: NOT_FOUND });

  const html = String(row.content_html ?? '');
  const signed = SIGNED.has(String(row.document_status ?? '').toLowerCase());
  const snapshot = () => reply(200, { ok: true, kind: 'html', html });

  if (!row.document_id) return snapshot();

  const apiKey = getBoldSignApiKey(deps.env, rowMode(row.boldsign_mode, boldsignMode));
  if (!apiKey) {
    if (!signed && html) return snapshot();
    return reply(500, { ok: false, error: 'Signing is not configured on this server.' });
  }

  let response: Response | null = null;
  try {
    response = await downloadDocument(String(row.document_id), apiKey, { fetch: deps.fetch, env: deps.env });
  } catch {
    response = null;
  }
  if (!response || !response.ok) {
    if (!signed && html) return snapshot();
    return reply(502, { ok: false, error: 'The signing service did not return the document. Try again shortly.' });
  }

  const base64 = bytesToBase64(new Uint8Array(await response.arrayBuffer()));
  return reply(200, { ok: true, kind: 'pdf', base64, signed });
}

/* ── signing record ────────────────────────────────────────────────────── */

/** The provider's signing record for a signed agreement of either kind, as a PDF. Staff only. */
async function signingRecordOf(ctx: AgreementsContextV2, rawId: unknown, rawKind: unknown, deps: AgreementsDepsV2): Promise<Outcome> {
  const { client } = deps;
  const { tenant, boldsignMode } = ctx;
  if (!isUuidV2(rawId) || typeof rawKind !== 'string' || !KINDS.has(rawKind)) return reply(404, { ok: false, error: NOT_FOUND });

  const { data: row, error } = await client
    .from(rawKind === 'rental' ? 'rental_agreements' : INDIVIDUAL_TABLE)
    .select('id, document_id, boldsign_mode, document_status')
    .eq('id', rawId)
    .eq('tenant_id', tenant.id)
    .maybeSingle();
  if (error && !isMissingTableError(error)) return reply(500, { ok: false, error: 'The agreement could not be loaded. Try again.' });
  if (!row) return reply(404, { ok: false, error: NOT_FOUND });
  if (!row.document_id || !SIGNED.has(String(row.document_status ?? '').toLowerCase())) {
    return reply(409, { ok: false, error: 'There is a signing record only once the agreement is signed.' });
  }

  const apiKey = getBoldSignApiKey(deps.env, rowMode(row.boldsign_mode, boldsignMode));
  if (!apiKey) return reply(500, { ok: false, error: 'Signing is not configured on this server.' });

  const response = await downloadSigningRecord(String(row.document_id), apiKey, { fetch: deps.fetch, env: deps.env }).catch(() => null);
  if (!response?.ok) {
    console.error('[agreements-v2/signing-record] refused', row.document_id, response?.status);
    return reply(502, { ok: false, error: 'The signing service did not return the signing record. Try again shortly.' });
  }
  return reply(200, { ok: true, base64: bytesToBase64(new Uint8Array(await response.arrayBuffer())) });
}

/* ── history ───────────────────────────────────────────────────────────── */

/**
 * Everything that happened to one agreement, oldest first, for the View
 * dialog's activity log: what our own rows recorded (created, the signing
 * email's delivery, a send that failed) and the signing service's own audit
 * trail for the document (sent, viewed, signed, completed, reminders…).
 * Read only; works for both kinds. A provider that cannot answer leaves the
 * local events standing, with `partial: true`.
 */
export interface AgreementEventV2 {
  at: string;
  type: string;
  label: string;
  detail?: string;
}

const PROVIDER_ACTION_LABEL: Record<string, (who: string) => string> = {
  sent: () => 'Sent for signature',
  viewed: (who) => (who ? `Opened by ${who}` : 'Opened'),
  signed: (who) => (who ? `Signed by ${who}` : 'Signed'),
  completed: () => 'Completed, signed copy ready',
  declined: (who) => (who ? `Declined by ${who}` : 'Declined'),
  revoked: () => 'Voided',
  expired: () => 'Expired',
  reminder: () => 'Reminder sent',
  remindersent: () => 'Reminder sent',
  downloaded: (who) => (who ? `Downloaded by ${who}` : 'Downloaded'),
  deliveryfailed: () => "The signing email couldn't be delivered",
  delivered: () => 'Signing email delivered',
  reassigned: () => 'Reassigned',
  edited: () => 'Edited',
  authenticationfailed: () => 'Identity check failed',
};

const humanise = (action: string) =>
  action.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

// deno-lint-ignore no-explicit-any
function providerEvents(props: any): AgreementEventV2[] {
  const history = Array.isArray(props?.documentHistory) ? props.documentHistory : [];
  const events: AgreementEventV2[] = [];
  for (const item of history) {
    const action = String(item?.action ?? item?.activityAction ?? '').trim();
    const at = toIsoTimestamp(item?.timestamp ?? item?.activityDate ?? item?.date);
    if (!action || !at) continue;
    const key = action.toLowerCase().replace(/[^a-z]/g, '');
    const who = String(item?.name ?? item?.activityBy ?? '').trim();
    const label = PROVIDER_ACTION_LABEL[key]?.(key === 'sent' ? '' : who) ?? humanise(action);
    const to = String(item?.toName || item?.toEmail || '').trim();
    const email = String(item?.email ?? '').trim();
    const detail = key === 'sent' && to ? `To ${to}` : key !== 'sent' && email && email !== who ? email : undefined;
    events.push(detail ? { at, type: key, label, detail } : { at, type: key, label });
  }
  return events;
}

const KINDS = new Set(['rental', 'individual']);

/** Is this rental the customer's, in this tenant? A customer reads only their own agreements. */
async function rentalBelongsTo(client: DbClient, rentalId: unknown, tenantId: string, customerId: string): Promise<boolean> {
  if (!isUuidV2(rentalId)) return false;
  const { data, error } = await client
    .from('rentals')
    .select('id')
    .eq('id', rentalId)
    .eq('tenant_id', tenantId)
    .eq('customer_id', customerId)
    .maybeSingle();
  return !error && !!data;
}

async function historyOf(ctx: AgreementsContextV2, rawId: unknown, rawKind: unknown, deps: AgreementsDepsV2): Promise<Outcome> {
  const { client } = deps;
  const { tenant, boldsignMode } = ctx;
  if (!isUuidV2(rawId) || typeof rawKind !== 'string' || !KINDS.has(rawKind)) return reply(404, { ok: false, error: NOT_FOUND });

  const local: AgreementEventV2[] = [];
  const push = (at: unknown, type: string, label: string, detail?: string) => {
    const iso = toIsoTimestamp(at);
    if (iso) local.push(detail ? { at: iso, type, label, detail } : { at: iso, type, label });
  };

  let documentId: string | null = null;
  let mode: 'test' | 'live' = boldsignMode;
  let sentAt: unknown = null;
  let completedAt: unknown = null;

  if (rawKind === 'rental') {
    const { data: row, error } = await client
      .from('rental_agreements')
      .select('id, rental_id, document_id, document_status, boldsign_mode, envelope_created_at, envelope_sent_at, envelope_completed_at, created_at, email_delivery_status, email_delivery_error, email_delivered_at')
      .eq('id', rawId)
      .eq('tenant_id', tenant.id)
      .maybeSingle();
    if (error) return reply(500, { ok: false, error: 'The agreement could not be loaded. Try again.' });
    if (!row) return reply(404, { ok: false, error: NOT_FOUND });
    if (ctx.caller.customerId && !(await rentalBelongsTo(client, row.rental_id, tenant.id, ctx.caller.customerId))) {
      return reply(404, { ok: false, error: NOT_FOUND });
    }
    push(row.envelope_created_at ?? row.created_at, 'created', 'Agreement created from the rental');
    if (row.email_delivered_at) push(row.email_delivered_at, 'email_delivered', 'Signing email delivered');
    else if (String(row.email_delivery_status ?? '').toLowerCase() === 'failed') {
      push(row.envelope_sent_at ?? row.created_at, 'email_failed', "The signing email couldn't be delivered", row.email_delivery_error ?? undefined);
    }
    documentId = row.document_id ?? null;
    mode = rowMode(row.boldsign_mode, boldsignMode);
    sentAt = row.envelope_sent_at;
    completedAt = row.envelope_completed_at;
  } else {
    let historyQuery = client
      .from(INDIVIDUAL_TABLE)
      .select('id, document_id, document_status, boldsign_mode, error, sent_at, completed_at, created_at')
      .eq('id', rawId)
      .eq('tenant_id', tenant.id);
    if (ctx.caller.customerId) historyQuery = historyQuery.eq('customer_id', ctx.caller.customerId);
    const { data: row, error } = await historyQuery.maybeSingle();
    if (error && !isMissingTableError(error)) return reply(500, { ok: false, error: 'The agreement could not be loaded. Try again.' });
    if (!row) return reply(404, { ok: false, error: NOT_FOUND });
    push(row.created_at, 'created', 'Agreement created');
    const status = String(row.document_status ?? '').toLowerCase();
    if (status === 'send_failed' || status === 'credit_failed') {
      push(row.created_at, 'send_failed', status === 'credit_failed' ? 'Not sent: no e-sign credits left' : 'Not sent: the signing service turned it down', row.error ?? undefined);
    }
    documentId = row.document_id ?? null;
    mode = rowMode(row.boldsign_mode, boldsignMode);
    sentAt = row.sent_at;
    completedAt = row.completed_at;
  }

  let remote: AgreementEventV2[] = [];
  let partial = false;
  const apiKey = documentId ? getBoldSignApiKey(deps.env, mode) : '';
  if (documentId && apiKey) {
    try {
      const response = await getDocumentProperties(documentId, apiKey, { fetch: deps.fetch, env: deps.env });
      if (response.ok) remote = providerEvents(await response.json());
      else partial = true;
    } catch {
      partial = true;
    }
  } else if (documentId) {
    partial = true;
  }

  // Without the provider's trail, our own timestamps still say when it went out and was signed.
  if (remote.length === 0) {
    push(sentAt, 'sent', 'Sent for signature');
    push(completedAt, 'completed', 'Signed');
  }

  const events = [...local, ...remote].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return reply(200, { ok: true, events, partial });
}
