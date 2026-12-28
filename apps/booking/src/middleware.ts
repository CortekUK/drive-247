import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { routeBookingRequest, tenantGetsV2Site, usesNewDesign, type SiteVersion } from '@/lib/booking-design';
import { customSitePathFor, isCustomSiteOn } from '@/lib/custom-site-routing';
import { GOOGLE_VERIFICATION_FILE, tenantOwnsGoogleVerificationFile } from '@/config/tenant-config';
import { readSiteLabel } from '@/lib/v2-link';

/**
 * Set for a request that came in on a company's v2 link (`v2-<slug>.…`): the
 * company is still on v1, and this address is its v2 booking site. Always
 * removed from what the browser sent, so it can only come from here.
 */
const V2_LINK_HEADER = 'x-v2-link';

/** Set for the new design's visual-editor mode (read by src/app/(northwind)/layout.tsx). */
const CMS_EDIT_HEADER = 'x-cms-edit';

// Mirrors the fallbacks in src/integrations/supabase/client.ts. That generated
// client is why every page in this app renders without a workspace-root .env —
// it falls back to the project's public URL / anon key. This file did NOT, so a
// dev run without .env threw "supabaseUrl is required" from the module body and
// took down EVERY path the matcher covers (checkout included), long before any
// route code ran. Keep these two in sync.
const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://hviqoaokxvlancmftwuo.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh2aXFvYW9reHZsYW5jbWZ0d3VvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjIzNjM2NTcsImV4cCI6MjA3NzkzOTY1N30.jwpdtizfTxl3MeCNDu-mrLI7GNK4PYWYg5gsIZy0T_Q';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Domains that belong to us — NOT custom tenant domains
const PLATFORM_DOMAINS = ['drive-247.com', 'localhost', 'vercel.app'];

function isPlatformDomain(hostname: string): boolean {
  const host = hostname.split(':')[0];
  return PLATFORM_DOMAINS.some(d => host === d || host.endsWith('.' + d));
}

