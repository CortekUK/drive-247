import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { readTenantOnV2ById } from '../_shared/lean-tenants.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tenant-id',
};

// TENANT ISOLATION. The queries below run with the service key, which skips
// row-level security, so every one of them MUST carry the caller's tenant. Until
// 2026-11-14 none did, and every portal's dashboard showed the totals of all
// tenants added together.
//
// The tenant comes from the caller's own staff record, never from the request.
// A super admin has no tenant of their own: they may name one in `x-tenant-id`,
// and without it they get the platform-wide totals, as before.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// In-memory cache for dashboard data
const cache = new Map<string, { data: any; timestamp: number; ttl: number }>();

const CACHE_TTL = 60 * 1000; // 60 seconds

function getCacheKey(scope: string, from?: string | null, to?: string | null, timezone?: string): string {
  return `dashboard:${scope}:${from || 'no-from'}:${to || 'no-to'}:${timezone || 'no-tz'}`;
}

function isCacheValid(entry: { timestamp: number; ttl: number }): boolean {
  return Date.now() - entry.timestamp < entry.ttl;
}

/**
 * What is late and what is due today, over EVERY charge: rent, tax, extensions, fines.
 * Counting only "Rental" left out each renewal, so a company renting by the week read
 * $1,304 overdue when it was owed $9,481 (19 Dec 2026). A cancelled or rejected rental
 * owes nothing. The charges of one rental due on one day are one payment: a week's rent
 * and its tax. Null when the rows cannot be read, and the old figure stands.
 */
