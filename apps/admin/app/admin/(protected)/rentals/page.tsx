'use client';

import { HEADER_ACTIONS, HEADER_PRIMARY, HeaderIconButton, PAGE_HEADER, PAGE_HEADER_TEXT, PAGE_TITLE, PAGE_DESCRIPTION } from '@/components/admin/header-buttons';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { FilterChip, FilterSearch, FilterSection } from '@/components/admin/filter-primitives';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import CreateTenantDialog from '@/components/admin/CreateTenantDialog';
import SalesOnboardingDialog from '@/components/admin/SalesOnboardingDialog';
import { CreateCompanyChooser } from '@/components/admin/create-company-chooser';
import { ADD_COMPANY_PARAM, OPEN_ADD_COMPANY_EVENT } from '@/components/admin/mobile-nav';
import SalesCredentialsDialog, { type SalesCredentialsTarget } from '@/components/admin/SalesCredentialsDialog';
import { credentialsForSubmission, type OnboardingSubmissionForCredentials } from '@/lib/sales-credentials';
import { EmptyState, NoMatchState } from '@/components/admin/empty-state';
import { CompaniesEmptyArt } from '@/components/admin/illustrations/scenes/admin-scenes';
import { Plus, Star, Building2, Boxes, Activity, Check, ChevronDown, ContactRound, RotateCcw, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DeleteTenantDialog } from '@/components/admin/delete-tenant-dialog';
import { toast } from '@/components/ui/sonner';
import { setTenantStatus, setTenantType, type TenantStatus, type TenantType } from '@/lib/tenant-actions';
import { useRegisterSidebarSections } from '@/components/admin/sidebar-sections';

interface Tenant {
  id: string;
  slug: string;
  company_name: string;
  admin_name: string | null;
  status: string;
  contact_email: string;
  created_at: string;
  tenant_type: 'production' | 'test' | null;
}

/** Which extra column set the listing is focused on. Mutually exclusive. */
type ViewMode = 'default';

/**
 * The views, as the sidebar lists them (Ghulam, 10 Dec 2026): opening Rental
 * Companies turns the rail into this list, as Customer Management's sections
 * do. They used to be "Show status" chips inside the filter panel. The view is
 * kept in the link as `?view=`, so a reload or a bookmark opens the same one.
 *
 * The Migration and Subscription views were removed the same day (Ghulam); they
 * are in git history before this change. A new view is a row here plus its
 * columns in the table.
 */
const VIEWS: { id: ViewMode; label: string }[] = [
  { id: 'default', label: 'All companies' },
];
const VIEW_PARAM = 'view';
const isViewMode = (v: string | null): v is ViewMode => VIEWS.some((x) => x.id === v);

