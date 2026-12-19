// =============================================================================
// feat-005 D13 — Drive247's own billing emails to a rental company, as one set
// (brief O4): one layout (renderDrive247Email), one sender, one place.
//
//   (trial ending is feat-010's, sent by customer-management-run)
//   cardFailed       each invoice.payment_failed; firmer from the 3rd attempt; the
//                    last one (no further retry) says access stops and when
//   cancellationApproved   super admin approved a cancellation request
//
// And to the Drive247 team (admin_settings.notification_emails, where Bryan,
// bryan@drive-247.com, is listed; Ghulam, 11 Dec 2026: "when someone misses a
// payment or cancels, notify Bryan"):
//   teamPaymentFailed      each live invoice.payment_failed
//   teamSubscriptionEnded  a live, paying subscription ended with nothing replacing it
//   (a cancellation REQUEST already reaches the same list: notify-cancellation-request)
//
// The receipt stays Stripe's (D13). Every send carries an idempotency key, so a
// webhook Stripe delivers twice never sends the email twice. Nothing here may
// fail the caller: every function returns, logs, and never throws.
// =============================================================================
import { sendResendEmail, getTenantAdminEmail } from "./resend-service.ts";
import { readTenantOnV2ById } from "./lean-tenants.ts";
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

/** The Drive247 team's billing list: admin_settings.notification_emails on the
 *  oldest row, the one admin Settings edits (the table holds several rows). */
// deno-lint-ignore no-explicit-any
async function teamRecipients(supabase: any): Promise<string[]> {
  const { data: settings } = await supabase
    .from("admin_settings").select("notification_emails")
    .order("created_at", { ascending: true }).limit(1).maybeSingle();
  return (settings?.notification_emails ?? []).filter((e: unknown): e is string => typeof e === "string" && e.includes("@"));
}

/** What the team needs to pick up the phone: name, contact, and the admin link. */
// deno-lint-ignore no-explicit-any
async function companyForTeam(supabase: any, tenantId: string): Promise<{ company: string; email: string | null; phone: string | null; adminUrl: string }> {
  const { data: t } = await supabase
    .from("tenants").select("company_name, slug, contact_email, contact_phone, phone")
    .eq("id", tenantId).maybeSingle();
  const admin = Deno.env.get("ADMIN_APP_URL") || "https://admin.drive-247.com";
  return {
    company: t?.company_name || t?.slug || "A company",
    email: (await getTenantAdminEmail(tenantId, supabase)) || t?.contact_email || null,
    phone: t?.contact_phone || t?.phone || null,
    adminUrl: `${admin}/admin/rentals/${tenantId}`,
  };
}

