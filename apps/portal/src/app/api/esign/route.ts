import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { PDFDocument, PDFPage, PDFFont, StandardFonts, rgb } from 'pdf-lib';
import { parseLocalDate } from '@/lib/date-utils';
import { raiseEsignCreditAlert } from '@/lib/esign-credit-alert';
import { computePaygDailyRate } from '@/lib/payg-rate';
import { resolveAgreementMileage } from '@/lib/agreement-mileage';
import { fetchTenantTermsBlock, buildTermsPlainText } from '@/lib/agreement-terms';
import { injectAgreementClauses } from '@/lib/agreement-injection';
import { decodeHtmlEntities } from '@/lib/html-entities';
import { stripUnresolvedPlaceholders } from '@/lib/unresolved-placeholders';
import { BONZAH_INSURANCE_ADDENDUM_HTML, BONZAH_INSURANCE_ADDENDUM_TEXT } from '@/lib/bonzah-addendum';
import {
    buildRentalTimeFacts,
    buildTimeVariables,
    formatZonedDate,
    formatZonedDateTime,
    type HandoverRow,
    type RentalTimeFacts,
} from '@/lib/agreement-datetime';
import { resolveBoldSignMode } from '@/lib/lean-areas';
import { ensureSignatureTag, placeSignatureTag } from '@/lib/agreements-v2/render';
import { readTenantOnV2ById } from '@/lib/portal-tenant';
import { creditsRetiredForSend } from '@/lib/integration-billing/gate';

// BoldSign configuration — resolved per-request based on tenant mode
const BOLDSIGN_BASE_URL = process.env.BOLDSIGN_BASE_URL || 'https://api.boldsign.com';

function getBoldSignApiKey(mode: 'test' | 'live'): string {
    return mode === 'live'
        ? (process.env.BOLDSIGN_LIVE_API_KEY || process.env.BOLDSIGN_API_KEY || '')
        : (process.env.BOLDSIGN_TEST_API_KEY || process.env.BOLDSIGN_API_KEY || '');
}

// Supabase
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

interface ESignRequest {
    rentalId: string;
    customerEmail: string;
    customerName: string;
    tenantId: string;
    agreementType?: 'original' | 'extension' | 'payg' | 'installment';
    extensionPreviousEndDate?: string;
    extensionNewEndDate?: string;
    extensionNumber?: number;
    extensionAmount?: number;
    // Agreements v2 (the v2 rental stage's "Selected template"): send THIS
    // template instead of the category's active one. Sent only when the
    // operator picked a different one, so a default send is today's request.
    templateId?: string;
}

// ============================================================================
// FORMAT HELPERS
// ============================================================================

