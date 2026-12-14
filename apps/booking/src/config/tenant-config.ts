/**
 * Tenant-specific configuration
 * Used for applying custom business logic per tenant
 */

// Kedic Services - Insurance exempt tenant
export const KEDIC_TENANT_ID = 'e4b0fe9d-f064-421a-9618-9e997f7c1c2d';

/**
 * Check if a tenant is exempt from insurance requirements
 * These tenants skip the insurance verification step in the booking flow
 */
export const isInsuranceExemptTenant = (tenantId: string | undefined | null): boolean => {
  if (!tenantId) return false;
  return tenantId === KEDIC_TENANT_ID;
};

// Luxurious Car Rentals - asked for a phone number from everyone who signs up
export const LUXURIOUS_TENANT_ID = 'fec4dbfd-31a1-43d4-a9e6-2830a5438b0a';

/**
 * Companies whose "Create account" window must collect a phone number.
 *
 * The booking form itself already requires a phone and an email for everyone;
 * this is for people who make an account and leave before they reach it.
 */
export const requiresPhoneAtSignup = (tenantId: string | undefined | null): boolean => {
  if (!tenantId) return false;
  return tenantId === LUXURIOUS_TENANT_ID;
};

/**
 * Whether a customer may be OFFERED a Bonzah policy.
 *
 * Bonzah test mode talks to the sandbox on shared platform credentials, so the
 * policy it issues is not real cover — yet `stripe_mode` is independent, so the
 * customer can still be charged real money for it. The purchase option is
 * therefore hidden in test mode unless a super admin sets the sandbox override
 * (internal/demo tenants only).
 *
 * Mirrors the server-side gate in `_shared/bonzah-client.ts` (getBonzahSellability);
 * the server is authoritative — this only decides what the customer is shown.
 *
 * NOTE: this gates SELLING only. Viewing/downloading an existing certificate is
 * unaffected, so customers keep access to policies bought earlier.
 */
export interface BonzahSellableTenant {
  id?: string | null;
  integration_bonzah?: boolean | null;
  bonzah_mode?: 'test' | 'live' | null;
  bonzah_sandbox_override?: boolean | null;
}

export const isBonzahSellable = (tenant: BonzahSellableTenant | null | undefined): boolean => {
  if (!tenant) return false;
  // Exemption wins over everything — those tenants never offer insurance at all.
  if (isInsuranceExemptTenant(tenant.id)) return false;
  if (tenant.integration_bonzah !== true) return false;
  if (tenant.bonzah_mode === 'live') return true;
  return tenant.bonzah_sandbox_override === true;
};

/**
 * Check if a tenant uses enquiry-based booking
 * For these tenants:
 * - Only security deposit is charged upfront (if any)
 * - If no security deposit, no payment at all - rental created as enquiry
 * - Rental charges are collected later (not upfront)
 */
export const isEnquiryBasedTenant = (tenantId: string | undefined | null): boolean => {
  if (!tenantId) return false;
  return tenantId === KEDIC_TENANT_ID;
};

/**
 * Per-tenant legal-entity notation shown on the server-rendered compliance
 * pages (/privacy, /terms, /sms-opt-in). Carrier A2P 10DLC reviewers must be
 * able to connect the public brand name on the page to the legal entity on
 * the registered messaging Brand — without this line the pages appear to
 * belong to a different company and campaign vetting fails (errors
 * 30908/30882). Keyed by tenant slug. Only listed tenants get a line; all
 * others render nothing extra.
 */
const TENANT_LEGAL_ENTITY_LINES: Record<string, string> = {
  revtekrentals:
    'RevTek Rentals is a trade name of RevTek Capital Holdings, LLC. This website is operated on the Drive247 booking platform; RevTek Rentals is the sole sender of SMS messages and sole holder of customer messaging consent.',
};

export const getTenantLegalEntityLine = (slug: string | undefined | null): string | null => {
  if (!slug) return null;
  return TENANT_LEGAL_ENTITY_LINES[slug] ?? null;
};

/**
 * Per-tenant Google Search Console verification tokens, rendered as
 * <meta name="google-site-verification" content="…"> in the booking site's
 * <head> (legacy layout generateMetadata). Keyed by tenant slug. There is no
 * portal field for this yet, so an operator's request is added here.
 */
const TENANT_GOOGLE_SITE_VERIFICATION: Record<string, string> = {
  // East Peak Rentals LLC, requested 2026-11-16.
  eastpeakrentalsllc: 'f3HO87N_nqlTL12Bg1D87ml3OpIKnLTD5cwGZ9nC1xQ',
};

export const getTenantGoogleSiteVerification = (slug: string | undefined | null): string | null => {
  if (!slug) return null;
  return TENANT_GOOGLE_SITE_VERIFICATION[slug] ?? null;
};

/**
 * Google Search Console's other method: an HTML file at the site's root,
 * e.g. /googlec6d2b0184ed80720.html, whose body is
 * "google-site-verification: googlec6d2b0184ed80720.html". Served by
 * middleware.ts for the listed tenant ONLY. It must never go in public/:
 * that folder is shared by every tenant's site, so the file would let the
 * operator's Google account verify every other company's booking site too.
 */
const TENANT_GOOGLE_VERIFICATION_FILES: Record<string, readonly string[]> = {
  // Best Ways Cars, requested 2026-12-09.
  'best-ways-cars': ['googlec6d2b0184ed80720.html'],
};

/** The Search Console file name format, e.g. googlec6d2b0184ed80720.html. */
export const GOOGLE_VERIFICATION_FILE = /^\/(google[0-9a-f]{16}\.html)$/;

/** True when this tenant owns this verification file name. */
export const tenantOwnsGoogleVerificationFile = (slug: string | undefined | null, file: string): boolean =>
  !!slug && (TENANT_GOOGLE_VERIFICATION_FILES[slug] ?? []).includes(file);
