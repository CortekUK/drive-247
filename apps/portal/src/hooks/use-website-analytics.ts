import { useQuery } from "@tanstack/react-query";
import { format, subDays } from "date-fns";

import { supabaseUntyped } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

/**
 * The Website dashboard's numbers. Visits come from `site_page_views` (the
 * booking site records each page a visitor opens) and are counted in the
 * database by `site_analytics`. A booking "from the site" is one with a
 * payment marked `booking_source = 'website'`, the same rule the main
 * dashboard's booking sources use, so the two screens agree.
 */

export interface DayPoint {
  date: string;
  visitors: number;
  previous: number;
  bookings: number;
  signedIn: number;
}

export interface WebsiteAnalyticsData {
  days: DayPoint[];
  totals: { visitors: number; bookings: number; signedIn: number; conversion: number };
  previous: { visitors: number; bookings: number; signedIn: number; conversion: number };
  funnel: { label: string; value: number }[];
  sources: { label: string; value: number }[];
  pages: { path: string; name: string; views: number; avgTime: string }[];
  devices: { label: string; share: number }[];
}

type Period = {
  visitors: number;
  signed_in: number;
  looked: number;
  started: number;
  days: { day: string; visitors: number; signed_in: number }[];
  sources: { label: string; value: number }[];
  devices: { label: string; value: number }[];
  pages: { path: string; views: number; secs: number | null }[];
};

const SOURCE_NAMES: Record<string, string> = {
  google: "Google search",
  maps: "Google Maps",
  facebook: "Facebook",
  instagram: "Instagram",
  other_search: "Other search engines",
  direct: "Direct",
  other: "Other websites",
};
const DEVICE_NAMES: Record<string, string> = { phone: "Phone", desktop: "Desktop", tablet: "Tablet" };
const PAGE_NAMES: Record<string, string> = {
  "/": "Home",
  "/fleet": "Fleet",
  "/booking": "Booking",
  "/booking/car": "A car's booking page",
  "/reviews": "Reviews",
  "/promotions": "Promotions",
  "/about": "About",
  "/contact": "Contact",
  "/blog": "Blog",
  "/blog/post": "A blog post",
  "/privacy": "Privacy policy",
  "/terms": "Terms",
  "/login": "Sign in",
  "/signup": "Sign up",
};

/** Every car's page counts as one row, and so does every blog post. */
const GROUPED: Record<string, string> = { "/booking/car": "/booking/…", "/blog/post": "/blog/…" };

const minutes = (secs: number | null) => {
  if (secs == null) return "-";
  const s = Math.round(secs);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function useWebsiteAnalytics(days: number) {
  const { tenant } = useTenant();
  return useQuery({
    queryKey: ["website-analytics", tenant?.id, days],
    enabled: !!tenant?.id,
    staleTime: 60_000,
    queryFn: async (): Promise<WebsiteAnalyticsData> => {
      // Days are counted in this browser's time zone, the same one the chart labels use.
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const today = new Date();
      const from = subDays(new Date(today.getFullYear(), today.getMonth(), today.getDate()), days - 1);
      const prevFrom = subDays(from, days);
      const to = new Date(today.getTime() + 60_000);

      const period = async (a: Date, b: Date): Promise<Period> => {
        const { data, error } = await supabaseUntyped.rpc("site_analytics", {
          p_tenant: tenant!.id,
          p_from: a.toISOString(),
          p_to: b.toISOString(),
          p_tz: tz,
        });
        if (error) throw error;
        return data as Period;
      };

      const [now, before, rentals] = await Promise.all([
        period(from, to),
        period(prevFrom, from),
        supabaseUntyped
          .from("rentals")
          .select("id, created_at, payments!inner(booking_source)")
          .eq("tenant_id", tenant!.id)
          .eq("payments.booking_source", "website")
          .neq("status", "Cancelled")
          .gte("created_at", prevFrom.toISOString())
          .limit(5000),
      ]);
      if (rentals.error) throw rentals.error;

      // One count per rental, by the day it was made.
      const bookingsByDay = new Map<string, number>();
      const seen = new Set<string>();
      for (const r of (rentals.data ?? []) as { id: string; created_at: string }[]) {
        if (seen.has(r.id)) continue;
        seen.add(r.id);
        const day = format(new Date(r.created_at), "yyyy-MM-dd");
        bookingsByDay.set(day, (bookingsByDay.get(day) ?? 0) + 1);
      }

      const visitsNow = new Map(now.days.map((d) => [d.day, d]));
      const visitsBefore = new Map(before.days.map((d) => [d.day, d]));
      const points: DayPoint[] = Array.from({ length: days }, (_, i) => {
        const date = format(subDays(today, days - 1 - i), "yyyy-MM-dd");
        const prevDate = format(subDays(today, 2 * days - 1 - i), "yyyy-MM-dd");
        return {
          date,
          visitors: visitsNow.get(date)?.visitors ?? 0,
          previous: visitsBefore.get(prevDate)?.visitors ?? 0,
          bookings: bookingsByDay.get(date) ?? 0,
          signedIn: visitsNow.get(date)?.signed_in ?? 0,
        };
      });

      const fromDay = format(from, "yyyy-MM-dd");
      let bookings = 0;
      let prevBookings = 0;
      for (const [day, n] of bookingsByDay) {
        if (day >= fromDay) bookings += n;
        else prevBookings += n;
      }
      // Bookings made before visits were counted have no visit, so cap at 100%.
      const rate = (b: number, v: number) => (v > 0 ? Math.min(100, (b / v) * 100) : 0);
      const deviceTotal = now.devices.reduce((a, d) => a + d.value, 0);

      return {
        days: points,
        totals: { visitors: now.visitors, bookings, signedIn: now.signed_in, conversion: rate(bookings, now.visitors) },
        previous: {
          visitors: before.visitors,
          bookings: prevBookings,
          signedIn: before.signed_in,
          conversion: rate(prevBookings, before.visitors),
        },
        funnel: [
          { label: "Visited the site", value: now.visitors },
          { label: "Looked at the cars", value: now.looked },
          { label: "Opened a car to book", value: now.started },
          { label: "Booked and paid", value: bookings },
        ],
        sources: now.sources.map((s) => ({ label: SOURCE_NAMES[s.label] ?? s.label, value: s.value })),
        pages: now.pages.map((p) => ({
          path: GROUPED[p.path] ?? p.path,
          name: PAGE_NAMES[p.path] ?? p.path,
          views: p.views,
          avgTime: minutes(p.secs),
        })),
        devices: now.devices.map((d) => ({
          label: DEVICE_NAMES[d.label] ?? d.label,
          share: deviceTotal > 0 ? Math.round((d.value / deviceTotal) * 100) : 0,
        })),
      };
    },
  });
}

/** Visitors with a page open in the last five minutes. */
export function useVisitorsNow() {
  const { tenant } = useTenant();
  return useQuery({
    queryKey: ["website-visitors-now", tenant?.id],
    enabled: !!tenant?.id,
    refetchInterval: 30_000,
    queryFn: async (): Promise<number> => {
      const since = new Date(Date.now() - 5 * 60_000).toISOString();
      const { data, error } = await supabaseUntyped
        .from("site_page_views")
        .select("visitor_id")
        .eq("tenant_id", tenant!.id)
        .gte("created_at", since)
        .limit(1000);
      if (error) throw error;
      return new Set((data ?? []).map((r: { visitor_id: string }) => r.visitor_id)).size;
    },
  });
}