function formatDate(date: string | Date | null): string {
    if (!date) return 'N/A';
    const d = typeof date === 'string' ? parseLocalDate(date) : date;
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

function formatCurrency(amount: number | null, currencyCode: string = 'USD'): string {
    const value = amount ?? 0;
    const code = currencyCode?.toUpperCase() || 'USD';
    const localeMap: Record<string, string> = { USD: 'en-US', GBP: 'en-GB', EUR: 'en-IE' };
    const locale = localeMap[code] || 'en-US';
    try {
        return new Intl.NumberFormat(locale, { style: 'currency', currency: code }).format(value);
    } catch {
        return `${code} ${value.toFixed(2)}`;
    }
}

// ============================================================================
// TEMPLATE PROCESSING
// ============================================================================

interface InstallmentData {
    plan_type: string;
    total_installable_amount: number;
    number_of_installments: number;
    installment_amount: number;
    upfront_amount: number;
    status: string;
    unit?: 'week' | 'month';
    payments_per_unit?: number;
    collection_mode?: 'auto' | 'manual';
    stripe_payment_method_id?: string | null;
    scheduled_installments: Array<{
        installment_number: number;
        amount: number;
        due_date: string;
        status: string;
    }>;
}

function frequencyLabel(unit: 'week' | 'month' | undefined, ppu: number | undefined, planType: string): string {
    if (unit) {
        if (unit === 'week') return ppu === 2 ? 'Twice weekly' : 'Weekly';
        return ppu === 4 ? 'Weekly via monthly' : ppu === 2 ? 'Twice monthly' : 'Monthly';
    }
    return planType.charAt(0).toUpperCase() + planType.slice(1);
}

function buildPaymentScheduleText(installment: InstallmentData, currencyCode: string): string {
    return installment.scheduled_installments
        .sort((a, b) => a.installment_number - b.installment_number)
        .map(si => `${si.installment_number}. ${formatDate(si.due_date)} - ${formatCurrency(si.amount, currencyCode)}`)
        .join('\n');
}

function buildInstallmentScheduleHtml(installment: InstallmentData, currencyCode: string): string {
    const rows = installment.scheduled_installments
        .sort((a, b) => a.installment_number - b.installment_number)
        .map(si => `<tr><td>Payment ${si.installment_number}</td><td>${formatCurrency(si.amount, currencyCode)}</td><td>${formatDate(si.due_date)}</td></tr>`)
        .join('');

    // Use inline formatting only (no block-level h2/h3) to avoid breaking PDF parser
    // when the variable is injected inside a <p> tag from the TipTap editor
    return `</p><p><strong>PAYMENT SCHEDULE</strong></p><p>This rental is set up with an installment payment plan. <strong>You will NOT be charged the full amount upfront.</strong></p><table><tr><td><strong>Plan Type</strong></td><td>${installment.plan_type.charAt(0).toUpperCase() + installment.plan_type.slice(1)}</td></tr><tr><td><strong>Total Rental Amount</strong></td><td>${formatCurrency(installment.total_installable_amount, currencyCode)}</td></tr><tr><td><strong>Upfront Amount</strong></td><td>${formatCurrency(installment.upfront_amount, currencyCode)}</td></tr><tr><td><strong>Number of Installments</strong></td><td>${installment.number_of_installments}</td></tr><tr><td><strong>Per Installment</strong></td><td>${formatCurrency(installment.installment_amount, currencyCode)}</td></tr></table><p><strong>Scheduled Payments</strong></p><table><tr><th>Payment</th><th>Amount</th><th>Due Date</th></tr>${rows}</table><p`;
}

interface AdditionalDriverRow {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    license_number: string | null;
}

function buildAdditionalDriversListString(drivers: AdditionalDriverRow[]): string {
    return drivers
        .map((d) => {
            const detail = d.license_number ? `DL: ${d.license_number}` : (d.email || '');
            return detail ? `${d.name} (${detail})` : d.name;
        })
        .join(', ');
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

// Pre-compute per-slot synthetic fields (up to 5 drivers). Empty strings beyond.
function buildAdditionalDriverSlotFields(drivers: AdditionalDriverRow[]): Record<string, string> {
    const fields: Record<string, string> = {
        additional_drivers_list: buildAdditionalDriversListString(drivers),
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

function processTemplate(template: string, rental: any, customer: any, vehicle: any, tenant: any, currencyCode: string = 'USD', verification?: any, extensionData?: { previousEndDate?: string; newEndDate?: string; extensionNumber?: number; extensionAmount?: number }, installment?: InstallmentData | null, termsBlock: string = '', timeFacts?: RentalTimeFacts): string {
    // Collection/return times, resolved once. Falls back to a facts object built
    // from the rental alone so a caller that has not fetched handovers still gets
    // correctly formatted SCHEDULED times rather than the raw "14:00:00".
    const _times = timeFacts ?? buildRentalTimeFacts(rental, tenant, []);
    // Every "today" field is stamped in the tenant's zone. These render on
    // Vercel's Node runtime where TZ=UTC, so a bare toLocaleDateString put
    // TOMORROW's date on every agreement generated after 20:00 Eastern.
    const _todayInTenantZone = formatZonedDate(new Date(), _times.timeZone);
    // Compose full address from separate fields (DB stores street/city/state/zip separately)
    const customerAddress = [
        customer?.address_street,
        customer?.address_city,
        customer?.address_state,
        customer?.address_zip,
    ].filter(Boolean).join(', ') || customer?.address || verification?.address || '';

    // Resolve identity fields: customer table first, then fall back to identity_verifications
    const dob = customer?.date_of_birth || verification?.date_of_birth || '';
    const documentNumber = customer?.license_number || verification?.document_number || '';
    const documentExpiry = verification?.document_expiry_date || '';
    const documentType = verification?.document_type || '';

    // One resolution, reused by every mileage placeholder.
    const _agreementMileage = resolveAgreementMileage(rental, vehicle, {
        monthlyTierDays: (tenant as any)?.monthly_tier_days ?? 30,
        currencyCode: (tenant as any)?.currency_code || currencyCode,
        distanceUnit: (tenant as any)?.distance_unit,
    });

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
    const depositDisplay = depositResolved > 0 ? formatCurrency(depositResolved, currencyCode) : '';

    const variables: Record<string, string> = {
        // Bonzah insurance addendum — insurer-mandated, gated on the tenant flag.
        // Resolves to '' for non-Bonzah tenants so an operator who placed the
        // placeholder by hand and later disconnects Bonzah is left with nothing
        // rather than a stray literal.
        bonzah_insurance_addendum: tenant?.integration_bonzah === true ? BONZAH_INSURANCE_ADDENDUM_HTML : '',
        // Customer — basic
        customer_name: customer?.name || '',
        customer_email: customer?.email || '',
        customer_phone: customer?.phone || '',
        customer_type: customer?.customer_type || customer?.type || '',
        customer_address: customerAddress,
        customer_address_street: customer?.address_street || '',
        customer_address_city: customer?.address_city || '',
        customer_address_state: customer?.address_state || '',
        customer_address_zip: customer?.address_zip || '',

        // Customer — identity & license (with verification fallback)
        customer_id_number: customer?.id_number || documentNumber,
        customer_license_number: documentNumber,
        customer_license_state: customer?.license_state || '',
        customer_license_expiry: documentExpiry ? formatDate(documentExpiry) : '',
        customer_document_type: documentType === 'drivers_license' ? "Driver's License" : documentType === 'passport' ? 'Passport' : documentType === 'id_card' ? 'ID Card' : '',
        customer_date_of_birth: dob ? formatDate(dob) : '',
        customer_dob: dob ? formatDate(dob) : '',

        // Customer — next of kin
        nok_name: customer?.nok_full_name || '',
        nok_phone: customer?.nok_phone || '',
        nok_email: customer?.nok_email || '',
        nok_address: customer?.nok_address || '',
        nok_relationship: customer?.nok_relationship || '',

        // Vehicle
        vehicle_make: vehicle?.make || '',
        vehicle_model: vehicle?.model || '',
        vehicle_year: vehicle?.year?.toString() || '',
        vehicle_reg: vehicle?.reg || '',
        vehicle_color: vehicle?.color || vehicle?.colour || '',
        vehicle_vin: vehicle?.vin || 'Not Added',
        vehicle_fuel_type: vehicle?.fuel_type || '',
        vehicle_description: vehicle?.description || '',
        vehicle_daily_rent: formatCurrency(vehicle?.daily_rent, currencyCode),
        vehicle_weekly_rent: formatCurrency(vehicle?.weekly_rent, currencyCode),
        vehicle_monthly_rent: formatCurrency(vehicle?.monthly_rent, currencyCode),
        vehicle_mileage: vehicle?.current_mileage?.toString() || '',
        vehicle_daily_mileage: vehicle?.daily_mileage?.toString() || '',
        vehicle_weekly_mileage: vehicle?.weekly_mileage?.toString() || '',
        vehicle_monthly_mileage: vehicle?.monthly_mileage?.toString() || '',
        // Canonical agreement mileage — see lib/agreement-mileage.ts. Honours
        // rental-level overrides and the is_unlimited flag, and NEVER reports an
        // unconfigured vehicle as "Unlimited". Computed once above so the
        // allowance and the excess rate can never come from different tiers.
        mileage_allowance: _agreementMileage.allowance,
        excess_mileage_rate: _agreementMileage.excessRate,
        // Tenant's own published T&Cs, or '' when they have none (the template
        // block then renders as nothing rather than an empty heading).
        terms_and_conditions: termsBlock || '',

        // Present in the shipped default template and in the editor's preview,
        // but absent from this map — so it rendered as the literal text
        // "{{is_gig_driver}}" in customer-facing PDFs. Reads the rental first
        // (the flag is captured per booking) then the customer record.
        is_gig_driver:
            (rental as any)?.is_gig_driver ?? (customer as any)?.is_gig_driver
                ? 'Yes'
                : 'No',

        // PAYG variables. All six are used by the SHIPPED PAYG template and are
        // offered in the editor's variable picker, but none was ever added to
        // this map — so every Pay-As-You-Go agreement printed six literal
        // "{{payg_*}}" strings into the customer's contract. Empty on non-PAYG
        // rentals, which removeEmptyFields() then strips.
        ...(() => {
            const isPayg = !!(rental as any)?.is_pay_as_you_go;
            if (!isPayg) {
                return {
                    payg_daily_rate: '', payg_weekly_rate: '', payg_monthly_rate: '',
                    payg_billing_amount: '', payg_period_label: '', payg_reminder_interval: '',
                };
            }
            const periodType = (rental as any)?.rental_period_type || 'Monthly';
            // Net of discount, so payg_daily/weekly/monthly_rate agree with
            // payg_billing_amount and with monthly_amount/rental_amount below.
            const daily = computePaygDailyRate(
                Math.max(0, (Number((rental as any)?.monthly_amount) || 0) - (Number((rental as any)?.discount_applied) || 0)),
                periodType,
            );
            const intervalDays =
                (rental as any)?.payg_reminder_interval_days ??
                (tenant as any)?.payg_reminder_interval_days ?? null;
            return {
                payg_daily_rate: daily > 0 ? formatCurrency(daily, currencyCode) : '',
                payg_weekly_rate: daily > 0 ? formatCurrency(daily * 7, currencyCode) : '',
                payg_monthly_rate: daily > 0 ? formatCurrency(daily * 30, currencyCode) : '',
                // Net of discount, matching monthly_amount/rental_amount above — this
                // figure goes into the SIGNED agreement.
                payg_billing_amount: formatCurrency(
                    Math.max(0, (Number((rental as any)?.monthly_amount) || 0) - (Number((rental as any)?.discount_applied) || 0)),
                    currencyCode,
                ),
                payg_period_label: String(periodType),
                payg_reminder_interval: intervalDays
                    ? `every ${intervalDays} day${Number(intervalDays) === 1 ? '' : 's'}`
                    : '',
            };
        })(),

        // LEGACY placeholder, kept for templates that already reference it.
        // It used to return the literal 'Unlimited' whenever a vehicle had no
        // allowance configured — which, in a document the customer signs, grants
        // unlimited mileage for free. It now delegates to the same resolver as
        // {{mileage_allowance}} so both placeholders are safe and agree with
        // each other; a template using either name gets identical wording.
        vehicle_allowed_mileage: _agreementMileage.allowance,

        // Rental — for extensions, show extension period dates instead of original
        rental_number: rental?.rental_number || rental?.id?.substring(0, 8)?.toUpperCase() || '',
        rental_id: rental?.id || '',
        rental_start_date: extensionData?.previousEndDate
            ? formatDate(extensionData.previousEndDate)
            : formatDate(rental?.start_date),
        rental_end_date: extensionData?.newEndDate
            ? formatDate(extensionData.newEndDate)
            : (rental?.end_date ? formatDate(rental.end_date) : 'Ongoing'),
        rental_days: (() => {
            const start = extensionData?.previousEndDate || rental?.start_date;
            const end = extensionData?.newEndDate || rental?.end_date;
            if (start && end) {
                const diff = Math.ceil((new Date(end).getTime() - new Date(start).getTime()) / (1000 * 60 * 60 * 24));
                return diff > 0 ? diff.toString() : '1';
            }
            return '';
        })(),
        monthly_amount: formatCurrency(rental?.discount_applied ? (rental.monthly_amount - rental.discount_applied) : rental?.monthly_amount, currencyCode),
        rental_amount: formatCurrency(rental?.discount_applied ? (rental.monthly_amount - rental.discount_applied) : rental?.monthly_amount, currencyCode),
        rental_price: (() => {
            const type = rental?.rental_period_type || 'Monthly';
            const rate = type === 'Daily' ? vehicle?.daily_rent : type === 'Weekly' ? vehicle?.weekly_rent : vehicle?.monthly_rent;
            // Apply discount if present
            if (rental?.discount_applied && rate) {
                return formatCurrency(rate - rental.discount_applied, currencyCode);
            }
            return formatCurrency(rate, currencyCode);
        })(),
        discount_amount: rental?.discount_applied ? formatCurrency(rental.discount_applied, currencyCode) : '',
        // Same value under the name the TEMPLATE EDITOR offers. The variable
        // picker lists `rental_discount` and the preview renders it, but no send
        // engine supplied it — so an operator who picked it from the menu got the
        // literal text "{{rental_discount}}" printed in the signed contract.
        // Confirmed live in Moore Luxe's agreement R-798b28.
        rental_discount: rental?.discount_applied ? formatCurrency(rental.discount_applied, currencyCode) : '',
        // Names real tenant templates use that nothing supplied, so they printed
        // raw into signed contracts. Found by sweeping all 62 active templates.
        // `starting_odometer` (globalmotiontransport) is the collection reading,
        // which we now have; `extension_start_date` (clutch-motors) is the date
        // the extension runs from, i.e. the previous end date.
        starting_odometer: _times.collectionMileage,
        extension_start_date: extensionData?.previousEndDate ? formatDate(extensionData.previousEndDate) : '',
        rental_period_type: rental?.rental_period_type || 'Monthly',
        rental_status: rental?.status || '',
        pickup_location: rental?.pickup_location || '',
        return_location: rental?.return_location || '',
        delivery_address: rental?.delivery_address || '',
        // Scheduled AND actual collection/return times. {{pickup_time}} and
        // {{return_time}} previously interpolated the raw Postgres `time` value,
        // so signed contracts read "Pickup Time: 14:00:00"; they now come from
        // the shared formatter along with the new datetime placeholders.
        ...buildTimeVariables(_times),
        promo_code: rental?.promo_code || '',

        // Company / Tenant
        company_name: tenant?.company_name || 'Drive 247',
        company_email: tenant?.contact_email || '',
        company_phone: tenant?.contact_phone || tenant?.phone || '',
        company_address: tenant?.address || '',
        admin_name: tenant?.admin_name || '',
        admin_email: tenant?.admin_email || '',

        // Dates
        // Stamped in the tenant's timezone, not the server's. See
        // _todayInTenantZone above for why a bare toLocaleDateString was wrong.
        agreement_date: _todayInTenantZone,
        today_date: _todayInTenantZone,
        current_date: _todayInTenantZone,

        // Extension (empty if not an extension agreement — non-breaking)
        extension_previous_end_date: extensionData?.previousEndDate ? formatDate(extensionData.previousEndDate) : '',
        extension_new_end_date: extensionData?.newEndDate ? formatDate(extensionData.newEndDate) : '',
        extension_days: (() => {
            if (extensionData?.previousEndDate && extensionData?.newEndDate) {
                const diff = Math.ceil((new Date(extensionData.newEndDate).getTime() - new Date(extensionData.previousEndDate).getTime()) / (1000 * 60 * 60 * 24));
                return diff > 0 ? diff.toString() : '';
            }
            return '';
        })(),
        extension_number: extensionData?.extensionNumber ? extensionData.extensionNumber.toString() : '',
        extension_amount: extensionData?.extensionAmount != null ? formatCurrency(extensionData.extensionAmount, currencyCode) : '',
        extension_total: extensionData?.extensionAmount != null ? formatCurrency(extensionData.extensionAmount, currencyCode) : '',

        // Installment payment schedule (legacy variables — kept for old templates)
        installment_schedule: installment ? buildInstallmentScheduleHtml(installment, currencyCode) : '',
        has_installments: installment ? 'true' : 'false',
        installment_plan_type: installment ? installment.plan_type.charAt(0).toUpperCase() + installment.plan_type.slice(1) : '',
        installment_total_amount: installment ? formatCurrency(installment.total_installable_amount, currencyCode) : '',
        installment_upfront_amount: installment ? formatCurrency(installment.upfront_amount, currencyCode) : '',
        installment_count: installment ? installment.number_of_installments.toString() : '',
        installment_per_payment: installment ? formatCurrency(installment.installment_amount, currencyCode) : '',

        // Installment redesign variables (new template)
        plan_type: installment ? installment.plan_type.charAt(0).toUpperCase() + installment.plan_type.slice(1) : '',
        frequency_label: installment ? frequencyLabel(installment.unit, installment.payments_per_unit, installment.plan_type) : '',
        total_installments: installment ? installment.number_of_installments.toString() : '',
        installment_amount: installment ? formatCurrency(installment.installment_amount, currencyCode) : '',
        upfront_amount: installment ? formatCurrency(installment.upfront_amount, currencyCode) : '',
        upfront_breakdown: installment ? `${formatCurrency(installment.upfront_amount, currencyCode)} fees + ${formatCurrency(installment.installment_amount, currencyCode)} first installment` : '',
        splittable_amount: installment ? formatCurrency(installment.total_installable_amount, currencyCode) : '',
        // Deposit clause wording + amount.
        //
        // Two bugs fixed here. (1) This read `rental.security_deposit_amount`,
        // a column that does not exist on `rentals` — so the amount ALWAYS fell
        // through to the placeholder text and no signed agreement has ever
        // stated the actual deposit. (2) It hardcoded "hold", which is wrong in
        // a signed document for a tenant whose card is genuinely CHARGED: a hold
        // is ring-fenced and self-releases, a charge is money the operator took
        // and is obliged to return.
        //
        // Precedence matches resolveDepositAmount: a per-rental override wins
        // (including an explicit 0, meaning the operator opted this rental out),
        // then the per-vehicle amount when the tenant is in that mode, then the
        // tenant default.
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
        payment_schedule: installment ? buildPaymentScheduleText(installment, currencyCode) : '',
        first_payment_date: installment?.scheduled_installments?.[0]?.due_date ? formatDate(installment.scheduled_installments[0].due_date) : '',
        last_payment_date: installment?.scheduled_installments?.[installment.scheduled_installments.length - 1]?.due_date ? formatDate(installment.scheduled_installments[installment.scheduled_installments.length - 1].due_date) : '',
        collection_mode: installment?.collection_mode === 'manual' ? 'Manual collection' : 'Automatic card charging',
        payment_method_label: installment?.stripe_payment_method_id ? `card on file (ending ${String(installment.stripe_payment_method_id).slice(-4)})` : 'card to be saved at checkout',
        reminder_policy: 'If a scheduled payment cannot be collected, an email reminder will be sent every 24 hours with a secure link to settle the outstanding balance.',
        cumulative_clause: 'Where two or more scheduled payments remain outstanding, all unpaid amounts are bundled into a single cumulative charge. Settling the cumulative balance clears every prior unpaid installment in one go.',
        rental_total: installment ? formatCurrency(installment.total_installable_amount + installment.upfront_amount, currencyCode) : '',
        tenant_name: tenant?.company_name || 'Drive 247',

        // Additional drivers — synthetic fields merged onto the rental object
        // by the caller (see buildAdditionalDriverSlotFields). Empty strings
        // when the rental has none so each template line collapses naturally.
        additional_drivers_list: rental?.additional_drivers_list || '',
        additional_drivers_count: rental?.additional_drivers_count || '',
        additional_drivers: rental?.additional_drivers || '',
        additional_driver_1_name: rental?.additional_driver_1_name || '',
        additional_driver_1_email: rental?.additional_driver_1_email || '',
        additional_driver_1_phone: rental?.additional_driver_1_phone || '',
        additional_driver_1_license: rental?.additional_driver_1_license || '',
        additional_driver_2_name: rental?.additional_driver_2_name || '',
        additional_driver_2_email: rental?.additional_driver_2_email || '',
        additional_driver_2_phone: rental?.additional_driver_2_phone || '',
        additional_driver_2_license: rental?.additional_driver_2_license || '',
        additional_driver_3_name: rental?.additional_driver_3_name || '',
        additional_driver_3_email: rental?.additional_driver_3_email || '',
        additional_driver_3_phone: rental?.additional_driver_3_phone || '',
        additional_driver_3_license: rental?.additional_driver_3_license || '',
        additional_driver_4_name: rental?.additional_driver_4_name || '',
        additional_driver_4_email: rental?.additional_driver_4_email || '',
        additional_driver_4_phone: rental?.additional_driver_4_phone || '',
        additional_driver_4_license: rental?.additional_driver_4_license || '',
        additional_driver_5_name: rental?.additional_driver_5_name || '',
        additional_driver_5_email: rental?.additional_driver_5_email || '',
        additional_driver_5_phone: rental?.additional_driver_5_phone || '',
        additional_driver_5_license: rental?.additional_driver_5_license || '',
    };

    let result = template;
    // Conditional blocks, exactly as the portal preview resolves them
    // (lib/template-variables.ts replaceVariables). Without this pass the send
    // printed "{{#if is_gig_driver}}" and "{{/if}}" into the contract and kept
    // the gig-driver clause for a renter who is not one, so the preview the
    // operator approved was not the document the customer signed (QA R6.8).
    result = result.replace(
        /\{\{#if is_gig_driver\}\}([\s\S]*?)\{\{\/if\}\}/g,
        (_m: string, inner: string) => ((variables as any).is_gig_driver === 'Yes' ? inner : ''),
    );
    result = result.replace(
        /\{\{#if is_payg\}\}([\s\S]*?)\{\{\/if\}\}/g,
        (_m: string, inner: string) => ((variables as any).payg_period_label ? inner : ''),
    );
    for (const [key, value] of Object.entries(variables)) {
        // Tolerate 2-3 braces on each side. `{{{customer_name}}}` is Mustache /
        // Handlebars syntax for "insert unescaped", so operators type it by
        // habit — and Moore Luxe's live template does, in two places. Matching
        // exactly two braces substituted the inner pair and left the outer ones
        // stranded, so their signed contract reads:
        //   "between Moore Luxe LLC and {Ivita} (\"Renter\")"
        //   "Date: {September 9, 2026"
        // The counts are matched independently because `{{{rental_start_date}}`
        // (three open, two close) is just as easy to type as the balanced form.
        result = result.replace(new RegExp(`\\{{2,3}\\s*${key}\\s*\\}{2,3}`, 'gi'), value);
    }
    // Unwrap block-level elements that ended up inside <p> tags from variable substitution
    // e.g. <p><h2>...</h2><table>...</table></p> → <h2>...</h2><table>...</table>
    result = result.replace(/<p>(\s*<(?:h[1-6]|table|div|ul|ol|hr)[\s\S]*?)<\/p>/gi, (_, inner) => inner.trim());

    // Anything still in {{...}} form resolved to nothing. Substitution is
    // open-ended, so an unrecognised name survives all the way onto the page —
    // five production templates print things like "Renter Signature:
    // {{customer_signature}}" into contracts today. Blank reads as an unfilled
    // field; raw markup reads as broken software in a legal document.
    // BoldSign's {{@sig1}}/{{@init1}}/{{@date1}} tags cannot match this pattern.
    const _stripped = stripUnresolvedPlaceholders(result);
    if (_stripped.removed.length > 0) {
        console.warn(
            '[esign] Template references variables no engine supplies; removed rather than printing them into the contract:',
            _stripped.removed.join(', ')
        );
    }
    return _stripped.html;
}

function removeEmptyFields(html: string): string {
    return html
        .replace(/<tr>\s*<td>.*?<\/td>\s*<td>\s*<\/td>\s*<\/tr>/gi, '')
        .replace(/<p>\s*<strong>[^<]*:<\/strong>\s*<\/p>/gi, '')
        .replace(/<p>\s*<strong>[^<]*:<\/strong>(\s|&nbsp;)*<\/p>/gi, '')
        .replace(/<p>\s*<\/p>/gi, '')
        .replace(/<tr>\s*<td>.*?<\/td>\s*<td>\s+<\/td>\s*<\/tr>/gi, '');
}

// ============================================================================
// HTML → STRUCTURED BLOCKS PARSER
// ============================================================================

interface TextRun { text: string; bold: boolean; italic: boolean; underline: boolean; }
interface TableRow { cells: string[]; isHeader: boolean; }
type TextAlign = 'left' | 'center' | 'right';
interface PdfBlock {
    type: 'h1' | 'h2' | 'h3' | 'paragraph' | 'table' | 'bullet-list' | 'ordered-list' | 'hr' | 'image';
    runs?: TextRun[];
    rows?: TableRow[];
    items?: TextRun[][];
    align?: TextAlign;
    image?: { format: 'png' | 'jpeg'; base64: string };
}

// Agreements v2: the ONE image an agreement can carry, the operator's own
// signature, written by the v2 editor as a block between paragraphs:
//   <img data-operator-signature="true" src="data:image/png;base64,...">
// Every other <img> (a remote URL, an SVG, one without the attribute) is still
// ignored. No v1 template can contain this element: the v1 editor has no image.
const OPERATOR_SIGNATURE_MAX_SRC = 512_000;
function parseOperatorSignatureImg(tag: string): PdfBlock['image'] | null {
    if (!/\sdata-operator-signature\s*=\s*["']true["']/i.test(tag)) return null;
    const src = tag.match(/\ssrc\s*=\s*["']data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})["']/i);
    if (!src || src[0].length > OPERATOR_SIGNATURE_MAX_SRC) return null;
    return { format: src[1].toLowerCase() as 'png' | 'jpeg', base64: src[2] };
}

// Delegates to the shared decoder. The inline version handled seven entities and
// missed &rsquo;, &mdash; and &ndash; — all three of which OUR OWN injected
// deposit clause emits, so the raw markup printed into signed contracts
// ("charged to the Renter&rsquo;s payment method"). See lib/html-entities.ts.
function decodeEntities(str: string): string {
    return decodeHtmlEntities(str);
}

function stripTags(html: string): string {
    return sanitizePdfText(decodeEntities(html.replace(/<[^>]+>/g, '')).trim());
}

function parseInlineRuns(html: string, parentBold = false, parentItalic = false, parentUnderline = false): TextRun[] {
    const runs: TextRun[] = [];
    let remaining = html;

    // Match the first inline formatting tag
    const tagRe = /<(strong|b|em|i|u)((?:\s+[^>]*)?)>([\s\S]*?)<\/\1>/i;

    while (remaining.length > 0) {
        const match = remaining.match(tagRe);
        if (match && match.index !== undefined) {
            // Text before the tag
            if (match.index > 0) {
                const text = stripTags(remaining.substring(0, match.index));
                if (text) runs.push({ text, bold: parentBold, italic: parentItalic, underline: parentUnderline });
            }
            const tagName = match[1].toLowerCase();
            const innerHtml = match[3];
            const isBold = parentBold || tagName === 'strong' || tagName === 'b';
            const isItalic = parentItalic || tagName === 'em' || tagName === 'i';
            const isUnderline = parentUnderline || tagName === 'u';
            // Recurse for nested tags
            const innerRuns = parseInlineRuns(innerHtml, isBold, isItalic, isUnderline);
            runs.push(...innerRuns);
            remaining = remaining.substring(match.index + match[0].length);
        } else {
            const text = stripTags(remaining);
            if (text) runs.push({ text, bold: parentBold, italic: parentItalic, underline: parentUnderline });
            break;
        }
    }

    return runs.length > 0 ? runs : [{ text: '', bold: false, italic: false, underline: false }];
}

function extractAlign(tagHtml: string): TextAlign {
    const alignMatch = tagHtml.match(/text-align:\s*(left|center|right)/i);
    return (alignMatch ? alignMatch[1].toLowerCase() : 'left') as TextAlign;
}

function parseTableRows(tableHtml: string): TableRow[] {
    const rows: TableRow[] = [];
    const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let rowMatch;
    while ((rowMatch = rowRegex.exec(tableHtml)) !== null) {
        const rowContent = rowMatch[1];
        const isHeader = /<th/i.test(rowContent);
        const cellRegex = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
        const cells: string[] = [];
        let cellMatch;
        while ((cellMatch = cellRegex.exec(rowContent)) !== null) {
            cells.push(stripTags(cellMatch[1]));
        }
        if (cells.length > 0) {
            rows.push({ cells, isHeader });
        }
    }
    return rows;
}

function parseListItems(listHtml: string): TextRun[][] {
    const items: TextRun[][] = [];
    const itemRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
    let match;
    while ((match = itemRegex.exec(listHtml)) !== null) {
        const runs = parseInlineRuns(match[1]);
        if (runs.some(r => r.text.trim())) items.push(runs);
    }
    return items;
}

function parseHtmlToBlocks(html: string): PdfBlock[] {
    const blocks: PdfBlock[] = [];
    let cleaned = removeEmptyFields(html).replace(/\r\n/g, '\n');

    // Replace block-level elements with indexed markers to preserve document order
    let idx = 0;
    const blockMap = new Map<string, { tag: string; content: string; attrs: string }>();

    const replaceBlock = (tag: string) => (match: string, ...args: string[]) => {
        const key = `\n\x00BLOCK_${idx++}\x00\n`;
        // For tags with captured attrs group: args[0]=attrs, args[1]=content
        // For tags without attrs: args[0]=content
        const hasAttrs = args.length >= 2 && typeof args[1] === 'string';
        const attrs = hasAttrs ? (args[0] || '') : '';
        const content = hasAttrs ? (args[1] || '') : (args[0] || '');
        blockMap.set(key.trim(), { tag, content, attrs });
        return key;
    };

    // Order matters: tables first (they contain <td>/<th>/<p> which shouldn't be matched separately)
    cleaned = cleaned.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, replaceBlock('table'));
    cleaned = cleaned.replace(/<h1([^>]*)>([\s\S]*?)<\/h1>/gi, replaceBlock('h1'));
    cleaned = cleaned.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/gi, replaceBlock('h2'));
    cleaned = cleaned.replace(/<h3([^>]*)>([\s\S]*?)<\/h3>/gi, replaceBlock('h3'));
    cleaned = cleaned.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, replaceBlock('ul'));
    cleaned = cleaned.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, replaceBlock('ol'));
    cleaned = cleaned.replace(/<hr\s*\/?>/gi, () => {
        const key = `\n\x00BLOCK_${idx++}\x00\n`;
        blockMap.set(key.trim(), { tag: 'hr', content: '', attrs: '' });
        return key;
    });
    cleaned = cleaned.replace(/<p([^>]*)>([\s\S]*?)<\/p>/gi, replaceBlock('p'));
    // Last, so only an image standing between blocks is matched; one inside a
    // paragraph, cell or list item is stripped with the rest of its tags.
    cleaned = cleaned.replace(/<img\b[^>]*>/gi, (tag) => {
        if (!parseOperatorSignatureImg(tag)) return tag;
        const key = `\n\x00BLOCK_${idx++}\x00\n`;
        blockMap.set(key.trim(), { tag: 'img', content: tag, attrs: '' });
        return key;
    });

    // Split by lines and process in document order
    const parts = cleaned.split('\n').map(p => p.trim()).filter(Boolean);

    for (const part of parts) {
        const block = blockMap.get(part);
        if (block) {
            const align = extractAlign(block.attrs);
            switch (block.tag) {
                case 'hr':
                    blocks.push({ type: 'hr' });
                    break;
                case 'h1':
                    blocks.push({ type: 'h1', runs: parseInlineRuns(block.content), align });
                    break;
                case 'h2':
                    blocks.push({ type: 'h2', runs: parseInlineRuns(block.content), align });
                    break;
                case 'h3':
                    blocks.push({ type: 'h3', runs: parseInlineRuns(block.content), align });
                    break;
                case 'p': {
                    const runs = parseInlineRuns(block.content);
                    if (runs.some(r => r.text.trim())) {
                        blocks.push({ type: 'paragraph', runs, align });
                    }
                    break;
                }
                case 'table': {
                    const rows = parseTableRows(block.content);
                    if (rows.length > 0) blocks.push({ type: 'table', rows });
                    break;
                }
                case 'ul':
                    blocks.push({ type: 'bullet-list', items: parseListItems(block.content) });
                    break;
                case 'ol':
                    blocks.push({ type: 'ordered-list', items: parseListItems(block.content) });
                    break;
                case 'img': {
                    const image = parseOperatorSignatureImg(block.content);
                    if (image) blocks.push({ type: 'image', image });
                    break;
                }
            }
        } else {
            // Raw text outside any block tag — skip internal markers and strip control chars
            if (/\x00/.test(part)) continue;
            const text = stripTags(part).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
            if (text) {
                blocks.push({ type: 'paragraph', runs: [{ text, bold: false, italic: false, underline: false }] });
            }
        }
    }

    return blocks;
}

// ============================================================================
// STRUCTURED PDF RENDERER
// ============================================================================

/**
 * Sanitize text for pdf-lib's StandardFonts (WinAnsi/CP1252 only).
 * Replaces common Unicode chars with WinAnsi-compatible equivalents and
 * substitutes anything still outside WinAnsi with '?' to avoid encoding errors
 * like: WinAnsi cannot encode "" (0x2610).
 */
const WINANSI_REPLACEMENTS: Record<string, string> = {
    '': '[ ]',  // ballot box
    '': '[x]',  // ballot box with check
    '': '[x]',  // ballot box with x
    '': 'Y',    // check mark
    '': 'Y',    // heavy check mark
    '': 'X',    // ballot x
    '': 'X',    // heavy ballot x
    '→': '->',   // → rightwards arrow
    '←': '<-',   // ← leftwards arrow
    '⇒': '=>',   // ⇒
    ' ': ' ',    // nbsp -> regular space
};
// CP1252 high chars (0x80–0x9F range) that ARE encodable by WinAnsi
const WINANSI_HIGH = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
function sanitizePdfText(s: string): string {
    if (!s) return '';
    let out = '';
    for (const ch of s) {
        const replacement = WINANSI_REPLACEMENTS[ch];
        if (replacement !== undefined) { out += replacement; continue; }
        const code = ch.codePointAt(0)!;
        if (code === 0x09 || code === 0x0A || code === 0x0D) { out += ch; continue; }
        if (code < 0x20) continue;
        if (code <= 0x7E) { out += ch; continue; }
        if (code >= 0xA0 && code <= 0xFF) { out += ch; continue; }
        if (WINANSI_HIGH.has(ch)) { out += ch; continue; }
        out += '?';
    }
    return out;
}

/**
 * Same as sanitizePdfText, but for text drawn on ONE line.
 *
 * sanitizePdfText deliberately preserves \t \n \r, because the multi-line
 * renderers need them: renderTextToPdf splits on '\n', and drawWrappedRuns
 * splits on /\s+/. Both consume the newline before it ever reaches pdf-lib.
 *
 * The single-line draw sites do NOT split. They hand the string straight to
 * font.widthOfTextAtSize() and page.drawText(), and pdf-lib's WinAnsi encoder
 * throws on a newline:
 *     WinAnsi cannot encode "\n" (0x000a)
 * That throw happens before the BoldSign document is ever created, so the
 * agreement fails with document_id NULL and the operator sees only
 * "Not Sent" with a Retry button that cannot ever succeed — 26 consecutive
 * failures for Kedic Services (2026-08-09 to 08-11) before this was found.
 *
 * Collapsing to a single space is right for a table cell: the cell is one line
 * high and the text is width-truncated below anyway, so preserving the break
 * would gain nothing even if pdf-lib allowed it.
 */
function sanitizePdfLine(s: string): string {
    return sanitizePdfText(s).replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim();
}

const PAGE_W = 595;  // A4
const PAGE_H = 842;
const MARGIN = 50;
const CONTENT_W = PAGE_W - MARGIN * 2;
const ESIGN_TAG_SPLIT_RE = /(\{\{@\w+\}\})/;
const ESIGN_TAG_TEST_RE = /\{\{@\w+\}\}/;

interface PdfCtx {
    doc: PDFDocument;
    page: PDFPage;
    y: number;
    font: PDFFont;
    boldFont: PDFFont;
    italicFont: PDFFont;
    boldItalicFont: PDFFont;
}

function newPage(ctx: PdfCtx) {
    ctx.page = ctx.doc.addPage([PAGE_W, PAGE_H]);
    ctx.y = PAGE_H - MARGIN;
}

function ensureSpace(ctx: PdfCtx, needed: number) {
    if (ctx.y - needed < MARGIN) newPage(ctx);
}

function pickFont(ctx: PdfCtx, bold: boolean, italic: boolean): PDFFont {
    if (bold && italic) return ctx.boldItalicFont;
    if (bold) return ctx.boldFont;
    if (italic) return ctx.italicFont;
    return ctx.font;
}

/** Draw text, rendering e-sign tags in white (invisible but BoldSign-detectable) */
function drawText(ctx: PdfCtx, rawText: string, x: number, fontSize: number, useFont: PDFFont, underline: boolean = false) {
    // sanitizePdfLine, NOT sanitizePdfText. This helper draws at a single
    // baseline and never splits, so a preserved newline reaches pdf-lib and
    // throws "WinAnsi cannot encode \n". The multi-line renderers
    // (renderTextToPdf, drawWrappedRuns) keep using sanitizePdfText because
    // they consume the newline themselves before drawing.
    const text = sanitizePdfLine(rawText);
    if (ESIGN_TAG_TEST_RE.test(text)) {
        const segments = text.split(ESIGN_TAG_SPLIT_RE);
        let xPos = x;
        for (const seg of segments) {
            if (!seg) continue;
            const isTag = /^\{\{@\w+\}\}$/.test(seg);
            ctx.page.drawText(seg, {
                x: xPos, y: ctx.y, size: fontSize, font: useFont,
                color: isTag ? rgb(1, 1, 1) : rgb(0, 0, 0),
            });
            const segW = useFont.widthOfTextAtSize(seg, fontSize);
            if (underline && !isTag) {
                ctx.page.drawLine({
                    start: { x: xPos, y: ctx.y - 1.5 },
                    end: { x: xPos + segW, y: ctx.y - 1.5 },
                    thickness: 0.5, color: rgb(0, 0, 0),
                });
            }
            xPos += segW;
        }
    } else {
        ctx.page.drawText(text, { x, y: ctx.y, size: fontSize, font: useFont, color: rgb(0, 0, 0) });
        if (underline) {
            const textW = useFont.widthOfTextAtSize(text, fontSize);
            ctx.page.drawLine({
                start: { x, y: ctx.y - 1.5 },
                end: { x: x + textW, y: ctx.y - 1.5 },
                thickness: 0.5, color: rgb(0, 0, 0),
            });
        }
    }
}

/** Measure total width of runs */
function measureRunsWidth(ctx: PdfCtx, runs: TextRun[], fontSize: number, forceBold: boolean): number {
    let totalW = 0;
    for (const run of runs) {
        const f = pickFont(ctx, run.bold || forceBold, run.italic);
        const words = run.text.split(/\s+/).filter(Boolean);
        for (let i = 0; i < words.length; i++) {
            totalW += f.widthOfTextAtSize(words[i], fontSize);
            if (i < words.length - 1) totalW += f.widthOfTextAtSize(' ', fontSize);
        }
    }
    return totalW;
}

/** Word-wrap and draw a sequence of text runs */
function drawWrappedRuns(ctx: PdfCtx, runs: TextRun[], fontSize: number, lineHeight: number, forceBold: boolean, indent: number = 0, align: TextAlign = 'left') {
    const maxW = CONTENT_W - indent;
    const startX = MARGIN + indent;
    let xPos = startX;

    // For center/right alignment on single-line content, calculate offset
    if (align !== 'left') {
        const totalW = measureRunsWidth(ctx, runs, fontSize, forceBold);
        if (totalW <= maxW) {
            if (align === 'center') xPos = startX + (maxW - totalW) / 2;
            else if (align === 'right') xPos = startX + maxW - totalW;
        }
    }

    for (const run of runs) {
        const f = pickFont(ctx, run.bold || forceBold, run.italic);
        const words = run.text.split(/\s+/).filter(Boolean);

        for (let i = 0; i < words.length; i++) {
            const word = words[i];
            const wordW = f.widthOfTextAtSize(word, fontSize);
            const spaceW = f.widthOfTextAtSize(' ', fontSize);

            // Wrap to next line if needed
            if (xPos > startX && xPos + wordW > startX + maxW) {
                ctx.y -= lineHeight;
                ensureSpace(ctx, lineHeight);
                xPos = startX;
            }

            drawText(ctx, word, xPos, fontSize, f, run.underline);
            xPos += wordW + spaceW;
        }
    }

    ctx.y -= lineHeight;
}

/**
 * BoldSign draws the signature field (Size.Height 50 below) DOWNWARD from where
 * the {{@sig1}} tag sits, but the tag's line is only one body line tall. The
 * next line ("Date signed: {{@date1}}" in most templates) used to land inside
 * the field, so the signed PDF printed the signature over the date (QA R6.7).
 * The line holding the tag now keeps the rest of the field's height clear.
 * (Declared inside each renderer: tests lift these functions out on their own.)
 */
async function renderBlocksToPdf(ctx: PdfCtx, blocks: PdfBlock[]) {
    const SIG_TAG_RE = /\{\{@sig1\}\}/;
    const SIG_FIELD_CLEARANCE = 40;
    const S = { h1: 16, h2: 13, h3: 11, body: 10 };
    const LH = { h1: 22, h2: 18, h3: 15, body: 14 };

    for (const block of blocks) {
        switch (block.type) {
            case 'h1': {
                ensureSpace(ctx, S.h1 + 16);
                ctx.y -= 14;
                drawWrappedRuns(ctx, block.runs || [], S.h1, LH.h1, true, 0, block.align || 'left');
                ctx.y -= 4;
                break;
            }
            case 'h2': {
                ensureSpace(ctx, S.h2 + 14);
                ctx.y -= 12;
                drawWrappedRuns(ctx, block.runs || [], S.h2, LH.h2, true, 0, block.align || 'left');
                ctx.page.drawLine({
                    start: { x: MARGIN, y: ctx.y + 4 },
                    end: { x: PAGE_W - MARGIN, y: ctx.y + 4 },
                    thickness: 0.5, color: rgb(0.8, 0.8, 0.8),
                });
                ctx.y -= 6;
                break;
            }
            case 'h3': {
                ensureSpace(ctx, S.h3 + 10);
                ctx.y -= 8;
                drawWrappedRuns(ctx, block.runs || [], S.h3, LH.h3, true, 0, block.align || 'left');
                ctx.y -= 2;
                break;
            }
            case 'paragraph': {
                const holdsSignature = SIG_TAG_RE.test((block.runs || []).map((r) => r.text).join(''));
                ensureSpace(ctx, holdsSignature ? LH.body + SIG_FIELD_CLEARANCE : LH.body);
                drawWrappedRuns(ctx, block.runs || [], S.body, LH.body, false, 0, block.align || 'left');
                ctx.y -= 2;
                if (holdsSignature) ctx.y -= SIG_FIELD_CLEARANCE;
                break;
            }
            case 'table': {
                const rows = block.rows || [];
                if (rows.length === 0) break;

                const colCount = Math.max(...rows.map(r => r.cells.length));
                if (colCount === 0) break;

                const colW = CONTENT_W / colCount;
                const cellPad = 6;
                const rowH = LH.body + cellPad * 2;

                ctx.y -= 6;

                for (const row of rows) {
                    ensureSpace(ctx, rowH + 2);
                    const topY = ctx.y;

                    if (row.isHeader) {
                        ctx.page.drawRectangle({
                            x: MARGIN, y: topY - rowH,
                            width: CONTENT_W, height: rowH,
                            color: rgb(0.94, 0.94, 0.96),
                        });
                    }

                    for (let c = 0; c < colCount; c++) {
                        const cellX = MARGIN + c * colW;
                        const cellText = c < row.cells.length ? row.cells[c] : '';
                        const cellFont = row.isHeader ? ctx.boldFont : ctx.font;

                        ctx.page.drawRectangle({
                            x: cellX, y: topY - rowH,
                            width: colW, height: rowH,
                            borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 0.5,
                        });

                        if (cellText) {
                            // sanitizePdfLine, NOT sanitizePdfText: a table cell is
                            // drawn on one line and never splits, so a newline
                            // surviving to drawText below throws
                            // "WinAnsi cannot encode \n" and kills the whole
                            // agreement before it reaches BoldSign.
                            let display = sanitizePdfLine(cellText);
                            const maxTextW = colW - cellPad * 2;
                            while (cellFont.widthOfTextAtSize(display, S.body) > maxTextW && display.length > 1) {
                                display = display.slice(0, -1);
                            }
                            const textY = topY - cellPad - S.body + 2;
                            // Draw directly on page at exact position (not using ctx.y)
                            if (ESIGN_TAG_TEST_RE.test(display)) {
                                const segs = display.split(ESIGN_TAG_SPLIT_RE);
                                let xPos = cellX + cellPad;
                                for (const seg of segs) {
                                    if (!seg) continue;
                                    const isTag = /^\{\{@\w+\}\}$/.test(seg);
                                    ctx.page.drawText(seg, {
                                        x: xPos, y: textY, size: S.body, font: cellFont,
                                        color: isTag ? rgb(1, 1, 1) : rgb(0, 0, 0),
                                    });
                                    xPos += cellFont.widthOfTextAtSize(seg, S.body);
                                }
                            } else {
                                ctx.page.drawText(display, {
                                    x: cellX + cellPad, y: textY,
                                    size: S.body, font: cellFont, color: rgb(0, 0, 0),
                                });
                            }
                        }
                    }

                    ctx.y = topY - rowH;
                }
                ctx.y -= 6;
                break;
            }
            case 'bullet-list':
            case 'ordered-list': {
                const items = block.items || [];
                ctx.y -= 2;
                items.forEach((item, i) => {
                    ensureSpace(ctx, LH.body);
                    const bullet = block.type === 'bullet-list' ? '\u2022' : `${i + 1}.`;
                    const bulletW = ctx.font.widthOfTextAtSize(bullet + '  ', S.body);
                    ctx.page.drawText(bullet, {
                        x: MARGIN + 8, y: ctx.y, size: S.body, font: ctx.font, color: rgb(0, 0, 0),
                    });
                    const itemRuns = Array.isArray(item) ? item as TextRun[] : [{ text: String(item), bold: false, italic: false, underline: false }];
                    drawWrappedRuns(ctx, itemRuns, S.body, LH.body, false, 8 + bulletW);
                });
                ctx.y -= 4;
                break;
            }
            case 'hr': {
                ensureSpace(ctx, 20);
                ctx.y -= 8;
                ctx.page.drawLine({
                    start: { x: MARGIN, y: ctx.y },
                    end: { x: PAGE_W - MARGIN, y: ctx.y },
                    thickness: 0.5, color: rgb(0.7, 0.7, 0.7),
                });
                ctx.y -= 8;
                break;
            }
            case 'image': {
                // The operator's signature: at most 200 x 70pt, aspect kept,
                // never enlarged. An image pdf-lib cannot decode is left out
                // rather than failing the whole agreement.
                if (!block.image) break;
                let img;
                try {
                    img = block.image.format === 'png'
                        ? await ctx.doc.embedPng(block.image.base64)
                        : await ctx.doc.embedJpg(block.image.base64);
                } catch (e) {
                    console.warn('Operator signature image could not be embedded, so it is left out:', e);
                    break;
                }
                const scale = Math.min(200 / img.width, 70 / img.height, 1);
                const w = img.width * scale;
                const h = img.height * scale;
                ensureSpace(ctx, h + 4);
                ctx.page.drawImage(img, { x: MARGIN, y: ctx.y - h + S.body, width: w, height: h });
                ctx.y -= h + 4;
                break;
            }
        }
    }
}

// ============================================================================
// PLAIN TEXT → PDF (for default template fallback)
// ============================================================================

function renderTextToPdf(ctx: PdfCtx, text: string) {
    const SIG_TAG_RE = /\{\{@sig1\}\}/; // see renderBlocksToPdf
    const SIG_FIELD_CLEARANCE = 40;
    const fontSize = 10;
    const lineHeight = 14;
    const maxWidth = CONTENT_W;

    const lines = text.split('\n');
    for (const rawLine of lines) {
        // Splitting on '\n' leaves the '\r' of every CRLF line, and tabs are
        // preserved by sanitizePdfText by design. Both reach
        // widthOfTextAtSize() below, which encodes and throws
        // `WinAnsi cannot encode`. Strip them before measuring, not after.
        const line = rawLine.replace(/[\r\n\t]+/g, ' ');
        const words = line.split(' ');
        let currentLine = '';
        for (const word of words) {
            const testLine = currentLine ? `${currentLine} ${word}` : word;
            const width = ctx.font.widthOfTextAtSize(testLine, fontSize);
            if (width > maxWidth && currentLine) {
                ensureSpace(ctx, lineHeight);
                const isHeader = currentLine.startsWith('=') || (currentLine === currentLine.toUpperCase() && currentLine.length > 3 && !currentLine.startsWith('{{'));
                drawText(ctx, currentLine, MARGIN, fontSize, isHeader ? ctx.boldFont : ctx.font);
                ctx.y -= lineHeight;
                currentLine = word;
            } else {
                currentLine = testLine;
            }
        }
        ensureSpace(ctx, lineHeight);
        if (currentLine) {
            const isHeader = currentLine.startsWith('=') || (currentLine === currentLine.toUpperCase() && currentLine.length > 3 && !currentLine.startsWith('{{'));
            drawText(ctx, currentLine, MARGIN, fontSize, isHeader ? ctx.boldFont : ctx.font);
        }
        ctx.y -= lineHeight;
        if (SIG_TAG_RE.test(line)) ctx.y -= SIG_FIELD_CLEARANCE;
    }
}

// ============================================================================
// DEFAULT TEXT TEMPLATE (when tenant has no custom template)
// ============================================================================


/**
 * Record an agreement send that failed, so the operator can see WHY and retry.
 *
 * Before this, every failure path except insufficient-credits wrote nothing at
 * all: no row, no error, no attempt log. A rental simply stayed at
 * document_status='pending' with envelope_sent_at NULL, and an operator
 * reporting "I couldn't get the agreement to send" could not be answered even
 * with database access. The credit_failed path was the one place that did this
 * properly; this generalises it.
 *
 * Deliberately best-effort and never throws: this runs on the way out of an
 * already-failing request, and a bookkeeping error must not mask the real one.
 *
 * document_status has no CHECK constraint (verified against production), so
 * 'send_failed' needs no migration. agreement_type DOES have one
 * (original|extension) — hence the normalisation.
 */
async function recordSendFailure(
    supabase: any,
    body: any,
    rental: any,
    boldsignMode: 'test' | 'live',
    reason: string,
    detail?: string | null,
): Promise<void> {
    try {
        const rawType = body?.agreementType || 'original';
        const agreementType = rawType === 'extension' ? 'extension' : 'original';
        await supabase.from('rental_agreements').insert({
            rental_id: body?.rentalId,
            tenant_id: body?.tenantId,
            agreement_type: agreementType,
            document_status: 'send_failed',
            boldsign_mode: boldsignMode,
            // Same gap as credit_failed: the document never reached BoldSign, so no
            // email was attempted -- but this wrote only the error and left
            // email_delivery_status NULL, which is indistinguishable from a row
            // predating delivery tracking. The operator could not tell "we never
            // tried" from "we tried and heard nothing".
            email_delivery_status: 'not_attempted_send_failed',
            email_delivery_error: [reason, detail].filter(Boolean).join(' — ').slice(0, 500),
            period_start_date: agreementType === 'extension' && body?.extensionPreviousEndDate
                ? body.extensionPreviousEndDate : rental?.start_date || null,
            period_end_date: agreementType === 'extension' && body?.extensionNewEndDate
                ? body.extensionNewEndDate : rental?.end_date || null,
        });
        // Mirror onto the rental so the list view reflects it too, but never
        // overwrite a rental that already has a good agreement.
        if (agreementType === 'original' && rental?.document_status !== 'completed') {
            await supabase.from('rentals')
                .update({ document_status: 'send_failed' })
                .eq('id', body?.rentalId);
        }
    } catch (e) {
        console.error('Failed to record agreement send failure:', e);
    }
}

function generateDefaultAgreement(rental: any, customer: any, vehicle: any, tenant: any, currencyCode: string = 'USD', extensionData?: { previousEndDate?: string; newEndDate?: string; extensionNumber?: number; extensionAmount?: number }, termsText: string = '', timeFacts?: RentalTimeFacts): string {
    const companyName = tenant?.company_name || 'Drive 247';
    // This path never touches processTemplate, so the times have to be composed
    // here too — a tenant with no stored template must not be the one tenant
    // whose contract omits when the vehicle changed hands.
    const _times = timeFacts ?? buildRentalTimeFacts(rental, tenant, []);
    const line = (label: string, value: string | null | undefined) => value ? `${label}: ${value}` : '';
    const lines = (...parts: string[]) => parts.filter(Boolean).join('\n');

    const isExtension = !!extensionData?.extensionNumber;
    const agreementTitle = isExtension
        ? `RENTAL EXTENSION AGREEMENT - Extension #${extensionData!.extensionNumber}`
        : 'RENTAL AGREEMENT';

    return `
${agreementTitle}
${'='.repeat(70)}

Date: ${formatZonedDate(new Date(), _times.timeZone)}
${isExtension ? `Agreement Type: Extension #${extensionData!.extensionNumber}` : 'Agreement Type: Original Rental Agreement'}
Reference: ${rental?.id?.substring(0, 8)?.toUpperCase() || 'N/A'}

${'='.repeat(70)}

LANDLORD: ${companyName}
${lines(tenant?.contact_email, tenant?.contact_phone)}

${'='.repeat(70)}

CUSTOMER:
${lines(
    line('Name', customer?.name),
    line('Email', customer?.email),
    line('Phone', customer?.phone)
)}

${'='.repeat(70)}

VEHICLE:
${lines(
    line('Registration', vehicle?.reg),
    (vehicle?.make || vehicle?.model) ? `Make & Model: ${[vehicle?.make, vehicle?.model].filter(Boolean).join(' ')}` : ''
)}

${'='.repeat(70)}

RENTAL TERMS:
${lines(
    line('Start Date', isExtension && extensionData?.previousEndDate
        ? formatDate(extensionData.previousEndDate)
        : formatDate(rental?.start_date)),
    line('End Date', isExtension && extensionData?.newEndDate
        ? formatDate(extensionData.newEndDate)
        : (rental?.end_date ? formatDate(rental.end_date) : 'Ongoing')),
    line('Rental Price', (() => {
        const type = rental?.rental_period_type || 'Monthly';
        const rate = type === 'Daily' ? vehicle?.daily_rent : type === 'Weekly' ? vehicle?.weekly_rent : vehicle?.monthly_rent;
        return `${formatCurrency(rate, currencyCode)} (${type})`;
    })()),
    // Mileage must appear in the contract the customer signs — an excess-mileage
    // charge cannot be enforced against a limit the document never stated.
    line('Mileage Allowance', resolveAgreementMileage(rental, vehicle, (tenant as any)?.monthly_tier_days ?? 30).allowance),
    line('Excess Mileage Rate', resolveAgreementMileage(rental, vehicle, (tenant as any)?.monthly_tier_days ?? 30).excessRate)
)}

${'='.repeat(70)}

VEHICLE COLLECTION & RETURN:
${lines(
    line('Scheduled Collection', _times.scheduledPickup),
    line('Scheduled Return', _times.scheduledReturn),
    // The two lines an insurer asks for. `line()` returns '' for a falsy value
    // and `lines()` filters those out, so a rental whose keys have not changed
    // hands prints no empty label rather than an unanswered one.
    line('Vehicle Collected', _times.collectedAt),
    line('Vehicle Returned', _times.returnedAt),
    line('Odometer at Collection', _times.collectionMileage),
    line('Odometer at Return', _times.returnMileage),
    line('Times Recorded In', _times.timeZone)
)}
${isExtension ? `
${'='.repeat(70)}

EXTENSION DETAILS:
${lines(
    `Extension Number: #${extensionData!.extensionNumber}`,
    line('Previous End Date', extensionData!.previousEndDate ? formatDate(extensionData!.previousEndDate) : ''),
    line('New End Date', extensionData!.newEndDate ? formatDate(extensionData!.newEndDate) : ''),
    (() => {
        if (extensionData!.previousEndDate && extensionData!.newEndDate) {
            const diff = Math.ceil((new Date(extensionData!.newEndDate).getTime() - new Date(extensionData!.previousEndDate).getTime()) / (1000 * 60 * 60 * 24));
            return diff > 0 ? `Extension Duration: ${diff} day${diff !== 1 ? 's' : ''}` : '';
        }
        return '';
    })(),
    extensionData!.extensionAmount != null ? line('Extension Fee', formatCurrency(extensionData!.extensionAmount, currencyCode)) : ''
)}` : ''}

${'='.repeat(70)}

TERMS:
1. Customer agrees to rent the vehicle for the specified period.
2. Customer will maintain the vehicle in good condition.
3. Customer is responsible for any damage during rental.
${termsText ? `\n${'-'.repeat(70)}\nOPERATOR TERMS & CONDITIONS:\n\n${termsText}\n` : ''}
${tenant?.integration_bonzah === true ? `\n${'-'.repeat(70)}\n${BONZAH_INSURANCE_ADDENDUM_TEXT}\n` : ''}

${'='.repeat(70)}

SIGNATURE:

Customer Signature: _________________________

Date: ______________

${'='.repeat(70)}
${companyName} - Generated: ${formatZonedDateTime(new Date(), _times.timeZone)}
`;
}

// ============================================================================
// PLATFORM DISCLAIMER (appended to every agreement)
// ============================================================================

const PLATFORM_DISCLAIMER_BLOCKS: PdfBlock[] = [
    { type: 'hr' },
    { type: 'paragraph', runs: [{ text: 'Platform Disclaimer', bold: true, italic: false, underline: false }] },
    {
        type: 'paragraph',
        runs: [{
            text: 'The parties acknowledge that Drive247 is a software platform operated by Cortek Systems Ltd, which provides technology services solely to facilitate booking, documentation, and administrative processes for vehicle rental companies. Drive247 and Cortek Systems Ltd are not a party to this Rental Agreement and do not own, lease, manage, insure, or control any vehicles listed on the platform.',
            bold: false, italic: false, underline: false,
        }],
    },
    {
        type: 'paragraph',
        runs: [{
            text: 'All contractual obligations, responsibilities, and liabilities relating to the rental transaction, including vehicle condition, insurance coverage, payment collection, disputes, and claims, exist solely between the Rental Company and the Renter. Drive247 and Cortek Systems Ltd shall have no liability for any losses, damages, claims, disputes, or obligations arising from or relating to this rental transaction.',
            bold: false, italic: false, underline: false,
        }],
    },
];

// ============================================================================
// MAIN API HANDLER
// ============================================================================

export async function POST(request: NextRequest) {
    // Hoisted so the outer catch can still record WHY a send failed. Everything
    // below is declared inside the try, so without this an unexpected throw
    // leaves no trace at all — which is precisely the gap being closed here.
    let outerBody: any = null;
    let outerRental: any = null;
    let outerMode: 'test' | 'live' = 'test';
    let outerSupabase: any = null;

    try {
        const body = await request.json() as ESignRequest;
        outerBody = body;

        console.log('='.repeat(50));
        console.log('PORTAL ESIGN API (BoldSign)');
        console.log('='.repeat(50));
        console.log('Rental ID:', body.rentalId);
        console.log('Customer:', body.customerName, body.customerEmail);
        console.log('Tenant ID:', body.tenantId);

        if (!body.rentalId || !body.customerEmail || !body.customerName) {
            return NextResponse.json({ ok: false, error: 'Missing required fields' }, { status: 400 });
        }

        const supabase = createClient(supabaseUrl, supabaseServiceKey);
        outerSupabase = supabase;

        // Fetch rental with related data
        const { data: rental } = await supabase
            .from('rentals')
            .select(`*, customers:customer_id(*), vehicles:vehicle_id(*)`)
            .eq('id', body.rentalId)
            .single();

        const customer = rental?.customers || { name: body.customerName, email: body.customerEmail };
        const vehicle = rental?.vehicles || { make: '', model: '', reg: 'N/A' };

        // Agreements v2: an explicitly chosen template, read here, before any
        // credit is spent, and only from the rental's own tenant. Without
        // `templateId` nothing here runs and the template is picked below
        // exactly as it always was.
        let requestedTemplate: { template_content: string | null } | null = null;
        if (body.templateId) {
            if (rental?.tenant_id && rental.tenant_id === body.tenantId) {
                const { data: picked } = await supabase
                    .from('agreement_templates')
                    .select('template_content')
                    .eq('id', body.templateId)
                    .eq('tenant_id', rental.tenant_id)
                    .maybeSingle();
                requestedTemplate = picked;
            }
            if (!requestedTemplate) {
                return NextResponse.json({ ok: false, error: 'Template not found' }, { status: 400 });
            }
            // A template with no wording ("<p></p>") would otherwise reach the
            // customer as an empty contract, or as the built-in text below.
            // Blank means what isBlankHtml (settings-v2/message-rules) means,
            // the rule that keeps it out of the v2 picker: no text once the
            // tags are gone, and no image, table or rule either.
            const requestedWording = requestedTemplate.template_content ?? '';
            if (!stripTags(requestedWording) && !/<(img|table|hr)\b/i.test(requestedWording)) {
                return NextResponse.json({ ok: false, error: 'That template has no wording yet.' }, { status: 400 });
            }
        }

        // Fetch latest identity verification for this customer
        let verification: any = null;
        const customerId = rental?.customer_id || (customer as any)?.id;
        if (customerId) {
            const { data: verificationData } = await supabase
                .from('identity_verifications')
                .select('date_of_birth, document_number, document_expiry_date, document_type, address')
                .eq('customer_id', customerId)
                .eq('review_result', 'GREEN') // R15: never print what a failed check read
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();
            verification = verificationData;
            console.log('Verification data:', verification ? 'found' : 'none');
        }

        // Fetch tenant
        let tenant = null;
        if (body.tenantId) {
            const { data: tenantData } = await supabase
                .from('tenants')
                // integration_bonzah drives the Bonzah insurance addendum below.
                // `slug` feeds resolveBoldSignMode(), which is slug-keyed AND column-keyed:
                // `tenants.portal_experience` is the second term, read in a query of
                // its own so an unreadable column cannot refuse this whole row.
                .select('slug, company_name, contact_email, contact_phone, phone, address, admin_name, admin_email, currency_code, logo_url, boldsign_mode, boldsign_test_brand_id, boldsign_live_brand_id, monthly_tier_days, integration_bonzah, deposit_charge_enabled, deposit_mode, global_deposit_amount, security_deposit_enabled, timezone')
                .eq('id', body.tenantId)
                .single();
            tenant = tenantData;
        }

        // Bonzah requires their insurance addendum on every agreement issued by a
        // rental company that offers their products. Tenant-level only: it is a
        // disclosure that Bonzah is available, not a receipt for a purchase, so it
        // appears whether or not this renter bought coverage. See bonzah-addendum.ts.
        const isBonzahTenant = (tenant as any)?.integration_bonzah === true;

        // Key handovers — the ACTUAL times the vehicle changed hands, which is
        // what an insurer asks for after an accident and what no document this
        // system produced had ever stated. At most two rows exist per rental
        // (UNIQUE on rental_id, handover_type), so this is an unfiltered read.
        //
        // A row here does NOT mean the handover happened: rows are created as
        // soon as anyone uploads a condition photo or types an odometer reading,
        // and carry handed_at = NULL until an operator confirms. That NULL is the
        // only completion flag in the schema, and buildRentalTimeFacts treats it
        // as "not yet handed over" rather than rendering a blank timestamp.
        let handoverRows: HandoverRow[] = [];
        if (body.rentalId) {
            const { data: handoverData, error: handoverError } = await supabase
                .from('rental_key_handovers')
                .select('handover_type, handed_at, mileage')
                .eq('rental_id', body.rentalId);
            // Logged, never thrown. A missing timestamp must degrade to a row
            // that drops out of the document; it must never block a tenant from
            // issuing the contract itself.
            if (handoverError) {
                console.error('Failed to load key handovers for agreement:', handoverError);
            }
            handoverRows = (handoverData as HandoverRow[]) || [];
        }
        const timeFacts = buildRentalTimeFacts(rental, tenant, handoverRows);

        // Fetch installment plan if rental has one
        let installment: InstallmentData | null = null;
        if (body.rentalId) {
            const { data: plan } = await supabase
                .from('installment_plans')
                .select('plan_type, total_installable_amount, number_of_installments, installment_amount, upfront_amount, status, unit, payments_per_unit, collection_mode, stripe_payment_method_id')
                .eq('rental_id', body.rentalId)
                .in('status', ['active', 'pending'])
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();
            if (plan) {
                const { data: scheduled } = await supabase
                    .from('scheduled_installments')
                    .select('installment_number, amount, due_date, status')
                    .eq('rental_id', body.rentalId)
                    .order('installment_number', { ascending: true });
                installment = { ...plan, scheduled_installments: scheduled || [] } as InstallmentData;
                console.log(`Installment plan found: ${plan.plan_type}, ${plan.number_of_installments} payments`);
            }
        }

        // Fetch additional drivers and merge synthetic fields onto rental so
        // they flow through processTemplate's variables map.
        let additionalDrivers: AdditionalDriverRow[] = [];
        if (body.rentalId) {
            const { data: addlRows } = await supabase
                .from('rental_additional_drivers')
                .select('id, name, email, phone, license_number')
                .eq('rental_id', body.rentalId)
                // Secondary drivers are verified and listed only, never on the agreement.
                .eq('listing_only', false)
                .order('created_at', { ascending: true });
            additionalDrivers = (addlRows || []) as AdditionalDriverRow[];
            console.log(`Additional drivers: ${additionalDrivers.length}`);
        }
        if (rental && additionalDrivers.length >= 0) {
            Object.assign(rental, buildAdditionalDriverSlotFields(additionalDrivers));
        }

        // ── Generate PDF ──
        const currencyCode = tenant?.currency_code || 'USD';
        const pdfDoc = await PDFDocument.create();
        const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
        const italicFont = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
        const boldItalicFont = await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique);
        const ctx: PdfCtx = { doc: pdfDoc, page: pdfDoc.addPage([PAGE_W, PAGE_H]), y: PAGE_H - MARGIN, font, boldFont, italicFont, boldItalicFont };

        let hasCustomTemplate = false;
        // Declared HERE, in the scope shared by both render branches. These were
        // originally declared inside the stored-template block, which made them
        // unreachable from the plain-text fallback below — a ReferenceError for
        // every tenant without a stored template.
        let termsBlockHtml = '';
        let hasMileageConfigured = false;
        let processedHtml = '';

        // ── Hardcoded Agreement Type banner at the top of every PDF ──
        const isExtensionAgreement = body.agreementType === 'extension' && body.extensionNumber;
        const agreementTypeLabel = isExtensionAgreement
            ? `EXTENSION AGREEMENT #${body.extensionNumber}`
            : body.agreementType === 'payg'
                ? 'PAYG RENTAL AGREEMENT'
                : body.agreementType === 'installment'
                    ? 'INSTALLMENT RENTAL AGREEMENT'
                    : 'ORIGINAL RENTAL AGREEMENT';
        // Draw a visible banner box
        const bannerHeight = 32;
        const bannerY = ctx.y - bannerHeight;
        ctx.page.drawRectangle({
            x: MARGIN,
            y: bannerY,
            width: CONTENT_W,
            height: bannerHeight,
            color: rgb(0.93, 0.94, 0.98), // light indigo bg
            borderColor: rgb(0.39, 0.4, 0.95), // indigo border
            borderWidth: 1,
        });
        const labelFontSize = 11;
        // Drawn raw, bypassing drawText()'s sanitiser — guard it here.
        const safeTypeLabel = sanitizePdfLine(agreementTypeLabel);
        const labelWidth = ctx.boldFont.widthOfTextAtSize(safeTypeLabel, labelFontSize);
        ctx.page.drawText(safeTypeLabel, {
            x: MARGIN + (CONTENT_W - labelWidth) / 2,
            y: bannerY + (bannerHeight - labelFontSize) / 2 + 1,
            size: labelFontSize,
            font: ctx.boldFont,
            color: rgb(0.24, 0.25, 0.59), // dark indigo text
        });
        ctx.y = bannerY - 16; // spacing after banner

        if (body.tenantId) {
            // Honor the explicit agreementType picked in the dialog. When the caller
            // passed 'original' (or nothing), fall back to the auto-detect chain so
            // older callers and PDFs without an explicit pick still resolve correctly.
            // PAYG / installment are TEMPLATE variants of the original — we still
            // store agreement_type='original' downstream (see normalizedAgreementType).
            const explicit = body.agreementType;
            const templateCategory = explicit === 'extension'
                ? 'extension'
                : explicit === 'installment'
                    ? 'installment'
                    : explicit === 'payg'
                        ? 'payg'
                        : (rental?.has_installment_plan && installment) ? 'installment'
                            : rental?.is_pay_as_you_go ? 'payg' : 'standard';
            let { data: templateData } = await supabase
                .from('agreement_templates')
                .select('template_content')
                .eq('tenant_id', body.tenantId)
                .eq('template_category', templateCategory)
                .eq('is_active', true)
                .single();

            // Fallback to standard template if no category-specific template configured
            if (!templateData && templateCategory !== 'standard') {
                const { data: fallback } = await supabase
                    .from('agreement_templates')
                    .select('template_content')
                    .eq('tenant_id', body.tenantId)
                    .eq('template_category', 'standard')
                    .eq('is_active', true)
                    .single();
                templateData = fallback;
            }

            // Agreements v2: the chosen template replaces the category's active
            // one, and goes through exactly the same rendering rules below.
            if (requestedTemplate) templateData = requestedTemplate;

            // Tenant's own T&Cs and whether a real mileage allowance resolves for
            // this rental. Both drive conditional injection below: we only add a
            // clause the operator has actually configured, never an invented one.
            termsBlockHtml = await fetchTenantTermsBlock(supabase, rental?.tenant_id);
            const _mileage = resolveAgreementMileage(rental, vehicle, (tenant as any)?.monthly_tier_days ?? 30);
            hasMileageConfigured = !_mileage.isUnspecified;

            if (templateData?.template_content) {
                console.log('Using admin template (structured HTML → PDF)');
                hasCustomTemplate = true;
                processedHtml = removeEmptyFields(
                    processTemplate(injectAgreementClauses(templateData.template_content, { hasMileage: hasMileageConfigured, hasTerms: !!termsBlockHtml, hasBonzahAddendum: isBonzahTenant, hasDepositClause: (tenant as any)?.deposit_charge_enabled === true, hasHandoverTimes: timeFacts.hasAnyTimes }), rental, customer, vehicle, tenant, currencyCode, verification, body.extensionPreviousEndDate ? { previousEndDate: body.extensionPreviousEndDate, newEndDate: body.extensionNewEndDate, extensionNumber: body.extensionNumber, extensionAmount: body.extensionAmount } : undefined, installment, termsBlockHtml, timeFacts)
                );

                // Ensure a signature tag exists: on the template's blank
                // "Customer Signature:" line (and its Date line) when it has
                // one, else in a block at the end. Same rule as Agreements v2.
                processedHtml = ensureSignatureTag(processedHtml);

                const blocks = parseHtmlToBlocks(processedHtml);
                // Append platform disclaimer
                blocks.push(...PLATFORM_DISCLAIMER_BLOCKS);
                await renderBlocksToPdf(ctx, blocks);
            }
        }

        if (!hasCustomTemplate) {
            console.log('Using default template (text → PDF)');
            let textContent = generateDefaultAgreement(rental, customer, vehicle, tenant, currencyCode, body.extensionPreviousEndDate ? { previousEndDate: body.extensionPreviousEndDate, newEndDate: body.extensionNewEndDate, extensionNumber: body.extensionNumber, extensionAmount: body.extensionAmount } : undefined, buildTermsPlainText(termsBlockHtml ? [{ section_key: 'terms_content', content: { content: termsBlockHtml }, is_visible: true }] : null), timeFacts);

            // Inject sig tag (and the date under it) on the blank lines, else at the end.
            const placedSig = placeSignatureTag(textContent);
            textContent = placedSig.appended ? placedSig.html + '\n\nCustomer Signature: {{@sig1}}' : placedSig.html;
            processedHtml = textContent; // for tag detection below

            renderTextToPdf(ctx, textContent);
        }

        const pdfBytes = await pdfDoc.save();

        // ── Resolve BoldSign mode + API key ──
        // Lean tenants are always live (no test modes), whatever the column says.
        // This is the CREATE path, so the mode chosen here is what gets recorded
        // on the agreement/rental rows below — which is how the webhook later
        // downloads the signed PDF with the matching key.
        //
        // A tenant is lean by slug list OR by `tenants.portal_experience = 'v2'`,
        // and the second is read in a query of its OWN rather than added to the
        // tenant select above. That select names `boldsign_mode`: if
        // `portal_experience` is not yet readable Postgres refuses the WHOLE row,
        // the mode would come back undefined, and every tenant on `live` would
        // silently start issuing agreements against the BoldSign sandbox — which
        // watermarks them and deletes them after 14 days.
        const onV2 = await readTenantOnV2ById(supabase, body.tenantId);
        const boldsignMode: 'test' | 'live' = resolveBoldSignMode(
            tenant?.boldsign_mode,
            (tenant as { slug?: string | null } | null)?.slug,
            onV2,
        );
        outerMode = boldsignMode;
        outerRental = rental;
        const BOLDSIGN_API_KEY = getBoldSignApiKey(boldsignMode);
        if (!BOLDSIGN_API_KEY) {
            await recordSendFailure(supabase, body, rental, boldsignMode, 'BoldSign is not configured', `No API key for ${boldsignMode} mode`);
            return NextResponse.json({ ok: false, error: 'BoldSign not configured' }, { status: 500 });
        }
        console.log('BoldSign mode:', boldsignMode);

        // ── BoldSign brand ──
        let brandId = (boldsignMode === 'test' ? tenant?.boldsign_test_brand_id : tenant?.boldsign_live_brand_id) || '';
        if (!brandId && body.tenantId && tenant?.company_name) {
            try {
                const brandForm = new FormData();
                brandForm.append('BrandName', tenant.company_name);
                brandForm.append('EmailDisplayName', tenant.company_name);

                let logoAttached = false;
                if (tenant.logo_url) {
                    try {
                        const logoResponse = await fetch(tenant.logo_url);
                        if (logoResponse.ok) {
                            const logoBuffer = await logoResponse.arrayBuffer();
                            const contentType = logoResponse.headers.get('content-type') || 'image/png';
                            const ext = contentType.includes('svg') ? 'svg' : contentType.includes('jpeg') || contentType.includes('jpg') ? 'jpg' : 'png';
                            const logoBlob = new Blob([logoBuffer], { type: contentType });
                            brandForm.append('BrandLogo', logoBlob, `logo.${ext}`);
                            logoAttached = true;
                        }
                    } catch (e) {
                        console.warn('Could not fetch tenant logo for brand:', e);
                    }
                }

                if (!logoAttached) {
                    const initials = tenant.company_name.split(' ').map((w: string) => w[0]).join('').substring(0, 2).toUpperCase();
                    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#3366CC"/><text x="100" y="120" font-family="Arial,sans-serif" font-size="80" font-weight="bold" fill="white" text-anchor="middle">${initials}</text></svg>`;
                    const svgBlob = new Blob([svg], { type: 'image/svg+xml' });
                    brandForm.append('BrandLogo', svgBlob, 'logo.svg');
                }

                const brandResponse = await fetch(`${BOLDSIGN_BASE_URL}/v1/brand/create`, {
                    method: 'POST',
                    headers: { 'X-API-KEY': BOLDSIGN_API_KEY },
                    body: brandForm,
                });

                if (brandResponse.ok) {
                    const brandResult = await brandResponse.json();
                    brandId = brandResult.brandId;
                    const brandColumn = boldsignMode === 'test' ? 'boldsign_test_brand_id' : 'boldsign_live_brand_id';
                    await supabase
                        .from('tenants')
                        .update({ [brandColumn]: brandId })
                        .eq('id', body.tenantId);
                    console.log('Created BoldSign brand:', brandId, 'for mode:', boldsignMode);
                } else {
                    console.warn('Failed to create BoldSign brand:', await brandResponse.text());
                }
            } catch (e) {
                console.warn('Error creating BoldSign brand:', e);
            }
        }

        // ── Build BoldSign request ──
        const formData = new FormData();
        formData.append('Title', `Rental Agreement - Ref: ${body.rentalId.substring(0, 8).toUpperCase()}`);
        formData.append('Message', 'Please review and sign the rental agreement.');
        if (brandId) {
            formData.append('BrandId', brandId);
        }
        formData.append('Signers[0][Name]', body.customerName);
        formData.append('Signers[0][EmailAddress]', body.customerEmail);
        formData.append('Signers[0][SignerType]', 'Signer');

        // Text tags: BoldSign finds {{@sig1}}, {{@date1}}, {{@init1}} in the PDF
        formData.append('UseTextTags', 'true');

        const hasDateTag = /\{\{@date1\}\}/.test(processedHtml);
        const hasInitTag = /\{\{@init1\}\}/.test(processedHtml);

        let tagIdx = 0;

        // Signature (always present)
        formData.append(`TextTagDefinitions[${tagIdx}][DefinitionId]`, 'sig1');
        formData.append(`TextTagDefinitions[${tagIdx}][Type]`, 'Signature');
        formData.append(`TextTagDefinitions[${tagIdx}][SignerIndex]`, '1');
        formData.append(`TextTagDefinitions[${tagIdx}][IsRequired]`, 'true');
        formData.append(`TextTagDefinitions[${tagIdx}][Size][Width]`, '250');
        formData.append(`TextTagDefinitions[${tagIdx}][Size][Height]`, '50');
        tagIdx++;

        if (hasDateTag) {
            formData.append(`TextTagDefinitions[${tagIdx}][DefinitionId]`, 'date1');
            formData.append(`TextTagDefinitions[${tagIdx}][Type]`, 'DateSigned');
            formData.append(`TextTagDefinitions[${tagIdx}][SignerIndex]`, '1');
            formData.append(`TextTagDefinitions[${tagIdx}][IsRequired]`, 'true');
            formData.append(`TextTagDefinitions[${tagIdx}][Size][Width]`, '150');
            formData.append(`TextTagDefinitions[${tagIdx}][Size][Height]`, '30');
            tagIdx++;
        }

        if (hasInitTag) {
            formData.append(`TextTagDefinitions[${tagIdx}][DefinitionId]`, 'init1');
            formData.append(`TextTagDefinitions[${tagIdx}][Type]`, 'Initial');
            formData.append(`TextTagDefinitions[${tagIdx}][SignerIndex]`, '1');
            formData.append(`TextTagDefinitions[${tagIdx}][IsRequired]`, 'true');
            formData.append(`TextTagDefinitions[${tagIdx}][Size][Width]`, '100');
            formData.append(`TextTagDefinitions[${tagIdx}][Size][Height]`, '40');
            tagIdx++;
        }

        formData.append('EnableSigningOrder', 'false');
        formData.append('DisableEmails', 'true');

        const fileBlob = new Blob([pdfBytes], { type: 'application/pdf' });
        formData.append('Files', fileBlob, 'Rental-Agreement.pdf');

        // ── Blocking credit check BEFORE sending to BoldSign ──
        const isTestMode = boldsignMode === 'test';
        let creditDeductionResult: any = null;
        // Integration billing (northwind): e-signing is included in the plan, so
        // no credits are checked, taken, refunded or alerted on
        // (docs/integration-billing/build-spec.md, D2). Decided on the tenant
        // that OWNS the rental, never on the body's id alone. With nothing
        // deducted, the refund and auto-refill below stay idle.
        const creditsRetired = creditsRetiredForSend({
            requestTenantId: body.tenantId,
            rentalTenantId: rental?.tenant_id,
            tenantSlug: (tenant as { slug?: string | null } | null)?.slug,
        });
        if (body.tenantId && !creditsRetired) {
            const { data: deductResult, error: deductError } = await supabase.rpc('deduct_credits', {
                p_tenant_id: body.tenantId,
                p_category: 'esign',
                p_description: `E-sign agreement: ${body.customerName} (Ref: ${body.rentalId.substring(0, 8).toUpperCase()})`,
                p_reference_id: body.rentalId,
                p_reference_type: 'rental',
                p_is_test_mode: isTestMode,
            });

            if (deductError) {
                console.error('Credit deduction RPC error:', deductError.message);
                return NextResponse.json({ ok: false, error: 'Credit check failed', detail: deductError.message }, { status: 500 });
            }

            if (deductResult?.success === false) {
                console.warn('Insufficient credits for esign:', deductResult);
                // Record the failed agreement. PAYG and installment are template
                // variants of the original — normalize so the DB CHECK constraint
                // (agreement_type IN ('original','extension')) holds.
                const rawType = body.agreementType || 'original';
                const agreementType = rawType === 'extension' ? 'extension' : 'original';
                await supabase.from('rental_agreements').insert({
                    rental_id: body.rentalId,
                    tenant_id: body.tenantId,
                    agreement_type: agreementType,
                    document_status: 'credit_failed',
                    // No email is attempted on this path at all -- the document was
                    // never created, so there is nothing to sign. Recording this
                    // explicitly instead of leaving NULL is what lets an operator
                    // tell "we never sent it" apart from "we sent it and heard
                    // nothing back". RevTek has 14 rows like this from June, and
                    // for those renters "I never received the agreement" is
                    // literally true and has nothing to do with deliverability.
                    email_delivery_status: 'not_attempted_no_credits',
                    // Kept free of internal billing language: rental_agreements is in the
                    // supabase_realtime publication and customers hold an RLS SELECT policy on
                    // their own rows, so this string reaches the renter's browser. The operator
                    // still sees the credit-specific banner, which is where 'top up' belongs.
                    email_delivery_error: 'The agreement was not created, so no email was sent.',
                    boldsign_mode: boldsignMode,
                    period_start_date: agreementType === 'extension' && body.extensionPreviousEndDate
                        ? body.extensionPreviousEndDate : rental?.start_date || null,
                    period_end_date: agreementType === 'extension' && body.extensionNewEndDate
                        ? body.extensionNewEndDate : rental?.end_date || null,
                });
                if (agreementType === 'original') {
                    await supabase.from('rentals').update({ document_status: 'credit_failed' }).eq('id', body.rentalId);
                }
                // Loudly alert the tenant: the next agreement already failed for lack of credits.
                await raiseEsignCreditAlert(supabase, body.tenantId, {
                    balance: Number(deductResult.balance ?? 0),
                    insufficient: true,
                    isTestMode,
                });
                return NextResponse.json({ ok: false, error: 'insufficient_credits', balance: deductResult.balance, required: deductResult.required }, { status: 402 });
            }

            creditDeductionResult = deductResult;
            console.log(`Credits deducted: ${deductResult.amount_deducted} (test: ${isTestMode}, balance: ${deductResult.balance_after})`);
            // Check the post-deduction balance and warn the tenant before it runs dry.
            await raiseEsignCreditAlert(supabase, body.tenantId, {
                balance: Number(deductResult.balance_after ?? 0),
                isTestMode,
            });
        }

        console.log('Sending document to BoldSign...');
        let boldSignResponse: Response | null = null;
        const maxSendRetries = 3;
        for (let sendAttempt = 1; sendAttempt <= maxSendRetries; sendAttempt++) {
            boldSignResponse = await fetch(`${BOLDSIGN_BASE_URL}/v1/document/send`, {
                method: 'POST',
                headers: { 'X-API-KEY': BOLDSIGN_API_KEY },
                body: formData,
            });
            if (boldSignResponse.status === 429 && sendAttempt < maxSendRetries) {
                const waitSec = sendAttempt * 15; // 15s, 30s
                console.warn(`BoldSign rate limited (429), retrying in ${waitSec}s (attempt ${sendAttempt}/${maxSendRetries})...`);
                await new Promise(r => setTimeout(r, waitSec * 1000));
                continue;
            }
            break;
        }

        if (!boldSignResponse!.ok) {
            const errorText = await boldSignResponse!.text();
            console.error('BoldSign error:', boldSignResponse!.status, errorText);
            // Refund credits since BoldSign failed
            if (body.tenantId && creditDeductionResult?.success) {
                try {
                    await supabase.rpc('add_credits', {
                        p_tenant_id: body.tenantId,
                        p_amount: creditDeductionResult.amount_deducted,
                        p_type: 'refund',
                        p_description: `Refund: BoldSign send failed (Ref: ${body.rentalId.substring(0, 8).toUpperCase()})`,
                        p_category: 'esign',
                        p_is_test_mode: isTestMode,
                    });
                    console.log('Credits refunded after BoldSign failure');
                } catch (refundErr) {
                    console.error('Failed to refund credits:', refundErr);
                }
            }
            await recordSendFailure(supabase, body, rental, boldsignMode, `BoldSign rejected the document (HTTP ${boldSignResponse!.status})`, errorText);
            return NextResponse.json({ ok: false, error: 'Failed to create document', detail: errorText, boldsignStatus: boldSignResponse!.status, boldsignMode, hasApiKey: !!BOLDSIGN_API_KEY, apiKeyPrefix: BOLDSIGN_API_KEY.substring(0, 8) + '...' }, { status: 500 });
        }

        const boldSignResult = await boldSignResponse.json();
        const documentId = boldSignResult.documentId;
        // PAYG and installment are template variants of the original — they share
        // the same downstream lifecycle (one per rental, tracked on rentals.document_status),
        // so we collapse them to 'original' for storage. Only 'extension' is distinct.
        const rawType = body.agreementType || 'original';
        const agreementType = rawType === 'extension' ? 'extension' : 'original';
        const now = new Date().toISOString();

        // Insert into rental_agreements table
        // Always source tenant_id from the rental row server-side. Trusting
        // body.tenantId from the client is fragile: if the operator's
        // TenantContext briefly resolves to a different tenant (or undefined
        // during a rapid navigation), the row would land with the wrong
        // tenant_id. RLS on rental_agreements is `tenant_id =
        // get_user_tenant_id()`, so a mismatched insert silently hides the
        // row from the operator who just sent it — which is exactly the
        // bug we're guarding against.
        const resolvedTenantId = (rental?.tenant_id as string | undefined) || body.tenantId;
        console.log('Creating rental_agreements record, type:', agreementType, 'tenant:', resolvedTenantId);
        const { data: agreementRow, error: agreementError } = await supabase
            .from('rental_agreements')
            .insert({
                rental_id: body.rentalId,
                tenant_id: resolvedTenantId,
                agreement_type: agreementType,
                document_id: documentId,
                document_status: 'sent',
                boldsign_mode: boldsignMode,
                envelope_created_at: now,
                envelope_sent_at: now,
                period_start_date: agreementType === 'extension' && body.extensionPreviousEndDate
                    ? body.extensionPreviousEndDate
                    : rental?.start_date || null,
                period_end_date: agreementType === 'extension' && body.extensionNewEndDate
                    ? body.extensionNewEndDate
                    : rental?.end_date || null,
            })
            .select('id')
            .single();

        if (agreementError) {
            console.error('Failed to create rental_agreements row:', agreementError);
        }
        const agreementId = agreementRow?.id || null;

        // ── Revoke prior non-terminal agreements for this rental/type/period ──
        // Prevents the customer from signing a stale link after a resend, and
        // clears BoldSign slots so the sender's document list stays clean.
        try {
            let priorQuery = supabase
                .from('rental_agreements')
                .select('id, document_id, boldsign_mode')
                .eq('rental_id', body.rentalId)
                .eq('agreement_type', agreementType)
                .not('document_id', 'is', null)
                .in('document_status', ['sent', 'delivered', 'pending']);

            if (agreementId) priorQuery = priorQuery.neq('id', agreementId);

            if (agreementType === 'extension' && body.extensionPreviousEndDate && body.extensionNewEndDate) {
                priorQuery = priorQuery
                    .eq('period_start_date', body.extensionPreviousEndDate)
                    .eq('period_end_date', body.extensionNewEndDate);
            }

            const { data: priorAgreements } = await priorQuery;

            if (priorAgreements && priorAgreements.length > 0) {
                console.log(`Revoking ${priorAgreements.length} prior non-terminal agreement(s) for ${agreementType}`);
                await Promise.all(priorAgreements.map(async (prior: any) => {
                    try {
                        const priorMode: 'test' | 'live' = (prior.boldsign_mode as 'test' | 'live') || boldsignMode;
                        const priorApiKey = getBoldSignApiKey(priorMode);
                        let revoked = false;
                        if (priorApiKey && prior.document_id) {
                            // The field is `message`. It was `revokeMessage`, which
                            // BoldSign rejects with "The Message field is required",
                            // so no prior agreement has ever actually been revoked.
                            const revokeRes = await fetch(
                                `${BOLDSIGN_BASE_URL}/v1/document/revoke?documentId=${encodeURIComponent(prior.document_id)}`,
                                {
                                    method: 'POST',
                                    headers: { 'X-API-KEY': priorApiKey, 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ message: 'Superseded by a newer agreement' }),
                                }
                            );
                            revoked = revokeRes.ok;
                            if (!revokeRes.ok) {
                                console.error(`BoldSign revoke failed for ${prior.document_id}: ${revokeRes.status} ${await revokeRes.text()}`);
                            }
                        }
                        /*
                         * ONLY WRITE 'voided' IF BOLDSIGN AGREED.
                         *
                         * This used to run unconditionally, which is how the
                         * database came to hold 16 Moore Luxe agreements marked
                         * voided that BoldSign still reports as InProgress. A row
                         * that says voided while the document is live is worse
                         * than one that says live: the portal stops showing it,
                         * nobody chases it, and the renter can still sign it.
                         *
                         * Left alone, the row stays truthful — still live — and
                         * the signing redirect sends the renter to the newest one
                         * anyway, so the duplicate is inert in practice.
                         */
                        if (revoked) {
                            await supabase
                                .from('rental_agreements')
                                .update({ document_status: 'voided' })
                                .eq('id', prior.id);
                        }
                    } catch (e) {
                        console.warn('Error revoking prior agreement', prior.id, e);
                    }
                }));
            }
        } catch (e) {
            console.warn('Error looking up prior agreements for revocation:', e);
        }

        // For original agreements: also update rentals fields (backward compat)
        if (agreementType === 'original') {
            console.log('Updating rental with document info (original agreement)...');
            await supabase
                .from('rentals')
                .update({
                    docusign_envelope_id: documentId,
                    document_status: 'sent',
                    envelope_created_at: now,
                    envelope_sent_at: now,
                    boldsign_mode: boldsignMode,
                })
                .eq('id', body.rentalId);
        }

        // Trigger auto-refill if needed (non-blocking)
        if (creditDeductionResult?.auto_refill_needed && body.tenantId) {
            fetch(`${supabaseUrl}/functions/v1/manage-credit-wallet`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${supabaseServiceKey}`,
                },
                body: JSON.stringify({ action: 'auto_refill', tenantId: body.tenantId }),
            }).catch((e) => console.warn('Auto-refill trigger error:', e));
        }

        // Build signing redirect URL — no BoldSign API calls needed at email time.
        // When the customer clicks this link, the portal fetches the signing link
        // from BoldSign (1 API call) and redirects them to the signing page.
        const portalOrigin = request.headers.get('origin') || request.nextUrl.origin;
        const signingLink = agreementId
            ? `${portalOrigin}/api/esign/signing-redirect?id=${agreementId}`
            : '';
        if (signingLink) {
            console.log('Using signing redirect URL:', signingLink);
        }

        // Send signing email.
        //
        // CRITICAL: DisableEmails is set to 'true' on the BoldSign request above,
        // so BoldSign never emails the customer. This request is the ONLY delivery
        // channel — if it fails, the customer receives nothing at all. That makes
        // honest reporting here more important than it looks: the previous code
        // computed the real outcome and then returned a hardcoded `true`, so a
        // total delivery failure was indistinguishable from success and the
        // operator saw a green "sent" for an email nobody received.
        let emailSent = false;
        let emailStatus: 'sent' | 'failed' | 'skipped_no_email' = 'failed';
        let emailError: string | null = null;
        let emailMessageId: string | null = null;

        if (!body.customerEmail) {
            emailStatus = 'skipped_no_email';
            emailError = 'Customer has no email address on file';
            console.warn('Signing email skipped: customer has no email address');
        } else try {
            const refId = body.rentalId.substring(0, 8).toUpperCase();
            const companyName = tenant?.company_name || 'Drive 247';
            const vehicleDesc = [vehicle?.make, vehicle?.model].filter(Boolean).join(' ') || 'your vehicle';

            const signingEmailResponse = await fetch(`${supabaseUrl}/functions/v1/send-signing-email`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${supabaseServiceKey}`,
                },
                body: JSON.stringify({
                    customerEmail: body.customerEmail,
                    customerName: body.customerName,
                    documentId,
                    companyName,
                    rentalRef: refId,
                    vehicleInfo: vehicleDesc,
                    tenantId: body.tenantId,
                    boldsignMode: boldsignMode,
                    signingLink: signingLink || undefined,
                    agreementId: agreementId || undefined,
                    rentalId: body.rentalId,
                }),
            });
            emailSent = signingEmailResponse.ok;
            if (!emailSent) {
                emailError = (await signingEmailResponse.text())?.slice(0, 500) || `HTTP ${signingEmailResponse.status}`;
                console.warn('Signing email error:', emailError);
            } else {
                // Keep Resend's message id. send-signing-email returns it and we
                // used to drop it on the floor, which is why "my renter says he
                // never got the agreement" was unanswerable: with no id there is
                // nothing to look up in Resend, and we consume no delivery
                // webhook, so 'sent' is the last thing we ever learn.
                //
                // Parsing must never downgrade a send that actually succeeded --
                // `.ok` stays the sole authority on status. A malformed body
                // costs us the id, not the truth.
                try {
                    const payload = await signingEmailResponse.clone().json();
                    emailMessageId = typeof payload?.messageId === 'string' ? payload.messageId : null;
                } catch {
                    emailMessageId = null;
                }
            }
            emailStatus = emailSent ? 'sent' : 'failed';
            console.log('Signing email:', emailStatus, emailMessageId ?? '');
        } catch (e: any) {
            emailError = String(e?.message ?? e).slice(0, 500);
            emailStatus = 'failed';
            console.warn('Signing email error:', emailError);
        }

        // Record the outcome so a failed delivery is visible on the rental
        // instead of vanishing into the logs. Best-effort: never let bookkeeping
        // fail a send whose document already exists and whose credits are spent.
        if (agreementId) {
            try {
                await supabase
                    .from('rental_agreements')
                    .update({
                        email_delivery_status: emailStatus,
                        email_delivery_error: emailError,
                        email_delivered_at: emailStatus === 'sent' ? new Date().toISOString() : null,
                        email_provider_message_id: emailMessageId,
                    })
                    .eq('id', agreementId);
            } catch (persistErr) {
                console.error('Failed to record email delivery status:', persistErr);
            }
        }

        // Send WhatsApp notification
        let whatsAppSent = false;
        const customerPhone = (customer as any)?.phone || '';
        if (customerPhone && documentId) {
            try {
                const companyName = tenant?.company_name || 'Drive 247';
                const refId = body.rentalId.substring(0, 8).toUpperCase();
                const message = `\u{1F4DD} *Rental Agreement Ready to Sign*\n\nHi ${body.customerName},\n\n${companyName} has sent you a rental agreement (Ref: ${refId}) to sign.\n\nPlease check your email from BoldSign and click "Review and Sign" to complete.\n\nIf you have any questions, contact ${companyName}.`;

                const whatsappResponse = await fetch(`${supabaseUrl}/functions/v1/send-signing-whatsapp`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${supabaseServiceKey}`,
                    },
                    body: JSON.stringify({
                        customerPhone: customerPhone,
                        message: message,
                        tenantId: body.tenantId,
                    }),
                });

                whatsAppSent = whatsappResponse.ok;
                if (!whatsAppSent) {
                    console.warn('WhatsApp edge function error:', await whatsappResponse.text());
                }
                console.log('WhatsApp signing notification:', whatsAppSent ? 'sent' : 'failed');
            } catch (e) {
                console.warn('WhatsApp notification error:', e);
            }
        }

        // Create in-app notification for the customer
        try {
            const { data: customerUser } = await supabase
                .from('customer_users')
                .select('id')
                .eq('customer_id', rental.customer_id)
                .eq('tenant_id', body.tenantId)
                .maybeSingle();

            if (customerUser?.id) {
                const companyName = tenant?.company_name || tenant?.app_name || 'Drive 247';
                await supabase
                    .from('customer_notifications')
                    .insert({
                        customer_user_id: customerUser.id,
                        tenant_id: body.tenantId,
                        title: 'Rental Agreement Ready to Sign',
                        message: `${companyName} has sent you a rental agreement to sign. Please check your email and click "Review and Sign" to complete.`,
                        type: 'agreement',
                        link: '/portal/agreements',
                        metadata: { rental_id: body.rentalId, document_id: documentId },
                    });
                console.log('In-app notification created for customer:', customerUser.id);
            } else {
                console.log('No customer_user found for customer_id:', rental.customer_id, '— skipping in-app notification');
            }
        } catch (notifErr) {
            console.warn('Failed to create in-app notification:', notifErr);
        }

        console.log('SUCCESS! Document ID:', documentId, 'Agreement ID:', agreementId);
        // emailSent reports what ACTUALLY happened. A false value does not make the
        // request a failure — the document exists, credits are spent and the
        // agreement row is written — but the caller must be able to tell the
        // operator that the customer was not emailed.
        return NextResponse.json({ ok: true, envelopeId: documentId, agreementId, emailSent, emailStatus, emailError, whatsAppSent });

    } catch (error: any) {
        console.error('API Error:', error);
        // An unexpected throw previously vanished entirely — the rental stayed
        // at 'pending' with no record of an attempt. Record it so the operator
        // sees a failure they can act on rather than silence.
        if (outerSupabase && outerBody?.rentalId) {
            await recordSendFailure(
                outerSupabase,
                outerBody,
                outerRental,
                outerMode,
                'Unexpected error while preparing the agreement',
                error?.message ?? String(error),
            );
        }
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
}
