'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { readSiteLabel } from '@/lib/v2-link';
import { askAgain, isConnectionProblem, isNoSuchCompany } from '@/lib/company-load';
import { supabase } from '@/integrations/supabase/client';

interface Tenant {
  id: string;
  slug: string;
  /** Super-admin switch: this tenant's home page serves their custom site. */
  booking_v2_enabled?: boolean | null;
  /** Whether the platform allows this tenant to run the custom site at all. */
  custom_site_eligible?: boolean | null;
  company_name: string;
  status: string;
  contact_email: string;
  phone: string | null;
  /** Settings > General > Company details (v2) edits these two with company_name, contact_email and phone. */
  contact_phone?: string | null;
  address?: string | null;
  admin_name: string | null;
  integration_bonzah: boolean | null;
  // Finance Sync — TRUE while an active accounting_connections row exists for
  // this tenant. Flipped false by refresh-accounting-tokens / process-accounting-sync
  // when the connection expires, so the Settings pill reflects reality.
  integration_xero: boolean | null;
  integration_zoho_books: boolean | null;
  bonzah_brochure_url: string | null;
  bonzah_username: string | null;
  bonzah_mode: 'test' | 'live' | null;
  // Super-admin escape hatch: allows selling Bonzah while still in test mode.
  // Internal/demo tenants only — see isBonzahSellable() in lib/bonzah.ts.
  bonzah_sandbox_override: boolean | null;
  boldsign_mode: 'test' | 'live' | null;
  // The tenant's Stripe Connect mode — i.e. whether renters are being charged
  // real money. Not the same as subscription_stripe_mode, which is how the
  // tenant pays US. Loaded because several safety warnings compare it against
  // an integration's own mode: an integration in sandbox while Stripe is LIVE
  // means a renter can be charged for something that does not exist, and that
  // warning silently never fired while this column was absent from the select.
  stripe_mode: 'test' | 'live' | null;
  // Which processor takes this tenant's customer money. Drives every
  // operator-facing label that used to say "Stripe" unconditionally.
  // anon holds a column-level SELECT grant on it, so adding it to the core
  // select cannot lock the login page out the way an ungranted column would.
  payment_provider: 'stripe' | 'square' | null;
  subscription_stripe_mode: 'test' | 'live' | null;
  integration_inshur: boolean | null;
  inshur_mode: 'mock' | 'test' | 'live' | null;
  inshur_customer_number: string | null;
  inshur_policy_number: string | null;
  inshur_states_allowed: string[] | null;
  inshur_states_synced_at: string | null;
  inshur_billing_mode: 'host_absorbs' | 'renter_pays' | null;
  // Credentials (inshur_username / inshur_password / inshur_2fa_token) are
  // deliberately NOT loaded here. This context is read by every page; the
  // Settings panel and useInshur() fetch what they need on their own.
  timezone: string | null;
  currency_code: string | null;
  distance_unit: 'km' | 'miles' | null;
  privacy_policy_version: string | null;
  terms_version: string | null;
  policies_accepted_at: string | null;
  integration_twilio_sms: boolean | null;
  twilio_phone_number: string | null;
  maintenance_banner_enabled: boolean | null;
  maintenance_banner_message: string | null;
  monthly_tier_days: number | null;
  integration_tesla_fleet: boolean | null;
  security_deposit_enabled: boolean | null;
  global_deposit_amount: number | null;
  deposit_mode: string | null;
  // When true the deposit is taken as a real captured charge (ledger category
  // 'Security Deposit') instead of a Stripe authorization hold.
  deposit_charge_enabled: boolean | null;
  lead_management_enabled: boolean | null;
  automations_enabled: boolean | null;
  vehicle_owners_enabled: boolean | null;
  lead_stale_threshold_hours: number | null;
  lead_auto_lost_threshold_hours: number | null;
  communication_tone: string | null;
  subscription_gate_disabled: boolean | null;
  subscription_billing_anchor: string | null;
  setup_completed_at: string | null;
  customer_theme_mode: 'dark' | 'light' | 'light_only' | 'dark_only' | null;
  show_effective_daily_rate: boolean | null;
  hide_checkout_price_breakdown: boolean | null;
  /** Keep plates/VIN off this tenant's CUSTOMER-facing booking site. Staff always see them. */
  hide_vehicle_registration: boolean | null;
  // Web Push (PWA) notifications — per-tenant rollout flag.
  push_notifications_enabled: boolean | null;
  gig_driver_enabled: boolean | null;
  /**
   * Head-admin switch allowing staff to create a rental for a customer who has
   * not passed identity verification. A typed reason is still required per
   * rental.
   *
   * anon MUST hold a column-level SELECT grant for this (it does). The portal
   * loads its tenant row with the anon key on the login page, before any
   * session exists, and anon has no table-level grant on `tenants` — so one
   * ungranted column in this select makes Postgres refuse the entire row, and
   * every tenant's login page silently loses its branding for the whole
   * session. The grant does not reach the booking site, which uses its own
   * column list and deliberately omits this flag.
   */
  allow_rental_without_id_verification: boolean | null;
}

