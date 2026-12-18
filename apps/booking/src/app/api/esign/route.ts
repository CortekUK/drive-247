import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { raiseEsignCreditAlert } from '@/lib/esign-credit-alert';
import { resolveAgreementMileage } from '@/lib/agreement-mileage';
import { fetchTenantTermsBlock, buildTermsPlainText } from '@/lib/agreement-terms';
import { injectAgreementClauses } from '@/lib/agreement-injection';
import { BONZAH_INSURANCE_ADDENDUM_HTML, BONZAH_INSURANCE_ADDENDUM_TEXT } from '@/lib/bonzah-addendum';
import {
    buildRentalTimeFacts,
    buildTimeVariables,
    formatZonedDate,
    formatZonedDateTime,
    removeEmptyTableRows,
    type HandoverRow,
    type RentalTimeFacts,
} from '@/lib/agreement-datetime';
import { readTenantOnV2ById, resolveBoldSignMode } from '@/lib/lean-tenants';
import { creditsRetiredForSend } from '@/lib/integration-billing-gate';
import { FALLBACK_COMPANY_NAME } from '@/lib/tenant-defaults';

// BoldSign configuration — resolved per-request based on tenant mode
const BOLDSIGN_BASE_URL = process.env.BOLDSIGN_BASE_URL || 'https://api.boldsign.com';

function getBoldSignApiKey(mode: 'test' | 'live'): string {
    return mode === 'live'
        ? (process.env.BOLDSIGN_LIVE_API_KEY || process.env.BOLDSIGN_API_KEY || '')
        : (process.env.BOLDSIGN_TEST_API_KEY || process.env.BOLDSIGN_API_KEY || '');
}

// Supabase
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

/**
 * Sanitize text for pdf-lib's StandardFonts (WinAnsi/CP1252 only).
 * Replaces common Unicode chars with WinAnsi-compatible equivalents and
 * substitutes anything still outside WinAnsi with '?' to avoid encoding errors
 * like: WinAnsi cannot encode "" (0x2610).
 */
const WINANSI_REPLACEMENTS: Record<string, string> = {
    '': '[ ]', '': '[x]', '': '[x]',
    '': 'Y', '': 'Y', '': 'X', '': 'X',
    '→': '->', '←': '<-', '⇒': '=>',
    ' ': ' ',
};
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

interface EnvelopeRequest {
    rentalId: string;
    customerEmail: string;
    customerName: string;
    tenantId?: string;
    vehicleId?: string;
    agreementType?: 'original' | 'extension';
    extensionPreviousEndDate?: string;
    extensionNewEndDate?: string;
}

// Format date
function formatDate(date: string | Date | null): string {
    if (!date) return 'N/A';
    let d: Date;
    if (typeof date === 'string') {
        // Date-only values (DOB, licence expiry, rental start/end are DATE
        // columns) arrive as "YYYY-MM-DD". `new Date("YYYY-MM-DD")` parses as UTC
        // midnight, which renders one day EARLY in negative-UTC-offset timezones
        // (this is the "birthday shows a day before" bug). Parse the date part as
        // LOCAL midnight instead. Full timestamps keep native parsing.
        const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.split('T')[0]);
        d = dateOnly
            ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
            : new Date(date);
    } else {
        d = date;
    }
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

// Format currency with dynamic currency code
function formatCurrency(amount: number | null, currencyCode: string = 'USD'): string {
    if (amount === null || amount === undefined) {
        const symbols: Record<string, string> = { USD: '$', GBP: '\u00a3', EUR: '\u20ac' };
        return `${symbols[currencyCode] || currencyCode}0`;
    }
    const code = currencyCode?.toUpperCase() || 'USD';
    const localeMap: Record<string, string> = { USD: 'en-US', GBP: 'en-US', EUR: 'en-IE' };
    const locale = localeMap[code] || 'en-US';
    try {
        return new Intl.NumberFormat(locale, { style: 'currency', currency: code }).format(amount);
    } catch {
        return `${code} ${amount.toFixed(2)}`;
    }
}

// Process template variables

// Remove placeholders nothing resolved, so raw template markup never reaches a
// customer in a contract. Mirrors apps/portal/src/lib/unresolved-placeholders.ts
// (cannot be imported here). BoldSign's {{@sig1}}/{{@init1}}/{{@date1}} tags
// begin with '@' and cannot match, so they survive to place the real fields.
const UNRESOLVED_PLACEHOLDER = /\{{2,3}\s*([a-zA-Z_][\w]*)\s*\}{2,3}/g;
function stripUnresolvedPlaceholders(html: string): string {
    if (!html) return html;
    const names = new Set<string>();
    for (const m of html.matchAll(UNRESOLVED_PLACEHOLDER)) names.add(m[1]);
    if (names.size === 0) return html;
    console.warn(
        '[esign] Template references variables no engine supplies; removed rather than printing them into the contract:',
        [...names].sort().join(', ')
    );
    return html.replace(UNRESOLVED_PLACEHOLDER, '');
}