async function owedOnEveryCharge(
  supabase: any,
  tenantId: string,
  today: string,
): Promise<{ overdue: { count: number; amount: number }; today: { count: number; amount: number } } | null> {
  const rows: any[] = [];
  for (let page = 0; page < 20; page += 1) {
    const { data, error } = await supabase
      .from('ledger_entries')
      .select('id, remaining_amount, due_date, rental_id, rentals(status)')
      .eq('tenant_id', tenantId)
      .eq('type', 'Charge')
      .gt('remaining_amount', 0)
      .lte('due_date', today)
      .order('id')
      .range(page * 1000, page * 1000 + 999);
    if (error) {
      console.error('Owed charges could not be read:', error);
      return null;
    }
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  const add = (late: boolean) => {
    const mine = rows.filter((r) => (r.due_date < today) === late && !['Cancelled', 'Rejected'].includes(r.rentals?.status ?? ''));
    return {
      count: new Set(mine.map((r) => `${r.rental_id ?? r.id}:${r.due_date}`)).size,
      amount: Math.round(mine.reduce((sum, r) => sum + Number(r.remaining_amount || 0), 0) * 100) / 100,
    };
  };
  return { overdue: add(true), today: add(false) };
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Who is asking, and for which tenant.
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: { user } } = token ? await supabase.auth.getUser(token) : { data: { user: null } };
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const { data: staff } = await supabase
      .from('app_users')
      .select('tenant_id, is_super_admin, is_active')
      .eq('auth_user_id', user.id)
      .maybeSingle();
    if (!staff || staff.is_active === false) return json({ error: 'Forbidden' }, 403);

    let tenantId: string | null = staff.tenant_id ?? null;
    if (staff.is_super_admin) {
      const asked = req.headers.get('x-tenant-id')?.trim() ?? '';
      tenantId = UUID.test(asked) ? asked : tenantId;
    } else if (!tenantId) {
      return json({ error: 'Forbidden' }, 403);
    }
    // Every query goes through this, so none can forget the tenant.
    const scoped = <Q extends { eq: (column: string, value: string) => Q }>(query: Q): Q =>
      tenantId ? query.eq('tenant_id', tenantId) : query;

    const url = new URL(req.url);
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    let timezone = url.searchParams.get('tz') || 'Europe/London';

    // Validate date parameters
    if (from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) {
      return new Response(
        JSON.stringify({ error: 'Invalid from date format. Expected YYYY-MM-DD' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (to && !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      return new Response(
        JSON.stringify({ error: 'Invalid to date format. Expected YYYY-MM-DD' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check cache first
    // v2 counts every charge that is late. v1 keeps counting the "Rental" ones only.
    const onV2 = await readTenantOnV2ById(supabase, tenantId, req);
    // v2 goes by the company's own clock. The portal never sends `tz`, so "today" was
    // London's, and from 7 PM in New York everything due today already read overdue.
    if (onV2 && tenantId) {
      const { data: company } = await supabase.from('tenants').select('timezone').eq('id', tenantId).maybeSingle();
      if (company?.timezone) timezone = company.timezone;
    }
    const cacheKey = getCacheKey(tenantId ?? 'platform', from, to, timezone) + (onV2 ? ':v2' : '');
    const cached = cache.get(cacheKey);
    if (cached && isCacheValid(cached)) {
      return new Response(JSON.stringify(cached.data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get current date in specified timezone
    const now = new Date();
    const today = now.toLocaleDateString('sv-SE', { timeZone: timezone });
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toLocaleDateString('sv-SE', { timeZone: timezone });
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString('sv-SE', { timeZone: timezone });

    // Parallel execution of all queries
    const [
      overdueResult,
      dueTodayResult,
      activeRentalsResult,
      finesOpenResult,
      monthlyRevenueResult,
      fleetUtilizationResult
    ] = await Promise.allSettled([
      // Overdue Payments
      scoped(supabase
        .from('ledger_entries')
        .select('remaining_amount'))
        .eq('type', 'Charge')
        .eq('category', 'Rental')
        .gt('remaining_amount', 0)
        .lt('due_date', today),

      // Due Today
      scoped(supabase
        .from('ledger_entries')
        .select('remaining_amount'))
        .eq('type', 'Charge')
        .eq('category', 'Rental')
        .gt('remaining_amount', 0)
        .eq('due_date', today),

      // Active Rentals
      scoped(supabase
        .from('rentals')
        .select('*', { count: 'exact', head: true }))
        .eq('status', 'Active'),

      // Open Fines with due soon count
      scoped(supabase
        .from('fines')
        .select('amount, due_date, status'))
        .in('status', ['Open', 'Appealed', 'Charged']),

      // Monthly Revenue (if date range provided)
      from && to ? scoped(supabase
        .from('pnl_entries')
        .select('amount'))
        .eq('side', 'Revenue')
        .gte('entry_date', from)
        .lte('entry_date', to) : Promise.resolve({ data: [] }),

      // Fleet Utilization
      scoped(supabase
        .from('vehicles')
        .select('status, is_disposed'))
        .eq('is_disposed', false)
    ]);

    // Process results with error handling
    const processResult = (result: PromiseSettledResult<any>, defaultValue: any) => {
      if (result.status === 'fulfilled' && !result.value.error) {
        return result.value;
      }
      console.error('Query failed:', result.status === 'rejected' ? result.reason : result.value.error);
      return defaultValue;
    };

    // Calculate overdue payments
    const overdueData = processResult(overdueResult, { data: [] });
    let overdueCount = overdueData.data?.length || 0;
    let overdueAmount = overdueData.data?.reduce((sum: number, entry: any) => sum + Number(entry.remaining_amount || 0), 0) || 0;

    // Calculate due today
    const dueTodayData = processResult(dueTodayResult, { data: [] });
    let dueTodayCount = dueTodayData.data?.length || 0;
    let dueTodayAmount = dueTodayData.data?.reduce((sum: number, entry: any) => sum + Number(entry.remaining_amount || 0), 0) || 0;

    if (onV2 && tenantId) {
      const owed = await owedOnEveryCharge(supabase, tenantId, today);
      if (owed) {
        overdueCount = owed.overdue.count;
        overdueAmount = owed.overdue.amount;
        dueTodayCount = owed.today.count;
        dueTodayAmount = owed.today.amount;
      }
    }

    // Active rentals count
    const activeRentalsData = processResult(activeRentalsResult, { count: 0 });
    const activeRentalsCount = activeRentalsData.count || 0;

    // Open fines
    const finesData = processResult(finesOpenResult, { data: [] });
    const finesCount = finesData.data?.length || 0;
    const finesAmount = finesData.data?.reduce((sum: number, fine: any) => sum + Number(fine.amount || 0), 0) || 0;

    // Calculate fines due soon with timezone-aware date comparison
    const sevenDaysFromNowDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const sevenDaysFromNowStr = sevenDaysFromNowDate.toLocaleDateString('sv-SE', { timeZone: timezone });
    const finesDueSoonCount = finesData.data?.filter((fine: any) => {
      if (!fine.due_date) return false;
      // Compare date strings instead of Date objects for timezone consistency
      return fine.due_date >= today && fine.due_date <= sevenDaysFromNowStr;
    }).length || 0;

    // Monthly Revenue
    const monthlyRevenueData = processResult(monthlyRevenueResult, { data: [] });
    const monthlyRevenueAmount = monthlyRevenueData.data?.reduce((sum: number, entry: any) => sum + Number(entry.amount || 0), 0) || 0;

    // Fleet Utilization
    const fleetUtilizationData = processResult(fleetUtilizationResult, { data: [] });
    const fleetVehicles = fleetUtilizationData.data || [];
    const totalVehicles = fleetVehicles.length;
    const rentedVehicles = fleetVehicles.filter((v: any) => v.status === 'Rented').length;
    const availableVehicles = fleetVehicles.filter((v: any) => v.status === 'Available').length;
    const utilizationPercentage = totalVehicles > 0 ? Math.round((rentedVehicles / totalVehicles) * 100) : 0;

    const kpis = {
      overdue: { count: overdueCount, amount: overdueAmount },
      dueToday: { count: dueTodayCount, amount: dueTodayAmount },
      activeRentals: { count: activeRentalsCount },
      finesOpen: { count: finesCount, amount: finesAmount, dueSoonCount: finesDueSoonCount },
      monthlyRevenue: { amount: monthlyRevenueAmount },
      fleetUtilization: {
        total: totalVehicles,
        rented: rentedVehicles,
        available: availableVehicles,
        percentage: utilizationPercentage
      },
      generatedAt: now.toISOString(),
      timezone
    };

    // Cache the result
    cache.set(cacheKey, {
      data: kpis,
      timestamp: Date.now(),
      ttl: CACHE_TTL
    });

    // Clean up old cache entries
    for (const [key, entry] of cache.entries()) {
      if (!isCacheValid(entry)) {
        cache.delete(key);
      }
    }

    return new Response(JSON.stringify(kpis), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Dashboard KPIs error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error', message: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});