interface TenantContextType {
  tenant: Tenant | null;
  loading: boolean;
  error: string | null;
  tenantSlug: string | null;
  /** The last read failed for a reason that is not the address (feat-046). `tenant` keeps its last value. */
  loadFailed: boolean;
  refetchTenant: () => Promise<void>;
}

const TenantContext = createContext<TenantContextType | undefined>(undefined);

/**
 * The tenant row is loaded in two tiers so that one ungranted column cannot
 * dark-screen every operator's login page.
 *
 * Why this is not paranoia: `anon` holds COLUMN-level grants on `tenants`, not
 * a table grant (20260723090000_lock_down_tenants_rls.sql), and this provider
 * runs on the login page before any session exists. A column `anon` cannot read
 * does not come back null — Postgres refuses the ENTIRE row. `DynamicThemeProvider`
 * only renders its children once `tenant` is non-null, so a single missing GRANT
 * leaves every tenant staring at a spinner that never resolves. That has already
 * happened once in production, with customer_theme_mode.
 *
 * MINIMAL is the set the unauthenticated login page and its branding cannot
 * render without:
 *   - id                      gates the branding query (`enabled: !!tenant?.id`)
 *   - slug, status            identity + the query's own status filter, and the
 *                             dashboard's "account suspended" screen
 *   - company_name            the login wordmark
 *   - auth_logo_url           branches the entire login logo panel
 *   - privacy_policy_version, terms_version, policies_accepted_at
 *                             gate the consent checkbox and the submit button
 *
 * OPTIONAL is everything else. Every one of those is read only from
 * `app/(dashboard)/**`, i.e. after a session exists — so losing them degrades a
 * logged-in surface instead of locking everyone out at the door.
 *
 * The ladder is MINIMAL+OPTIONAL, then MINIMAL alone. Both tiers must stay
 * disjoint and the retry must be a strict subset of the first attempt —
 * otherwise the fallback re-sends the query that just failed and is a safety
 * net that catches nothing.
 *
 * Caveat, deliberately accepted: `Tenant` declares these fields as required and
 * the row is cast (`data as Tenant`), so after a fallback the OPTIONAL fields
 * are `undefined` at runtime while still type-checking as present. Making them
 * optional in the type is the correct fix but touches a large number of
 * dashboard call sites; the fallback is the rare path and a degraded dashboard
 * beats a login page nobody can get past.
 */
const TENANT_MINIMAL_COLUMNS =
  'id, slug, company_name, status, auth_logo_url, privacy_policy_version, terms_version, policies_accepted_at';

const TENANT_OPTIONAL_COLUMNS =
  'contact_email, phone, contact_phone, address, admin_name, integration_bonzah, integration_xero, integration_zoho_books, bonzah_brochure_url, bonzah_username, bonzah_mode, bonzah_sandbox_override, boldsign_mode, stripe_mode, payment_provider, subscription_stripe_mode, timezone, currency_code, distance_unit, integration_twilio_sms, twilio_phone_number, maintenance_banner_enabled, maintenance_banner_message, monthly_tier_days, integration_tesla_fleet, security_deposit_enabled, global_deposit_amount, deposit_mode, deposit_charge_enabled, lead_management_enabled, automations_enabled, vehicle_owners_enabled, lead_stale_threshold_hours, lead_auto_lost_threshold_hours, communication_tone, subscription_gate_disabled, subscription_billing_anchor, setup_completed_at, customer_theme_mode, gig_driver_enabled, show_effective_daily_rate, hide_checkout_price_breakdown, allow_rental_without_id_verification, hide_vehicle_registration, push_notifications_enabled, turo_bridge_enabled, booking_v2_enabled, custom_site_eligible';

