import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { handleCors, jsonResponse, errorResponse } from '../_shared/cors.ts';
import { formatCurrency as sharedFormatCurrency } from '../_shared/format-utils.ts';
import { getBoldSignApiKey, getBoldSignBaseUrl, getTenantBoldSignMode, getBoldSignBrandId } from '../_shared/boldsign-client.ts';
import type { BoldSignMode } from '../_shared/boldsign-client.ts';
import { resolveAgreementMileage } from '../_shared/agreement-mileage.ts';
import { fetchTenantTermsBlock } from '../_shared/agreement-terms.ts';
import { injectAgreementClauses } from '../_shared/agreement-injection.ts';
import { BONZAH_INSURANCE_ADDENDUM_HTML, BONZAH_INSURANCE_ADDENDUM_TEXT } from '../_shared/bonzah-addendum.ts';
import {
  buildRentalTimeFacts,
  buildTimeVariables,
  formatZonedDate,
  removeEmptyTableRows,
  type HandoverRow,
  type RentalTimeFacts,
} from '../_shared/agreement-datetime.ts';
import { readTenantOnV2ById, resolveBoldSignMode } from '../_shared/lean-tenants.ts';

interface CreateDocumentRequest {
  rentalId: string;
  customerEmail?: string;
  customerName?: string;
}

// ============================================================================
// TEMPLATE PROCESSING FUNCTIONS
// ============================================================================

async function getActiveTemplate(supabase: ReturnType<typeof createClient>, tenantId: string, category: string = 'standard'): Promise<string | null> {
  try {
    console.log(`Fetching active ${category} template for tenant:`, tenantId);

    const { data, error } = await supabase
      .from('agreement_templates')
      .select('template_content')
      .eq('tenant_id', tenantId)
      .eq('template_category', category)
      .eq('is_active', true)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // Fallback to standard if no category-specific template
        if (category !== 'standard') {
          console.log(`No active ${category} template, falling back to standard`);
          return getActiveTemplate(supabase, tenantId, 'standard');
        }
        console.log('No active template found, will use default');
        return null;
      }
      console.error('Error fetching template:', error);
      return null;
    }

    console.log(`Found active ${category} template for tenant`);
    return data?.template_content || null;
  } catch (error) {
    console.error('getActiveTemplate error:', error);
    return null;
  }
}