export async function middleware(request: NextRequest) {
  const hostname = request.headers.get('host') || '';
  const pathname = request.nextUrl.pathname;

  // Serve the TENANT's own favicon at the well-known root paths. Browsers and search
  // crawlers (notably Google) frequently fetch /favicon.ico directly instead of honoring
  // the <link rel="icon"> we emit in <head> — without this they get the shared platform
  // default (Drive 247's icon) for every tenant. Redirect to the tenant's favicon (or,
  // failing that, their logo) when set; otherwise fall through to the static default (which
  // is correct for the platform's own drive-247.com site).
  if (pathname === '/favicon.ico' || pathname === '/favicon.png') {
    const faviconUrl = await resolveTenantFaviconUrl(hostname);
    if (faviconUrl) {
      return NextResponse.redirect(faviconUrl, 307);
    }
    return NextResponse.next();
  }

  // 1. Try subdomain extraction first (fast path — no DB call)
  let tenantSlug = extractSubdomain(hostname);
  // v2-ghulam.… is ghulam's site, shown as v2 (Ghulam, 18 Dec 2026).
  const siteLabel = readSiteLabel(tenantSlug);
  const onV2Link = siteLabel.v2Link && !!siteLabel.slug;
  if (onV2Link) tenantSlug = siteLabel.slug;

  // 2. If no subdomain and not a platform domain, try custom domain lookup
  if (!tenantSlug && !isPlatformDomain(hostname)) {
    // Strip port and www prefix
    let host = hostname.split(':')[0];
    if (host.startsWith('www.')) {
      host = host.slice(4);
    }

    const { data } = await supabase
      .from('tenants')
      .select('slug')
      .eq('custom_booking_domain', host)
      .eq('status', 'active')
      .single();

    if (data) {
      tenantSlug = data.slug;
    }
  }

  // Google Search Console's HTML-file check (tenant-config.ts): only on the site
  // of the tenant that owns the file. Any other site gets a plain 404.
  const verificationFile = pathname.match(GOOGLE_VERIFICATION_FILE)?.[1];
  if (verificationFile) {
    if (tenantOwnsGoogleVerificationFile(tenantSlug, verificationFile)) {
      return new NextResponse(`google-site-verification: ${verificationFile}`, {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    return new NextResponse('Not found', { status: 404 });
  }

  // Add tenant context to headers so it's available in server components
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(V2_LINK_HEADER);
  if (onV2Link) requestHeaders.set(V2_LINK_HEADER, '1');
  if (tenantSlug) {
    requestHeaders.set('x-tenant-slug', tenantSlug);
  }

  // Which design this tenant gets — see src/lib/booking-design.ts. A tenant on
  // the v2 portal gets the v2 booking site; every other tenant resolves to
  // 'original' and continues exactly as before.
  // Still read on a v2 link: it also learns whether the site is on hold.
  const rowSaysV2 = tenantSlug ? await readTenantGetsV2Site(tenantSlug) : false;

  // The `v2-<slug>` early-access booking link is only safe for a company whose
  // row is genuinely on v2 (portal_experience = 'v2'). A company still on v1
  // reached through its v2 link would get the v2 booking flow, which is only
  // finished for v2 companies: for a v1 company it took a booking with no price
  // ($0 to pay), no insurance and no agreement, then auto-cancelled it
  // (R-dbafb2, East Peak Rentals, 28 Dec 2026). Send those visitors to the
  // company's normal v1 booking site at its own address instead, which prices,
  // insures and makes the agreement correctly. Genuine v2 companies never use
  // the `v2-` prefix (their own address is v2), so they are untouched.
  if (onV2Link && !rowSaysV2 && tenantSlug) {
    const proto =
      request.headers.get('x-forwarded-proto') || request.nextUrl.protocol.replace(':', '') || 'https';
    const target = hostname.replace(/^v2-/i, '');
    return NextResponse.redirect(`${proto}://${target}${pathname}${request.nextUrl.search}`, 307);
  }

  const onV2Portal = onV2Link || rowSaysV2;

  // feat-021: a company that skipped the card at signup has its booking site on
  // hold until a card is added. The public sees "Opening soon"; the owner sees
  // the real site with their private preview link (?preview=, then a cookie),
  // and the portal's visual editor (?cms-edit=1) keeps working.
  if (tenantSlug && v2SiteCache.get(tenantSlug)?.held && !pathname.startsWith(OPENING_SOON_PATH)) {
    const previewParam = request.nextUrl.searchParams.get(PREVIEW_PARAM);
    const previewCookie = request.cookies.get(PREVIEW_COOKIE)?.value;
    const editing = request.nextUrl.searchParams.get('cms-edit') === '1';
    const token = previewParam || previewCookie || '';
    const previewing = editing || (token ? await previewTokenOk(tenantSlug, token) : false);
    if (!previewing) {
      const url = request.nextUrl.clone();
      url.pathname = OPENING_SOON_PATH;
      url.search = '';
      return NextResponse.rewrite(url, { request: { headers: requestHeaders } });
    }
    if (previewParam && previewParam !== previewCookie) {
      const url = request.nextUrl.clone();
      url.searchParams.delete(PREVIEW_PARAM);
      const response = NextResponse.redirect(url, 307);
      response.cookies.set(PREVIEW_COOKIE, previewParam, { path: '/', sameSite: 'lax', httpOnly: true, secure: true });
      return response;
    }
  }
  const sitePreview = parseSitePreview(request.nextUrl.searchParams.get(SITE_PREVIEW_PARAM));
  const siteVersion: SiteVersion = usesNewDesign(tenantSlug, onV2Portal)
    ? sitePreview ?? parseSitePreview(request.cookies.get(SITE_PREVIEW_COOKIE)?.value) ?? (await fetchNorthwindSiteVersion())
    : 'v1';
  const route = routeBookingRequest(tenantSlug, pathname, siteVersion, onV2Portal);

  if (route.action === 'new-design') {
    // The portal's visual editor opens the site with ?cms-edit=1. Stripped
    // first so a visitor cannot switch edit mode on by sending the header.
    requestHeaders.delete(CMS_EDIT_HEADER);
    if (request.nextUrl.searchParams.get('cms-edit') === '1') {
      requestHeaders.set(CMS_EDIT_HEADER, '1');
    }
    const url = request.nextUrl.clone();
    url.pathname = route.path;
    const response = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
    // A ?site=v1|v2 preview sticks for the rest of the browser session, so
    // clicking around stays on the version being looked at.
    if (sitePreview) {
      response.cookies.set(SITE_PREVIEW_COOKIE, sitePreview, { path: '/', sameSite: 'lax' });
    }
    return response;
  }

  if (route.action === 'not-found') {
    // No page answers this, so src/app/global-not-found.tsx renders the original design's 404.
    const url = request.nextUrl.clone();
    url.pathname = '/not-found';
    return NextResponse.rewrite(url, { request: { headers: requestHeaders } });
  }

  if (route.action === 'redirect') {
    const url = request.nextUrl.clone();
    url.pathname = route.path;
    return NextResponse.redirect(url, 307);
  }

  if (route.action === 'redirect-home') {
    return NextResponse.redirect(new URL('/', request.url), 307);
  }

  // A tenant on the custom site has no old site beside it: each old-site page
  // moves to the custom site's — see src/lib/custom-site-routing.ts. Looked up
  // only for those page paths, so checkout, payment pages and the customer
  // portal never wait on it. 307, not permanent: Super Admin can switch back.
  const customSitePath = tenantSlug ? customSitePathFor(pathname) : null;
  if (tenantSlug && customSitePath && (await isTenantOnCustomSite(tenantSlug))) {
    const url = request.nextUrl.clone();
    url.pathname = customSitePath;
    return NextResponse.redirect(url, 307);
  }

  // Continue with the request
  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

/**
 * Extract subdomain from hostname
 * Examples:
 * - "acme.localhost:3000" -> "acme"
 * - "acme.drive-247.com" -> "acme"
 * - "localhost:3000" -> null
 * - "drive-247.com" -> null
 * - "www.drive-247.com" -> null
 */
function extractSubdomain(hostname: string): string | null {
  // Remove port if present
  const host = hostname.split(':')[0];
  const parts = host.split('.');

  // Handle localhost: "acme.localhost" -> "acme"
  if (parts.length >= 2 && parts[parts.length - 1] === 'localhost') {
    const subdomain = parts[0];
    if (subdomain === 'localhost') {
      return null;
    }
    return subdomain;
  }

  // Handle production: "acme.drive-247.com" -> "acme"
  // Must have at least 3 parts (subdomain.domain.tld)
  // Exclude reserved subdomains that have their own Vercel projects
  const reservedSubdomains = ['www', 'admin', 'portal', 'api', 'app', 'bonzah'];
  if (parts.length >= 3) {
    const subdomain = parts[0];
    if (reservedSubdomains.includes(subdomain)) {
      return null;
    }
    return subdomain;
  }

  return null;
}

// Northwind's booking-site version: the super admin's Developer-tab switch
// (admin_settings.northwind_site_version), read through the anon-callable
// public.northwind_site_version(). `?site=v1|v2` previews either version for
// the browser session without flipping it for everyone.
const SITE_PREVIEW_PARAM = 'site';
const SITE_PREVIEW_COOKIE = 'nw_site_version';
const SITE_VERSION_TTL_MS = 10_000;
const SITE_VERSION_TIMEOUT_MS = 1500;
let siteVersionCache: { version: SiteVersion; at: number } | null = null;

function parseSitePreview(value: string | null | undefined): SiteVersion | null {
  return value === 'v1' || value === 'v2' ? value : null;
}

/** FAILS TO v1: an error, a timeout or anything but a literal "v2" serves the current site. */
async function fetchNorthwindSiteVersion(): Promise<SiteVersion> {
  if (siteVersionCache && Date.now() - siteVersionCache.at < SITE_VERSION_TTL_MS) {
    return siteVersionCache.version;
  }
  try {
    const { data, error } = await supabase
      .rpc('northwind_site_version')
      .abortSignal(AbortSignal.timeout(SITE_VERSION_TIMEOUT_MS));
    if (error) return 'v1';
    const version: SiteVersion = data === 'v2' ? 'v2' : 'v1';
    siteVersionCache = { version, at: Date.now() };
    return version;
  } catch {
    return 'v1';
  }
}

// Whether a tenant gets the v2 booking site, held briefly because this runs on
// every page request. A failed read keeps the last answer, so one network blip
// cannot flip a visitor between the two designs; with no answer yet it serves the
// original site. The cap keeps made-up subdomains from growing the map forever.
const V2_SITE_TTL_MS = 30_000;
const V2_SITE_TIMEOUT_MS = 1500;
const V2_SITE_CACHE_MAX = 1000;
const v2SiteCache = new Map<string, { on: boolean; held: boolean; at: number }>();

// feat-021 · "Opening soon" while a skipper has no card (tenants.booking_site_held).
const OPENING_SOON_PATH = '/opening-soon';
const PREVIEW_PARAM = 'preview';
const PREVIEW_COOKIE = 'd247_preview';
const previewCache = new Map<string, { ok: boolean; at: number }>();

/** The owner's preview token, checked by booking_preview_ok() (the token itself is never readable). */
async function previewTokenOk(tenantSlug: string, token: string): Promise<boolean> {
  if (!/^[a-f0-9]{20,100}$/.test(token)) return false;
  const key = `${tenantSlug}:${token}`;
  const hit = previewCache.get(key);
  if (hit && Date.now() - hit.at < V2_SITE_TTL_MS) return hit.ok;
  try {
    const { data, error } = await supabase
      .rpc('booking_preview_ok', { p_slug: tenantSlug, p_token: token })
      .abortSignal(AbortSignal.timeout(V2_SITE_TIMEOUT_MS));
    const ok = !error && data === true;
    if (previewCache.size >= V2_SITE_CACHE_MAX) previewCache.clear();
    previewCache.set(key, { ok, at: Date.now() });
    return ok;
  } catch {
    return false;
  }
}

async function readTenantGetsV2Site(tenantSlug: string): Promise<boolean> {
  const hit = v2SiteCache.get(tenantSlug);
  if (hit && Date.now() - hit.at < V2_SITE_TTL_MS) return hit.on;
  try {
    const read = (cols: string) =>
      supabase
        .from('tenants')
        .select(cols)
        .eq('slug', tenantSlug)
        .abortSignal(AbortSignal.timeout(V2_SITE_TIMEOUT_MS))
        .maybeSingle();
    const base = 'portal_experience, payment_provider, booking_v2_enabled, custom_site_eligible';
    let { data, error } = await read(`${base}, booking_site_held`);
    // feat-021: a database without booking_site_held yet (code ahead of the
    // migration) must not take the v2 site down: read without it, nothing held.
    if (error && /booking_site_held/.test(error.message ?? '')) ({ data, error } = await read(base));
    if (error) return hit?.on ?? false;
    const on = tenantGetsV2Site(data as Parameters<typeof tenantGetsV2Site>[0]);
    const held = (data as { booking_site_held?: boolean } | null)?.booking_site_held === true;
    if (v2SiteCache.size >= V2_SITE_CACHE_MAX) v2SiteCache.clear();
    v2SiteCache.set(tenantSlug, { on, held, at: Date.now() });
    return on;
  } catch {
    return hit?.on ?? false;
  }
}

// The custom-site switch per tenant, held briefly: this runs on every old-site
// page request, and a Super Admin change only needs to land within seconds.
const CUSTOM_SITE_TTL_MS = 30_000;
const customSiteCache = new Map<string, { on: boolean; at: number }>();

async function isTenantOnCustomSite(tenantSlug: string): Promise<boolean> {
  const hit = customSiteCache.get(tenantSlug);
  if (hit && Date.now() - hit.at < CUSTOM_SITE_TTL_MS) return hit.on;
  try {
    const { data, error } = await supabase
      .from('tenants')
      .select('booking_v2_enabled, custom_site_eligible')
      .eq('slug', tenantSlug)
      .maybeSingle();
    // The old site is the safe answer, as in custom-booking-page/tenant-site.ts:
    // never send a visitor away because the switch could not be read.
    if (error) return false;
    const on = isCustomSiteOn(data);
    customSiteCache.set(tenantSlug, { on, at: Date.now() });
    return on;
  } catch {
    return false;
  }
}

/**
 * Resolve the current tenant's favicon URL (favicon, else logo) from the request host.
 * Mirrors the tenant-resolution used for x-tenant-slug: subdomain first, then custom
 * booking domain. Returns null for platform domains / unknown hosts / tenants with no
 * icon, so the request falls through to the static platform default.
 */
async function resolveTenantFaviconUrl(hostname: string): Promise<string | null> {
  const slug = readSiteLabel(extractSubdomain(hostname)).slug;
  if (slug) {
    const { data } = await supabase
      .from('tenants')
      .select('favicon_url, logo_url')
      .eq('slug', slug)
      .maybeSingle();
    return data?.favicon_url || data?.logo_url || null;
  }

  if (!isPlatformDomain(hostname)) {
    let host = hostname.split(':')[0];
    if (host.startsWith('www.')) {
      host = host.slice(4);
    }
    const { data } = await supabase
      .from('tenants')
      .select('favicon_url, logo_url')
      .eq('custom_booking_domain', host)
      .eq('status', 'active')
      .maybeSingle();
    return data?.favicon_url || data?.logo_url || null;
  }

  return null;
}

// Configure which paths the middleware should run on
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\..*|public).*)',
    // Re-included explicitly: the pattern above skips any path containing a dot,
    // so the manifest would never receive the x-tenant-slug header and every
    // tenant would be offered an install named after the PLATFORM instead of
    // their own brand. Same reason the favicon paths are listed.
    '/manifest.webmanifest',
    // Explicitly include the favicon paths so the middleware can serve the TENANT's
    // favicon there (the pattern above excludes them). These are OR'd with it.
    '/favicon.ico',
    '/favicon.png',
    // Google Search Console verification files (the pattern above skips them
    // for the dot); served per tenant in the middleware.
    '/:file(google[0-9a-f]{16}\\.html)',
  ],
};
