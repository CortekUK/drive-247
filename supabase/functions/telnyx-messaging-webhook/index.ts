// feat-023: Telnyx messaging webhook for v2 companies.
//
// Telnyx posts every event of a company's messaging profile here, so this one
// function does the job of BOTH twilio-inbound-sms and twilio-sms-status:
//   message.received   a customer texted the business number → into the chat
//                      thread (known customer) or the unknown-number inbox
//   message.sent       our text left Telnyx            → external_status 'sent'
//   message.finalized  final delivery result            → 'delivered' / 'failed'
//
// The URL carries ?tid=<tenant>&t=<that company's webhook token>; nothing is
// written unless the token matches (and the Ed25519 signature, when the company
// saved its Telnyx public key). See _shared/telnyx-webhook-auth.ts.
// verify_jwt = false (Telnyx cannot send a Supabase JWT).
//
// Always answers 200 to a genuine Telnyx request, so Telnyx does not retry into
// duplicates; a retry of the same message id is ignored.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors } from '../_shared/cors.ts';
import { authenticateTelnyxWebhook } from '../_shared/telnyx-webhook-auth.ts';
import { normalizeE164 } from '../_shared/telnyx-client.ts';
import { mapTelnyxStatus } from '../_shared/telnyx-pure.ts';
import { applySmsStatus } from '../_shared/sms-delivery.ts';
import { type InboundMedia, mediaCaption, mediaOf, storeInboundMedia } from '../_shared/inbound-media.ts';

const ok = () => new Response('OK', { status: 200 });

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabase = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const raw = await req.text();
  const auth = await authenticateTelnyxWebhook(supabase, req, raw, 'required');
  if (!auth.ok) {
    console.warn(`[telnyx-messaging-webhook] refused: ${auth.reason}`);
    return new Response('Forbidden', { status: auth.status });
  }
  const tenantId = auth.tenantId;

  try {
    // deno-lint-ignore no-explicit-any
    let event: any;
    try {
      event = JSON.parse(raw);
    } catch (_) {
      return ok();
    }
    const eventType: string = event?.data?.event_type ?? '';
    const p = event?.data?.payload ?? {};
    const messageId: string = String(p?.id ?? '');
    if (!eventType || !messageId) return ok();

    if (eventType === 'message.received') {
      return await handleInbound(supabase, tenantId, p, messageId);
    }

    if (eventType === 'message.sent' || eventType === 'message.finalized') {
      const recipient = Array.isArray(p?.to) ? p.to[0] : null;
      const status = mapTelnyxStatus(eventType, recipient?.status);
      const err = Array.isArray(p?.errors) && p.errors[0] ? p.errors[0] : null;
      console.log(`[telnyx-messaging-webhook] ${messageId}: ${eventType} → ${status}`);

      // The log first, then the message: see sms-delivery.ts for why the order matters.
      const { data: logged, error: logError } = await supabase
        .from('sms_message_log')
        .insert({
          twilio_sid: messageId, // provider-neutral in practice: the provider's message id
          status,
          error_code: err?.code ? String(err.code) : null,
          error_message: err ? String(err.detail || err.title || '') : null,
          raw_payload: event,
          provider: 'telnyx',
        })
        .select('id')
        .maybeSingle();
      if (logError) console.error('[telnyx-messaging-webhook] log insert failed:', logError.message);
      await applySmsStatus(supabase, messageId, status);

      const { data: message } = await supabase.from('chat_channel_messages').select('id').eq('external_id', messageId).maybeSingle();
      if (message && logged) await supabase.from('sms_message_log').update({ message_id: message.id }).eq('id', logged.id);
      return ok();
    }

    return ok();
  } catch (e) {
    console.error('[telnyx-messaging-webhook] error:', e instanceof Error ? e.message : e);
    return ok();
  }
});

