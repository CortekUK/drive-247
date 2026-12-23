// feat-024 spec 08: every customer has a login, and is told how to use it.
//
// One place makes the login, gives it a temporary password and emails it. Used by:
//   customer-login                staff add a customer, or press "Send sign-in details"
//   submit-customer-registration  the invite link
//
// Somebody who books on the website is not here: once they have paid, `simple-booking` makes their
// login and emails a code, and entering it signs them in with their email already confirmed.
//
// Two marks are kept on the login itself (Supabase auth), not in a table:
//   user_metadata.temporary_password  they still use the password we made. Only shows a banner.
//   app_metadata.email_check          they typed this email themselves, so the customer portal
//                                     asks for a code from the inbox first. Only the server can
//                                     change app_metadata, so it cannot be skipped from a browser.
//
// The temporary password is only ever in the email: never returned, stored or logged.

import { bookingSiteOrigin } from './booking-site-origin.ts';
import { temporaryPassword } from './temporary-password.ts';
import {
  emailBodyToPlainText,
  escapeEmailHtml,
  renderNotificationEmailHtml,
} from './notification-email-layout-v2.ts';
import { sendResendEmail } from './resend-service.ts';

/** Who typed the email. Staff: it counts as checked. The customer: they confirm it with a code. */
export type AccountSource = 'staff' | 'invite';

export interface AccountResult {
  sent: boolean;
  /** The address the email went to. */
  to?: string;
  /** Why nothing was sent. */
  reason?: 'no_email' | 'not_found' | 'blocked' | 'has_account' | 'other_email' | 'login_failed' | 'email_failed';
}

// deno-lint-ignore no-explicit-any
type Db = any;

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

async function findLogin(db: Db, email: string) {
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const users = data?.users ?? [];
    const hit = users.find((u: { email?: string }) => (u.email ?? '').toLowerCase() === email);
    if (hit) return hit;
    if (users.length < 1000) return null;
  }
  return null;
}

/**
 * May we set a new password on this login? Only while it is nobody's in use: never a staff login,
 * and never one somebody has signed in to with a password of their own.
 */
async function mayResetPassword(db: Db, login: Db): Promise<boolean> {
  const { count: staff, error: staffError } = await db
    .from('app_users').select('id', { count: 'exact', head: true }).eq('auth_user_id', login.id);
  if (staffError || (staff ?? 0) > 0) return false;
  return !login.last_sign_in_at || login.user_metadata?.temporary_password === true;
}

async function loadCompany(db: Db, tenantId: string) {
  const { data, error } = await db
    .from('tenants')
    .select('slug, company_name, logo_url, primary_color, accent_color, contact_email, admin_email, contact_phone, phone')
    .eq('id', tenantId)
    .single();
  if (error || !data?.slug) throw new Error(`company not found: ${error?.message ?? tenantId}`);
  return {
    slug: data.slug as string,
    name: text(data.company_name) ?? 'Drive 247',
    contactEmail: text(data.contact_email) ?? text(data.admin_email),
    brand: {
      companyName: text(data.company_name) ?? 'Drive 247',
      logoUrl: text(data.logo_url),
      primaryColor: text(data.primary_color),
      accentColor: text(data.accent_color),
      contactEmail: text(data.contact_email) ?? text(data.admin_email),
      contactPhone: text(data.contact_phone) ?? text(data.phone),
    },
  };
}

const firstName = (name: unknown) => escapeEmailHtml((text(name) ?? '').split(/\s+/)[0] || 'there');

/** The email with their sign-in details. `password` is null for a login they already use. */
export function accountEmail(input: {
  source: AccountSource;
  company: string;
  name: unknown;
  email: string;
  password: string | null;
  signInUrl: string;
}): { subject: string; preheader: string; bodyHtml: string } {
  const company = escapeEmailHtml(input.company);
  const why = {
    staff: `You have been added as a customer by <strong>${company}</strong>.`,
    invite: `Thanks for registering with <strong>${company}</strong>. Your account is ready.`,
  }[input.source];
  const details = input.password
    ? `<p><strong>Email:</strong> ${escapeEmailHtml(input.email)}<br><strong>Temporary password:</strong> ${escapeEmailHtml(input.password)}</p>`
    : `<p><strong>Email:</strong> ${escapeEmailHtml(input.email)}</p>
<p>You already have a login with this email, so use the password you already have. If you forgot it, or never made one, press "Forgot password?" on the sign-in page.</p>`;
  const after = !input.password
    ? ''
    : input.source === 'staff'
      ? '<p>You can change this password once you are signed in.</p>'
      : '<p>The first time you sign in, we may email you a code to confirm this address. You can change the password after that.</p>';
  return {
    subject: `Your ${input.company} account`,
    preheader: 'How to sign in to your account.',
    bodyHtml: `
<p>Hi ${firstName(input.name)},</p>
<p>${why} Sign in to see your rentals, documents and messages.</p>
${details}
<p><a data-email-button="" href="${escapeEmailHtml(input.signInUrl)}">Sign in</a></p>
${after}
<p>If you weren't expecting this, you can ignore this email.</p>`,
  };
}

/** The email a customer gets when the company blocks them. The staff's reason is never in it. */
export function blockedEmail(input: { company: string; name: unknown; contactEmail: string | null }) {
  const company = escapeEmailHtml(input.company);
  const contact = input.contactEmail ? escapeEmailHtml(input.contactEmail) : null;
  return {
    subject: `Your ${input.company} account has been restricted`,
    preheader: `${input.company} has restricted your account.`,
    bodyHtml: `
<p>Hi ${firstName(input.name)},</p>
<p><strong>${company}</strong> has restricted your account. You can't sign in or make a booking with them for now.</p>
<p>If you have a question, or think this is a mistake, please contact ${company} directly${contact ? ` at <a href="mailto:${contact}">${contact}</a>` : ''}.</p>`,
  };
}

