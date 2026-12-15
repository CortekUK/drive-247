// messages-inbound-email — PUBLIC (verify_jwt = false), authenticated by signature.
// feat-028: a customer answered an email that staff sent from Messages.
//
// The email's Reply-To is msg+<chat id>.<signature>@<MESSAGES_REPLY_DOMAIN>
// (_shared/email-reply.ts). Mail to that domain arrives here in one of two shapes:
//   - Resend's inbound webhook ("email.received"), signed with Svix:
//     RESEND_INBOUND_WEBHOOK_SECRET (whsec_…). The body is fetched from Resend.
//   - { from, to, subject, text, messageId } from another mail router, with
//     header x-inbound-secret = MESSAGES_INBOUND_SECRET.
// With neither secret set, everything is refused.
//
// The reply is saved in that chat as an email from the customer. A reply from
// an address that is not the customer's is still saved, marked with who sent it,
// because the signed address already proves which chat it answers.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse, errorResponse } from '../_shared/cors.ts';
import { chatFromReply, htmlToText, newPartOfReply, plainAddress } from '../_shared/email-reply.ts';

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function svixOk(req: Request, raw: string, secret: string): Promise<boolean> {
  const id = req.headers.get('svix-id'), ts = req.headers.get('svix-timestamp'), sigs = req.headers.get('svix-signature');
  if (!id || !ts || !sigs || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const key = await crypto.subtle.importKey('raw', Uint8Array.from(atob(secret.replace(/^whsec_/, '')), (c) => c.charCodeAt(0)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${ts}.${raw}`)));
  const expected = btoa(String.fromCharCode(...mac));
  return sigs.split(' ').some((s) => same(s.split(',')[1] ?? '', expected));
}

type Mail = { from: string; to: string[]; subject: string; text: string; messageId: string | null };

async function fromResend(data: Record<string, any>): Promise<Mail | null> {
  let text = typeof data.text === 'string' ? data.text : '';
  let html = typeof data.html === 'string' ? data.html : '';
  let messageId: string | null = data.message_id ?? null;
  if (!text && !html && data.email_id) {
    const r = await fetch(`https://api.resend.com/emails/receiving/${data.email_id}`, { headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}` } });
    if (r.ok) {
      const full = await r.json();
      text = full.text ?? '';
      html = full.html ?? '';
      messageId = messageId ?? full.message_id ?? full.headers?.['message-id'] ?? null;
    }
  }
  if (!text && html) text = htmlToText(html);
  if (!data.from) return null;
  return { from: String(data.from), to: (Array.isArray(data.to) ? data.to : [data.to]).map(String), subject: String(data.subject ?? ''), text, messageId: messageId ?? (data.email_id ? `resend:${data.email_id}` : null) };
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== 'POST') return errorResponse('Method not allowed', 405);
  try {
    const raw = await req.text();
    let mail: Mail | null = null;
    if (req.headers.get('svix-signature')) {
      const secret = Deno.env.get('RESEND_INBOUND_WEBHOOK_SECRET');
      if (!secret || !(await svixOk(req, raw, secret))) return errorResponse('Bad signature', 401);
      const event = JSON.parse(raw);
      if (event?.type !== 'email.received') return jsonResponse({ ok: true, ignored: event?.type ?? 'unknown' });
      mail = await fromResend(event.data ?? {});
    } else {
      const secret = Deno.env.get('MESSAGES_INBOUND_SECRET');
      if (!secret || !same(req.headers.get('x-inbound-secret') ?? '', secret)) return errorResponse('Unauthorized', 401);
      const b = JSON.parse(raw);
      mail = b?.from ? { from: String(b.from), to: (Array.isArray(b.to) ? b.to : [b.to]).map(String), subject: String(b.subject ?? ''), text: String(b.text || (b.html ? htmlToText(b.html) : '')), messageId: b.messageId ?? null } : null;
    }
    if (!mail) return jsonResponse({ ok: false, reason: 'Unreadable email' });

    const secret = Deno.env.get('MESSAGES_REPLY_SECRET') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const chatId = await chatFromReply(mail.to, secret);
    // Not ours (another inbox on the same domain, or a made-up address): nothing to do.
    if (!chatId) return jsonResponse({ ok: false, reason: 'Not a Messages reply' });

    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: chat } = await supabase.from('chat_channels').select('id, tenant_id, customer_id').eq('id', chatId).maybeSingle();
    if (!chat) return jsonResponse({ ok: false, reason: 'Chat gone' });
    const { data: customer } = await supabase.from('customers').select('id, email').eq('id', chat.customer_id).eq('tenant_id', chat.tenant_id).maybeSingle();
    if (!customer) return jsonResponse({ ok: false, reason: 'Customer gone' });

    if (mail.messageId) {
      const { data: seen } = await supabase.from('chat_channel_messages').select('id').eq('channel_id', chat.id).eq('external_id', mail.messageId).limit(1);
      if (seen?.length) return jsonResponse({ ok: true, duplicate: true });
    }

    const words = newPartOfReply(mail.text) || '(The email had no text.)';
    const sender = plainAddress(mail.from);
    const now = new Date().toISOString();
    const { error } = await supabase.from('chat_channel_messages').insert({
      channel_id: chat.id,
      sender_type: 'customer',
      sender_id: customer.id,
      content: words,
      channel: 'email',
      external_id: mail.messageId,
      external_status: 'delivered',
      metadata: {
        direction: 'inbound',
        email_from: sender,
        subject: mail.subject.slice(0, 200),
        ...(customer.email && sender !== String(customer.email).toLowerCase() ? { other_sender: true } : {}),
      },
    });
    if (error) {
      console.error('[messages-inbound-email] save failed:', error.message);
      return errorResponse('Could not save the reply', 500);
    }
    await supabase.from('chat_channels').update({ last_message_at: now, last_channel: 'email', updated_at: now }).eq('id', chat.id);
    return jsonResponse({ ok: true });
  } catch (e) {
    console.error('[messages-inbound-email] error:', e instanceof Error ? e.message : e);
    return errorResponse('Internal error', 500);
  }
});