/**
 * INSHUR / Period Z, in a tier of its OWN — deliberately not folded into
 * OPTIONAL, and this is measured rather than defensive.
 *
 * On production `anon` holds column-level SELECT on 242 columns of `tenants`
 * and on NONE of the 11 inshur_* ones; `authenticated` holds all 11. This
 * provider runs on the login page with the anon key, and an ungranted column
 * makes Postgres refuse the ENTIRE row — so a select that names these columns
 * always fails before a session exists.
 *
 * Folding them into OPTIONAL would therefore make the first attempt fail on
 * every login and drop the tenant straight to MINIMAL, costing all ~45 OPTIONAL
 * fields that anon CAN read. Its own tier keeps the failure proportional: lose
 * the INSHUR columns, keep everything else.
 *
 * The ladder is MINIMAL+OPTIONAL+INSHUR, then MINIMAL+OPTIONAL, then MINIMAL —
 * each rung a strict subset of the one above it, which is what makes a retry a
 * safety net rather than a re-run of the query that just failed.
 *
 * Credentials (inshur_username / inshur_password / inshur_2fa_token) are NOT
 * here. This context is read by every page; the Settings panel and useInshur()
 * fetch those themselves, under an authenticated session.
 */
const TENANT_INSHUR_COLUMNS =
  'integration_inshur, inshur_mode, inshur_customer_number, inshur_policy_number, inshur_states_allowed, inshur_states_synced_at, inshur_billing_mode';

// Domains that belong to us — NOT custom tenant domains
const PLATFORM_DOMAINS = ['drive-247.com', 'localhost', 'vercel.app'];

function isPlatformDomain(hostname: string): boolean {
  const host = hostname.split(':')[0];
  return PLATFORM_DOMAINS.some(d => host === d || host.endsWith('.' + d));
}

/**
 * Extract tenant slug from hostname for portal app
 * Portal uses the pattern: {tenant}.portal.domain.com
 * Examples:
 * - "acme.portal.localhost:3001" → "acme"
 * - "acme.portal.drive-247.com" → "acme"
 * - "fleetvana.portal.drive-247.com" → "fleetvana"
 * - "portal.localhost:3001" → null (no tenant)
 * - "portal.drive-247.com" → null (no tenant)
 */
function extractTenantSlug(hostname: string): string | null {
  // v2-ghulam.portal… is ghulam's portal on its v2 link (lib/v2-link.ts).
  return readSiteLabel(extractTenantLabel(hostname)).slug;
}

function extractTenantLabel(hostname: string): string | null {
  // Remove port if present
  const host = hostname.split(':')[0];
  const parts = host.split('.');

  // Handle localhost: "acme.portal.localhost" → "acme" or "acme.localhost" → "acme"
  if (parts[parts.length - 1] === 'localhost') {
    // Pattern: {tenant}.portal.localhost
    if (parts.length >= 3 && parts[parts.length - 2] === 'portal') {
      const tenant = parts[0];
      if (tenant && tenant !== 'portal') {
        return tenant;
      }
      return null;
    }
    // Pattern: {tenant}.localhost
    if (parts.length === 2) {
      const tenant = parts[0];
      if (tenant && tenant !== 'localhost') {
        return tenant;
      }
      return null;
    }
    return null;
  }

  // Handle production: "acme.portal.drive-247.com" → "acme"
  // Pattern: {tenant}.portal.{domain}.{tld}
  // Must have at least 4 parts: tenant.portal.domain.tld
  if (parts.length >= 4 && parts[1] === 'portal') {
    const tenant = parts[0];
    return tenant;
  }

  return null;
}