export default function RentalCompaniesPage() {
  const router = useRouter();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  // Add company: the chooser first, then whichever form was picked.
  const [showChooser, setShowChooser] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  // The phone tab bar's plus opens the same chooser: by event while this page
  // is open, or by `?new=1` when it lands here from another page (the param
  // is dropped at once so a reload or Back does not reopen it).
  useEffect(() => {
    const open = () => setShowChooser(true);
    window.addEventListener(OPEN_ADD_COMPANY_EVENT, open);
    const url = new URL(window.location.href);
    if (url.searchParams.has(ADD_COMPANY_PARAM)) {
      setShowChooser(true);
      url.searchParams.delete(ADD_COMPANY_PARAM);
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
    return () => window.removeEventListener(OPEN_ADD_COMPANY_EVENT, open);
  }, []);
  // Onboarded companies' hand-over (what the Onboarding page used to open),
  // by tenant id. Quick-setup companies have none, so they get no key button.
  const [onboardings, setOnboardings] = useState<Map<string, OnboardingSubmissionForCredentials>>(new Map());
  const [credentialsTarget, setCredentialsTarget] = useState<SalesCredentialsTarget | null>(null);
  /** The company the Delete dialog is open for (from a row's ⋯ menu). */
  const [deleting, setDeleting] = useState<{ id: string; company_name: string } | null>(null);
  const [typeFilter, setTypeFilter] = useState<'all' | 'production' | 'test'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('default');

  // The view, read once from the link. window rather than useSearchParams,
  // which would need a Suspense boundary around the whole page.
  useEffect(() => {
    const v = new URL(window.location.href).searchParams.get(VIEW_PARAM);
    if (isViewMode(v)) setViewMode(v);
  }, []);
  /* Picking a view in the sidebar. Rewrites the link without a navigation.
     Stable, because the sidebar registration depends on it. */
  const selectView = useCallback((id: string) => {
    if (!isViewMode(id)) return;
    setViewMode(id);
    const url = new URL(window.location.href);
    if (id === 'default') url.searchParams.delete(VIEW_PARAM);
    else url.searchParams.set(VIEW_PARAM, id);
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }, []);
  useRegisterSidebarSections('/admin/rentals', VIEWS, viewMode, selectView);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('admin_favorite_tenants');
        return saved ? new Set(JSON.parse(saved)) : new Set();
      } catch { return new Set(); }
    }
    return new Set();
  });

  useEffect(() => {
    loadTenants();
  }, [typeFilter, statusFilter]);

  const loadTenants = async () => {
    try {
      let query = supabase
        .from('tenants')
        .select('*')
        // Northwind is the team's own canary, not a customer: it is opened from
        // Settings → Developer → Northwind Onboarding, never listed here
        // (Ghulam, 10 Dec 2026).
        .neq('slug', 'northwind')
        .order('created_at', { ascending: false });

      // Type (production/test) and status (active/suspended) are independent
      // axes and combine with AND, so e.g. "Production + Suspended" works.
      if (typeFilter !== 'all') {
        query = query.eq('tenant_type', typeFilter);
      }
      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }

      const [{ data, error }, subs] = await Promise.all([
        query,
        // Newest first, so the first row seen per tenant is its latest onboarding.
        (supabase as any)
          .from('sales_onboarding_submissions')
          .select('tenant_id, first_name, business_name, slug, business_email, generated_email, subscription_amount, subscription_currency')
          .not('tenant_id', 'is', null)
          .order('created_at', { ascending: false }),
      ]);
      if (error) throw error;
      setTenants(data || []);
      // Non-fatal: without it the list still works, just with no key buttons.
      const byTenant = new Map<string, OnboardingSubmissionForCredentials>();
      for (const row of (subs?.data ?? []) as (OnboardingSubmissionForCredentials & { tenant_id: string })[]) {
        if (!byTenant.has(row.tenant_id)) byTenant.set(row.tenant_id, row);
      }
      setOnboardings(byTenant);
    } catch (error) {
      console.error('Error loading tenants:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleFavorite = (tenantId: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(tenantId)) next.delete(tenantId);
      else next.add(tenantId);
      localStorage.setItem('admin_favorite_tenants', JSON.stringify([...next]));
      return next;
    });
  };

  const filteredTenants = tenants
    .filter((t) => {
      if (showFavoritesOnly && !favorites.has(t.id)) return false;
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        t.company_name?.toLowerCase().includes(q) ||
        t.slug?.toLowerCase().includes(q) ||
        t.contact_email?.toLowerCase().includes(q) ||
        t.admin_name?.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      // Favorites first
      const aFav = favorites.has(a.id) ? 0 : 1;
      const bFav = favorites.has(b.id) ? 0 : 1;
      if (aFav !== bFav) return aFav - bFav;
      return 0; // preserve original order otherwise
    });

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-full max-w-80 mt-2" />
          </div>
          <Skeleton className="h-10 w-full sm:w-44" />
        </div>
        <Skeleton className="h-10 w-60 max-w-full" />
        <Card>
          <CardContent className="p-0">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3 border-b last:border-0">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-24 ml-auto" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  /* Status and type, changed from the row. Shared with the company page
     (lib/tenant-actions.ts); the row repaints at once and rolls back if the
     write is refused. */
  const changeStatus = async (tenant: { id: string; company_name: string; status: string }, status: TenantStatus) => {
    if (tenant.status === status) return;
    const previous = tenant.status;
    setTenants((rows) => rows.map((t) => (t.id === tenant.id ? { ...t, status } : t)));
    try {
      await setTenantStatus(tenant.id, status);
      toast.success(`${tenant.company_name} ${status === 'active' ? 'activated' : 'suspended'}`);
    } catch (error: any) {
      setTenants((rows) => rows.map((t) => (t.id === tenant.id ? { ...t, status: previous } : t)));
      toast.error(`Error updating status: ${error.message}`);
    }
  };

  const changeType = async (
    tenant: { id: string; company_name: string; tenant_type: TenantType | null },
    tenantType: TenantType,
  ) => {
    if (tenant.tenant_type === tenantType) return;
    const previous = tenant.tenant_type;
    setTenants((rows) => rows.map((t) => (t.id === tenant.id ? { ...t, tenant_type: tenantType } : t)));
    try {
      await setTenantType(tenant.id, tenantType);
      toast.success(`${tenant.company_name} marked as ${tenantType}`);
    } catch (error: any) {
      setTenants((rows) => rows.map((t) => (t.id === tenant.id ? { ...t, tenant_type: previous } : t)));
      toast.error(`Error updating tenant type: ${error.message}`);
    }
  };

  /* Every axis currently narrowing the list; Reset shows only above zero. */
  const activeFilterCount =
    (showFavoritesOnly ? 1 : 0) +
    (typeFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0);

  return (
    <div className="space-y-6">
      {/* Header — on a phone, the add button sits at the end of the description line. */}
      <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', PAGE_HEADER)}>
        <div className={cn('flex items-center gap-3', PAGE_HEADER_TEXT)}>
          <div className={PAGE_HEADER_TEXT}>
            <h1 className={cn('text-2xl sm:text-3xl font-bold tracking-tight', PAGE_TITLE)}>Rental Companies</h1>
            <p className={cn('text-sm text-muted-foreground', PAGE_DESCRIPTION)}>
              Manage all rental companies · {tenants.length} total
            </p>
          </div>
        </div>
        <div className={HEADER_ACTIONS}>
          <Button className={HEADER_PRIMARY} onClick={() => setShowChooser(true)}>
            <Plus className="h-4 w-4" />
            Add New Company
          </Button>
        </div>
      </div>

      {/* Search lives in the top bar ("in Rental companies"). No Filters toggle
          in it: the filters below are always on screen, not behind a button
          that turns a panel over (Ghulam, 10 Dec 2026). */}
      <FilterSearch
        scopeLabel="Rental companies"
        value={searchQuery}
        onChange={setSearchQuery}
        placeholder="Search by name, slug, or email..."
      />

      {/* Filters, always shown, in one row above the table. */}
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <FilterSection
          icon={<Star className="size-3 text-warning" />}
          tint="bg-warning/10"
          title="Shortlist"
        >
          <FilterChip
            active={showFavoritesOnly}
            onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
          >
            {`Favourites${favorites.size > 0 ? ` (${favorites.size})` : ''}`}
          </FilterChip>
        </FilterSection>

        <FilterSection
          icon={<Boxes className="size-3 text-primary" />}
          tint="bg-primary/10"
          title="Type"
        >
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'production', 'test'] as const).map((type) => (
              <FilterChip key={type} active={typeFilter === type} onClick={() => setTypeFilter(type)}>
                <span className="capitalize">{type}</span>
              </FilterChip>
            ))}
          </div>
        </FilterSection>

        <FilterSection
          icon={<Activity className="size-3 text-success" />}
          tint="bg-success/10"
          title="Status"
        >
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'active', 'suspended'] as const).map((status) => (
              <FilterChip key={status} active={statusFilter === status} onClick={() => setStatusFilter(status)}>
                <span className="capitalize">{status === 'all' ? 'Any status' : status}</span>
              </FilterChip>
            ))}
          </div>
        </FilterSection>

        {activeFilterCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setShowFavoritesOnly(false);
              setTypeFilter('all');
              setStatusFilter('all');
            }}
            className="h-7 px-2 text-xs text-muted-foreground"
          >
            <RotateCcw className="mr-1 size-3" />
            Reset
          </Button>
        )}
      </div>

      {/* Table */}
      {/* On a phone the table scrolls sideways inside its card rather than
          squeezing every company name into a three-line stack. */}
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10"></TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="w-12"><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredTenants.map((tenant) => (
              <TableRow
                key={tenant.id}
                onClick={() => router.push(`/admin/rentals/${tenant.id}`)}
                className="cursor-pointer"
              >
                <TableCell className="pr-0">
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleFavorite(tenant.id); }}
                    className="-my-1 rounded p-0.5 transition-colors hover:bg-accent"
                    title={favorites.has(tenant.id) ? 'Remove from favorites' : 'Add to favorites'}
                  >
                    <Star
                      className={cn(
                        'h-4 w-4 transition-colors',
                        favorites.has(tenant.id)
                          ? 'fill-amber-400 text-amber-600'
                          : 'text-muted-foreground/40 hover:text-muted-foreground'
                      )}
                    />
                  </button>
                </TableCell>
                <TableCell className="font-semibold text-foreground max-md:whitespace-nowrap">{tenant.company_name}</TableCell>
                <TableCell className="whitespace-nowrap font-medium text-foreground">
                  {tenant.admin_name || '—'}
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" className="group/pill inline-flex items-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/30">
                        {tenant.tenant_type ? (
                          // Coloured text, no ground: production in the brand
                          // indigo, test in amber, so the two read apart at a glance.
                          <span
                            className={cn(
                              'inline-flex cursor-pointer items-center gap-0.5 text-[11px] font-semibold uppercase tracking-wide',
                              tenant.tenant_type === 'production'
                                ? 'text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]'
                                : 'text-amber-600 dark:text-amber-400',
                            )}
                          >
                            {tenant.tenant_type}
                            <ChevronDown className="hidden h-2.5 w-2.5 group-hover/pill:inline" />
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-40">
                      {(['production', 'test'] as const).map((type) => (
                        <DropdownMenuItem
                          key={type}
                          onClick={() => void changeType(tenant, type)}
                          className="cursor-pointer capitalize"
                        >
                          <span className="flex-1">{type}</span>
                          {tenant.tenant_type === type && <Check className="h-4 w-4 text-primary" />}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  {/* The pill is the switch: pick a status from it. */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" className="group/pill inline-flex items-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/30">
                        <Badge variant={tenant.status === 'active' ? 'success' : 'destructive'} className="cursor-pointer gap-1 whitespace-nowrap capitalize">
                          {tenant.status}
                          <ChevronDown className="ml-0.5 hidden h-3 w-3 group-hover/pill:inline" />
                        </Badge>
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-40">
                      {(['active', 'suspended'] as const).map((status) => (
                        <DropdownMenuItem
                          key={status}
                          onClick={() => void changeStatus(tenant, status)}
                          className="cursor-pointer capitalize"
                        >
                          <span className="flex-1">{status}</span>
                          {tenant.status === status && <Check className="h-4 w-4 text-primary" />}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
                <TableCell className="font-medium tabular-nums text-foreground max-md:whitespace-nowrap">
                  {new Date(tenant.created_at).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })}
                </TableCell>
                <TableCell className="w-20 whitespace-nowrap pl-0 text-right" onClick={(e) => e.stopPropagation()}>
                  {/* The onboarding hand-over (login, password, links), for
                      companies that came through Onboarding. */}
                  {(() => {
                    const sub = onboardings.get(tenant.id);
                    const target = sub ? credentialsForSubmission(sub, tenant) : null;
                    return target ? (
                      <button
                        type="button"
                        onClick={() => setCredentialsTarget(target)}
                        aria-label={`Credentials for ${tenant.company_name}`}
                        title="Login details"
                        className="-my-1.5 inline-flex size-8 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-primary/10 hover:text-primary focus-visible:ring-3 focus-visible:ring-primary/30 dark:hover:text-[hsl(var(--v2-link,var(--primary)))]"
                      >
                        <ContactRound className="h-4 w-4" />
                      </button>
                    ) : null;
                  })()}
                  {/* Status and type are changed from their own pills. */}
                  <button
                    type="button"
                    onClick={() => setDeleting({ id: tenant.id, company_name: tenant.company_name })}
                    aria-label={`Delete ${tenant.company_name}`}
                    title="Delete company"
                    className="-my-1.5 inline-flex size-8 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-3 focus-visible:ring-destructive/30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {filteredTenants.length === 0 &&
          (tenants.length === 0 ? (
            <EmptyState
              illustration={<CompaniesEmptyArt />}
              headline="No rental companies yet"
              body="Every operator on Drive247 shows up here, with their plan, their health and their bookings."
              action={{ label: 'Create rental company', icon: Plus, onClick: () => setShowChooser(true) }}
            />
          ) : showFavoritesOnly && !searchQuery ? (
            <EmptyState
              illustration={<CompaniesEmptyArt />}
              headline="No favourites yet"
              body="Star a company from its row to keep it here, a click away from everything else."
              action={{ label: 'Show all companies', onClick: () => setShowFavoritesOnly(false) }}
            />
          ) : (
            <NoMatchState
              noun="companies"
              onClear={() => {
                setSearchQuery('');
                setShowFavoritesOnly(false);
                setTypeFilter('all');
                setStatusFilter('all');
              }}
            />
          ))}
      </Card>

      <DeleteTenantDialog
        tenant={deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        onDeleted={() => void loadTenants()}
      />

      <CreateCompanyChooser
        open={showChooser}
        onOpenChange={setShowChooser}
        onChoose={(mode) => {
          setShowChooser(false);
          if (mode === 'quick') setShowCreateModal(true);
          else setShowOnboarding(true);
        }}
      />

      <CreateTenantDialog
        open={showCreateModal}
        onOpenChange={setShowCreateModal}
        onCreated={loadTenants}
      />

      <SalesOnboardingDialog open={showOnboarding} onOpenChange={setShowOnboarding} onCreated={loadTenants} />

      <SalesCredentialsDialog
        open={!!credentialsTarget}
        onOpenChange={(o) => !o && setCredentialsTarget(null)}
        target={credentialsTarget}
      />
    </div>
  );
}
