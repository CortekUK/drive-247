// The real sender behind emails.ts: the company's branded template, its name as
// the sender, and replies going to the company. Shared by agreements-v2 and
// boldsign-webhook.
import { getTenantBranding, sendResendEmail, wrapWithBrandedTemplate } from '../_shared/resend-service.ts';
import type { SendAgreementEmail } from './emails.ts';

// deno-lint-ignore no-explicit-any
export const agreementEmailSender = (client: any): SendAgreementEmail => async (tenantId, email) => {
  const branding = await getTenantBranding(tenantId, client);
  const result = await sendResendEmail(
    {
      to: email.to,
      subject: email.subject,
      html: wrapWithBrandedTemplate(email.content, branding),
      tenantId,
      replyTo: branding.contactEmail,
      idempotencyKey: email.idempotencyKey,
      source: 'agreements-v2',
      ...(email.attachment
        ? { attachments: [{ filename: email.attachment.filename, content: email.attachment.base64, contentType: 'application/pdf' }] }
        : {}),
    },
    client,
  );
  return { ok: result.success, error: result.error };
};