export function TenantProvider({ children }: { children: React.ReactNode }) {
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tenantSlug, setTenantSlug] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    loadTenant();
  }, []);

  /**
   * It could not be read, which says nothing about the address (feat-046, spec 02).
   * A company already on the screen stays there: clearing it took the whole page
   * away, with whatever was being typed.
   */
  const couldNotRead = (cause: unknown) => {
    console.error('[TenantContext] Could not read the company:', cause);
    setLoadFailed(true);
  };

  const loadTenant = async () => {
    try {
      setLoading(true);
      setError(null);
      setLoadFailed(false);

      // Only run on client side
      if (typeof window === 'undefined') {
        setLoading(false);
        return;
      }

      // Extract tenant slug from subdomain (e.g., acme-portal.drive-247.com → acme)
      const hostname = window.location.hostname;
      let slug = extractTenantSlug(hostname);

      // If no subdomain and not a platform domain, try custom portal domain lookup
      if (!slug && !isPlatformDomain(hostname)) {
        let host = hostname;
        if (host.startsWith('www.')) {
          host = host.slice(4);
        }

        console.log(`[TenantContext] No subdomain detected, trying custom portal domain lookup: ${host}`);
        const { data: customDomainTenant, error: domainError } = await askAgain(() => supabase
          .from('tenants')
          .select('slug')
          .eq('custom_portal_domain', host)
          // Include suspended so a suspended custom-domain tenant still resolves
          // to its slug and the dashboard can show the suspended block screen.
          .in('status', ['active', 'suspended'])
          .single());

        if (domainError && !isNoSuchCompany(domainError)) {
          couldNotRead(domainError);
          return;
        }

        if (customDomainTenant) {
          slug = customDomainTenant.slug;
          console.log(`[TenantContext] Resolved custom portal domain ${host} → slug: ${slug}`);
        }
      }

      // DEV FALLBACK: If no slug detected on localhost, use 'drive-247' as default
      if (!slug && (hostname === 'localhost' || hostname === '127.0.0.1')) {
        console.log('[TenantContext] DEV MODE: Using default tenant "drive-247"');
        slug = 'drive-247';
      }

      setTenantSlug(slug);

      // If no tenant subdomain, show error (portal requires tenant context)
      if (!slug) {
        console.log('[TenantContext] No tenant subdomain detected');
        setError('No tenant detected. Please access portal via {tenant}.portal.drive-247.com');
        setTenant(null);
        setLoading(false);
        return;
      }

      console.log(`[TenantContext] Loading tenant for slug: ${slug}`);

      const queryTenant = (columns: string) =>
        supabase
          .from('tenants')
          .select(columns)
          .eq('slug', slug)
          // Load both active AND suspended tenants: a suspended tenant must
          // still resolve so the dashboard can show the "account suspended"
          // block screen rather than an infinite "tenant not found" spinner.
          // Enforcement of suspension happens in the dashboard layout.
          .in('status', ['active', 'suspended'])
          .single();

      let { data, error: queryError } = await askAgain(() => queryTenant(
        `${TENANT_MINIMAL_COLUMNS}, ${TENANT_OPTIONAL_COLUMNS}, ${TENANT_INSHUR_COLUMNS}`
      ));

      // Still no answer: asking for fewer columns cannot help, and would leave an open
      // portal with half its settings if that one happened to get through.
      if (isConnectionProblem(queryError)) {
        couldNotRead(queryError);
        return;
      }

      // Rung 2: drop the INSHUR tier. anon has no grant on those columns, so
      // this is the EXPECTED path on the login page — not an error condition.
      // Logged at debug rather than warn so it does not read as a fault.
      if (queryError && queryError.code !== 'PGRST116') {
        console.debug(
          '[TenantContext] Tenant select failed with the INSHUR columns; ' +
            'retrying without them. Expected before a session exists — anon ' +
            'holds no grant on them. Cause:',
          queryError.message
        );
        ({ data, error: queryError } = await queryTenant(
          `${TENANT_MINIMAL_COLUMNS}, ${TENANT_OPTIONAL_COLUMNS}`
        ));
      }

      // Rung 3: one ungranted column makes Postgres refuse the whole row, which
      // would otherwise hang every tenant's login page on a spinner. Fall back to
      // the columns login and branding actually need, so a missing GRANT costs a
      // degraded dashboard rather than the door.
      if (queryError && queryError.code !== 'PGRST116') {
        console.warn(
          '[TenantContext] Full tenant select failed; retrying with the minimal ' +
            'login/branding columns. Some dashboard settings will read as ' +
            'undefined until this is fixed — GRANT SELECT on the missing column ' +
            'to anon. Cause:',
          queryError.message
        );
        ({ data, error: queryError } = await queryTenant(TENANT_MINIMAL_COLUMNS));
      }

      if (queryError) {
        if (queryError.code === 'PGRST116') {
          console.warn(`[TenantContext] No active tenant found for slug: ${slug}`);
          setError(`Tenant "${slug}" not found or inactive`);
          setTenant(null);
        } else {
          couldNotRead(queryError);
        }
        return;
      }

      console.log(`[TenantContext] Loaded tenant: ${data.company_name} (${data.id})`);
      console.log('[TenantContext] tenant_id:', data.id);
      setTenant(data as Tenant);
      setError(null);
    } catch (err: any) {
      couldNotRead(err);
    } finally {
      setLoading(false);
    }
  };

  const refetchTenant = async () => {
    await loadTenant();
  };

  return (
    <TenantContext.Provider value={{ tenant, loading, error, tenantSlug, loadFailed, refetchTenant }}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const context = useContext(TenantContext);

  // Return safe defaults during SSR or when provider is not mounted
  if (context === undefined) {
    return {
      tenant: null,
      loading: false,
      error: null,
      tenantSlug: null,
      loadFailed: false,
      refetchTenant: async () => {}
    };
  }

  return context;
}