function contactRows(c: { email: string | null; phone: string | null }): Array<{ label: string; value: string }> {
  return [
    ...(c.email ? [{ label: "Email", value: escapeHtml(c.email) }] : []),
    ...(c.phone ? [{ label: "Phone", value: escapeHtml(c.phone) }] : []),
  ];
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
    // The lock at the last failed try is for v2 companies only (Ghulam, 4 Dec).
    // A v1 company keeps the grace window, and the email it always had.
    const onHold = last && (await readTenantOnV2ById(supabase, tenantId));

    const subject = onHold
      ? `Subscription payment failed: your Drive247 portal and booking site are on hold until ${amount} is paid`
      : last
        ? `Action needed: your Drive247 payment of ${amount} failed — access stops ${stopsAt}`
      : firm
        ? `Reminder: your Drive247 payment of ${amount} is still unpaid`
        : `Your Drive247 payment of ${amount} didn't go through`;
    const intro = last
      ? [
          `We tried your card for the last time and the payment of <strong>${escapeHtml(amount)}</strong> for ${escapeHtml(company)} still didn't go through.`,
          // Ghulam, 3 Dec 2026: after the last try, the portal and the booking
          // site are on hold at once until all dues are paid.
          onHold
            ? `Your Drive247 portal and your booking site are now on hold until it is paid. Pay it and both come back straight away.`
            : `Unless it is paid, access to your Drive247 portal stops on <strong>${escapeHtml(stopsAt)}</strong>. Your booking site keeps working for your renters.`,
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
      preheader: onHold
        ? `Pay ${amount} and your portal and booking site come back straight away.`
        : last ? `Access stops ${stopsAt} unless the payment is made.` : `Pay ${amount} or update your card before ${stopsAt}.`,
      eyebrow: last ? "Final reminder" : firm ? "Reminder" : "Payment failed",
      title: onHold ? "Subscription payment failed" : last ? "Your payment is still unpaid" : "Your payment didn't go through",
      intro,
      details: { rows: [
        { label: "Amount", value: escapeHtml(amount) },
        { label: "Attempt", value: String(attempt) },
        onHold ? { label: "Status", value: "On hold until paid" } : { label: "Pay before", value: escapeHtml(stopsAt) },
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
    const team = await teamRecipients(supabase);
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
    const team = await teamRecipients(supabase);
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

/** A company missed a payment: the team (Bryan) hears on every failed try, so
 *  they can call before access stops. Live mode only: QA's test cards on staging
 *  and the ray sites must not reach Bryan. Once per invoice and try. */
// deno-lint-ignore no-explicit-any
export async function sendTeamPaymentFailedAlert(supabase: any, tenantId: string, invoice: any, livemode: boolean): Promise<void> {
  try {
    if (!livemode) return;
    const team = await teamRecipients(supabase);
    if (!team.length) { console.warn(`[billing-emails] missed payment ${invoice?.id}: no team addresses set in admin_settings`); return; }
    const c = await companyForTeam(supabase, tenantId);
    const amount = money(Number(invoice.amount_due ?? 0), invoice.currency);
    const attempt = Number(invoice.attempt_count ?? 1);
    const last = !invoice.next_payment_attempt;
    const html = renderDrive247Email({
      preheader: `${c.company} missed a payment of ${amount}.`,
      eyebrow: last ? "Missed payment, last try" : "Missed payment",
      title: `${c.company} missed a payment`,
      intro: [
        `We couldn't take <strong>${escapeHtml(amount)}</strong> from ${escapeHtml(c.company)}. Their card was declined.`,
        last
          ? `That was the last automatic try, so their access is now at risk. They have been emailed. Please give them a call.`
          : `Stripe will try again on <strong>${escapeHtml(day(invoice.next_payment_attempt))}</strong>. They have been emailed. A call now usually sorts it.`,
      ],
      details: { rows: [
        { label: "Amount", value: escapeHtml(amount) },
        { label: "Try", value: last ? `${attempt} (the last)` : String(attempt) },
        ...contactRows(c),
      ] },
      cta: { label: "Open the company", href: c.adminUrl },
      ...(invoice.hosted_invoice_url ? { secondaryCta: { label: "Their pay link", href: invoice.hosted_invoice_url } } : {}),
    });
    await sendResendEmail({
      ...DRIVE247_SENDER, to: team, html, tenantId,
      subject: last ? `Missed payment, last try: ${c.company}, ${amount}` : `Missed payment: ${c.company}, ${amount}`,
      idempotencyKey: `billing-team-card-failed-${invoice.id}-${attempt}`,
      source: "subscription-webhook", notificationKey: "billing_team_payment_failed",
    }, supabase);
  } catch (e) {
    console.error("[billing-emails] team missed-payment alert not sent:", (e as Error)?.message ?? e);
  }
}

const ENDED_BECAUSE: Record<string, string> = {
  cancellation_requested: "They cancelled.",
  payment_failed: "Their payment kept failing, so Stripe ended it.",
  payment_disputed: "They disputed a payment.",
};

/** A company's subscription has ended and nothing replaces it: the team (Bryan)
 *  hears once. The caller decides that it was a paying subscription, live, and
 *  the company's last one. */
// deno-lint-ignore no-explicit-any
export async function sendTeamSubscriptionEndedAlert(supabase: any, tenantId: string, subscription: any, planName: string | null): Promise<void> {
  try {
    const team = await teamRecipients(supabase);
    if (!team.length) { console.warn(`[billing-emails] subscription ${subscription?.id} ended: no team addresses set in admin_settings`); return; }
    const c = await companyForTeam(supabase, tenantId);
    const reason = ENDED_BECAUSE[subscription?.cancellation_details?.reason ?? ""] ?? "It was ended in Stripe.";
    const said = [subscription?.cancellation_details?.feedback, subscription?.cancellation_details?.comment]
      .filter((v: unknown): v is string => typeof v === "string" && v.trim() !== "").join(". ");
    const html = renderDrive247Email({
      preheader: `${c.company} is no longer subscribed to Drive247.`,
      eyebrow: "Cancelled",
      title: `${c.company} has cancelled`,
      intro: [
        `The Drive247 subscription for ${escapeHtml(c.company)} has ended. ${escapeHtml(reason)}`,
        said ? `What they told us: &ldquo;${escapeHtml(said.slice(0, 500))}&rdquo;` : `They didn't give a reason.`,
      ],
      details: { rows: [
        ...(planName ? [{ label: "Plan", value: escapeHtml(planName) }] : []),
        { label: "Ended", value: escapeHtml(day(subscription?.ended_at ?? subscription?.canceled_at ?? Math.floor(Date.now() / 1000))) },
        ...contactRows(c),
      ] },
      cta: { label: "Open the company", href: c.adminUrl },
    });
    await sendResendEmail({
      ...DRIVE247_SENDER, to: team, html, tenantId,
      subject: `Cancelled: ${c.company}`,
      idempotencyKey: `billing-team-sub-ended-${subscription.id}`,
      source: "subscription-webhook", notificationKey: "billing_team_subscription_ended",
    }, supabase);
  } catch (e) {
    console.error("[billing-emails] team cancellation alert not sent:", (e as Error)?.message ?? e);
  }
}
