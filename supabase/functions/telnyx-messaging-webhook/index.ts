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

      const { data: updated } = await supabase
        .from('chat_channel_messages')
        .update({ external_status: status })
        .eq('external_id', messageId)
        .select('id')
        .maybeSingle();
      if (!updated) {
        await supabase.from('sms_unknown_messages').update({ external_status: status }).eq('external_id', messageId);
      }

      await supabase.from('sms_message_log').insert({
        message_id: updated?.id || null,
        twilio_sid: messageId, // provider-neutral in practice: the provider's message id
        status,
        error_code: err?.code ? String(err.code) : null,
        error_message: err ? String(err.detail || err.title || '') : null,
        raw_payload: event,
        provider: 'telnyx',
      });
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
  const body: string = String(p?.text ?? '');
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
  const customer = customers?.[0];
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
    const { error: insertError } = await supabase.from('chat_channel_messages').insert({
      channel_id: channelId,
      sender_type: 'customer',
      sender_id: customer.id,
      content: body,
      channel: 'sms',
      external_id: messageId,
      external_status: 'delivered',
      from_number: from,
    });
    if (insertError) console.error('[telnyx-messaging-webhook] insert failed:', insertError.message);
    await supabase
      .from('chat_channels')
      .update({ last_message_at: now, last_channel: 'sms', updated_at: now })
      .eq('id', channelId);
    return ok();
  }

  // Unknown number.
  const { data: thread } = await supabase
    .from('sms_unknown_threads')
    .select('id, message_count')
    .eq('tenant_id', tenantId)
    .eq('phone_number', from)
    .maybeSingle();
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
  await supabase.from('sms_unknown_messages').insert({
    thread_id: threadId,
    direction: 'inbound',
    content: body,
    external_id: messageId,
    external_status: 'delivered',
  });
  return ok();
}
