// =============================================================================
// feat-005 D13 — Drive247's own billing emails to a rental company, as one set
// (brief O4): one layout (renderDrive247Email), one sender, one place.
//
//   trialEnding      Stripe's customer.subscription.trial_will_end (3 days before)
//   cardFailed       each invoice.payment_failed; firmer from the 3rd attempt; the
//                    last one (no further retry) says access stops and when
//   cancellationApproved   super admin approved a cancellation request
//
// The receipt stays Stripe's (D13). Every send carries an idempotency key, so a
// webhook Stripe delivers twice never sends the email twice. Nothing here may
// fail the caller: every function returns, logs, and never throws.
// =============================================================================
import { sendResendEmail, getTenantAdminEmail } from "./resend-service.ts";
import { renderDrive247Email, escapeHtml, DRIVE247_SENDER, SUPPORT_EMAIL } from "./drive247-email.ts";

const DEFAULT_GRACE_DAYS = 7;

function money(cents: number, currency = "usd"): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}

function day(iso: string | number | null | undefined): string {
  if (iso == null) return "";
  const d = typeof iso === "number" ? new Date(iso * 1000) : new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

// deno-lint-ignore no-explicit-any
async function recipientAndName(supabase: any, tenantId: string): Promise<{ to: string | null; company: string; portalUrl: string }> {
  const to = await getTenantAdminEmail(tenantId, supabase);
  const { data: t } = await supabase.from("tenants").select("company_name, slug").eq("id", tenantId).maybeSingle();
  const root = Deno.env.get("PORTAL_ROOT_DOMAIN") || "portal.drive-247.com";
  const portalUrl = t?.slug ? `https://${t.slug}.${root}/subscription` : `https://${root}`;
  return { to, company: t?.company_name || "your company", portalUrl };
}

// deno-lint-ignore no-explicit-any
async function graceDays(supabase: any): Promise<number> {
  try {
    const { data } = await supabase.from("admin_settings").select("subscription_grace_days").limit(1).maybeSingle();
    const n = Number(data?.subscription_grace_days);
    return Number.isFinite(n) && n >= 0 ? n : DEFAULT_GRACE_DAYS;
  } catch {
    return DEFAULT_GRACE_DAYS;
  }
}

/** Card failed: one email per failed attempt. */
// deno-lint-ignore no-explicit-any
export async function sendCardFailedEmail(supabase: any, tenantId: string, invoice: any): Promise<void> {
  try {
    const { to, company, portalUrl } = await recipientAndName(supabase, tenantId);
    if (!to) return;
    const attempt = Number(invoice.attempt_count ?? 1);
    const amount = money(Number(invoice.amount_due ?? 0), invoice.currency);
    const payLink = invoice.hosted_invoice_url || portalUrl;
    const grace = await graceDays(supabase);
    const anchor = invoice.period_end ?? invoice.created ?? Math.floor(Date.now() / 1000);
    const stopsAt = day((Number(anchor) + grace * 86_400));
    const last = !invoice.next_payment_attempt;
    const firm = attempt >= 3;

    const subject = last
      ? `Action needed: your Drive247 payment of ${amount} failed — access stops ${stopsAt}`
      : firm
        ? `Reminder: your Drive247 payment of ${amount} is still unpaid`
        : `Your Drive247 payment of ${amount} didn't go through`;
    const intro = last
      ? [
          `We tried your card for the last time and the payment of <strong>${escapeHtml(amount)}</strong> for ${escapeHtml(company)} still didn't go through.`,
          `Unless it is paid, access to your Drive247 portal stops on <strong>${escapeHtml(stopsAt)}</strong>. Your booking site keeps working for your renters.`,
        ]
      : firm
        ? [
            `Your payment of <strong>${escapeHtml(amount)}</strong> for ${escapeHtml(company)} is still unpaid after ${attempt} tries.`,
            `Please pay it or update your card before <strong>${escapeHtml(stopsAt)}</strong>, when access to your portal stops.`,
          ]
        : [
            `We couldn't take your payment of <strong>${escapeHtml(amount)}</strong> for ${escapeHtml(company)}. Your bank or card declined it.`,
            `Nothing changes yet: you can keep working. We'll try your card again, or you can pay now or update your card. Please sort it out before <strong>${escapeHtml(stopsAt)}</strong>.`,
          ];

    const html = renderDrive247Email({
      preheader: last ? `Access stops ${stopsAt} unless the payment is made.` : `Pay ${amount} or update your card before ${stopsAt}.`,
      eyebrow: last ? "Final reminder" : firm ? "Reminder" : "Payment failed",
      title: last ? "Your payment is still unpaid" : "Your payment didn't go through",
      intro,
      details: { rows: [
        { label: "Amount", value: escapeHtml(amount) },
        { label: "Attempt", value: String(attempt) },
        { label: "Pay before", value: escapeHtml(stopsAt) },
      ] },
      cta: { label: "Pay now", href: payLink },
      secondaryCta: { label: "Update card", href: portalUrl },
      note: `Questions? Reply to this email or write to ${SUPPORT_EMAIL}.`,
    });
    await sendResendEmail({
      ...DRIVE247_SENDER, to, subject, html, tenantId,
      idempotencyKey: `billing-card-failed-${invoice.id}-${attempt}`,
      source: "subscription-webhook", notificationKey: "billing_card_failed",
    }, supabase);
  } catch (e) {
    console.error("[billing-emails] card failed email not sent:", (e as Error)?.message ?? e);
  }
}

/** Trial ending: Stripe tells us 3 days before. */
// deno-lint-ignore no-explicit-any
export async function sendTrialEndingEmail(supabase: any, tenantId: string, subscription: any, amountCents: number | null): Promise<void> {
  try {
    const { to, company, portalUrl } = await recipientAndName(supabase, tenantId);
    if (!to) return;
    const ends = day(subscription.trial_end);
    const amount = amountCents != null ? money(amountCents, subscription.currency) : null;
    const html = renderDrive247Email({
      preheader: `Your free trial ends ${ends}.`,
      eyebrow: "Free trial",
      title: `Your free trial ends ${ends}`,
      intro: [
        `Your 14-day free trial of Drive247 for ${escapeHtml(company)} ends on <strong>${escapeHtml(ends)}</strong>.`,
        amount
          ? `Your card will then be charged <strong>${escapeHtml(amount)}</strong>, and every month after that. Nothing to do if that's what you want.`
          : `Your card will then be charged for your plan, and every month after that. Nothing to do if that's what you want.`,
      ],
      cta: { label: "Review my plan", href: portalUrl },
      note: `Want to change plan or ask something first? Reply to this email or write to ${SUPPORT_EMAIL}.`,
    });
    await sendResendEmail({
      ...DRIVE247_SENDER, to, subject: `Your Drive247 free trial ends ${ends}`, html, tenantId,
      idempotencyKey: `billing-trial-ending-${subscription.id}-${subscription.trial_end}`,
      source: "subscription-webhook", notificationKey: "billing_trial_ending",
    }, supabase);
  } catch (e) {
    console.error("[billing-emails] trial ending email not sent:", (e as Error)?.message ?? e);
  }
}

/** Cancellation approved by super admin. */
// deno-lint-ignore no-explicit-any
export async function sendCancellationApprovedEmail(supabase: any, tenantId: string, endsAtIso: string | null, requestId: string): Promise<void> {
  try {
    const { to, company, portalUrl } = await recipientAndName(supabase, tenantId);
    if (!to) return;
    const ends = day(endsAtIso);
    const html = renderDrive247Email({
      preheader: `Your Drive247 subscription ends ${ends}.`,
      eyebrow: "Cancellation confirmed",
      title: "Your cancellation is confirmed",
      intro: [
        `We've cancelled the Drive247 subscription for ${escapeHtml(company)}, as you asked.`,
        `You keep full access until <strong>${escapeHtml(ends || "the end of the period you've paid for")}</strong>. Nothing more will be charged, and nothing is refunded for the time you've already paid for.`,
        `Changed your mind? Reply before then and we'll keep you on.`,
      ],
      cta: { label: "Open my portal", href: portalUrl },
      note: `Thank you for using Drive247. Questions: ${SUPPORT_EMAIL}.`,
    });
    await sendResendEmail({
      ...DRIVE247_SENDER, to, subject: `Your Drive247 subscription ends ${ends}`.trim(), html, tenantId,
      idempotencyKey: `billing-cancel-approved-${requestId}`,
      source: "approve-cancellation-request", notificationKey: "billing_cancellation_approved",
    }, supabase);
  } catch (e) {
    console.error("[billing-emails] cancellation email not sent:", (e as Error)?.message ?? e);
  }
}

/** Access stopped: the grace window after a failed payment has run out (D13).
 *  Sent once per overdue episode: skipped when one was already sent since the
 *  oldest unpaid bill. Called by the hourly reconcile job. */
// deno-lint-ignore no-explicit-any
export async function sendAccessStoppedEmail(supabase: any, tenantId: string, invoice: { id: string; amount_due: number; currency: string; hosted_invoice_url?: string | null; since: string }): Promise<boolean> {
  try {
    const { data: already } = await supabase
      .from("email_send_log").select("id")
      .eq("tenant_id", tenantId).eq("notification_key", "billing_access_stopped").eq("status", "sent")
      .gte("created_at", invoice.since).limit(1);
    if (already && already.length) return false;
    const { to, company, portalUrl } = await recipientAndName(supabase, tenantId);
    if (!to) return false;
    const amount = money(Number(invoice.amount_due ?? 0), invoice.currency);
    const payLink = invoice.hosted_invoice_url || portalUrl;
    const html = renderDrive247Email({
      preheader: `Pay ${amount} to switch your Drive247 portal back on.`,
      eyebrow: "Access stopped",
      title: "Your portal is switched off",
      intro: [
        `We still couldn't take the payment of <strong>${escapeHtml(amount)}</strong> for ${escapeHtml(company)}, so access to your Drive247 portal has stopped.`,
        `Your booking site keeps working for your renters, and nothing is deleted. Pay the bill and your portal switches back on by itself.`,
      ],
      cta: { label: "Pay now", href: payLink },
      secondaryCta: { label: "Update card", href: portalUrl },
      note: `Questions? Reply to this email or write to ${SUPPORT_EMAIL}.`,
    });
    await sendResendEmail({
      ...DRIVE247_SENDER, to, subject: `Your Drive247 access has stopped: ${amount} is unpaid`, html, tenantId,
      idempotencyKey: `billing-access-stopped-${invoice.id}`,
      source: "reconcile-subscriptions", notificationKey: "billing_access_stopped",
    }, supabase);
    return true;
  } catch (e) {
    console.error("[billing-emails] access stopped email not sent:", (e as Error)?.message ?? e);
    return false;
  }
}

/** feat-005 D11: a cancellation request nobody has answered within one working
 *  day (24 hours) reminds the team, once per request. Called hourly. */
// deno-lint-ignore no-explicit-any
export async function sendCancellationReminder(supabase: any, request: { id: string; tenant_id: string; created_at: string }): Promise<boolean> {
  try {
    const { data: already } = await supabase
      .from("email_send_log").select("id")
      .eq("tenant_id", request.tenant_id).eq("notification_key", "billing_cancel_reminder").eq("status", "sent")
      .gte("created_at", request.created_at).limit(1);
    if (already && already.length) return false;
    const { data: settings } = await supabase
      .from("admin_settings").select("notification_emails")
      .order("created_at", { ascending: true }).limit(1).maybeSingle();
    const team: string[] = (settings?.notification_emails ?? []).filter((e: unknown): e is string => typeof e === "string" && e.includes("@"));
    if (!team.length) return false;
    const { data: t } = await supabase.from("tenants").select("company_name, slug").eq("id", request.tenant_id).maybeSingle();
    const company = t?.company_name || t?.slug || "A company";
    const adminUrl = Deno.env.get("ADMIN_APP_URL") || "https://admin.drive-247.com";
    const hours = Math.floor((Date.now() - new Date(request.created_at).getTime()) / 3_600_000);
    const html = renderDrive247Email({
      preheader: `${company} asked to cancel ${hours} hours ago. Nobody has answered yet.`,
      eyebrow: "Reminder",
      title: "A cancellation request is waiting",
      intro: [
        `${escapeHtml(company)} asked to cancel their Drive247 subscription <strong>${hours} hours ago</strong>, and nobody has answered yet.`,
        `We promised them an answer within one working day. Please call them, then approve or reject the request.`,
      ],
      cta: { label: "Open the request", href: `${adminUrl}/admin/requests` },
    });
    await sendResendEmail({
      ...DRIVE247_SENDER, to: team, subject: `Reminder: ${company}'s cancellation request is waiting (${hours}h)`, html, tenantId: request.tenant_id,
      idempotencyKey: `billing-cancel-reminder-${request.id}`,
      source: "reconcile-subscriptions", notificationKey: "billing_cancel_reminder",
    }, supabase);
    return true;
  } catch (e) {
    console.error("[billing-emails] cancellation reminder not sent:", (e as Error)?.message ?? e);
    return false;
  }
}

/** feat-005 G10: a company disputed a charge on its Drive247 bill (a chargeback).
 *  The team hears about it the moment Stripe opens the dispute, once per dispute. */
// deno-lint-ignore no-explicit-any
export async function sendDisputeAlert(supabase: any, tenantId: string, dispute: { id: string; amount?: number; currency?: string; reason?: string; evidence_details?: { due_by?: number } }, invoiceId: string): Promise<void> {
  try {
    const { data: settings } = await supabase
      .from("admin_settings").select("notification_emails")
      .order("created_at", { ascending: true }).limit(1).maybeSingle();
    const team: string[] = (settings?.notification_emails ?? []).filter((e: unknown): e is string => typeof e === "string" && e.includes("@"));
    if (!team.length) { console.warn(`[billing-emails] dispute ${dispute.id}: no team addresses set in admin_settings`); return; }
    const { data: t } = await supabase.from("tenants").select("company_name, slug").eq("id", tenantId).maybeSingle();
    const company = t?.company_name || t?.slug || "A company";
    const amount = money(Number(dispute.amount ?? 0), dispute.currency || "usd");
    const due = dispute.evidence_details?.due_by ? day(dispute.evidence_details.due_by) : "";
    const html = renderDrive247Email({
      preheader: `${company} disputed ${amount} on their Drive247 bill.`,
      eyebrow: "Chargeback",
      title: `${company} disputed a payment`,
      intro: [
        `${escapeHtml(company)} has disputed <strong>${escapeHtml(amount)}</strong> on their Drive247 bill (invoice ${escapeHtml(invoiceId)}).`,
        `Reason given: ${escapeHtml(dispute.reason || "not given")}.${due ? ` Evidence is due by <strong>${escapeHtml(due)}</strong> in Stripe.` : ""}`,
        `Please answer it in Stripe and check the company's access.`,
      ],
    });
    await sendResendEmail({
      ...DRIVE247_SENDER, to: team, subject: `Chargeback: ${company} disputed ${amount}`, html, tenantId,
      idempotencyKey: `billing-dispute-${dispute.id}`,
      source: "subscription-webhook", notificationKey: "billing_dispute_alert",
    }, supabase);
  } catch (e) {
    console.error("[billing-emails] dispute alert not sent:", (e as Error)?.message ?? e);
  }
}