// deno-lint-ignore no-explicit-any
async function handleInbound(supabase: any, tenantId: string, p: any, messageId: string): Promise<Response> {
  const from = normalizeE164(String(p?.from?.phone_number ?? ''));
  const to = normalizeE164(String((Array.isArray(p?.to) ? p.to[0]?.phone_number : p?.to) ?? ''));
  const media = mediaOf(p);
  const body: string = String(p?.text ?? '').trim() ? String(p.text) : mediaCaption(media);
  if (!from) return ok();

  // Belt and braces: the text must be to THIS company's number.
  const { data: tenant } = await supabase.from('tenants').select('twilio_phone_number').eq('id', tenantId).maybeSingle();
  if (tenant?.twilio_phone_number && to && normalizeE164(tenant.twilio_phone_number) !== to) {
    console.warn(`[telnyx-messaging-webhook] text to ${to} is not ${tenant.twilio_phone_number}; ignored`);
    return ok();
  }

  // Telnyx retries a webhook it thinks failed; one text = one message.
  const { data: seen } = await supabase.from('chat_channel_messages').select('id').eq('external_id', messageId).maybeSingle();
  if (seen) return ok();
  const { data: seenUnknown } = await supabase.from('sms_unknown_messages').select('id').eq('external_id', messageId).maybeSingle();
  if (seenUnknown) return ok();

  console.log(`[telnyx-messaging-webhook] text from ${from} for tenant ${tenantId}`);

  const fromWithout = from.replace('+', '');
  let { data: customers } = await supabase
    .from('customers')
    .select('id, name, phone')
    .eq('tenant_id', tenantId)
    .or(`phone.eq.${from},phone.eq.${fromWithout}`);
  if (!customers?.length) {
    const { data: all } = await supabase
      .from('customers')
      .select('id, name, phone')
      .eq('tenant_id', tenantId)
      .not('phone', 'is', null);
    // deno-lint-ignore no-explicit-any
    customers = (all ?? []).filter((c: any) => {
      const d = String(c.phone ?? '').replace(/[^+\d]/g, '');
      return d === from || d === `+${fromWithout}` || (d.length >= 7 && fromWithout.endsWith(d.replace('+', ''))) || d.endsWith(fromWithout);
    });
  }
  let customer = customers?.[0];

  // Unknown number: staff may already have linked it to a customer who has
  // another number on file. The linked thread is hidden from the inbox, so a
  // text left there would never be seen.
  const { data: thread } = customer ? { data: null } : await supabase
    .from('sms_unknown_threads')
    .select('id, message_count, linked_customer_id')
    .eq('tenant_id', tenantId)
    .eq('phone_number', from)
    .maybeSingle();
  if (thread?.linked_customer_id) {
    const { data: linked } = await supabase
      .from('customers')
      .select('id, name, phone')
      .eq('tenant_id', tenantId)
      .eq('id', thread.linked_customer_id)
      .maybeSingle();
    customer = linked ?? undefined;
  }

  // Or staff texted a customer on this number from that customer's chat (the
  // one-off number in send-conversation-message-v2): the answer belongs there.
  if (!customer) {
    const { data: asked } = await supabase
      .from('chat_channel_messages')
      .select('id, chat_channels!inner(tenant_id, customer_id)')
      .eq('chat_channels.tenant_id', tenantId)
      .eq('channel', 'sms')
      .eq('sender_type', 'tenant')
      .eq('metadata->>sent_to', from)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (asked?.chat_channels?.customer_id) customer = { id: asked.chat_channels.customer_id, name: null, phone: null };
  }
  const now = new Date().toISOString();

  if (customer) {
    let channelId: string;
    const { data: existing } = await supabase
      .from('chat_channels')
      .select('id')
      .eq('tenant_id', tenantId)
      .eq('customer_id', customer.id)
      .maybeSingle();
    if (existing) {
      channelId = existing.id;
    } else {
      const { data: created, error } = await supabase
        .from('chat_channels')
        .insert({ tenant_id: tenantId, customer_id: customer.id })
        .select('id')
        .single();
      if (error) {
        console.error('[telnyx-messaging-webhook] channel create failed:', error.message);
        return ok();
      }
      channelId = created.id;
    }
    const { data: saved, error: insertError } = await supabase.from('chat_channel_messages').insert({
      channel_id: channelId,
      sender_type: 'customer',
      sender_id: customer.id,
      content: body,
      channel: 'sms',
      external_id: messageId,
      external_status: 'delivered',
      from_number: from,
    }).select('id').maybeSingle();
    if (insertError) console.error('[telnyx-messaging-webhook] insert failed:', insertError.message);
    await supabase
      .from('chat_channels')
      .update({ last_message_at: now, last_channel: 'sms', updated_at: now })
      .eq('id', channelId);
    if (saved) await attachMedia(supabase, 'chat_channel_messages', saved.id, `${tenantId}/${channelId}`, media);
    return ok();
  }

  // Unknown number.
  let threadId: string;
  if (thread) {
    threadId = thread.id;
    await supabase
      .from('sms_unknown_threads')
      .update({ last_message_at: now, message_count: (thread.message_count || 0) + 1 })
      .eq('id', threadId);
  } else {
    const { data: created, error } = await supabase
      .from('sms_unknown_threads')
      .insert({ tenant_id: tenantId, phone_number: from, last_message_at: now, message_count: 1 })
      .select('id')
      .single();
    if (error) {
      console.error('[telnyx-messaging-webhook] unknown thread create failed:', error.message);
      return ok();
    }
    threadId = created.id;
  }
  const { data: saved } = await supabase.from('sms_unknown_messages').insert({
    thread_id: threadId,
    direction: 'inbound',
    content: body,
    external_id: messageId,
    external_status: 'delivered',
  }).select('id').maybeSingle();
  if (saved) await attachMedia(supabase, 'sms_unknown_messages', saved.id, `${tenantId}/unknown-${threadId}`, media);
  return ok();
}

/**
 * Copies texted pictures in after the message is saved, without keeping Telnyx
 * waiting: a slow download would make it send the same text again.
 */
// deno-lint-ignore no-explicit-any
async function attachMedia(supabase: any, table: string, id: number, folder: string, media: InboundMedia[]): Promise<void> {
  if (!media.length) return;
  const job = (async () => {
    const { attachments, missing } = await storeInboundMedia(supabase, folder, media);
    const { error } = await supabase
      .from(table)
      .update({ metadata: { ...(attachments.length ? { attachments } : {}), ...(missing ? { media_missing: missing } : {}) } })
      .eq('id', id);
    if (error) console.error('[telnyx-messaging-webhook] picture not linked to its message:', error.message);
  })().catch((e) => console.error('[telnyx-messaging-webhook] pictures failed:', e instanceof Error ? e.message : e));
  // deno-lint-ignore no-explicit-any
  const runtime = (globalThis as any).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(job);
  else await job;
}
