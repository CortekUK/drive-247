// simple-booking — the server side of the simple booking flow (feat-025).
//
// For every company on the v2 booking site (`onV2Site`); any other is "not found".
// A company takes its money through Stripe or through Square, and only the
// payment steps differ: the card form, and where cover and extras are paid.
//
//   card-setup      { tenant_slug }            what the card form needs before a booking exists
//   send-code       { token }                  6-digit code to the email on a paid booking
//                   { tenant_slug, email }     the same, for "My bookings". Always the same reply.
//   change-email    { token, email }           wrong email typed before paying; then a new code
//   status          { tenant_id, rental_id }   signed in: the steps left on one rental
//   start-id        { tenant_id, rental_id }   signed in: the ID check link
//   cover-prices    { tenant_id, rental_id }   signed in: Bonzah's real price for each cover, nothing bought
//   buy-cover       { tenant_id, rental_id, coverage, details }   signed in: quote, then a checkout page
//   add-extras      { tenant_id, rental_id, extras }   signed in: priced here, put on the bill
//   pay-extras, remove-extras   { tenant_id, rental_id }   signed in: pay for them, or take unpaid ones off
//   request-cancel  { tenant_id, rental_id, refund, reason }   signed in: ask to cancel. Moves no money.
//
// The booking's documents token (booking_document_links, seven days) is the
// proof for the two token actions; a booking number is never enough. The signed
// in actions read the person from their session and the customer from
// `customer_users`. A rental that is not theirs is "not found", never "not allowed".
//
// WHY send-code EXISTS: `custom-auth-email` skips Supabase's `signup` emails, so
// a brand-new address that asks for a code would never get one. The login is
// created here first, then the code goes out as an ordinary sign-in code.
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import {
  getChargePlatformAccount,
  getConnectAccountId,
  getPublishableKeyForAccount,
  getTenantChargeContext,
} from '../_shared/stripe-client.ts';
import { CUSTOMER_ACCOUNT_COLUMNS, getCustomerIdForAccount } from '../_shared/customer-account.ts';
import { klarnaPaidRentals, klarnaSwitchedOn, paymentRules } from '../_shared/klarna.ts';
import { getBonzahSellability } from '../_shared/bonzah-client.ts';
import { requestSite } from '../_shared/lean-tenants.ts';
import { fromV2Link } from '../_shared/v2-link.ts';
import { getTenantNotificationRecipient, sendResendEmail } from '../_shared/resend-service.ts';
import { bookingVerificationState, startFromBooking } from '../_shared/verification/booking.ts';
import { addExtras, buyCover, coverPrices, extrasOwed, payExtras, removeExtras, settleCover, settleExtras, type Outcome } from './addons.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEAD = new Set(['cancelled', 'rejected']);
const VERIFIED = new Set(['verified', 'manually_verified', 'approved']);

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
type Sb = SupabaseClient;