function formatDate(date: string | Date | null): string {
  if (!date) return 'N/A';
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

let _currencyCode = 'USD';
function formatCurrency(amount: number | null): string {
  if (amount === null || amount === undefined) return sharedFormatCurrency(0, _currencyCode);
  return sharedFormatCurrency(amount, _currencyCode);
}

interface InstallmentData {
  plan_type: string;
  total_installable_amount: number;
  number_of_installments: number;
  installment_amount: number;
  upfront_amount: number;
  status: string;
  scheduled_installments: Array<{
    installment_number: number;
    amount: number;
    due_date: string;
    status: string;
  }>;
}

function buildInstallmentScheduleHtml(installment: InstallmentData): string {
  const rows = installment.scheduled_installments
    .sort((a, b) => a.installment_number - b.installment_number)
    .map(si => `<tr><td>Payment ${si.installment_number}</td><td>${formatCurrency(si.amount)}</td><td>${formatDate(si.due_date)}</td></tr>`)
    .join('');

  return `<h2>Payment Schedule</h2>
<p>This rental is set up with an installment payment plan. <strong>You will NOT be charged the full amount upfront.</strong></p>
<table>
<tr><td><strong>Plan Type</strong></td><td>${installment.plan_type.charAt(0).toUpperCase() + installment.plan_type.slice(1)}</td></tr>
<tr><td><strong>Total Rental Amount</strong></td><td>${formatCurrency(installment.total_installable_amount)}</td></tr>
<tr><td><strong>Upfront Amount</strong></td><td>${formatCurrency(installment.upfront_amount)}</td></tr>
<tr><td><strong>Number of Installments</strong></td><td>${installment.number_of_installments}</td></tr>
<tr><td><strong>Per Installment</strong></td><td>${formatCurrency(installment.installment_amount)}</td></tr>
</table>
<h3>Scheduled Payments</h3>
<table>
<tr><th>Payment</th><th>Amount</th><th>Due Date</th></tr>
${rows}
</table>`;
}

function buildInstallmentScheduleText(installment: InstallmentData): string {
  const lines = installment.scheduled_installments
    .sort((a, b) => a.installment_number - b.installment_number)
    .map(si => `  Payment ${si.installment_number}:  ${formatCurrency(si.amount)}  |  Due: ${formatDate(si.due_date)}`)
    .join('\n');

  return `${'─'.repeat(70)}
PAYMENT SCHEDULE
${'─'.repeat(70)}
This rental is set up with an installment payment plan.
You will NOT be charged the full amount upfront.

Plan Type:           ${installment.plan_type.charAt(0).toUpperCase() + installment.plan_type.slice(1)}
Total Rental Amount: ${formatCurrency(installment.total_installable_amount)}
Upfront Amount:      ${formatCurrency(installment.upfront_amount)}
Installments:        ${installment.number_of_installments} x ${formatCurrency(installment.installment_amount)}

Scheduled Payments:
${lines}
`;
}

function processTemplate(
  template: string,
  rental: Record<string, unknown>,
  customer: Record<string, unknown>,
  vehicle: Record<string, unknown>,
  tenant: Record<string, unknown>,
  verification?: Record<string, unknown> | null,
  installment?: InstallmentData | null,
  termsBlock: string = '',
  timeFacts?: RentalTimeFacts,
): string {
  // Collection/return times, and a "today" stamped in the tenant's zone rather
  // than the Deno runtime's (UTC), which put tomorrow's date on every agreement
  // generated after 20:00 Eastern.
  const _times = timeFacts ?? buildRentalTimeFacts(rental as never, tenant as never, []);
  const _todayInTenantZone = formatZonedDate(new Date(), _times.timeZone);
  // Compose full address from separate fields
  const customerAddress = [
    customer?.address_street as string,
    customer?.address_city as string,
    customer?.address_state as string,
    customer?.address_zip as string,
  ].filter(Boolean).join(', ') || (customer?.address as string) || (verification?.address as string) || '';

  // Resolve identity fields: customer table first, then fall back to identity_verifications
  const dob = (customer?.date_of_birth as string) || (verification?.date_of_birth as string) || '';
  const documentNumber = (customer?.license_number as string) || (verification?.document_number as string) || '';
  const documentExpiry = (verification?.document_expiry_date as string) || '';
  const documentType = (verification?.document_type as string) || '';

  // Single resolution, shared with the portal and booking engines.
  const _agreementMileage = resolveAgreementMileage(rental as any, vehicle as any, {
    monthlyTierDays: (tenant?.monthly_tier_days as number) ?? 30,
    currencyCode: (tenant?.currency_code as string) || 'USD',
    distanceUnit: tenant?.distance_unit as string,
  });
  const _termsBlockHtml = termsBlock;

  // Deposit amount + wording, resolved ONCE so the amount variable and the
  // clause below cannot disagree. Precedence matches resolveDepositAmount:
  // per-rental override (an explicit 0 means the operator opted this rental
  // out), then per-vehicle when the tenant is in that mode, then the tenant
  // default. The noun follows the collection model — calling a real charge a
  // "hold" in a document someone signs is wrong.
  const depositIsChargedTenant = (tenant as any)?.deposit_charge_enabled === true;
  const depositNoun = depositIsChargedTenant ? 'deposit' : 'hold';
  const depositOverrideRaw = (rental as any)?.deposit_amount_override;
  // The tenant default applies only while deposits are switched on.
  // `security_deposit_enabled` is the master switch and governs the
  // booking site; a per-rental override still wins ahead of it, which is
  // how a deposit taken on an operator-created rental keeps its clause
  // even while the switch is off (the portal always writes that column,
  // explicitly 0 when no deposit is taken). Without this, a booking made
  // with deposits OFF still had the tenant default written into a signed
  // agreement as a deposit that was never charged.
  const depositsSwitchedOn = (tenant as any)?.security_deposit_enabled !== false;
  const depositResolved = (depositOverrideRaw !== null && depositOverrideRaw !== undefined)
      ? Number(depositOverrideRaw)
      : !depositsSwitchedOn
          ? 0
          : ((!depositIsChargedTenant && (tenant as any)?.deposit_mode === 'per_vehicle')
              ? Number((vehicle as any)?.security_deposit ?? 0)
              : Number((tenant as any)?.global_deposit_amount ?? 0));
  const depositDisplay = depositResolved > 0 ? formatCurrency(depositResolved) : '';

  const variables: Record<string, string> = {
    // Bonzah insurance addendum — insurer-mandated, gated on the tenant flag.
    // Resolves to '' for non-Bonzah tenants so an operator who placed the
    // placeholder by hand and later disconnects Bonzah is left with nothing
    // rather than a stray literal.
    bonzah_insurance_addendum: tenant?.integration_bonzah === true ? BONZAH_INSURANCE_ADDENDUM_HTML : '',
    // Deposit clause wording + amount. This engine had NO deposit variable at all,
    // so a stored template containing {{deposit_amount}} emitted the literal
    // placeholder into a signed PDF. The noun follows the tenant's collection
    // model — calling a real charge a "hold" in a signed document is wrong.
    // Precedence matches resolveDepositAmount: per-rental override (an explicit 0
    // means opted out), then per-vehicle when in that mode, then tenant default.
    deposit_amount: depositDisplay
        ? `${depositDisplay} (refundable ${depositNoun})`
        : `Refundable ${depositNoun} per tenant policy`,
    // Only for charged deposits. Hold tenants keep their existing wording;
    // the placeholder is not injected for them at all. The amount is
    // interpolated directly rather than nested as {{deposit_amount}}, because
    // the substituter is a flat single pass over the variable map — a nested
    // placeholder inserted after its own key was processed would survive as
    // literal text in a signed contract.
    deposit_terms_clause: depositIsChargedTenant && depositResolved > 0
        ? `<h2>Security deposit</h2><p>A refundable security deposit of <strong>${depositDisplay}</strong> is charged to the Renter&rsquo;s payment method at the start of the rental period. This is a charge, not a temporary authorisation hold &mdash; the funds are taken and held by the Rental Company. The deposit, less any deductions for damage, fines, unpaid charges or other amounts owed under this Agreement, is refunded to the original payment method after the vehicle is returned and inspected. Refunds are typically received within 5&ndash;10 business days, depending on the Renter&rsquo;s bank.</p>`
        : '',
    // Customer — basic
    customer_name: (customer?.name as string) || 'Customer',
    customer_email: (customer?.email as string) || '',
    customer_phone: (customer?.phone as string) || '',
    customer_type: (customer?.customer_type as string) || (customer?.type as string) || 'Individual',
    customer_address: customerAddress,
    customer_address_street: (customer?.address_street as string) || '',
    customer_address_city: (customer?.address_city as string) || '',
    customer_address_state: (customer?.address_state as string) || '',
    customer_address_zip: (customer?.address_zip as string) || '',

    // Customer — identity & license (with verification fallback)
    customer_id_number: (customer?.id_number as string) || documentNumber,
    customer_license_number: documentNumber,
    customer_license_state: (customer?.license_state as string) || '',
    customer_license_expiry: documentExpiry ? formatDate(documentExpiry) : '',
    customer_document_type: documentType === 'drivers_license' ? "Driver's License" : documentType === 'passport' ? 'Passport' : documentType === 'id_card' ? 'ID Card' : '',
    customer_date_of_birth: dob ? formatDate(dob) : '',
    customer_dob: dob ? formatDate(dob) : '',

    // Customer — next of kin
    nok_name: (customer?.nok_full_name as string) || '',
    nok_phone: (customer?.nok_phone as string) || '',
    nok_email: (customer?.nok_email as string) || '',
    nok_address: (customer?.nok_address as string) || '',
    nok_relationship: (customer?.nok_relationship as string) || '',

    // Gig driver: prefer per-rental snapshot, fall back to customer's current flag.
    // Stays in sync with the portal-side template-variables.ts resolver — both must
    // produce the same "Yes"/"No" value so the editor preview matches what BoldSign
    // actually sends.
    is_gig_driver: (rental?.is_gig_driver ?? customer?.is_gig_driver) ? 'Yes' : 'No',

    // Pre-formatted list of additional drivers, e.g.
    // "Jane Doe (jane@example.com), John Doe (john@example.com)".
    // Populated by generateDocument from rental_additional_drivers; empty string
    // when the rental has none so the template line collapses naturally.
    additional_drivers_list: (rental?.additional_drivers_list as string) || '',

    // Granular additional driver variables — populated by generateDocument
    // via buildAdditionalDriverSlotFields. Empty strings when unused so each
    // template line collapses naturally.
    additional_drivers_count: (rental?.additional_drivers_count as string) || '',
    additional_drivers: (rental?.additional_drivers as string) || '',
    additional_driver_1_name: (rental?.additional_driver_1_name as string) || '',
    additional_driver_1_email: (rental?.additional_driver_1_email as string) || '',
    additional_driver_1_phone: (rental?.additional_driver_1_phone as string) || '',
    additional_driver_1_license: (rental?.additional_driver_1_license as string) || '',
    additional_driver_2_name: (rental?.additional_driver_2_name as string) || '',
    additional_driver_2_email: (rental?.additional_driver_2_email as string) || '',
    additional_driver_2_phone: (rental?.additional_driver_2_phone as string) || '',
    additional_driver_2_license: (rental?.additional_driver_2_license as string) || '',
    additional_driver_3_name: (rental?.additional_driver_3_name as string) || '',
    additional_driver_3_email: (rental?.additional_driver_3_email as string) || '',
    additional_driver_3_phone: (rental?.additional_driver_3_phone as string) || '',
    additional_driver_3_license: (rental?.additional_driver_3_license as string) || '',
    additional_driver_4_name: (rental?.additional_driver_4_name as string) || '',
    additional_driver_4_email: (rental?.additional_driver_4_email as string) || '',
    additional_driver_4_phone: (rental?.additional_driver_4_phone as string) || '',
    additional_driver_4_license: (rental?.additional_driver_4_license as string) || '',
    additional_driver_5_name: (rental?.additional_driver_5_name as string) || '',
    additional_driver_5_email: (rental?.additional_driver_5_email as string) || '',
    additional_driver_5_phone: (rental?.additional_driver_5_phone as string) || '',
    additional_driver_5_license: (rental?.additional_driver_5_license as string) || '',

    // PAYG period-rate framings. Mirror of apps/portal/src/lib/template-variables.ts
    // so the editor preview matches what BoldSign actually substitutes. Empty
    // strings on non-PAYG rentals → templates wrapping these in plain text
    // collapse cleanly on a Standard agreement.
    ...((): Record<string, string> => {
      if (!rental?.is_pay_as_you_go) {
        return {
          payg_period_label: '',
          payg_billing_amount: '',
          payg_daily_rate: '',
          payg_weekly_rate: '',
          payg_monthly_rate: '',
          payg_reminder_interval: '',
        };
      }
      const period = (rental?.rental_period_type as string) || 'Weekly';
      const amount = Number(rental?.monthly_amount) || 0;
      // Same divisor table as apps/portal/src/lib/payg-rate.ts — keep them in lockstep.
      const divisor = period === 'Monthly' ? 30 : period === 'Daily' ? 1 : 7;
      const daily = amount > 0 ? amount / divisor : 0;
      const weekly = daily * 7;
      const monthly = daily * 30;
      const intervalNum = Number(rental?.payg_reminder_interval_days);
      const interval = Number.isFinite(intervalNum) && intervalNum > 0 ? intervalNum : 4;
      return {
        payg_period_label: period,
        payg_billing_amount: formatCurrency(amount),
        payg_daily_rate: formatCurrency(daily),
        payg_weekly_rate: formatCurrency(weekly),
        payg_monthly_rate: formatCurrency(monthly),
        payg_reminder_interval: `every ${interval} day${interval === 1 ? '' : 's'}`,
      };
    })(),

    // Vehicle
    vehicle_make: (vehicle?.make as string) || '',
    vehicle_model: (vehicle?.model as string) || '',
    vehicle_year: vehicle?.year?.toString() || '',
    vehicle_reg: (vehicle?.reg as string) || 'N/A',
    vehicle_color: (vehicle?.color as string) || '',
    vehicle_vin: (vehicle?.vin as string) || 'Not Added',
    vehicle_fuel_type: (vehicle?.fuel_type as string) || '',
    vehicle_daily_rent: formatCurrency(vehicle?.daily_rent as number),
    vehicle_weekly_rent: formatCurrency(vehicle?.weekly_rent as number),
    vehicle_monthly_rent: formatCurrency(vehicle?.monthly_rent as number),
    vehicle_mileage: vehicle?.current_mileage?.toString() || '',
    vehicle_daily_mileage: vehicle?.daily_mileage?.toString() || '',
    vehicle_weekly_mileage: vehicle?.weekly_mileage?.toString() || '',
    vehicle_monthly_mileage: vehicle?.monthly_mileage?.toString() || '',
    // Was a local copy of the mileage logic that returned the literal string
    // 'Unlimited' in FOUR branches whenever an allowance was missing — i.e. it
    // contractually granted unlimited mileage to any renter of any tenant who
    // had not filled the field in. Now uses the same resolver as the portal and
    // booking engines, where "not configured" renders "Not specified" and only
    // an explicit is_unlimited_mileage flag can produce "Unlimited".
    vehicle_allowed_mileage: _agreementMileage.allowance,
    mileage_allowance: _agreementMileage.allowance,
    excess_mileage_rate: _agreementMileage.excessRate,
    terms_and_conditions: _termsBlockHtml || '',
    mileage_tier: (() => {
      const startDate = rental?.start_date as string | undefined;
      const endDate = rental?.end_date as string | undefined;
      if (!startDate || !endDate) return 'monthly';
      const days = Math.max(1, Math.ceil((new Date(endDate).getTime() - new Date(startDate).getTime()) / (1000 * 60 * 60 * 24)));
      const __mtd = (tenant?.monthly_tier_days as number) ?? 30;
      if (days >= __mtd) return 'monthly';
      if (days >= 7) return 'weekly';
      return 'daily';
    })(),
    vehicle_excess_mileage_rate: (() => {
      // Use rental-level override if present, otherwise fall back to vehicle
      const rate = (rental?.excess_mileage_rate_override as number | null) ?? (vehicle?.excess_mileage_rate as number | null);
      if (rate == null) return 'N/A';
      return formatCurrency(rate);
    })(),

    // Rental
    rental_number: (rental?.rental_number as string) || (rental?.id as string)?.substring(0, 8)?.toUpperCase() || 'N/A',
    rental_id: (rental?.id as string) || '',
    rental_start_date: formatDate(rental?.start_date as string),
    rental_end_date: rental?.end_date ? formatDate(rental.end_date as string) : 'Ongoing',
    rental_days: (() => {
      if (rental?.start_date && rental?.end_date) {
        const diff = Math.ceil((new Date(rental.end_date as string).getTime() - new Date(rental.start_date as string).getTime()) / (1000 * 60 * 60 * 24));
        return diff > 0 ? diff.toString() : '1';
      }
      return '';
    })(),
    monthly_amount: formatCurrency(rental?.discount_applied ? ((rental.monthly_amount as number) - (rental.discount_applied as number)) : rental?.monthly_amount as number),
    rental_amount: formatCurrency(rental?.discount_applied ? ((rental.monthly_amount as number) - (rental.discount_applied as number)) : rental?.monthly_amount as number),
    rental_price: (() => {
      const type = (rental?.rental_period_type as string) || 'Monthly';
      const rate = type === 'Daily' ? vehicle?.daily_rent as number : type === 'Weekly' ? vehicle?.weekly_rent as number : vehicle?.monthly_rent as number;
      if (rental?.discount_applied && rate) {
        return formatCurrency(rate - (rental.discount_applied as number));
      }
      return formatCurrency(rate);
    })(),
    discount_amount: rental?.discount_applied ? formatCurrency(rental.discount_applied as number) : '',
    // The name the template editor's variable picker actually offers. Without it
    // a picked {{rental_discount}} printed literally into the signed PDF.
    rental_discount: rental?.discount_applied ? formatCurrency(rental.discount_applied as number) : '',
    // Names real tenant templates reference that nothing supplied.
    starting_odometer: _times.collectionMileage,
    rental_period_type: (rental?.rental_period_type as string) || 'Monthly',
    rental_status: (rental?.status as string) || '',
    pickup_location: (rental?.pickup_location as string) || '',
    return_location: (rental?.return_location as string) || '',
    delivery_address: (rental?.delivery_address as string) || '',
    // Scheduled AND actual collection/return times. {{pickup_time}} and
    // {{return_time}} previously interpolated the raw Postgres `time` value,
    // so signed contracts read "Pickup Time: 14:00:00".
    ...buildTimeVariables(_times),

    // Company / Tenant
    company_name: (tenant?.company_name as string) || 'Drive 247',
    company_email: (tenant?.contact_email as string) || '',
    company_phone: (tenant?.contact_phone as string) || '',
    company_address: (tenant?.address as string) || '',

    // Dates
    agreement_date: _todayInTenantZone,
    today_date: _todayInTenantZone,
    current_date: _todayInTenantZone,

    // Installment payment schedule
    installment_schedule: installment ? buildInstallmentScheduleHtml(installment) : '',
    has_installments: installment ? 'true' : 'false',
    installment_plan_type: installment ? installment.plan_type.charAt(0).toUpperCase() + installment.plan_type.slice(1) : '',
    installment_total_amount: installment ? formatCurrency(installment.total_installable_amount) : '',
    installment_upfront_amount: installment ? formatCurrency(installment.upfront_amount) : '',
    installment_count: installment ? installment.number_of_installments.toString() : '',
    installment_per_payment: installment ? formatCurrency(installment.installment_amount) : '',
  };

  let result = template;

  // Conditional pre-pass: strip / keep `{{#if is_gig_driver}}...{{/if}}`
  // blocks so tenants can hide gig-worker-specific terms for non-gig-drivers.
  // Only `is_gig_driver` and `is_payg` are conditioned here; nested blocks
  // and {{else}} are intentionally unsupported. MUST match
  // apps/portal/src/lib/template-variables.ts (replaceVariables) — if you
  // add a conditional there, mirror it here.
  result = result.replace(
    /\{\{#if is_gig_driver\}\}([\s\S]*?)\{\{\/if\}\}/g,
    (_match, inner) => (variables.is_gig_driver === 'Yes' ? inner : ''),
  );
  // PAYG-only conditional: detected via payg_period_label being non-empty
  // (matches buildTemplateData's "empty on non-PAYG" convention).
  result = result.replace(
    /\{\{#if is_payg\}\}([\s\S]*?)\{\{\/if\}\}/g,
    (_match, inner) => (variables.payg_period_label ? inner : ''),
  );

  for (const [key, value] of Object.entries(variables)) {
    // Tolerate 2-3 braces each side: `{{{customer_name}}}` is Mustache syntax
    // operators type by habit, and matching exactly two left the outer braces
    // stranded in signed contracts ("and {Ivita} (\"Renter\")").
    const placeholder = new RegExp(`\\{{2,3}\\s*${key}\\s*\\}{2,3}`, 'gi');
    result = result.replace(placeholder, value);
  }

  // Anything still in {{...}} form resolved to nothing and would print verbatim
  // into a signed contract. Five production templates do exactly that today
  // ("Renter Signature: {{customer_signature}}"). Blank reads as an unfilled
  // field; raw markup reads as broken software in a legal document.
  // BoldSign's {{@sig1}}/{{@init1}}/{{@date1}} start with '@' and cannot match.
  const unresolved = new Set<string>();
  for (const m of result.matchAll(/\{{2,3}\s*([a-zA-Z_][\w]*)\s*\}{2,3}/g)) unresolved.add(m[1]);
  if (unresolved.size > 0) {
    console.warn(
      '[create-boldsign-document] Template references variables no engine supplies; removed rather than printing them into the contract:',
      [...unresolved].sort().join(', '),
    );
    result = result.replace(/\{{2,3}\s*[a-zA-Z_][\w]*\s*\}{2,3}/g, '');
  }

  return result;
}

function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
    .replace(/<hr\s*\/?>/gi, '\n' + '='.repeat(70) + '\n')
    .replace(/<\/td>/gi, ' | ')
    .replace(/<\/th>/gi, ' | ')
    .replace(/<li>/gi, '\u2022 ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&middot;/gi, '\u00b7')
    // Our OWN injected deposit clause emits these, and without them the raw
    // markup printed into signed contracts ("Renter&rsquo;s payment method").
    .replace(/&rsquo;/gi, '\u2019')
    .replace(/&lsquo;/gi, '\u2018')
    .replace(/&rdquo;/gi, '\u201d')
    .replace(/&ldquo;/gi, '\u201c')
    .replace(/&mdash;/gi, '\u2014')
    .replace(/&ndash;/gi, '\u2013')
    .replace(/&hellip;/gi, '\u2026')
    // LAST: decoding &amp; earlier turns an escaped "&amp;rsquo;" into an
    // apostrophe, corrupting text that was correctly escaped.
    .replace(/&amp;/gi, '&')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function generateDefaultTemplate(
  rental: Record<string, unknown>,
  customer: Record<string, unknown>,
  vehicle: Record<string, unknown>,
  tenant: Record<string, unknown> | null,
  installment?: InstallmentData | null,
  timeFacts?: RentalTimeFacts,
): string {
  // No processTemplate on this path, so the times are composed here too.
  const _times = timeFacts ?? buildRentalTimeFacts(rental as never, (tenant || {}) as never, []);
  return `${'='.repeat(70)}
                         RENTAL AGREEMENT
${'='.repeat(70)}

Agreement Date: ${formatZonedDate(new Date(), _times.timeZone)}
Rental Reference: ${(rental?.id as string)?.substring(0, 8)?.toUpperCase() || 'N/A'}

${'─'.repeat(70)}
VEHICLE DETAILS
${'─'.repeat(70)}
Make:          ${(vehicle?.make as string) || 'N/A'}
Model:         ${(vehicle?.model as string) || 'N/A'}
Year:          ${vehicle?.year || 'N/A'}
Registration:  ${(vehicle?.reg as string) || 'N/A'}
Color:         ${(vehicle?.color as string) || 'N/A'}

${'─'.repeat(70)}
CUSTOMER DETAILS
${'─'.repeat(70)}
Name:          ${(customer?.name as string) || 'N/A'}
Email:         ${(customer?.email as string) || 'N/A'}
Phone:         ${(customer?.phone as string) || 'N/A'}
Address:       ${(customer?.address as string) || 'N/A'}

${'─'.repeat(70)}
RENTAL PERIOD
${'─'.repeat(70)}
Start Date:    ${formatDate(rental?.start_date as string)}
End Date:      ${rental?.end_date ? formatDate(rental.end_date as string) : 'Ongoing'}
Rental Price:  ${(() => { const t = (rental?.rental_period_type as string) || 'Monthly'; const r = t === 'Daily' ? vehicle?.daily_rent as number : t === 'Weekly' ? vehicle?.weekly_rent as number : vehicle?.monthly_rent as number; return formatCurrency(r); })()} (${(rental?.rental_period_type as string) || 'Monthly'})

${'\u2500'.repeat(70)}
VEHICLE COLLECTION & RETURN
${'\u2500'.repeat(70)}
${[
    _times.scheduledPickup ? `Scheduled Collection:   ${_times.scheduledPickup}` : '',
    _times.scheduledReturn ? `Scheduled Return:       ${_times.scheduledReturn}` : '',
    _times.collectedAt ? `Vehicle Collected:      ${_times.collectedAt}` : '',
    _times.returnedAt ? `Vehicle Returned:       ${_times.returnedAt}` : '',
    _times.collectionMileage ? `Odometer at Collection: ${_times.collectionMileage}` : '',
    _times.returnMileage ? `Odometer at Return:     ${_times.returnMileage}` : '',
    `Times Recorded In:      ${_times.timeZone}`,
].filter(Boolean).join('\n')}

${installment ? buildInstallmentScheduleText(installment) : ''}${'='.repeat(70)}
                      TERMS & CONDITIONS
${'='.repeat(70)}

The Customer agrees to rent the vehicle described above for the specified rental period and confirms that all information provided is accurate and complete.

Payment is due in accordance with the agreed schedule. Late payments, failed authorizations, or chargebacks may result in additional charges or immediate termination of the rental.

The vehicle is provided in safe, operable condition. The Customer agrees to return the vehicle on time, in substantially the same condition as received, reasonable wear and tear excepted.

${tenant?.integration_bonzah === true ? `${'─'.repeat(70)}\n${BONZAH_INSURANCE_ADDENDUM_TEXT}\n\n` : ''}BY SIGNING BELOW, THE CUSTOMER ACKNOWLEDGES THAT THEY HAVE READ, UNDERSTOOD, AND AGREE TO THESE TERMS & CONDITIONS.

${'='.repeat(70)}
                         SIGNATURES
${'='.repeat(70)}

Customer Signature: _______________________________

Date: _______________________________


For ${(tenant?.company_name as string) || 'Drive 247'}
`;
}

async function fetchInstallmentData(
  supabase: ReturnType<typeof createClient>,
  rentalId: string
): Promise<InstallmentData | null> {
  try {
    const { data: plan, error } = await supabase
      .from('installment_plans')
      .select('plan_type, total_installable_amount, number_of_installments, installment_amount, upfront_amount, status')
      .eq('rental_id', rentalId)
      .in('status', ['active', 'pending'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !plan) return null;

    const { data: scheduled } = await supabase
      .from('scheduled_installments')
      .select('installment_number, amount, due_date, status')
      .eq('rental_id', rentalId)
      .order('installment_number', { ascending: true });

    return {
      ...plan,
      scheduled_installments: scheduled || [],
    } as InstallmentData;
  } catch (err) {
    console.error('Error fetching installment data:', err);
    return null;
  }
}

interface AdditionalDriverRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  license_number: string | null;
}

function buildAdditionalDriversBlockHtml(drivers: AdditionalDriverRow[]): string {
  if (!drivers.length) return '';
  return drivers.map((d, i) => {
    const parts = [
      `<strong>Driver ${i + 1}:</strong> ${d.name || ''}`,
      d.email ? `Email: ${d.email}` : '',
      d.phone ? `Phone: ${d.phone}` : '',
      d.license_number ? `License/ID: ${d.license_number}` : '',
    ].filter(Boolean);
    return `<p>${parts.join(' &middot; ')}</p>`;
  }).join('');
}

// Build the per-slot synthetic fields (up to 5 drivers). Empty strings beyond.
function buildAdditionalDriverSlotFields(drivers: AdditionalDriverRow[]): Record<string, string> {
  const fields: Record<string, string> = {
    additional_drivers_count: drivers.length ? drivers.length.toString() : '',
    additional_drivers: buildAdditionalDriversBlockHtml(drivers),
  };
  for (let i = 0; i < 5; i++) {
    const slot = i + 1;
    const d = drivers[i];
    fields[`additional_driver_${slot}_name`] = d?.name || '';
    fields[`additional_driver_${slot}_email`] = d?.email || '';
    fields[`additional_driver_${slot}_phone`] = d?.phone || '';
    fields[`additional_driver_${slot}_license`] = d?.license_number || '';
  }
  return fields;
}

async function generateDocument(
  supabase: ReturnType<typeof createClient>,
  rental: Record<string, unknown>,
  customer: Record<string, unknown>,
  vehicle: Record<string, unknown>,
  tenantId: string,
  verification?: Record<string, unknown> | null,
  additionalDriversList?: string,
  additionalDrivers: AdditionalDriverRow[] = [],
): Promise<string> {
  const { data: tenant } = await supabase
    .from('tenants')
    // integration_bonzah drives the Bonzah insurance addendum below.
    // `timezone` drives every date and time in the document.
    .select('company_name, contact_email, contact_phone, monthly_tier_days, integration_bonzah, deposit_charge_enabled, deposit_mode, global_deposit_amount, security_deposit_enabled, timezone')
    .eq('id', tenantId)
    .single();

  // Fetch installment plan if rental has one
  const rentalId = rental?.id as string;
  const installment = rentalId ? await fetchInstallmentData(supabase, rentalId) : null;
  if (installment) {
    console.log(`Installment plan found: ${installment.plan_type}, ${installment.number_of_installments} payments of ${installment.installment_amount}`);
  }

  // Key handovers — the ACTUAL times the vehicle changed hands. At most two rows
  // per rental (UNIQUE on rental_id, handover_type). handed_at = NULL is the
  // normal pre-handover state and renders as no timestamp at all.
  let handoverRows: HandoverRow[] = [];
  if (rentalId) {
    const { data: handoverData, error: handoverError } = await supabase
      .from('rental_key_handovers')
      .select('handover_type, handed_at, mileage')
      .eq('rental_id', rentalId);
    if (handoverError) {
      console.error('Failed to load key handovers for agreement:', handoverError);
    }
    handoverRows = (handoverData as HandoverRow[]) || [];
  }
  const timeFacts = buildRentalTimeFacts(rental as never, (tenant || {}) as never, handoverRows);

  const templateCategory = (rental as Record<string, unknown>)?.is_pay_as_you_go ? 'payg' : 'standard';
  const template = await getActiveTemplate(supabase, tenantId, templateCategory);

  // The tenant's own published terms. Declared here, in the scope shared by
  // both the template and default branches below.
  const termsBlockHtml = await fetchTenantTermsBlock(supabase, tenantId);

  // Inject the additional drivers list and granular per-slot fields as
  // synthetic rental fields so they flow through processTemplate's variables
  // map without changing the function signature for every caller.
  const rentalWithExtras = {
    ...rental,
    additional_drivers_list: additionalDriversList || '',
    ...buildAdditionalDriverSlotFields(additionalDrivers),
  };

  if (template) {
    console.log('Using custom template from portal');
    // Same conditional-injection rule as the other two engines: surface only
    // what the operator has actually configured.
    const _mileageForInject = resolveAgreementMileage(
      rentalWithExtras as any,
      vehicle as any,
      { monthlyTierDays: (tenant?.monthly_tier_days as number) ?? 30 },
    );
    const processedContent = processTemplate(
      injectAgreementClauses(template, {
        hasMileage: !_mileageForInject.isUnspecified,
        hasTerms: !!termsBlockHtml,
        // Tenant-level disclosure, not tied to this renter's purchase.
        hasBonzahAddendum: tenant?.integration_bonzah === true,
        // Charged deposits only: stored templates predate them and either say
        // nothing or describe a card hold.
        hasDepositClause: (tenant as any)?.deposit_charge_enabled === true,
        // Only when the rental carries a time worth stating.
        hasHandoverTimes: timeFacts.hasAnyTimes,
      }),
      rentalWithExtras, customer, vehicle, tenant || {}, verification, installment, termsBlockHtml, timeFacts,
    );
    // Same reason as the booking engine: no removeEmptyFields here, so an
    // unanswered label would render as a recorded blank.
    return htmlToText(removeEmptyTableRows(processedContent));
  }

  console.log('Using default template');
  return generateDefaultTemplate(rentalWithExtras, customer, vehicle, tenant, installment, timeFacts);
}

// ============================================================================
// BOLDSIGN DOCUMENT CREATION
// ============================================================================

interface AdditionalSigner {
  /** rental_additional_drivers.id — echoed back to the webhook for status routing. */
  driverId: string;
  name: string;
  email: string;
}

async function sendBoldSignDocument(
  apiKey: string,
  baseUrl: string,
  documentText: string,
  customerEmail: string,
  customerName: string,
  rentalId: string,
  brandId?: string,
  additionalSigners: AdditionalSigner[] = [],
): Promise<{ documentId: string } | null> {
  try {
    console.log('Creating BoldSign document...');

    // Handle BoldSign e-sign text tags
    // If template already has {{@sig1}} (inserted via editor), leave it. Otherwise legacy fallback.
    let taggedText = documentText;
    const hasExplicitSigTag = /\{\{@sig1\}\}/.test(taggedText);
    if (!hasExplicitSigTag) {
      const replaced = taggedText.replace(/Customer Signature:\s*_+/i, 'Customer Signature: {{@sig1}}');
      if (replaced === taggedText) {
        taggedText += '\n\nCustomer Signature: {{@sig1}}';
      } else {
        taggedText = replaced;
      }
    }

    // For each additional signer, ensure a {{@sigN}} tag exists. If the
    // operator already placed one in the template (e.g., {{@sig2}}) we leave
    // it; otherwise append a default signature line at the bottom.
    additionalSigners.forEach((signer, i) => {
      const tagNum = i + 2; // primary signer is 1
      const tagPattern = new RegExp(`\\{\\{@sig${tagNum}\\}\\}`);
      if (!tagPattern.test(taggedText)) {
        taggedText += `\n\nAdditional Driver Signature (${signer.name}): {{@sig${tagNum}}}`;
      }
    });

    const encoder = new TextEncoder();
    const fileBytes = encoder.encode(taggedText);

    // Build multipart form data
    const formData = new FormData();
    formData.append('Title', `Rental Agreement - Ref: ${rentalId.substring(0, 8).toUpperCase()}`);
    formData.append('Message', 'Please review and sign the rental agreement.');
    if (brandId) {
      formData.append('BrandId', brandId);
    }
    formData.append('Signers[0][Name]', customerName);
    formData.append('Signers[0][EmailAddress]', customerEmail);
    formData.append('Signers[0][SignerType]', 'Signer');

    // Additional signers (rental's authorised additional drivers). SignerIndex
    // is 1-based in TextTagDefinitions but 0-based in the Signers[] array, so
    // signer at array index N becomes SignerIndex N+1 below.
    additionalSigners.forEach((signer, i) => {
      const idx = i + 1; // array index for the Signers[] map
      formData.append(`Signers[${idx}][Name]`, signer.name);
      formData.append(`Signers[${idx}][EmailAddress]`, signer.email);
      formData.append(`Signers[${idx}][SignerType]`, 'Signer');
    });
    // Use text tags: BoldSign finds {{@sig1}}, {{@date1}}, {{@init1}} and places fields there
    formData.append('UseTextTags', 'true');

    const hasDateTag = /\{\{@date1\}\}/.test(taggedText);
    const hasInitTag = /\{\{@init1\}\}/.test(taggedText);

    let tagIdx = 0;

    // Signature field (always present)
    formData.append(`TextTagDefinitions[${tagIdx}][DefinitionId]`, 'sig1');
    formData.append(`TextTagDefinitions[${tagIdx}][Type]`, 'Signature');
    formData.append(`TextTagDefinitions[${tagIdx}][SignerIndex]`, '1');
    formData.append(`TextTagDefinitions[${tagIdx}][IsRequired]`, 'true');
    formData.append(`TextTagDefinitions[${tagIdx}][Size][Width]`, '250');
    formData.append(`TextTagDefinitions[${tagIdx}][Size][Height]`, '50');
    tagIdx++;

    // Date signed field (if present in template)
    if (hasDateTag) {
      formData.append(`TextTagDefinitions[${tagIdx}][DefinitionId]`, 'date1');
      formData.append(`TextTagDefinitions[${tagIdx}][Type]`, 'DateSigned');
      formData.append(`TextTagDefinitions[${tagIdx}][SignerIndex]`, '1');
      formData.append(`TextTagDefinitions[${tagIdx}][IsRequired]`, 'true');
      formData.append(`TextTagDefinitions[${tagIdx}][Size][Width]`, '150');
      formData.append(`TextTagDefinitions[${tagIdx}][Size][Height]`, '30');
      tagIdx++;
    }

    // Initials field (if present in template)
    if (hasInitTag) {
      formData.append(`TextTagDefinitions[${tagIdx}][DefinitionId]`, 'init1');
      formData.append(`TextTagDefinitions[${tagIdx}][Type]`, 'Initial');
      formData.append(`TextTagDefinitions[${tagIdx}][SignerIndex]`, '1');
      formData.append(`TextTagDefinitions[${tagIdx}][IsRequired]`, 'true');
      formData.append(`TextTagDefinitions[${tagIdx}][Size][Width]`, '100');
      formData.append(`TextTagDefinitions[${tagIdx}][Size][Height]`, '40');
      tagIdx++;
    }

    // Additional signers: one Signature field per driver, anchored to {{@sigN}}
    // tags we inserted earlier. SignerIndex matches the Signers[] order
    // (primary = 1, first additional = 2, second additional = 3, ...).
    additionalSigners.forEach((_signer, i) => {
      const tagNum = i + 2;
      const signerIndex = i + 2; // 1-based: primary=1, additional starts at 2
      formData.append(`TextTagDefinitions[${tagIdx}][DefinitionId]`, `sig${tagNum}`);
      formData.append(`TextTagDefinitions[${tagIdx}][Type]`, 'Signature');
      formData.append(`TextTagDefinitions[${tagIdx}][SignerIndex]`, signerIndex.toString());
      formData.append(`TextTagDefinitions[${tagIdx}][IsRequired]`, 'true');
      formData.append(`TextTagDefinitions[${tagIdx}][Size][Width]`, '250');
      formData.append(`TextTagDefinitions[${tagIdx}][Size][Height]`, '50');
      tagIdx++;
    });

    formData.append('EnableSigningOrder', 'false');
    formData.append('DisableEmails', 'true');

    const blob = new Blob([fileBytes], { type: 'text/plain' });
    formData.append('Files', blob, 'Rental-Agreement.txt');

    const response = await fetch(`${baseUrl}/v1/document/send`, {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
      },
      body: formData,
    });

    const responseText = await response.text();
    console.log('BoldSign response status:', response.status);

    if (!response.ok) {
      console.error('BoldSign document creation failed:', responseText);
      return null;
    }

    const result = JSON.parse(responseText);
    console.log('BoldSign document created! ID:', result.documentId);
    return { documentId: result.documentId };
  } catch (error) {
    console.error('sendBoldSignDocument error:', error);
    return null;
  }
}

// ============================================================================
// MAIN HANDLER
// ============================================================================

Deno.serve(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { rentalId, customerEmail, customerName } = await req.json() as CreateDocumentRequest;

    console.log('='.repeat(60));
    console.log('CREATE BOLDSIGN DOCUMENT');
    console.log('='.repeat(60));
    console.log('Rental ID:', rentalId);

    if (!rentalId) {
      return errorResponse('rentalId is required', 400);
    }

    // Dedup guard: if this rental already has an active, non-terminal agreement, skip creating another.
    // Prevents double-clicks and duplicate API calls from burning sandbox quota.
    {
      const { data: existingRental } = await supabase
        .from('rentals')
        .select('docusign_envelope_id, document_status')
        .eq('id', rentalId)
        .single();
      const existingStatus = (existingRental?.document_status || '').toLowerCase();
      const isActiveNonTerminal = existingRental?.docusign_envelope_id &&
        !['declined', 'voided', 'expired'].includes(existingStatus);
      if (isActiveNonTerminal) {
        console.log('Rental already has an active BoldSign document, skipping create:', existingRental.docusign_envelope_id, 'status:', existingStatus);
        return jsonResponse({
          ok: true,
          documentId: existingRental.docusign_envelope_id,
          emailSent: false,
          deduped: true,
        });
      }
    }

    // Fetch rental with customer and vehicle data
    const { data: rental, error: rentalError } = await supabase
      .from('rentals')
      .select(`
        *,
        customers:customer_id (*),
        vehicles:vehicle_id (*)
      `)
      .eq('id', rentalId)
      .single();

    let customer: Record<string, unknown>;
    let vehicle: Record<string, unknown>;
    let tenantId: string | null = null;

    if (rentalError || !rental) {
      console.log('Rental not found, using provided customer data');
      customer = { name: customerName || 'Customer', email: customerEmail || 'N/A' };
      vehicle = { make: 'Vehicle', model: '', reg: 'N/A' };
    } else {
      customer = rental.customers || { name: customerName, email: customerEmail };
      vehicle = rental.vehicles || { make: 'Vehicle', model: '', reg: 'N/A' };
      tenantId = rental.tenant_id;
    }

    // Fetch latest identity verification for this customer
    let verification: Record<string, unknown> | null = null;
    const custId = (rental?.customer_id || customer?.id) as string | undefined;
    if (custId) {
      const { data: verificationData } = await supabase
        .from('identity_verifications')
        .select('date_of_birth, document_number, document_expiry_date, document_type, address')
        .eq('customer_id', custId)
        .eq('review_result', 'GREEN') // R15: never print what a failed check read
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      verification = verificationData;
      console.log('Verification data:', verification ? 'found' : 'none');
    }

    const email = (customerEmail || customer?.email || 'N/A') as string;
    const name = (customerName || customer?.name || 'Customer') as string;

    console.log('Customer:', name, email);
    console.log('Vehicle:', vehicle?.make, vehicle?.model, vehicle?.reg);
    console.log('Tenant ID:', tenantId);

    // Get tenant currency code, brand info, and BoldSign mode
    let tenantBrandId: string | undefined;
    let boldsignMode: BoldSignMode = 'test';
    if (tenantId) {
      const { data: tenantInfo } = await supabase
        .from('tenants')
        // `slug` feeds resolveBoldSignMode(), which is slug-keyed AND column-keyed:
        // `tenants.portal_experience` is the second term, read in a query of
        // its own so an unreadable column cannot refuse this whole row.
        .select('slug, currency_code, boldsign_mode, boldsign_test_brand_id, boldsign_live_brand_id')
        .eq('id', tenantId)
        .single();
      if (tenantInfo?.currency_code) _currencyCode = tenantInfo.currency_code;
      // Lean tenants are always live, whatever the column says. This is a CREATE
      // path, so the mode chosen here is recorded on the agreement row and is
      // what the webhook later uses to download the signed PDF.
      //
      // `portal_experience = 'v2'` makes a tenant lean too, and it is read in a
      // query of its own rather than added to the select above — a column
      // Postgres cannot yet read refuses the WHOLE row, which would drop
      // `boldsign_mode` for every tenant. Without this term an automation step
      // creates the agreement in the SANDBOX (watermarked, deleted after 14
      // days) while the portal creates the same tenant's agreements live.
      const onV2 = await readTenantOnV2ById(supabase, tenantId);
      boldsignMode = resolveBoldSignMode(tenantInfo?.boldsign_mode, tenantInfo?.slug, onV2);
      const brandId = getBoldSignBrandId(tenantInfo || {}, boldsignMode);
      if (brandId) tenantBrandId = brandId;
    }

    // Resolve API key based on mode
    let BOLDSIGN_API_KEY: string;
    try {
      BOLDSIGN_API_KEY = getBoldSignApiKey(boldsignMode);
    } catch {
      return errorResponse('BoldSign API key not configured for mode: ' + boldsignMode, 400);
    }
    const BOLDSIGN_BASE_URL = getBoldSignBaseUrl();
    console.log('BoldSign mode:', boldsignMode);

    // Fetch additional drivers on this rental — they become secondary BoldSign
    // signers AND get merged into the {{additional_drivers_list}} template var.
    // Drivers with no email are skipped for signing (BoldSign requires email)
    // but still appear in the agreement text for record-keeping. Secondary
    // drivers (listing_only) are never on the agreement.
    let additionalDrivers: AdditionalDriverRow[] = [];
    if (rentalId) {
      const { data: addlRows } = await supabase
        .from('rental_additional_drivers')
        .select('id, name, email, phone, license_number')
        .eq('rental_id', rentalId)
        .eq('listing_only', false);
      additionalDrivers = (addlRows || []) as typeof additionalDrivers;
    }
    const additionalDriversList = additionalDrivers
      .map((d) => {
        const detail = d.license_number ? `DL: ${d.license_number}` : (d.email || '');
        return detail ? `${d.name} (${detail})` : d.name;
      })
      .join(', ');
    const additionalSignersForBoldSign = additionalDrivers
      .filter((d) => d.email)
      .map((d) => ({ driverId: d.id, name: d.name, email: d.email as string }));

    // Generate document content
    let doc: string;
    if (tenantId) {
      doc = await generateDocument(supabase, rental, customer, vehicle, tenantId, verification, additionalDriversList, additionalDrivers);
    } else {
      doc = generateDefaultTemplate(rental || {}, customer, vehicle, null);
    }

    // Blocking credit check BEFORE sending to BoldSign
    const isTestMode = boldsignMode === 'test';
    let creditDeductionResult: any = null;
    // feat-005 D3: credits are retired for every company; nothing is deducted.
    if (false && tenantId) {
      const { data: deductResult, error: deductError } = await supabase.rpc('deduct_credits', {
        p_tenant_id: tenantId,
        p_category: 'esign',
        p_description: `E-sign agreement: ${name} (Ref: ${rentalId.substring(0, 8).toUpperCase()})`,
        p_reference_id: rentalId,
        p_reference_type: 'rental',
        p_is_test_mode: isTestMode,
      });

      if (deductError) {
        console.error('Credit deduction RPC error:', deductError.message);
        return errorResponse('Credit check failed: ' + deductError.message, 500);
      }

      if (deductResult?.success === false) {
        console.warn('Insufficient credits for esign:', deductResult);
        return errorResponse('insufficient_credits', 402);
      }

      creditDeductionResult = deductResult;
      console.log(`Credits deducted: ${deductResult.amount_deducted} (test: ${isTestMode}, balance: ${deductResult.balance_after})`);
    }

    // Send via BoldSign — including additional drivers as secondary signers.
    const result = await sendBoldSignDocument(
      BOLDSIGN_API_KEY,
      BOLDSIGN_BASE_URL,
      doc,
      email,
      name,
      rentalId,
      tenantBrandId,
      additionalSignersForBoldSign,
    );

    if (!result) {
      // Refund credits since BoldSign failed
      if (tenantId && creditDeductionResult?.success) {
        try {
          await supabase.rpc('add_credits', {
            p_tenant_id: tenantId,
            p_amount: creditDeductionResult.amount_deducted,
            p_type: 'refund',
            p_description: `Refund: BoldSign send failed (Ref: ${rentalId.substring(0, 8).toUpperCase()})`,
            p_category: 'esign',
            p_is_test_mode: isTestMode,
          });
          console.log('Credits refunded after BoldSign failure');
        } catch (refundErr) {
          console.error('Failed to refund credits:', refundErr);
        }
      }
      return errorResponse('Failed to create document', 400);
    }

    // Trigger auto-refill if needed (non-blocking)
    if (creditDeductionResult?.auto_refill_needed && tenantId) {
      try {
        await supabase.functions.invoke('manage-credit-wallet', {
          body: { action: 'auto_refill', tenantId },
        });
        console.log('Auto-refill triggered for tenant', tenantId);
      } catch (refillErr) {
        console.warn('Auto-refill trigger failed:', refillErr);
      }
    }

    // Mark each additional driver as 'sent' for signing so the rental detail
    // page reflects the live BoldSign state. `process-ai-verification` updates
    // verification_status separately; the BoldSign webhook will flip to
    // 'signed' once each driver completes signing.
    if (additionalSignersForBoldSign.length > 0) {
      const driverIds = additionalSignersForBoldSign.map((s) => s.driverId);
      for (const signer of additionalSignersForBoldSign) {
        await supabase
          .from('rental_additional_drivers')
          .update({
            signing_status: 'sent',
            boldsign_signer_email: signer.email,
          })
          .eq('id', signer.driverId);
      }
      console.log('Stamped additional drivers as signing_status=sent:', driverIds.length);
    }

    console.log('='.repeat(60));
    console.log('SUCCESS! Document ID:', result.documentId);
    console.log('='.repeat(60));

    return jsonResponse({ ok: true, documentId: result.documentId, emailSent: true });
  } catch (error) {
    console.error('Error:', error);
    return errorResponse(`Internal error: ${String(error)}`, 500);
  }
});