function processTemplate(template: string, rental: any, customer: any, vehicle: any, tenant: any, verification?: any, termsBlock: string = '', timeFacts?: RentalTimeFacts): string {
    // Mirrors the portal engine: collection/return times resolved once, and every
    // "today" field stamped in the tenant's zone rather than the server's (UTC on
    // Vercel), which put tomorrow's date on evening-generated agreements.
    const _times = timeFacts ?? buildRentalTimeFacts(rental, tenant as any, []);
    const _todayInTenantZone = formatZonedDate(new Date(), _times.timeZone);
    const cc = tenant?.currency_code || 'USD';

    // Compose full address from separate fields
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

    // Canonical mileage + the tenant's own T&Cs, identical to the portal engine.
    // A customer self-service booking must produce the same contract as an
    // operator-created one.
    // The company's own unit and currency, as the portal's send does; it said "miles" for a km company (feat-031 issue 15).
    const _mileage = resolveAgreementMileage(rental, vehicle, {
        monthlyTierDays: (tenant as any)?.monthly_tier_days ?? 30,
        currencyCode: (tenant as any)?.currency_code || undefined,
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
    const depositDisplay = depositResolved > 0 ? formatCurrency(depositResolved, cc) : '';

    const variables: Record<string, string> = {
        mileage_allowance: _mileage.allowance,
        excess_mileage_rate: _mileage.excessRate,
        terms_and_conditions: termsBlock || '',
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
        vehicle_daily_rent: formatCurrency(vehicle?.daily_rent, cc),
        vehicle_weekly_rent: formatCurrency(vehicle?.weekly_rent, cc),
        vehicle_monthly_rent: formatCurrency(vehicle?.monthly_rent, cc),
        vehicle_mileage: vehicle?.current_mileage?.toString() || '',
        vehicle_daily_mileage: vehicle?.daily_mileage?.toString() || '',
        vehicle_weekly_mileage: vehicle?.weekly_mileage?.toString() || '',
        vehicle_monthly_mileage: vehicle?.monthly_mileage?.toString() || '',
        vehicle_allowed_mileage: (() => {
            // Unlimited-mileage upgrade purchased on this rental → render as Unlimited.
            if (rental?.is_unlimited_mileage) return 'Unlimited';
            if (!vehicle?.daily_mileage && !vehicle?.weekly_mileage && !vehicle?.monthly_mileage) return 'Unlimited';
            if (rental?.start_date && rental?.end_date) {
                const days = Math.max(1, Math.ceil((new Date(rental.end_date).getTime() - new Date(rental.start_date).getTime()) / (1000 * 60 * 60 * 24)));
                const _mtd = (tenant as any)?.monthly_tier_days ?? 30;
                let tier: 'daily' | 'weekly' | 'monthly' = days >= _mtd ? 'monthly' : days >= 7 ? 'weekly' : 'daily';
                const perUnit = tier === 'daily' ? vehicle.daily_mileage : tier === 'weekly' ? vehicle.weekly_mileage : vehicle.monthly_mileage;
                if (perUnit == null) return 'Unlimited';
                const total = Math.round(tier === 'daily' ? days * perUnit : tier === 'weekly' ? (perUnit / 7) * days : (perUnit / _mtd) * days);
                return total.toString();
            }
            return vehicle?.monthly_mileage?.toString() || '';
        })(),
        // Unlimited-mileage upgrade — true/false strings for {{is_unlimited_mileage}} conditionals,
        // plus the booking tier and flat upcharge total for breakdown rendering.
        is_unlimited_mileage: rental?.is_unlimited_mileage ? 'true' : 'false',
        unlimited_mileage_tier: rental?.is_unlimited_mileage
            ? (rental?.unlimited_mileage_tier || '')
            : '',
        unlimited_mileage_total: rental?.is_unlimited_mileage
            ? formatCurrency(rental?.unlimited_mileage_total, cc)
            : '',

        // Rental
        rental_number: rental?.rental_number || rental?.id?.substring(0, 8)?.toUpperCase() || '',
        rental_id: rental?.id || '',
        rental_start_date: formatDate(rental?.start_date),
        rental_end_date: rental?.end_date ? formatDate(rental.end_date) : 'Ongoing',
        rental_days: (() => {
            if (rental?.start_date && rental?.end_date) {
                const diff = Math.ceil((new Date(rental.end_date).getTime() - new Date(rental.start_date).getTime()) / (1000 * 60 * 60 * 24));
                return diff > 0 ? diff.toString() : '1';
            }
            return '';
        })(),
        monthly_amount: formatCurrency(rental?.monthly_amount, cc),
        rental_amount: formatCurrency(rental?.monthly_amount, cc),
        // What the renter pays for the whole booking (the rental's invoice: rent,
        // fees and tax). Set on the rental by the send below (feat-031 issue 6:
        // the agreement showed only the daily rate, $58, of a $153.80 booking).
        total_amount: rental?.__total_paid != null ? formatCurrency(Number(rental.__total_paid), currencyCode) : '',
        rental_price: (() => {
            const type = rental?.rental_period_type || 'Monthly';
            const rate = type === 'Daily' ? vehicle?.daily_rent : type === 'Weekly' ? vehicle?.weekly_rent : vehicle?.monthly_rent;
            return formatCurrency(rate, cc);
        })(),
        // This engine supplied NEITHER discount name, so a template using either
        // printed the raw placeholder into a web-booked customer's signed
        // contract. `rental_discount` is the name the editor's picker offers;
        // `discount_amount` is the name the other two engines already used.
        discount_amount: rental?.discount_applied ? formatCurrency(rental.discount_applied, cc) : '',
        rental_discount: rental?.discount_applied ? formatCurrency(rental.discount_applied, cc) : '',
        rental_period_type: rental?.rental_period_type || 'Monthly',
        rental_status: rental?.status || '',
        pickup_location: rental?.pickup_location || '',
        return_location: rental?.return_location || '',
        delivery_address: rental?.delivery_address || '',
        // Scheduled AND actual collection/return times. {{pickup_time}} and
        // {{return_time}} previously interpolated the raw Postgres `time` value,
        // so signed contracts read "Pickup Time: 14:00:00".
        ...buildTimeVariables(_times),
        promo_code: rental?.promo_code || '',

        // Company / Tenant
        company_name: tenant?.company_name || FALLBACK_COMPANY_NAME,
        company_email: tenant?.contact_email || '',
        company_phone: tenant?.contact_phone || tenant?.phone || '',
        company_address: tenant?.address || '',
        admin_name: tenant?.admin_name || '',
        admin_email: tenant?.admin_email || '',

        // Dates
        agreement_date: _todayInTenantZone,
        today_date: _todayInTenantZone,
        current_date: _todayInTenantZone,
    };

    let result = template;
    if ((variables as any).total_amount && !/\{{2,3}\s*total_amount\s*\}{2,3}/i.test(result)) {
        result = result.replace(
            /(<tr>(?:(?!<\/tr>)[\s\S])*?\{{2,3}\s*rental_price\s*\}{2,3}[\s\S]*?<\/tr>)/i,
            '$1<tr><td><strong>Total</strong></td><td>{{total_amount}}</td></tr>',
        );
    }
    // Conditional blocks, resolved the same way as the portal's send and preview.
    // Without this the booking-site send printed "{{#if is_gig_driver}}" and
    // "{{/if}}" into the contract and kept the gig clause for every renter
    // (feat-031 B4).
    result = result.replace(
        /\{\{#if is_gig_driver\}\}([\s\S]*?)\{\{\/if\}\}/g,
        (_m: string, inner: string) => ((variables as any).is_gig_driver === 'Yes' ? inner : ''),
    );
    result = result.replace(/\{\{#if \w+\}\}[\s\S]*?\{\{\/if\}\}/g, '');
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
    // Wording a filled-in template gets wrong on its own (feat-031 ED1):
    // "(1 days)" for a one-day rental, and "(licence , )" when the renter has
    // no licence on file. Both are tidied after the variables are in.
    result = result.replace(/\b1 days\b/g, '1 day');
    result = result.replace(/ ?\((?:[A-Za-z]+ )?\s*,\s*\)/g, '');
    return stripUnresolvedPlaceholders(result);
}

// Convert HTML to plain text
function htmlToText(html: string): string {
    return html
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
        .replace(/<hr\s*\/?>/gi, '\n' + '='.repeat(70) + '\n')
        .replace(/<\/td>/gi, ' | ')
        .replace(/<li>/gi, '- ')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ')
        // Our OWN injected deposit clause emits these three, and without them the
        // raw markup printed into signed contracts ("Renter&rsquo;s payment
        // method"). Decoded BEFORE &amp; so a correctly-escaped "&amp;rsquo;"
        // is not double-decoded into an apostrophe.
        .replace(/&rsquo;/gi, '\u2019')
        .replace(/&lsquo;/gi, '\u2018')
        .replace(/&rdquo;/gi, '\u201d')
        .replace(/&ldquo;/gi, '\u201c')
        .replace(/&mdash;/gi, '\u2014')
        .replace(/&ndash;/gi, '\u2013')
        .replace(/&hellip;/gi, '\u2026')
        .replace(/&middot;/gi, '\u00b7')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/[\u00A0\u2000-\u200B\u2028\u2029\u202F\u205F\u3000\uFEFF]/g, ' ')
        .replace(/[^\x00-\x7F]/g, (ch) => {
            // Keep common Latin-1 chars (accented letters etc.), replace others with space
            const code = ch.charCodeAt(0);
            if (code >= 0x00C0 && code <= 0x00FF) return ch; // Latin-1 Supplement
            return ' ';
        })
        .replace(/\n{3,}/g, '\n\n')
        .replace(/[ \t]+/g, ' ')
        .trim();
}

// Generate default agreement
function generateDefaultAgreement(rental: any, customer: any, vehicle: any, tenant: any, termsText: string = '', timeFacts?: RentalTimeFacts): string {
    // No processTemplate on this path, so the times are composed here too.
    const _times = timeFacts ?? buildRentalTimeFacts(rental, tenant as any, []);
    const companyName = tenant?.company_name || FALLBACK_COMPANY_NAME;
    const cc = tenant?.currency_code || 'USD';

    return `
RENTAL AGREEMENT
${'='.repeat(70)}

Date: ${formatZonedDate(new Date(), _times.timeZone)}
Reference: ${rental?.rental_number || rental?.id?.substring(0, 8)?.toUpperCase() || 'N/A'}

${'='.repeat(70)}

LANDLORD: ${companyName}
${tenant?.contact_email || ''} | ${tenant?.contact_phone || ''}

${'='.repeat(70)}

CUSTOMER:
Name: ${customer?.name || 'Customer'}
Email: ${customer?.email || 'N/A'}
Phone: ${customer?.phone || ''}

${'='.repeat(70)}

VEHICLE:
Registration: ${vehicle?.reg || 'N/A'}
Make & Model: ${vehicle?.make || ''} ${vehicle?.model || ''}

${'='.repeat(70)}

RENTAL TERMS:
Start Date: ${formatDate(rental?.start_date)}
End Date: ${rental?.end_date ? formatDate(rental.end_date) : 'Ongoing'}
Amount: ${formatCurrency(rental?.monthly_amount, cc)}
Mileage Allowance: ${resolveAgreementMileage(rental, vehicle, (tenant as any)?.monthly_tier_days ?? 30).allowance}
Excess Mileage Rate: ${resolveAgreementMileage(rental, vehicle, (tenant as any)?.monthly_tier_days ?? 30).excessRate}

${'='.repeat(70)}

VEHICLE COLLECTION & RETURN:
${[
    _times.scheduledPickup ? `Scheduled Collection: ${_times.scheduledPickup}` : '',
    _times.scheduledReturn ? `Scheduled Return: ${_times.scheduledReturn}` : '',
    _times.collectedAt ? `Vehicle Collected: ${_times.collectedAt}` : '',
    _times.returnedAt ? `Vehicle Returned: ${_times.returnedAt}` : '',
    _times.collectionMileage ? `Odometer at Collection: ${_times.collectionMileage}` : '',
    _times.returnMileage ? `Odometer at Return: ${_times.returnMileage}` : '',
    `Times Recorded In: ${_times.timeZone}`,
].filter(Boolean).join('\n')}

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

export async function POST(request: NextRequest) {
    try {
        const body = await request.json() as EnvelopeRequest;

        console.log('='.repeat(50));
        console.log('BOOKING ESIGN API (BoldSign)');
        console.log('='.repeat(50));
        console.log('Rental ID:', body.rentalId);
        console.log('Customer:', body.customerName, body.customerEmail);

        if (!body.rentalId || !body.customerEmail || !body.customerName) {
            return NextResponse.json({ ok: false, error: 'Missing required fields' }, { status: 400 });
        }

        const supabase = createClient(supabaseUrl, supabaseServiceKey);

        // Fetch rental with related data
        const { data: rental, error: rentalError } = await supabase
            .from('rentals')
            .select(`*, customers:customer_id (*), vehicles:vehicle_id (*)`)
            .eq('id', body.rentalId)
            .single();

        let customer: { name: string; email: string; phone?: string } = { name: body.customerName, email: body.customerEmail };
        let vehicle: Record<string, any> = { make: '', model: '', reg: 'N/A' };
        let tenant: { company_name?: string; contact_email?: string; contact_phone?: string } | null = null;

        let tenantId: string | null = body.tenantId || null;

        if (!rentalError && rental) {
            customer = rental.customers || customer;
            vehicle = rental.vehicles || vehicle;
            if (!tenantId && rental.tenant_id) {
                tenantId = rental.tenant_id;
            }
        }

        // Fallback: Get tenant from vehicle
        if (!tenantId && body.vehicleId) {
            console.log('Looking up tenant from vehicle:', body.vehicleId);
            const { data: vehicleData } = await supabase
                .from('vehicles')
                .select('tenant_id')
                .eq('id', body.vehicleId)
                .single();
            if (vehicleData?.tenant_id) {
                tenantId = vehicleData.tenant_id;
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

        // Key handovers — the ACTUAL times the vehicle changed hands. At most two
        // rows per rental (UNIQUE on rental_id, handover_type). A row with
        // handed_at = NULL is the normal pre-handover state (rows are created by
        // photo/note/odometer entry), and buildRentalTimeFacts treats it as
        // "not yet handed over" rather than rendering a blank timestamp.
        let handoverRows: HandoverRow[] = [];
        if (body.rentalId) {
            const { data: handoverData, error: handoverError } = await supabase
                .from('rental_key_handovers')
                .select('handover_type, handed_at, mileage')
                .eq('rental_id', body.rentalId);
            // Logged, never thrown — a missing timestamp must not block a tenant
            // from issuing the contract itself.
            if (handoverError) {
                console.error('Failed to load key handovers for agreement:', handoverError);
            }
            handoverRows = (handoverData as HandoverRow[]) || [];
        }

        // Fetch tenant info
        if (tenantId) {
            const { data: tenantData } = await supabase
                .from('tenants')
                // integration_bonzah drives the Bonzah insurance addendum below.
                // `slug` feeds resolveBoldSignMode(), which is slug-keyed AND column-keyed:
                // `tenants.portal_experience` is the second term, read separately
                // below so an unreadable column cannot refuse this whole row.
                .select('slug, company_name, contact_email, contact_phone, phone, address, admin_name, admin_email, currency_code, logo_url, boldsign_mode, boldsign_test_brand_id, boldsign_live_brand_id, monthly_tier_days, distance_unit, integration_bonzah, deposit_charge_enabled, deposit_mode, global_deposit_amount, security_deposit_enabled, timezone')
                .eq('id', tenantId)
                .single();
            tenant = tenantData;
        }

        // Generate document content
        let documentContent: string;

        if (tenantId) {
            const { data: templateData } = await supabase
                .from('agreement_templates')
                .select('template_content, template_name, is_active')
                .eq('tenant_id', tenantId)
                .eq('template_category', 'standard')
                .eq('is_active', true)
                .single();

            // Same conditional-injection rule as the portal engine: surface the
            // operator's OWN configured mileage and published terms, and only
            // when they exist. Declared outside the branches so both can use it.
            if (rental?.id) {
                const { data: invoice } = await supabase
                    .from('invoices')
                    .select('total_amount')
                    .eq('rental_id', rental.id)
                    .order('created_at', { ascending: true })
                    .limit(1)
                    .maybeSingle();
                if (invoice?.total_amount != null) (rental as any).__total_paid = invoice.total_amount;
            }
            const termsBlockHtml = await fetchTenantTermsBlock(supabase, tenantId);
            const termsPlain = termsBlockHtml
                ? buildTermsPlainText([{ section_key: 'terms_content', content: { content: termsBlockHtml }, is_visible: true }])
                : '';
            const hasMileageConfigured = !resolveAgreementMileage(
                rental, vehicle, (tenant as any)?.monthly_tier_days ?? 30
            ).isUnspecified;

            // Built here rather than at fetch time: the tenant row (and with it
            // the timezone) is only resolved above.
            const timeFacts = buildRentalTimeFacts(rental, tenant as any, handoverRows);

            if (templateData?.template_content) {
                console.log('Using admin custom template:', templateData.template_name);
                const processed = processTemplate(
                    injectAgreementClauses(templateData.template_content, {
                        hasMileage: hasMileageConfigured,
                        hasTerms: !!termsBlockHtml,
                        // Tenant-level disclosure, not tied to this renter's purchase.
                        hasBonzahAddendum: (tenant as any)?.integration_bonzah === true,
                        // Charged deposits only: stored templates predate them and
                        // either say nothing or describe a card hold.
                        hasDepositClause: (tenant as any)?.deposit_charge_enabled === true,
                        // Only when the rental carries a time worth stating.
                        hasHandoverTimes: timeFacts.hasAnyTimes,
                    }),
                    rental, customer, vehicle, tenant, verification, termsBlockHtml, timeFacts
                );
                // This engine has no equivalent of the portal's removeEmptyFields,
                // so an unanswered label reached the BoldSign document as
                // "Vehicle Returned:" followed by nothing. On a page an insurer
                // reads, a labelled blank is a recorded blank.
                documentContent = htmlToText(removeEmptyTableRows(processed));
            } else {
                console.log('No active template found, using default');
                documentContent = generateDefaultAgreement(rental, customer, vehicle, tenant, termsPlain, timeFacts);
            }
        } else {
            console.log('No tenant ID, using default template');
            documentContent = generateDefaultAgreement(
                { id: body.rentalId, start_date: new Date(), monthly_amount: 0 },
                customer,
                vehicle,
                {}
            );
        }

        // Inject BoldSign text tag at the signature line so the field is placed exactly there
        // A template made in the editor already carries {{@sig1}} where the
        // customer signs. Adding a second one gave the renter two signature
        // boxes (feat-031 B2), so only add it when the document has none.
        const hasSigTag = /\{\{@sig1\}\}/.test(documentContent);
        const sigTagInserted = hasSigTag || /Customer Signature:\s*_+/i.test(documentContent);
        if (!hasSigTag) documentContent = documentContent.replace(/Customer Signature:\s*_+/i, 'Customer Signature: {{@sig1}}');
        if (!sigTagInserted) {
            documentContent += '\n\nCustomer Signature: {{@sig1}}';
        } else if (!/\{\{@date1\}\}/.test(documentContent)) {
            // The blank "Date: ____" right under the signature line gets the
            // signing date (same rule as the portal's placeSignatureTag). Not a
            // Date line past another signature, such as the company's.
            const sigAt = documentContent.indexOf('{{@sig1}}');
            const after = documentContent.slice(sigAt);
            const date = /Date:\s*_{3,}/i.exec(after);
            if (date && date.index <= 200 && !/Signature/i.test(after.slice('{{@sig1}}'.length, date.index))) {
                documentContent =
                    documentContent.slice(0, sigAt) +
                    after.slice(0, date.index) + 'Date: {{@date1}}' + after.slice(date.index + date[0].length);
            }
        }

        // Generate PDF from text content
        const pdfDoc = await PDFDocument.create();
        const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
        const fontSize = 10;
        const lineHeight = 14;
        const margin = 50;
        const pageWidth = 595;  // A4
        const pageHeight = 842;
        const maxWidth = pageWidth - margin * 2;

        // BoldSign finds {{@sig1}}/{{@date1}} in the PDF text and puts its field
        // there. Draw the tags in white so the renter never sees them, as the
        // portal does (feat-031 B4: the signed copy printed "{{@sig1}}").
        const drawWithTags = (pg: any, text: string, x: number, yy: number, size: number, f: any) => {
            let cx = x;
            for (const part of text.split(/(\{\{@\w+\}\})/)) {
                if (!part) continue;
                const isTag = /^\{\{@\w+\}\}$/.test(part);
                pg.drawText(part, { x: cx, y: yy, size, font: f, color: isTag ? rgb(1, 1, 1) : rgb(0, 0, 0) });
                cx += f.widthOfTextAtSize(part, size);
            }
        };
        const lines = documentContent.split('\n');
        let page = pdfDoc.addPage([pageWidth, pageHeight]);
        let y = pageHeight - margin;

        for (const rawLine of lines) {
            // sanitizePdfText deliberately PRESERVES \n \r \t so multi-line
            // renderers can consume them. This loop does not — it hands the
            // result straight to drawText/widthOfTextAtSize, which encode, and
            // pdf-lib throws `WinAnsi cannot encode "\n" (0x000a)` on any that
            // survive. Splitting on '\n' leaves the '\r' of every CRLF line and
            // every tab untouched, which is exactly how a whole tenant lost
            // agreement creation. Collapse them here.
            const line = sanitizePdfText(rawLine).replace(/[\r\n\t]+/g, ' ');
            // Wrap long lines
            const words = line.split(' ');
            let currentLine = '';
            for (const word of words) {
                const testLine = currentLine ? `${currentLine} ${word}` : word;
                const width = font.widthOfTextAtSize(testLine, fontSize);
                if (width > maxWidth && currentLine) {
                    if (y < margin + lineHeight) {
                        page = pdfDoc.addPage([pageWidth, pageHeight]);
                        y = pageHeight - margin;
                    }
                    const isHeader = currentLine.startsWith('=') || currentLine === currentLine.toUpperCase() && currentLine.length > 3 && !currentLine.startsWith('{{');
                    drawWithTags(page, currentLine, margin, y, fontSize, isHeader ? boldFont : font);
                    y -= lineHeight;
                    currentLine = word;
                } else {
                    currentLine = testLine;
                }
            }
            if (y < margin + lineHeight) {
                page = pdfDoc.addPage([pageWidth, pageHeight]);
                y = pageHeight - margin;
            }
            if (currentLine) {
                const isHeader = currentLine.startsWith('=') || (currentLine === currentLine.toUpperCase() && currentLine.length > 3 && !currentLine.startsWith('{{'));
                drawWithTags(page, currentLine, margin, y, fontSize, isHeader ? boldFont : font);
            }
            y -= lineHeight;
            // BoldSign draws the 50pt signature field DOWNWARD from the tag, so
            // keep the rest of its height clear or the "Date:" line under it
            // lands inside the signature (the portal's SIG_FIELD_CLEARANCE).
            if (/\{\{@sig1\}\}/.test(line)) y -= 40;
        }

        const pdfBytes = await pdfDoc.save();

        // Resolve BoldSign mode + API key
        // Lean tenants are always live (no test modes), whatever the column says.
        // This is the CREATE path, so the mode chosen here is what gets recorded
        // on the agreement/rental rows below — which is how the webhook later
        // downloads the signed PDF with the matching key.
        //
        // `portal_experience = 'v2'` makes a tenant lean too — that is how every
        // self-serve and hand-flipped v2 tenant arrives, since the canary list
        // only ever named `northwind`. Read in a query of its own rather than
        // added to the tenant select above: naming a column Postgres cannot yet
        // read refuses the WHOLE row, so `boldsign_mode` would come back
        // undefined for every tenant and live operators' documents would 404
        // against the sandbox key.
        const onV2 = await readTenantOnV2ById(supabase, tenantId);
        const boldsignMode: 'test' | 'live' = resolveBoldSignMode(
            tenant?.boldsign_mode,
            (tenant as { slug?: string | null } | null)?.slug,
            onV2,
        );
        const BOLDSIGN_API_KEY = getBoldSignApiKey(boldsignMode);
        if (!BOLDSIGN_API_KEY) {
            console.error('BoldSign API key not configured for mode:', boldsignMode);
            return NextResponse.json({ ok: false, error: 'BoldSign not configured' }, { status: 500 });
        }
        console.log('BoldSign mode:', boldsignMode);

        // Get or create BoldSign brand for this tenant
        let brandId = (boldsignMode === 'test' ? tenant?.boldsign_test_brand_id : tenant?.boldsign_live_brand_id) || '';
        if (!brandId && tenantId && tenant?.company_name) {
            try {
                const brandForm = new FormData();
                brandForm.append('BrandName', tenant.company_name);
                brandForm.append('EmailDisplayName', tenant.company_name);

                // Fetch tenant logo or generate placeholder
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

                // BoldSign requires a logo (JPG/PNG/SVG) — generate a simple SVG placeholder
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
                        .eq('id', tenantId);
                    console.log('Created BoldSign brand:', brandId, 'for mode:', boldsignMode);
                } else {
                    console.warn('Failed to create BoldSign brand:', await brandResponse.text());
                }
            } catch (e) {
                console.warn('Error creating BoldSign brand:', e);
            }
        }

        // Build BoldSign request
        const formData = new FormData();
        formData.append('Title', `Rental Agreement - Ref: ${rental?.rental_number || body.rentalId.substring(0, 8).toUpperCase()}`);
        formData.append('Message', 'Please review and sign the rental agreement.');
        if (brandId) {
            formData.append('BrandId', brandId);
        }
        formData.append('Signers[0][Name]', body.customerName);
        formData.append('Signers[0][EmailAddress]', body.customerEmail);
        formData.append('Signers[0][SignerType]', 'Signer');
        // Use text tags: BoldSign finds {{@sig1}} in the PDF and places the field there automatically
        formData.append('UseTextTags', 'true');
        formData.append('TextTagDefinitions[0][DefinitionId]', 'sig1');
        formData.append('TextTagDefinitions[0][Type]', 'Signature');
        formData.append('TextTagDefinitions[0][SignerIndex]', '1');
        formData.append('TextTagDefinitions[0][IsRequired]', 'true');
        formData.append('TextTagDefinitions[0][Size][Width]', '250');
        formData.append('TextTagDefinitions[0][Size][Height]', '50');
        // The signing date on the template's "Date:" line, when it has one.
        if (/\{\{@date1\}\}/.test(documentContent)) {
            formData.append('TextTagDefinitions[1][DefinitionId]', 'date1');
            formData.append('TextTagDefinitions[1][Type]', 'DateSigned');
            formData.append('TextTagDefinitions[1][SignerIndex]', '1');
            formData.append('TextTagDefinitions[1][IsRequired]', 'true');
            formData.append('TextTagDefinitions[1][Size][Width]', '150');
            formData.append('TextTagDefinitions[1][Size][Height]', '30');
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
            requestTenantId: tenantId,
            rentalTenantId: rental?.tenant_id,
            tenantSlug: (tenant as { slug?: string | null } | null)?.slug,
        });
        if (tenantId && !creditsRetired) {
            const { data: deductResult, error: deductError } = await supabase.rpc('deduct_credits', {
                p_tenant_id: tenantId,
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
                const agreementType = body.agreementType || 'original';
                await supabase.from('rental_agreements').insert({
                    rental_id: body.rentalId,
                    tenant_id: tenantId,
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
                await raiseEsignCreditAlert(supabase, tenantId, {
                    balance: Number(deductResult.balance ?? 0),
                    insufficient: true,
                    isTestMode,
                });
                return NextResponse.json({ ok: false, error: 'insufficient_credits', balance: deductResult.balance, required: deductResult.required }, { status: 402 });
            }

            creditDeductionResult = deductResult;
            console.log(`Credits deducted: ${deductResult.amount_deducted} (test: ${isTestMode}, balance: ${deductResult.balance_after})`);
            // Check the post-deduction balance and warn the tenant before it runs dry.
            await raiseEsignCreditAlert(supabase, tenantId, {
                balance: Number(deductResult.balance_after ?? 0),
                isTestMode,
            });
        }

        console.log('Sending document to BoldSign...');
        const boldSignResponse = await fetch(`${BOLDSIGN_BASE_URL}/v1/document/send`, {
            method: 'POST',
            headers: { 'X-API-KEY': BOLDSIGN_API_KEY },
            body: formData,
        });

        if (!boldSignResponse.ok) {
            const errorText = await boldSignResponse.text();
            console.error('BoldSign error:', boldSignResponse.status, errorText);
            // Refund credits since BoldSign failed
            if (tenantId && creditDeductionResult?.success) {
                try {
                    await supabase.rpc('add_credits', {
                        p_tenant_id: tenantId,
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
            return NextResponse.json({
                ok: false,
                error: 'Failed to create document',
                detail: errorText,
                boldsignStatus: boldSignResponse.status,
                boldsignMode,
                hasApiKey: !!BOLDSIGN_API_KEY,
                apiKeyPrefix: BOLDSIGN_API_KEY.substring(0, 8) + '...',
            }, { status: 500 });
        }

        const boldSignResult = await boldSignResponse.json();
        const documentId = boldSignResult.documentId;
        const agreementType = body.agreementType || 'original';
        const now = new Date().toISOString();

        // Insert into rental_agreements table
        console.log('Creating rental_agreements record, type:', agreementType);
        const { data: agreementRow, error: agreementError } = await supabase
            .from('rental_agreements')
            .insert({
                rental_id: body.rentalId,
                tenant_id: tenantId,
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

        // For original agreements: also update rentals fields (backward compat)
        if (agreementType === 'original') {
            console.log('Updating rental with document info (original agreement)...');
            const { error: updateError } = await supabase
                .from('rentals')
                .update({
                    docusign_envelope_id: documentId,
                    document_status: 'sent',
                    envelope_created_at: now,
                    envelope_sent_at: now,
                    boldsign_mode: boldsignMode,
                })
                .eq('id', body.rentalId);

            if (updateError) {
                console.error('Failed to update rental:', updateError);
            }
        }

        // Trigger auto-refill if needed (non-blocking)
        if (creditDeductionResult?.auto_refill_needed && tenantId) {
            fetch(`${supabaseUrl}/functions/v1/manage-credit-wallet`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${supabaseServiceKey}`,
                },
                body: JSON.stringify({ action: 'auto_refill', tenantId }),
            }).catch((e) => console.warn('Auto-refill trigger error:', e));
        }

        // Send signing email (we handle emails ourselves since DisableEmails is true)
        let emailSent = false;
        let emailStatus: 'sent' | 'failed' = 'failed';
        let emailError: string | null = null;
        let emailMessageId: string | null = null;
        try {
            const refId = rental?.rental_number || body.rentalId.substring(0, 8).toUpperCase();
            const companyName = tenant?.company_name || FALLBACK_COMPANY_NAME;
            const vehicleDesc = [vehicle?.make, vehicle?.model].filter(Boolean).join(' ') || 'your vehicle';

            // Fetch signing link from BoldSign — retry until ready (max 15s)
            let signingLink = '';
            for (let attempt = 1; attempt <= 6 && !signingLink; attempt++) {
                await new Promise(r => setTimeout(r, attempt === 1 ? 3000 : 2000));
                try {
                    const signLinkRes = await fetch(
                        `${BOLDSIGN_BASE_URL}/v1/document/getEmbeddedSignLink?documentId=${documentId}&signerEmail=${encodeURIComponent(body.customerEmail)}&redirectUrl=${encodeURIComponent(`https://${request.headers.get('x-forwarded-host') || request.nextUrl.host}/portal/agreements`)}`,
                        { headers: { 'X-API-KEY': BOLDSIGN_API_KEY } }
                    );
                    if (signLinkRes.ok) {
                        const signLinkData = await signLinkRes.json();
                        signingLink = signLinkData.signLink || '';
                        if (signingLink) console.log(`Signing link fetched on attempt ${attempt}`);
                    } else {
                        console.warn(`Signing link attempt ${attempt}/6:`, signLinkRes.status);
                    }
                } catch (e) {
                    console.warn(`Signing link attempt ${attempt}/6 error:`, e);
                }
            }
            if (!signingLink) {
                console.warn('Could not fetch signing link after 6 attempts');
            }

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
                    tenantId,
                    boldsignMode,
                    signingLink: signingLink || undefined,
                }),
            });
            emailSent = signingEmailResponse.ok;
            if (!emailSent) {
                emailError = (await signingEmailResponse.text())?.slice(0, 500) || `HTTP ${signingEmailResponse.status}`;
                console.warn('Signing email error:', emailError);
            } else {
                // Keep Resend's message id so a later "I never got the agreement"
                // can be looked up rather than guessed at. `.ok` remains the sole
                // authority on status -- a malformed body costs us the id only.
                try {
                    const payload = await signingEmailResponse.clone().json();
                    emailMessageId = typeof payload?.messageId === 'string' ? payload.messageId : null;
                } catch {
                    emailMessageId = null;
                }
            }
            emailStatus = emailSent ? 'sent' : 'failed';

            console.log('Signing email:', emailStatus, emailMessageId ?? '');
        } catch (e) {
            // A throw here -- DNS, timeout, abort -- is the case where the renter
            // definitely received nothing, so it MUST be recorded. Set the status
            // rather than only logging it.
            emailError = String((e as Error)?.message ?? e).slice(0, 500);
            emailStatus = 'failed';
            console.warn('Signing email error:', emailError);
        }

        // Record the outcome. Deliberately OUTSIDE the try above, mirroring the
        // portal: if the fetch itself throws, that is precisely when we most need
        // the row to say 'failed'. Keeping this inside the try would reproduce
        // the very NULL ambiguity this change exists to remove -- the branch
        // previously wrote NOTHING at all, so every customer-originated agreement
        // carried a permanently NULL status, indistinguishable from a row that
        // predates the column.
        //
        // Best-effort: bookkeeping must never fail a send whose BoldSign document
        // already exists and whose e-sign credits are already spent.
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
                console.warn('Could not record signing-email outcome:', persistErr);
            }
        }

        // Create in-app notification for the customer
        try {
            const customerId = rental?.customer_id;
            if (customerId && tenantId) {
                const { data: customerUser } = await supabase
                    .from('customer_users')
                    .select('id')
                    .eq('customer_id', customerId)
                    .eq('tenant_id', tenantId)
                    .maybeSingle();

                if (customerUser?.id) {
                    const companyName = tenant?.company_name || FALLBACK_COMPANY_NAME;
                    await supabase
                        .from('customer_notifications')
                        .insert({
                            customer_user_id: customerUser.id,
                            tenant_id: tenantId,
                            title: 'Rental Agreement Ready to Sign',
                            message: `${companyName} has sent you a rental agreement to sign. Please check your email and click "Review and Sign" to complete.`,
                            type: 'agreement',
                            link: '/portal/agreements',
                            metadata: { rental_id: body.rentalId, document_id: documentId },
                        });
                    console.log('In-app notification created for customer:', customerUser.id);
                }
            }
        } catch (notifErr) {
            console.warn('Failed to create in-app notification:', notifErr);
        }

        console.log('SUCCESS! Document ID:', documentId, 'Agreement ID:', agreementId);
        return NextResponse.json({ ok: true, envelopeId: documentId, agreementId, emailSent });

    } catch (error: any) {
        console.error('API Error:', error);
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
}