const reply = (body: Row, status = 200) => {
  const response = jsonResponse(body, status);
  response.headers.set('Cache-Control', 'no-store');
  return response;
};
const refuse = (status: number, code: string, error: string) => reply({ ok: false, code, error }, status);
const NOT_FOUND = () => refuse(404, 'not_found', 'We could not find that booking.');
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const likeExact = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`);
const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Is this company on the v2 booking site? The same rule the site itself goes by
 * (`tenantGetsV2Site` in apps/booking/src/lib/booking-design.ts): every v2 portal,
 * except a company with a custom site of its own.
 */
const onV2Site = (tenant: Row): boolean =>
  tenant.slug === 'northwind'
  || (tenant.portal_experience === 'v2' && !(tenant.booking_v2_enabled && tenant.custom_site_eligible));

/**
 * The company, when the simple booking is on for it.
 *
 * A company still on v1 has it too in two cases (Ghulam, 18 Dec 2026): the
 * request comes from its own v2 link (`v2-<slug>…`), or it is about a rental
 * that was made the v2 way (it has a payment plan, feat-033). The row handed
 * back then reads as v2, so everything further down treats this request as v2.
 */
async function tenantBy(sb: Sb, column: 'id' | 'slug', value: string, req: Request, rentalId?: string | null): Promise<Row | null> {
  const { data, error } = await sb.from('tenants').select('*').eq(column, value).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (onV2Site(data)) return data;
  if (fromV2Link(requestSite(req), data.slug)) return { ...data, portal_experience: 'v2' };
  if (rentalId) {
    const { data: plan } = await sb.from('rental_payment_plans').select('rental_id').eq('rental_id', rentalId).eq('tenant_id', data.id).maybeSingle();
    if (plan) return { ...data, portal_experience: 'v2' };
  }
  return null;
}

/** The booking a documents token opens, with its customer. Null when the link is dead. */
async function bookingByToken(sb: Sb, token: string, req: Request) {
  if (!token) return null;
  const { data: link } = await sb.from('booking_document_links').select('rental_id, expires_at').eq('token', token).maybeSingle();
  if (!link || new Date(link.expires_at).getTime() <= Date.now()) return null;
  const { data: rental } = await sb
    .from('rentals')
    .select('id, tenant_id, customer_id, status, customer:customers(id, email, name)')
    .eq('id', link.rental_id)
    .maybeSingle();
  if (!rental?.customer_id || DEAD.has(String(rental.status).toLowerCase())) return null;
  const tenant = await tenantBy(sb, 'id', rental.tenant_id, req, rental.id);
  return tenant ? { rental: rental as Row, customer: (rental as Row).customer as Row, tenant } : null;
}

/**
 * Where the code email says it came from. The page's own address when it is one
 * of this company's, because only an address on the auth allow list keeps the
 * `otp=1` mark that asks for a code instead of a link.
 */
function codeOrigin(slug: string, req: Request): string {
  try {
    const url = new URL(req.headers.get('origin') ?? '');
    const host = url.hostname.toLowerCase();
    // The company's own address, or its v2 link (v2-<slug>…).
    if (new RegExp(`^(?:v2-)?${slug}\\.((?:staging|ray\\d{1,2})\\.)?drive-247\\.com$`).test(host) && url.protocol === 'https:') return url.origin;
    if (host === 'localhost' || host === `${slug}.localhost` || host === `v2-${slug}.localhost`) return url.origin;
  } catch {
    // no usable origin
  }
  return `https://${slug}.drive-247.com`;
}

/** The company's own site, for coming back to after paying. Its own domain when that is where they are. */
function siteOrigin(tenant: Row, req: Request): string {
  const own = text(tenant.custom_booking_domain).toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  try {
    const url = new URL(req.headers.get('origin') ?? '');
    const host = url.hostname.toLowerCase();
    if (own && url.protocol === 'https:' && host.replace(/^www\./, '') === own.replace(/^www\./, '')) return url.origin;
  } catch {
    // no usable origin
  }
  return codeOrigin(tenant.slug, req);
}