async function send(
  db: Db,
  tenantId: string,
  company: Awaited<ReturnType<typeof loadCompany>>,
  to: string,
  mail: { subject: string; preheader: string; bodyHtml: string },
  key: string,
): Promise<boolean> {
  const result = await sendResendEmail({
    to,
    subject: mail.subject,
    html: renderNotificationEmailHtml({ bodyHtml: mail.bodyHtml, brand: company.brand, preheader: mail.preheader }),
    text: emailBodyToPlainText(mail.bodyHtml),
    replyTo: company.contactEmail ?? undefined,
    tenantId,
    source: 'customer-login',
    notificationKey: key,
  }, db);
  return result.success;
}

/**
 * Give this customer a login at this company and email them how to sign in.
 * `onlyIfMissing`: do nothing when they already have one (a customer made from a lead or an enquiry).
 */
export async function giveCustomerAccount(db: Db, input: {
  customerId: string;
  tenantId: string;
  source: AccountSource;
  origin: string | null;
  onlyIfMissing?: boolean;
}): Promise<AccountResult> {
  const { data: customer } = await db
    .from('customers').select('id, name, email, is_blocked')
    .eq('id', input.customerId).eq('tenant_id', input.tenantId).maybeSingle();
  if (!customer) return { sent: false, reason: 'not_found' };
  const email = (customer.email ?? '').trim().toLowerCase();
  if (!email) return { sent: false, reason: 'no_email' };
  if (customer.is_blocked) return { sent: false, reason: 'blocked' };

  const { data: link, error: linkReadError } = await db
    .from('customer_users').select('id, auth_user_id')
    .eq('customer_id', customer.id).eq('tenant_id', input.tenantId).maybeSingle();
  if (linkReadError) throw linkReadError;
  if (link && input.onlyIfMissing) return { sent: false, reason: 'has_account' };

  // deno-lint-ignore no-explicit-any
  let login: any = null;
  let linked = false;
  if (link) {
    const { data } = await db.auth.admin.getUserById(link.auth_user_id);
    login = data?.user ?? null;
    linked = !!login;
    if (login && (login.email ?? '').toLowerCase() !== email) {
      // Staff corrected the address. A login nobody has used yet moves to the new one; a login in
      // use keeps its own, which only its owner may change.
      if (login.last_sign_in_at) return { sent: false, reason: 'other_email', to: login.email };
      const { error } = await db.from('customer_users').delete().eq('id', link.id);
      if (error) throw error;
      login = null;
      linked = false;
    }
  }
  if (!login) login = await findLogin(db, email);

  const selfTyped = input.source === 'invite';
  let password: string | null = temporaryPassword();
  if (!login) {
    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: text(customer.name) ?? email.split('@')[0], type: 'customer', temporary_password: true },
      app_metadata: { email_check: selfTyped },
    });
    if (error || !data?.user) {
      console.error('[customer-login] login not created:', error?.message);
      return { sent: false, reason: 'login_failed' };
    }
    login = data.user;
  } else if (await mayResetPassword(db, login)) {
    const { error } = await db.auth.admin.updateUserById(login.id, {
      password,
      email_confirm: true,
      user_metadata: { ...(login.user_metadata ?? {}), temporary_password: true },
      // A check still waiting stays waiting: sending the details again must not skip it.
      app_metadata: { ...(login.app_metadata ?? {}), email_check: selfTyped || login.app_metadata?.email_check === true },
    });
    if (error) {
      console.error('[customer-login] password not set:', error.message);
      return { sent: false, reason: 'login_failed' };
    }
  } else {
    password = null;
  }

  if (!linked) {
    const { error } = await db.from('customer_users').insert({
      auth_user_id: login.id,
      customer_id: customer.id,
      tenant_id: input.tenantId,
      email_verified: !selfTyped,
      email_verified_at: selfTyped ? null : new Date().toISOString(),
    });
    if (error) {
      console.error('[customer-login] login not linked:', error.message);
      return { sent: false, reason: 'login_failed' };
    }
  }

  const company = await loadCompany(db, input.tenantId);
  const sent = await send(db, input.tenantId, company, email, accountEmail({
    source: input.source,
    company: company.name,
    name: customer.name,
    email,
    password,
    signInUrl: `${bookingSiteOrigin(input.origin, company.slug)}/login`,
  }), 'customer_account_ready');
  return sent ? { sent: true, to: email } : { sent: false, reason: 'email_failed', to: email };
}

/** Tell a customer who was just blocked. Only straight after the block, so it cannot be repeated at will. */
export async function sendBlockedNotice(db: Db, input: { customerId: string; tenantId: string }): Promise<AccountResult> {
  const { data: customer } = await db
    .from('customers').select('name, email, is_blocked, blocked_at')
    .eq('id', input.customerId).eq('tenant_id', input.tenantId).maybeSingle();
  if (!customer) return { sent: false, reason: 'not_found' };
  const since = customer.blocked_at ? Date.now() - new Date(customer.blocked_at).getTime() : Infinity;
  if (!customer.is_blocked || since > 10 * 60_000) return { sent: false, reason: 'not_found' };
  const email = (customer.email ?? '').trim().toLowerCase();
  if (!email) return { sent: false, reason: 'no_email' };
  const company = await loadCompany(db, input.tenantId);
  const sent = await send(db, input.tenantId, company, email,
    blockedEmail({ company: company.name, name: customer.name, contactEmail: company.contactEmail }), 'customer_blocked');
  return sent ? { sent: true, to: email } : { sent: false, reason: 'email_failed', to: email };
}
