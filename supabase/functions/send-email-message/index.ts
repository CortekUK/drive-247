import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse, errorResponse } from '../_shared/cors.ts';
import { replySetup } from '../_shared/email-reply.ts';
import { resolveStaffSender, maySendMessages, fromHeader, loadOwnedConversation } from '../_shared/conversation-ownership.ts';

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

Deno.serve(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return errorResponse('Missing authorization', 401);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Verify JWT
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return errorResponse('Unauthorized', 401);

    /* `subject` and `metadata` are BOTH OPTIONAL and both new. Older clients
       send neither and get exactly the behaviour they always got: the
       "Message from <tenant>" subject below, and no metadata on the row. */
    const {
      channelId, customerId, content, tenantId: bodyTenantId, subject, metadata,
    } = await req.json();

    if (!content) return errorResponse('content is required');
    if (!channelId || !customerId) return errorResponse('channelId and customerId are required');

    // Resolve the caller's tenant, then load the customer and conversation
    // INSIDE it: a staff user may only email their own tenant's customers.
    const sender = await resolveStaffSender(supabase, user.id, bodyTenantId);
    if (!sender.ok) return errorResponse(sender.message, sender.status);
    const { appUser, tenantId } = sender;
    const allowed = await maySendMessages(supabase, appUser);
    if (!allowed.ok) return errorResponse(allowed.message, allowed.status);

    const owned = await loadOwnedConversation<{ email: string | null; name: string | null }>(
      supabase, tenantId, customerId, channelId, 'email, name',
    );
    if (!owned.ok) return errorResponse(owned.message, owned.status);
    const customer = owned.customer;

    if (!customer?.email) {
      return errorResponse('Customer has no email address on file');
    }

    // Get tenant info for sender details
    const { data: tenant } = await supabase
      .from('tenants')
      .select('company_name') // tenants has no email_from: asking for it fails the whole read
      .eq('id', tenantId)
      .single();

    const fromEmail = 'noreply@drive-247.com';
    const fromName = tenant?.company_name || 'Drive 247';
    // feat-028: the customer can answer; the reply lands back in this chat (messages-inbound-email).
    const reply = await replySetup(channelId, fromName, (k) => Deno.env.get(k));

    // Send email via Resend
    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
    if (!RESEND_API_KEY) {
      return errorResponse('Email service (Resend) not configured on platform', 500);
    }

    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromHeader(fromName, fromEmail),
        to: [customer.email],
        ...(reply.replyTo ? { reply_to: reply.replyTo } : {}),
        /* The composer's subject when it sent one. The fallback is the old
           hardcoded line, so nothing that omits it changes. Trimmed and length
           capped because this goes straight into a mail header. */
        subject:
          typeof subject === 'string' && subject.trim()
            ? subject.trim().slice(0, 200)
            : `Message from ${fromName}`,
        html: `<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
          <p style="font-size: 15px; line-height: 1.6; color: #333;">${escapeHtml(content).replace(/\n/g, '<br/>')}</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;" />
          <p style="font-size: 12px; color: #999;">${escapeHtml(reply.footer)}</p>
        </div>`,
        text: content,
      }),
    });

    const emailData = await emailResponse.json();

    if (!emailResponse.ok) {
      console.error('[send-email-message] Resend error:', emailData);
      return errorResponse(`Email send failed: ${emailData.message || 'Unknown error'}`);
    }

    // Insert message into chat_channel_messages
    const { data: message, error: insertError } = await supabase
      .from('chat_channel_messages')
      .insert({
        channel_id: channelId,
        sender_type: 'tenant',
        sender_id: appUser.id,
        content,
        channel: 'email',
        external_id: emailData.id || null,
        external_status: 'sent',
        /* Caller metadata first, then the fields this function owns — so a
           booking reference attached in the composer survives, and email_to
           cannot be overwritten by whatever the client sent. */
        metadata: {
          ...(metadata && typeof metadata === 'object' ? metadata : {}),
          email_to: customer.email,
          ...(typeof subject === 'string' && subject.trim()
            ? { subject: subject.trim().slice(0, 200) }
            : {}),
        },
      })
      .select()
      .single();

    if (insertError) {
      console.error('[send-email-message] DB insert error:', insertError);
      return errorResponse('Email sent but failed to save to database');
    }

    // Update channel's last_message_at and last_channel
    await supabase
      .from('chat_channels')
      .update({
        last_message_at: message.created_at,
        last_channel: 'email',
        updated_at: new Date().toISOString(),
      })
      .eq('id', channelId);

    return jsonResponse({
      success: true,
      messageId: message.id,
      resendId: emailData.id,
    });
  } catch (err: any) {
    console.error('[send-email-message] Error:', err);
    return errorResponse(err.message || 'Internal error', 500);
  }
});