/** Make sure the address can sign in, then email it a six-digit code. */
async function sendCode(sb: Sb, tenant: Row, email: string, req: Request): Promise<'sent' | 'too_soon' | 'failed'> {
  // An existing login answers "already registered", which is the normal case.
  const { error: createError } = await sb.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { tenant_id: tenant.id, tenant_slug: tenant.slug },
  });
  if (createError && !/already|exist/i.test(createError.message)) {
    console.error('[simple-booking] login not created:', createError.message);
    return 'failed';
  }
  const publicClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await publicClient.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${codeOrigin(tenant.slug, req)}/?otp=1` },
  });
  if (!error) return 'sent';
  // "You can only request this after 42 seconds": the last code is minutes old and still works.
  // The hourly limit is also a 429, but then nothing was sent, and the page must say so.
  if (/\bseconds?\b/i.test(error.message)) return 'too_soon';
  console.error('[simple-booking] code not sent:', error.message);
  return 'failed';
}

const codeReply = (outcome: 'sent' | 'too_soon' | 'failed', email: string) =>
  outcome === 'failed'
    ? refuse(502, 'not_sent', 'We could not send the code just now. Try again in a moment.')
    : reply({ ok: true, email, tooSoon: outcome === 'too_soon' });

async function changeEmail(sb: Sb, token: string, nextEmail: string, req: Request): Promise<Response> {
  const booking = await bookingByToken(sb, token, req);
  if (!booking) return NOT_FOUND();
  const { rental, customer, tenant } = booking;
  const current = text(customer.email).toLowerCase();
  if (nextEmail === current) return codeReply(await sendCode(sb, tenant, nextEmail, req), nextEmail);

  // Only while nobody has proved this email. After that, changes are made signed in.
  const { data: login } = await sb.from('customer_users').select('id').eq('customer_id', customer.id).limit(1).maybeSingle();
  if (login) return refuse(409, 'confirmed', 'This email is already confirmed. Sign in to change it.');

  const [{ data: globally }, { data: locally }, { data: others }] = await Promise.all([
    sb.from('global_blacklist').select('id, is_whitelisted').eq('email', nextEmail).maybeSingle(),
    sb.from('blocked_identities').select('id').eq('tenant_id', tenant.id).eq('identity_number', nextEmail).eq('is_active', true).limit(1).maybeSingle(),
    sb.from('customers').select('id, is_blocked').eq('tenant_id', tenant.id).ilike('email', likeExact(nextEmail)).limit(2),
  ]);
  const other = (others ?? []).find((row) => row.id !== customer.id) ?? null;
  if ((globally && !globally.is_whitelisted) || locally || other?.is_blocked) {
    return refuse(403, 'blocked', 'We cannot use that email. Please contact the rental company.');
  }
  const { data: theirs, error: theirsError } = await sb.from('rentals').select('id, status, payment_status, created_at').eq('customer_id', customer.id).neq('id', rental.id);
  if (theirsError) throw theirsError;
  // A declined card leaves an unpaid, cancelled draft behind. That is this same person, minutes ago.
  const otherBookings = (theirs ?? []).filter((row) =>
    !(DEAD.has(String(row.status).toLowerCase()) && String(row.payment_status ?? 'pending').toLowerCase() === 'pending'
      && Date.now() - Date.parse(row.created_at) < 24 * 3_600_000));

  /*
    The new email already has bookings here, or the record this booking hangs on
    has others of its own: the booking has to move between two customers, and that
    must be one database step. Until it exists the booking stays where it is and
    the company is the way through, which is safer than half a move.
  */
  if (other || otherBookings.length > 0) {
    return refuse(409, 'needs_company', 'We could not change it here. Please contact the rental company and they will move your booking.');
  }
  const { error } = await sb.from('customers').update({ email: nextEmail }).eq('id', customer.id).eq('tenant_id', tenant.id);
  if (error) throw error;
  console.log('[simple-booking] email corrected on', rental.id);
  return codeReply(await sendCode(sb, tenant, nextEmail, req), nextEmail);
}

/* ─────────────────────────────── signed in ──────────────────────────────── */

/** The person's own rental at this company, or the refusal to send back. */
async function ownRental(sb: Sb, req: Request, body: Row) {
  const tenantId = text(body.tenant_id);
  const rentalId = text(body.rental_id);
  if (!UUID_RE.test(tenantId) || !UUID_RE.test(rentalId)) return { fail: refuse(400, 'bad_request', 'The request could not be read.') };
  const token = /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '')?.[1]?.trim();
  const { data: userData } = token ? await sb.auth.getUser(token) : { data: { user: null } };
  if (!userData.user) return { fail: refuse(401, 'signed_out', 'Sign in to continue.') };
  const tenant = await tenantBy(sb, 'id', tenantId, req, rentalId);
  if (!tenant) return { fail: NOT_FOUND() };
  const { data: link } = await sb.from('customer_users').select('customer_id').eq('auth_user_id', userData.user.id).eq('tenant_id', tenantId).maybeSingle();
  if (!link?.customer_id) return { fail: NOT_FOUND() };
  const { data: rental } = await sb
    .from('rentals')
    .select('*, customer:customers(id, name, email, is_blocked, identity_verification_status, licence_expiry_date), vehicle:vehicles(make, model, year)')
    .eq('id', rentalId)
    .eq('customer_id', link.customer_id)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (!rental || rental.customer?.is_blocked) return { fail: NOT_FOUND() };
  return { tenant, rental: rental as Row, customer: rental.customer as Row };
}

/** A rental of the company this person works for, read only. */
async function staffRental(sb: Sb, req: Request, body: Row) {
  const tenantId = text(body.tenant_id);
  const rentalId = text(body.rental_id);
  if (!UUID_RE.test(tenantId) || !UUID_RE.test(rentalId)) return { fail: refuse(400, 'bad_request', 'The request could not be read.') };
  const token = /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '')?.[1]?.trim();
  const { data: userData } = token ? await sb.auth.getUser(token) : { data: { user: null } };
  if (!userData.user) return { fail: refuse(401, 'signed_out', 'Sign in to continue.') };
  const { data: person } = await sb.from('app_users').select('tenant_id, is_active, is_super_admin').eq('auth_user_id', userData.user.id).maybeSingle();
  if (!person || person.is_active === false || (person.is_super_admin !== true && person.tenant_id !== tenantId)) return { fail: NOT_FOUND() };
  const tenant = await tenantBy(sb, 'id', tenantId, req, rentalId);
  if (!tenant) return { fail: NOT_FOUND() };
  const { data: rental } = await sb
    .from('rentals')
    .select('*, customer:customers(id, name, email, identity_verification_status, licence_expiry_date)')
    .eq('id', rentalId)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (!rental?.customer) return { fail: NOT_FOUND() };
  return { tenant, rental: rental as Row, customer: rental.customer as Row };
}

type StepState = 'todo' | 'checking' | 'done' | 'failed' | 'locked';

/** The steps left on a rental, in the one order they can be done in. */
/**
 * A rental paid with Klarna has no card for the deposit or anything that comes
 * up later, so it asks for one. Null on every other rental: no such step.
 */
async function cardStep(sb: Sb, tenant: Row, rental: Row, customer: Row): Promise<StepState | null> {
  if ((await klarnaPaidRentals(sb, { tenantId: tenant.id, rentalId: rental.id })).length === 0) return null;
  try {
    const { stripe, stripeOptions, platformAccount, connectAccountId } = await getTenantChargeContext(sb, tenant.id);
    const { data: row } = await sb.from('customers').select(`id, ${CUSTOMER_ACCOUNT_COLUMNS}`).eq('id', customer.id).maybeSingle();
    if (!row) return 'todo';
    const stripeCustomerId = await getCustomerIdForAccount({
      supabase: sb, stripe, account: platformAccount, stripeAccount: connectAccountId, customerRowId: customer.id, customer: row,
    });
    if (!stripeCustomerId) return 'todo';
    const cards = await stripe.paymentMethods.list({ customer: stripeCustomerId, type: 'card', limit: 1 }, stripeOptions);
    return cards.data.length > 0 ? 'done' : 'todo';
  } catch (error) {
    console.error('[simple-booking] could not read the saved cards:', error instanceof Error ? error.message : error);
    return 'todo';
  }
}

async function stepsFor(sb: Sb, tenant: Row, rental: Row, customer: Row) {
  const [verification, { data: agreements }, { data: policies }, { data: found }, { count: extrasCount }, card] = await Promise.all([
    bookingVerificationState(sb, tenant, customer.id),
    sb.from('rental_agreements').select('id, document_status, agreement_type, created_at').eq('rental_id', rental.id).order('created_at', { ascending: false }),
    sb.from('bonzah_insurance_policies').select('id, status, policy_no, premium_amount').eq('rental_id', rental.id).order('created_at', { ascending: false }),
    sb.from('booking_document_links').select('id, token, expires_at, identity_status').eq('rental_id', rental.id).maybeSingle(),
    sb.from('rental_extras').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id).eq('is_active', true),
    cardStep(sb, tenant, rental, customer),
  ]);

  // A rental staff made in the company portal never went through the online
  // payment, which is what makes this link, so its renter could not send their
  // own insurance ("We could not open the upload here", R-542a5a, 17 Dec 2026).
  // They are signed in as the owner, so the link is made now, the same way.
  let link = found;
  if (!link) {
    const token = `${crypto.randomUUID()}-${Date.now().toString(36)}`;
    await sb.from('booking_document_links').upsert(
      { tenant_id: tenant.id, rental_id: rental.id, token, expires_at: new Date(Date.now() + 7 * 24 * 3_600_000).toISOString(), updated_at: new Date().toISOString() },
      { onConflict: 'rental_id', ignoreDuplicates: true },
    );
    ({ data: link } = await sb.from('booking_document_links').select('id, token, expires_at, identity_status').eq('rental_id', rental.id).maybeSingle());
  }

  // They are signed in as the owner, so a link about to run out is renewed, not refused.
  if (link && new Date(link.expires_at).getTime() < Date.now() + 24 * 3_600_000) {
    await sb.from('booking_document_links').update({ expires_at: new Date(Date.now() + 7 * 24 * 3_600_000).toISOString() }).eq('id', link.id);
  }

  // ID. Left out when the company does not ask for it or has waived it here.
  const idNeeded = tenant.require_identity_verification !== false && rental.id_verification_waived !== true;
  const standing = verification.enabled ? verification.standing : null;
  const licenceEndsFirst = !!customer.licence_expiry_date && !!rental.end_date && String(customer.licence_expiry_date) < String(rental.end_date);
  let id: StepState = 'todo';
  if ((standing === 'verified' || (!verification.enabled && VERIFIED.has(String(customer.identity_verification_status ?? '')))) && !licenceEndsFirst) id = 'done';
  else if (standing === 'under_review') id = 'checking';
  else if (standing === 'failed') id = 'failed';
  else if (!verification.enabled && !licenceEndsFirst) {
    // Companies still on the first ID check: its answer is on the customer, and
    // "sent, not read yet" is on the booking's own link.
    const answer = String(customer.identity_verification_status ?? '').toLowerCase();
    if (answer === 'rejected' || answer === 'failed') id = 'failed';
    else if (answer === 'review' || answer === 'in_review' || link?.identity_status === 'submitted') id = 'checking';
  }

  // Protection. Their own document, or cover bought here.
  const insurance = String(rental.insurance_status ?? '').toLowerCase();
  const policy = (policies ?? [])[0] ?? null;
  const policyStatus = String(policy?.status ?? '').toLowerCase();
  let protection: StepState = 'todo';
  const coverPaid = await settleCover(sb, tenant, rental, policyStatus === 'active');
  await settleExtras(sb, tenant, rental.id);
  if (policyStatus === 'active' || insurance === 'verified' || insurance === 'bonzah') protection = 'done';
  else if (coverPaid || insurance === 'uploaded') protection = 'checking';
  else if (insurance === 'rejected') protection = 'failed';

  // The agreement, last: it has to name the right driver and cover.
  const original = (agreements ?? []).find((row) => row.agreement_type !== 'extension') ?? null;
  const signed = ['signed', 'completed'].includes(String(original?.document_status ?? rental.document_status ?? '').toLowerCase());
  let agreement: StepState = signed ? 'done' : 'todo';

  const passed = (state: StepState) => state === 'done' || state === 'checking';
  if (!signed && idNeeded && !passed(id)) protection = passed(protection) ? protection : 'locked';
  if (!signed && ((idNeeded && !passed(id)) || !passed(protection))) agreement = 'locked';

  return {
    steps: [
      ...(idNeeded ? [{ key: 'id', state: id }] : []),
      { key: 'protection', state: protection },
      { key: 'agreement', state: agreement },
      ...(card ? [{ key: 'card', state: card }] : []),
    ],
    agreementId: original?.id ?? null,
    documentsToken: link?.token ?? null,
    sellsCover: (await getBonzahSellability(sb, tenant.id)).sellable,
    coverPaid,
    hasExtras: (extrasCount ?? 0) > 0,
    extras: await extrasOwed(sb, rental.id),
    paid: ['fulfilled', 'paid'].includes(String(rental.payment_status ?? '').toLowerCase()),
    approved: String(rental.approval_status ?? '').toLowerCase() === 'approved',
    cancelled: DEAD.has(String(rental.status ?? '').toLowerCase()),
    cancelRequested: rental.cancellation_requested === true,
    canCancel: !hasStarted(rental, tenant),
    company: tenant.company_name ?? tenant.app_name ?? null,
    companyPhone: tenant.contact_phone ?? tenant.phone ?? null,
  };
}

/** Has the pickup moment gone by, on the company's own clock? */
function hasStarted(rental: Row, tenant: Row): boolean {
  const status = String(rental.status ?? '').toLowerCase();
  if (['active', 'completed', 'closed', 'ended', 'returned', 'on rent'].includes(status)) return true;
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: tenant.timezone || 'America/Chicago', dateStyle: 'short', timeStyle: 'short',
  }).format(new Date()); // "2026-12-12 09:30"
  return parts >= `${rental.start_date} ${String(rental.pickup_time ?? '23:59').slice(0, 5)}`;
}

async function requestCancel(sb: Sb, tenant: Row, rental: Row, customer: Row, body: Row): Promise<Response> {
  if (DEAD.has(String(rental.status ?? '').toLowerCase())) return refuse(409, 'cancelled', 'This booking is already cancelled.');
  if (hasStarted(rental, tenant)) return refuse(409, 'started', 'This rental has already started. Message the company instead.');
  if (rental.cancellation_requested === true) return reply({ ok: true, already: true });

  const refund = body.refund === true;
  const reason = text(body.reason).slice(0, 500);
  const note = [refund ? 'Wants a refund.' : 'No refund asked for.', reason].filter(Boolean).join(' ');
  const { data: updated, error } = await sb
    .from('rentals')
    .update({ cancellation_requested: true, cancellation_reason: note, updated_at: new Date().toISOString() })
    .eq('id', rental.id)
    .not('status', 'in', '(Cancelled,Rejected)')
    .select('id');
  if (error) throw error;
  if (!updated?.length) return refuse(409, 'cancelled', 'This booking is already cancelled.');

  // The request is saved; an email that fails must not tell the customer it was not.
  try {
    const to = await getTenantNotificationRecipient(sb, tenant.id);
    if (to) {
      const car = [rental.vehicle?.year, rental.vehicle?.make, rental.vehicle?.model].filter(Boolean).join(' ');
      await sendResendEmail({
        to,
        tenantId: tenant.id,
        subject: `Cancellation requested: ${rental.rental_number ?? 'booking'}`,
        html:
          `<p><strong>${escapeHtml(customer.name ?? 'A customer')}</strong> asked to cancel booking ${escapeHtml(rental.rental_number ?? '')}.</p>` +
          `<p>${escapeHtml(car)}, ${escapeHtml(String(rental.start_date))} to ${escapeHtml(String(rental.end_date ?? ''))}</p>` +
          `<p>Refund: ${refund ? 'yes, they asked for one' : 'not asked for'}</p>` +
          (reason ? `<p>Reason: ${escapeHtml(reason)}</p>` : '') +
          '<p>Nothing has been cancelled or refunded yet. Open the rental in your portal to answer.</p>',
      }, sb);
    }
  } catch (cause) {
    console.error('[simple-booking] company email not sent:', cause instanceof Error ? cause.message : cause);
  }
  return reply({ ok: true, already: false });
}

/** Cover and extras: only on a live, paid booking whose trip has not begun. */
async function changeRental(sb: Sb, tenant: Row, rental: Row, customer: Row, body: Row, req: Request): Promise<Response> {
  const steps = await stepsFor(sb, tenant, rental, customer);
  if (steps.cancelled || !steps.paid) return refuse(409, 'not_active', 'This booking cannot be changed.');
  const origin = siteOrigin(tenant, req);
  let outcome: Outcome;
  if (body.action === 'buy-cover') {
    if (hasStarted(rental, tenant)) return refuse(409, 'started', 'This rental has already started, so cover can no longer be added.');
    const protection = steps.steps.find((step) => step.key === 'protection')?.state;
    if (protection === 'locked') return refuse(409, 'id_first', 'Verify your ID first.');
    if (protection === 'done' || protection === 'checking') return refuse(409, 'has_cover', 'This booking already has insurance.');
    outcome = await buyCover(sb, tenant, rental, customer, body, origin);
  } else if (body.action === 'add-extras') {
    if (['completed', 'closed', 'ended', 'returned'].includes(String(rental.status ?? '').toLowerCase())) return refuse(409, 'ended', 'This rental has ended.');
    // Extras are added before pickup (the page says so). Once the car is handed
    // over (Active) or the pickup time has passed, staff add them instead.
    if (hasStarted(rental, tenant)) return refuse(409, 'started', 'This rental has already started, so extras can no longer be added here. Message the company to add one.');
    outcome = await addExtras(sb, tenant, rental, body);
  } else if (body.action === 'pay-extras') {
    outcome = await payExtras(sb, tenant, rental, customer, origin);
  } else {
    outcome = await removeExtras(sb, tenant, rental);
  }
  if (outcome.ok) return reply({ ok: true, ...outcome.body });
  return reply({ ok: false, code: outcome.code, error: outcome.error, ...(outcome.extra ?? {}) }, outcome.status);
}

Deno.serve(async (req: Request) => {
  const preflight = handleCors(req);
  if (preflight) return preflight;
  if (req.method !== 'POST') return refuse(405, 'method', 'Use POST.');

  let body: Row;
  try {
    body = await req.json();
  } catch {
    return refuse(400, 'bad_request', 'The request could not be read.');
  }
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return refuse(503, 'not_set_up', 'This is not set up yet.');
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    switch (body?.action) {
      case 'card-setup': {
        const tenant = await tenantBy(sb, 'slug', text(body.tenant_slug), req);
        if (!tenant) return NOT_FOUND();
        if (tenant.payment_provider === 'square') {
          // Both ids are public by design; the function that reads them never
          // touches the company's Square key.
          const answer = await fetch(`${url}/functions/v1/get-square-config`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
            body: JSON.stringify({ tenantId: tenant.id }),
          });
          const square = await answer.json().catch(() => ({}));
          if (!answer.ok || !square.applicationId || !square.locationId) {
            console.error('[simple-booking] Square not ready for', tenant.slug, answer.status, square.error ?? '');
            return refuse(503, 'not_set_up', 'This company cannot take card payments online yet. Please contact them to book.');
          }
          return reply({
            ok: true,
            provider: 'square',
            applicationId: square.applicationId,
            locationId: square.locationId,
            mode: square.mode === 'live' ? 'live' : 'test',
            currency: String(square.currency ?? 'USD').toLowerCase(),
          });
        }
        const provider = 'stripe';
        const account = getChargePlatformAccount(tenant);
        const mode = tenant.stripe_mode === 'live' ? 'live' : 'test';
        const publishableKey = getPublishableKeyForAccount(account, mode);
        if (!publishableKey) return refuse(503, 'not_set_up', 'This company cannot take card payments online yet. Please contact them to book.');
        // feat-033: a booking paid in parts is never offered Klarna, which pays a whole bill at once.
        const withKlarna = klarnaSwitchedOn(tenant) && body.split !== true;
        const rules = paymentRules(withKlarna);
        return reply({
          ok: true,
          provider,
          publishableKey,
          connectAccountId: getConnectAccountId(tenant as Parameters<typeof getConnectAccountId>[0]) ?? null,
          currency: String(tenant.currency_code ?? 'USD').toLowerCase(),
          // Paid in full: the company's switch is the whole answer. The form must
          // be drawn with exactly these rules.
          klarna: withKlarna,
          methodRules: rules.id,
          elements: rules.elements,
        });
      }
      case 'send-code': {
        if (text(body.token)) {
          const booking = await bookingByToken(sb, text(body.token), req);
          if (!booking) return NOT_FOUND();
          const email = text(booking.customer.email).toLowerCase();
          return codeReply(await sendCode(sb, booking.tenant, email, req), email);
        }
        const email = text(body.email).toLowerCase();
        const tenant = await tenantBy(sb, 'slug', text(body.tenant_slug), req);
        if (!tenant || !EMAIL_RE.test(email)) return refuse(400, 'bad_request', 'Enter your email address.');
        const { data: known } = await sb.from('customers').select('id').eq('tenant_id', tenant.id).eq('is_blocked', false).ilike('email', likeExact(email)).limit(1);
        // Same words whatever happened: the page must not say who has bookings here.
        if (known?.length) await sendCode(sb, tenant, email, req);
        return reply({ ok: true, email });
      }
      case 'change-email': {
        const email = text(body.email).toLowerCase();
        if (!EMAIL_RE.test(email)) return refuse(400, 'bad_email', 'That does not look like an email address.');
        return await changeEmail(sb, text(body.token), email, req);
      }
      case 'staff-status': {
        const found = await staffRental(sb, req, body);
        if (found.fail) return found.fail;
        const { steps, coverPaid, paid, cancelled, canCancel } = await stepsFor(sb, found.tenant, found.rental, found.customer);
        return reply({ ok: true, steps, coverPaid, paid, cancelled, canCancel });
      }
      case 'status':
      case 'cover-prices':
      case 'start-id':
      case 'buy-cover':
      case 'add-extras':
      case 'pay-extras':
      case 'remove-extras':
      case 'request-cancel': {
        const own = await ownRental(sb, req, body);
        if (own.fail) return own.fail;
        const { tenant, rental, customer } = own;
        if (body.action === 'request-cancel') return await requestCancel(sb, tenant, rental, customer, body);
        if (body.action === 'cover-prices') {
          const priced = await coverPrices(sb, tenant, rental);
          if (priced.ok) return reply({ ok: true, ...priced.body });
          return reply({ ok: false, code: priced.code, error: priced.error }, priced.status);
        }
        if (['buy-cover', 'add-extras', 'pay-extras', 'remove-extras'].includes(body.action)) {
          return await changeRental(sb, tenant, rental, customer, body, req);
        }
        if (body.action === 'start-id') {
          const started = await startFromBooking(sb, {
            tenantId: tenant.id, tenantSlug: tenant.slug, portalExperience: tenant.portal_experience ?? null,
            customDomain: tenant.custom_booking_domain ?? null, customerId: customer.id, req,
          });
          if (started.ok) return reply({ ok: true, link: started.link });
          if (started.error === 'not_enabled') {
            // Not on the new ID check yet: the booking's own documents page runs the first one.
            const { data: own } = await sb.from('booking_document_links').select('token').eq('rental_id', rental.id).maybeSingle();
            if (own?.token) return reply({ ok: true, link: `${siteOrigin(tenant, req)}/booking/documents/${own.token}` });
          }
          return refuse(started.status, started.error,
            started.error === 'too_many' ? 'Too many checks were started in the last hour. Try again later.' : 'We could not start the check. Try again in a minute.');
        }
        return reply({ ok: true, ...(await stepsFor(sb, tenant, rental, customer)) });
      }
      default:
        return refuse(400, 'bad_request', 'The request could not be read.');
    }
  } catch (error) {
    console.error('[simple-booking]', body?.action, 'failed:', error instanceof Error ? error.message : JSON.stringify(error));
    return refuse(500, 'failed', 'Something went wrong. Please try again.');
  }
});
