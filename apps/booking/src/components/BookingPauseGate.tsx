"use client";

import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, CreditCard, ShieldAlert } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';

/**
 * "Booking on hold" while the operator's Drive247 subscription is paused
 * (portal Billing → Pause, 1 or 2 months).
 *
 * The rest of the site stays up: visitors can still read about the operator,
 * and existing customers can still sign in and pay what they owe. What stops
 * is NEW reservations:
 *   - every page shows a notice strip, "Booking on hold for N days";
 *   - the pages that start a booking (the booking flow, the custom site's
 *     "Book" page, the rental application) show the notice in their place.
 *
 * The database refuses new rentals and customers for a paused tenant anyway
 * (trigger block_insert_while_paused); this is the polite face of that rule.
 * The pause is read through get_tenant_booking_pause(), which says only whether
 * bookings are on hold and until when.
 */

/**
 * The company's portal subscription page, worked out from this site's address:
 * northwind.drive-247.com → northwind.portal.drive-247.com,
 * northwind.ray2.drive-247.com → northwind.portal.ray2.drive-247.com.
 * The portal lets /subscription through its own lock, and the unpaid bill is
 * paid there (the invoice's own link is never shown on a public site).
 */
function portalSubscriptionUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const { protocol, hostname, port } = window.location;
  const [slug, ...rest] = hostname.split('.');
  if (!slug || rest.length === 0) return null;
  const local = rest[rest.length - 1] === 'localhost';
  const portalPort = local ? '4002' : port;
  return `${protocol}//${slug}.portal.${rest.join('.')}${portalPort ? `:${portalPort}` : ''}/subscription`;
}

// Inline styles, not Tailwind: the Northwind sites load their own stylesheet,
// so utility classes from the legacy site do not exist there (the button came
// out white on white). This dialog must look the same on all three sites.
const FONT = "'DM Sans', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

function BillingLockDialog({ companyName }: { companyName: string | null }) {
  const payUrl = portalSubscriptionUrl();
  return (
    <main
      style={{
        position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center',
        justifyContent: 'center', padding: 16, background: 'rgba(15, 23, 42, 0.55)', fontFamily: FONT,
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="billing-lock-title"
        style={{
          width: '100%', maxWidth: 440, borderRadius: 16, border: '1px solid #f1f5f9', background: '#ffffff',
          padding: 32, textAlign: 'center', color: '#080812', boxShadow: '0 20px 50px rgba(0,0,0,0.25)',
        }}
      >
        <div
          style={{
            margin: '0 auto 20px', display: 'flex', height: 56, width: 56, alignItems: 'center',
            justifyContent: 'center', borderRadius: 9999, background: '#fee2e2',
          }}
        >
          <ShieldAlert style={{ height: 28, width: 28, color: '#dc2626' }} />
        </div>
        <h1 id="billing-lock-title" style={{ margin: 0, fontSize: 24, fontWeight: 600, letterSpacing: '-0.01em' }}>
          Subscription payment failed
        </h1>
        <p style={{ margin: '12px 0 0', fontSize: 14, lineHeight: 1.6, color: '#404040' }}>
          {companyName || 'This company'}&apos;s subscription payment failed. This site is on hold
          until all dues are paid. Please pay here.
        </p>
        {payUrl && (
          <a
            href={payUrl}
            style={{
              marginTop: 24, display: 'flex', width: '100%', boxSizing: 'border-box', alignItems: 'center',
              justifyContent: 'center', gap: 8, borderRadius: 10, background: '#0f172a', padding: '12px 16px',
              fontSize: 14, fontWeight: 600, color: '#ffffff', textDecoration: 'none',
            }}
          >
            <CreditCard style={{ height: 16, width: 16 }} />
            Pay here
          </a>
        )}
        <p style={{ margin: '16px 0 0', fontSize: 12, color: '#737373' }}>
          The site comes back on its own once the payment clears.
        </p>
      </div>
    </main>
  );
}

/** First path segments that start a new reservation. */
const BOOKING_ROUTES = new Set(['booking', 'book', 'apply']);

function isBookingRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] && BOOKING_ROUTES.has(parts[0])) return true;
  return parts[0] === 'custom-booking-page' && parts[1] === 'book';
}

export function BookingPauseGate({ children }: { children: React.ReactNode }) {
  const { tenant } = useTenant();
  return (
    <BookingPauseGateFor tenantId={tenant?.id ?? null} companyName={tenant?.company_name ?? null}>
      {children}
    </BookingPauseGateFor>
  );
}

/**
 * feat-005 (found live 1 Dec): the same gate for any site, given the company.
 * The new booking sites (northwind, northwind-v2) have their own tenant context,
 * so they pass the company in; before this they had no pause gate at all and a
 * renter could start a booking at a paused company.
 */
export function BookingPauseGateFor({
  tenantId,
  companyName,
  children,
}: {
  tenantId: string | null;
  companyName: string | null;
  children: React.ReactNode;
}) {
  const tenant = tenantId ? { id: tenantId, company_name: companyName } : null;
  const pathname = usePathname();

  const { data } = useQuery({
    queryKey: ['booking-pause', tenant?.id],
    enabled: !!tenant?.id,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).rpc('get_tenant_booking_pause', { p_tenant_id: tenant!.id });
      if (error) return null; // Never take a site down because the check failed.
      return data as { paused: boolean; resumes_at: string } | null;
    },
  });

  // Ghulam, 3 Dec 2026: after the last failed retry of the company's Drive247
  // subscription payment, its booking site shows "Subscription payment failed,
  // pay here" until all dues are paid. Asked through get_tenant_billing_lock(),
  // which answers yes or no only. Rechecked every minute, so the site comes
  // back on its own once the company pays.
  const { data: billingLocked } = useQuery({
    queryKey: ['billing-lock', tenant?.id],
    enabled: !!tenant?.id,
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).rpc('get_tenant_billing_lock', { p_tenant_id: tenant!.id });
      if (error) return false; // Never take a site down because the check failed.
      return data === true;
    },
  });

  if (billingLocked) return <BillingLockDialog companyName={tenant?.company_name ?? null} />;

  if (!data?.paused) return <>{children}</>;

  const resumes = new Date(data.resumes_at);
  const days = Math.max(1, Math.ceil((resumes.getTime() - Date.now()) / 86_400_000));
  const daysText = `${days} day${days === 1 ? '' : 's'}`;
  const resumesText = resumes.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const name = tenant?.company_name || 'This company';

  const strip = (
    <div
      role="status"
      className="flex w-full items-center justify-center gap-2 bg-amber-50 px-4 py-2.5 text-center text-sm font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
    >
      <CalendarClock className="h-4 w-4 shrink-0" />
      <span>
        Booking on hold for {daysText}. New reservations open again on {resumesText}.
      </span>
    </div>
  );

  if (!isBookingRoute(pathname)) {
    return (
      <>
        {strip}
        {children}
      </>
    );
  }

  return (
    <>
      {strip}
      <main className="flex min-h-[60vh] items-center justify-center bg-background p-4">
        <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-500/15">
            <CalendarClock className="h-7 w-7 text-amber-600 dark:text-amber-300" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Booking on hold for {daysText}</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {name} isn&apos;t taking new reservations right now. Bookings open
            again on {resumesText}. If you already have a booking, it isn&apos;t affected.
          </p>
        </div>
      </main>
    </>
  );
}
