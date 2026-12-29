"use client";

import { VerificationCell } from "@/components/verification-v2/verification-cell";
import { useState, useEffect, useMemo, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Button as ButtonV2 } from "@/components/ui-v2/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PHONE_FORM_DIALOG } from "@/components/ui-v2/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Users, Plus, Mail, Phone, Eye, Edit, Search, Shield, ArrowUpDown, ArrowUp, ArrowDown, X, MoreHorizontal, Ban, Trash2, XCircle, UserCheck, Link2, Briefcase, BarChart3, ChevronDown, ShieldCheck, RefreshCw, Upload, Download } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { CustomerFormModal } from "@/components/customers/customer-form-modal";
import { CustomerFormDialogV2 } from "@/components/customers-v2/customer-form-dialog-v2";
import { CustomerCsvImportDialog } from "@/components/customers/customer-csv-import-dialog";
import { GenerateInviteDialog } from "@/components/customers/generate-invite-dialog";
import { InviteLinkDialogV2 } from "@/components/customers-v2/invite-link-dialog-v2";
import { CustomerBalanceChip } from "@/components/customers/customer-balance-chip";
import { CustomerSummaryCards } from "@/components/customers/customer-summary-cards";
import { RejectCustomerDialog } from "@/components/customers/reject-customer-dialog";
import { RejectedCustomerDialog } from "@/components/customers/rejected-customer-dialog";
import { StartVerificationDialog } from "@/components/customers/start-verification-dialog";
import { useDebounce } from "@/hooks/use-debounce";
import { useCustomerBlockingActions } from "@/hooks/use-customer-blocking";
import { useCustomerStatusActions } from "@/hooks/use-customer-status-actions";
import { toast } from "sonner";
import { useTenant } from "@/contexts/TenantContext";
import { useDeleteCustomer } from "@/hooks/use-delete-customer";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { useIsLean } from "@/lib/lean-context";
import { CustomersTeachingEmptyState } from "@/components/empty-states/lean-empty-states";
import { useForcedEmptyState } from "@/hooks/use-forced-empty-state";
import {
  LIST_CLASSES,
  ListBody,
  ListCell,
  ListFooter,
  ListHead,
  ListRow,
  ListStatusText,
  ListTable,
  ListTableHeader,
  useProgressiveRows,
} from "@/components/shared/list-table-v2";
import { TabTourButton } from "@/components/onboarding/tab-tour-button";
import { RUN_TAB_TOUR_EVENT, type RunTabTourDetail } from "@/lib/tab-tours";
import { HEADER_ACTIONS_V2, HEADER_PRIMARY_V2, HeaderIconButton } from "@/components/shared/header-icon-button-v2";
import { csvDate, csvFilename, downloadCsv } from "@/lib/csv-export";
import { owedFromLedgerCents } from "@/lib/customer-rules";
import { useV2 } from "@/lib/v2-context";
import { usePageSearch } from "@/components/shared/layout/page-search-slot";
import { OverviewFlip } from "@/components/shared/layout/overview-flip";
import { BLOCKED_USER_TYPE, CustomersFilterPanel, countActiveCustomerFilters } from "@/components/customers-v2/customers-filter-panel";
import { BlockCustomerDialogV2 } from "@/components/customers-v2/block-customer-dialog-v2";
import { BlockedSwitch } from "@/components/customers-v2/blocked-ids-dialog";
import { CustomersOverview } from "@/components/customers-v2/customers-overview";
import { AutoSkeleton } from "@/components/skeleton-v2/auto-skeleton";
import { useSkeletonLoading } from "@/hooks/use-skeleton-loading";
import { skeletonRows } from "@/lib/skeleton-data";

interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  type: string;
  status: string;
  high_switcher?: boolean;
  license_number?: string;
  id_number?: string;
  is_blocked?: boolean;
  blocked_reason?: string | null;
  nok_full_name?: string;
  nok_relationship?: string;
  nok_phone?: string;
  nok_email?: string;
  nok_address?: string;
  rejection_reason?: string;
  rejected_at?: string;
  rejected_by?: string;
  created_at?: string;
  user_type?: "Authenticated" | "Guest";
}

/**
 * Placeholder customers for the v2 skeleton: only their shapes are ever seen.
 * The two fields the v2 table and overview read off `any` ride along.
 */
const SKELETON_CUSTOMERS: Customer[] = skeletonRows(8, (f) => ({
  id: f.id,
  name: f.text(2, 3),
  email: `${f.word(5, 10)}@${f.word(5, 8)}.com`,
  phone: '',
  type: 'Individual',
  status: 'Active',
  user_type: f.pick(['Authenticated', 'Guest'] as const),
  created_at: f.date(f.int(0, 30)),
  identity_verification_status: f.pick(['verified', 'pending', 'unverified']),
  is_gig_driver: false,
})) as unknown as Customer[];

/** v1's stand-in for <AutoSkeleton>: renders the region as it always was. */
function PlainRegion({ children }: { loading: boolean; className?: string; children: ReactNode }) {
  return <>{children}</>;
}

type SortField = 'name' | 'type' | 'balance';
type SortOrder = 'asc' | 'desc';

function CustomerFilterPopover({
  label, active, activeLabel, options, value, onChange, className
}: {
  label: string;
  active: boolean;
  activeLabel?: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn("gap-1.5", active && "border-primary", className)}
        >
          {active ? (
            <span className="text-primary">{activeLabel}</span>
          ) : (
            label
          )}
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-2" align="start">
        <div className="flex flex-col gap-1">
          {options.map(({ value: v, label: l }) => {
            const isActive = value === v;
            return (
              <button
                key={v}
                onClick={() => { onChange(v); setOpen(false); }}
                className={cn(
                  "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors text-left",
                  isActive ? "bg-primary/10 text-primary" : "hover:bg-muted"
                )}
              >
                {l}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

const CustomersList = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const { tenant, tenantSlug } = useTenant();
  const { deleteCustomer } = useDeleteCustomer();
  const { canEdit, canView } = useManagerPermissions();

  // State from URL params
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all');
  const [userTypeFilter, setUserTypeFilter] = useState(searchParams.get('userType') || 'all');
  const [sortField, setSortField] = useState<SortField | null>((searchParams.get('sortBy') as SortField) || null);
  const [sortOrder, setSortOrder] = useState<SortOrder>((searchParams.get('sortOrder') as SortOrder) || 'asc');
  const [currentPage, setCurrentPage] = useState(parseInt(searchParams.get('page') || '1'));
  const [pageSize, setPageSize] = useState(parseInt(searchParams.get('pageSize') || '25'));

  // v2 chrome (canary tenants only; fails closed to v1). On v2 the search field
  // and the filter button live in the top bar, and the filter panel is the back
  // face of the stat cards. `filtersOpen` is only ever read on the v2 path.
  const v2Chrome = useV2("chrome");
  const verificationV2 = useV2("verification");
  const [filtersOpen, setFiltersOpen] = useState(false);
  // v2: Block / Unblock sits at the end of each row, and the All and Blocked
  // buttons above the table pick the list. Together they replace the Blocked
  // Customers page.
  const canSeeBlocked = v2Chrome && canView('blocked_customers');
  const canBlock = v2Chrome && canEdit('blocked_customers');
  const showingBlocked = canSeeBlocked && userTypeFilter === BLOCKED_USER_TYPE;
  const [blockTarget, setBlockTarget] = useState<Customer | null>(null);
  // An old v2 link to ?userType=Guest: that filter is gone, so show everyone.
  useEffect(() => {
    if (v2Chrome && userTypeFilter !== 'all' && userTypeFilter !== BLOCKED_USER_TYPE) setUserTypeFilter('all');
  }, [v2Chrome, userTypeFilter]);

  // The Customers tour is about the whole list, so starting it from Blocked, or
  // from a search, goes back to All first.
  useEffect(() => {
    if (!v2Chrome) return;
    const onRun = (e: Event) => {
      if ((e as CustomEvent<RunTabTourDetail>).detail?.tourId !== 'customers') return;
      setUserTypeFilter('all');
      setStatusFilter('all');
      setSearchTerm('');
    };
    window.addEventListener(RUN_TAB_TOUR_EVENT, onRun);
    return () => window.removeEventListener(RUN_TAB_TOUR_EVENT, onRun);
  }, [v2Chrome]);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

  // Block/Delete dialog state
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [blockReason, setBlockReason] = useState("");

  const { blockCustomer, addBlockedIdentity, isLoading: blockingLoading } = useCustomerBlockingActions();
  const { rejectCustomer, approveCustomer, isLoading: statusActionLoading } = useCustomerStatusActions();

  // Reject/Approve dialog state
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectedDetailsDialogOpen, setRejectedDetailsDialogOpen] = useState(false);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [verificationDialogOpen, setVerificationDialogOpen] = useState(false);
  const [verificationCustomer, setVerificationCustomer] = useState<Customer | null>(null);

  // Debounce search term
  const debouncedSearchTerm = useDebounce(searchTerm, 300);

  // Update URL params when filters change
  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedSearchTerm) params.set('search', debouncedSearchTerm);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (userTypeFilter !== 'all') params.set('userType', userTypeFilter);
    // v2 lists never sort (newest added first, always), so v2 writes no sort
    // to the URL, and an old `?sortBy=` link drops out of it on arrival.
    if (sortField && !v2Chrome) params.set('sortBy', sortField);
    if (sortOrder !== 'asc' && !v2Chrome) params.set('sortOrder', sortOrder);
    if (currentPage !== 1) params.set('page', currentPage.toString());
    if (pageSize !== 25) params.set('pageSize', pageSize.toString());

    router.push(`?${params.toString()}`);
  }, [debouncedSearchTerm, statusFilter, userTypeFilter, sortField, sortOrder, currentPage, pageSize, router, v2Chrome]);

  // Fetch customers
  const { data: loadedCustomers, isLoading: customersLoading, refetch: refetchCustomers } = useQuery({
    queryKey: ["customers-list", tenant?.id],
    queryFn: async () => {
      let query = supabase
        .from("customers")
        .select("*")
        .order("created_at", { ascending: false });

      if (tenant?.id) {
        query = query.eq("tenant_id", tenant.id);
      }

      const { data, error } = await query;

      if (error) {
        console.error("Customers fetch error:", error);
        throw error;
      }

      // Fetch customer_users to determine authenticated vs guest
      const customerIds = data?.map(c => c.id) || [];
      if (customerIds.length > 0) {
        const { data: customerUsers } = await supabase
          .from("customer_users")
          .select("customer_id")
          .in("customer_id", customerIds);

        const authenticatedCustomerIds = new Set(customerUsers?.map(cu => cu.customer_id) || []);

        // Add user_type to each customer
        return data?.map(customer => ({
          ...customer,
          user_type: authenticatedCustomerIds.has(customer.id) ? "Authenticated" : "Guest"
        })) as Customer[];
      }

      return data?.map(customer => ({
        ...customer,
        user_type: "Guest" as const
      })) as Customer[];
    },
    enabled: !!tenant,
  });

  // Fetch customer balances using remaining_amount from ledger entries.
  const customerBalanceQueries = useQuery({
    queryKey: ["customer-balances-enhanced", tenant?.id],
    queryFn: async () => {
      if (!loadedCustomers?.length) return {};

      const balanceMap: Record<string, any> = {};
      const customerIds = loadedCustomers.map(c => c.id);

      // Batch-fetch cancelled/rejected rental IDs across all customers
      let excludedRentalsQuery = supabase
        .from("rentals")
        .select("id, customer_id")
        .in("customer_id", customerIds)
        .or("status.eq.Cancelled,approval_status.eq.rejected");

      if (tenant?.id) {
        excludedRentalsQuery = excludedRentalsQuery.eq("tenant_id", tenant.id);
      }

      const { data: excludedRentals } = await excludedRentalsQuery;
      const excludedRentalIds = new Set(excludedRentals?.map(r => r.id) || []);

      // Get all ledger entries for all customers at once for efficiency
      let ledgerQuery = supabase
        .from("ledger_entries")
        .select("customer_id, type, amount, remaining_amount, due_date, category, rental_id")
        .in("customer_id", customerIds);

      if (tenant?.id) {
        ledgerQuery = ledgerQuery.eq("tenant_id", tenant.id);
      }

      const { data: allEntries, error } = await ledgerQuery;

      if (error) {
        console.error('Error fetching ledger entries:', error);
        return {};
      }

      // Group ledger entries by customer
      const entriesByCustomer: Record<string, typeof allEntries> = {};
      allEntries?.forEach(entry => {
        if (!entriesByCustomer[entry.customer_id]) {
          entriesByCustomer[entry.customer_id] = [];
        }
        entriesByCustomer[entry.customer_id].push(entry);
      });

      // Calculate balance for each customer
      for (const customer of loadedCustomers) {
        const entries = entriesByCustomer[customer.id] || [];

        let totalCharges = 0;
        let totalPayments = 0;

        entries.forEach(entry => {
          if (entry.type === 'Charge') {
            // Skip charges from cancelled/rejected rentals
            if (entry.rental_id && excludedRentalIds.has(entry.rental_id)) return;

            totalCharges += entry.amount;
          } else if (entry.type === 'Payment') {
            totalPayments += Math.abs(entry.amount);
          }
        });

        // feat-024 spec 04.5: the list and the export show the same owed
        // amount as the customer's Money section — the sum of remaining_amount
        // on Charge rows, in cents, through the one shared rule.
        const balance = owedFromLedgerCents(entries as any[]) / 100;

        let status: 'In Credit' | 'Settled' | 'In Debt';
        if (Math.abs(balance) < 0.01) {
          status = 'Settled';
        } else if (balance > 0) {
          status = 'In Debt';
        } else {
          status = 'In Credit';
        }

        balanceMap[customer.id] = {
          balance: Math.abs(balance),
          status,
          totalCharges,
          totalPayments
        };
      }

      return balanceMap;
    },
    enabled: !!loadedCustomers?.length,
  });

  // v2: while the list loads the page renders placeholder rows under an
  // <AutoSkeleton>. The balance query above reads the loaded rows only, so it
  // never runs against placeholders.
  const isLoading = useSkeletonLoading(customersLoading);
  const customers = v2Chrome && isLoading ? SKELETON_CUSTOMERS : loadedCustomers;

  const customerBalances = customerBalanceQueries.data || {};

  // Filter and sort customers
  const filteredAndSortedCustomers = useMemo(() => {
    if (!customers) return [];

    let filtered = customers.filter(customer => {
      // Blocked customers are left out of the list. v1 has a page for them; v2
      // shows them, and only them, under the "Blocked" user type. The loading
      // placeholders are neither, so they always show.
      if (!isLoading && (customer.is_blocked === true) !== showingBlocked) return false;

      // Search filter
      if (debouncedSearchTerm) {
        const search = debouncedSearchTerm.toLowerCase();
        const matchesSearch = (
          customer.name.toLowerCase().includes(search) ||
          customer.email?.toLowerCase().includes(search) ||
          customer.phone?.toLowerCase().includes(search)
        );
        if (!matchesSearch) return false;
      }

      // Status filter
      if (statusFilter !== "all") {
        if (customer.status !== statusFilter) return false;
      }

      // User type filter (Guest/Authenticated), v1 only
      if (userTypeFilter !== "all" && !v2Chrome) {
        if (customer.user_type !== userTypeFilter) return false;
      }

      return true;
    });

    // Only apply client-side sorting if user has explicitly selected a sort field.
    // Never on v2: its list stays in the query's order, newest added first, and
    // has no control to change it, so a `?sortBy=` in the URL is ignored.
    if (sortField && !v2Chrome) {
      filtered.sort((a, b) => {
        let aValue, bValue;

        switch (sortField) {
          case 'name':
            aValue = a.name.toLowerCase();
            bValue = b.name.toLowerCase();
            break;
          case 'type':
            aValue = a.user_type || 'Guest';
            bValue = b.user_type || 'Guest';
            break;
          case 'balance':
            aValue = customerBalances[a.id]?.balance || 0;
            bValue = customerBalances[b.id]?.balance || 0;
            break;
          default:
            aValue = a.name.toLowerCase();
            bValue = b.name.toLowerCase();
        }

        if (sortOrder === 'asc') {
          return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
        } else {
          return aValue > bValue ? -1 : aValue < bValue ? 1 : 0;
        }
      });
    }

    return filtered;
  }, [customers, debouncedSearchTerm, statusFilter, userTypeFilter, showingBlocked, isLoading, sortField, sortOrder, customerBalances, v2Chrome]);

  // Pagination
  const totalCustomers = filteredAndSortedCustomers.length;
  const totalPages = Math.ceil(totalCustomers / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalCustomers);
  const paginatedCustomers = filteredAndSortedCustomers.slice(startIndex, endIndex);

  /**
   * v2 (northwind) has no pager: the table grows 25 rows at a time as it is
   * scrolled, like the rentals list. Every row the filters return is already in
   * `filteredAndSortedCustomers`, so this is a bigger slice and no new query.
   * The fill resets when the result set changes: search or filters. There is
   * no sort to reset on: v2 keeps the query's order.
   */
  const customerRows = useProgressiveRows(
    filteredAndSortedCustomers,
    `${debouncedSearchTerm}|${statusFilter}|${userTypeFilter}`,
  );

  // With no pager on screen, a `?page=` left in the URL (an old bookmark, or a
  // link from before) would leave `paginatedCustomers` on an empty page and
  // show the "no customers" state over a full list. v2 always sits on page 1.
  useEffect(() => {
    if (v2Chrome && currentPage !== 1) setCurrentPage(1);
  }, [v2Chrome, currentPage]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm, statusFilter, userTypeFilter]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'n') {
        e.preventDefault();
        handleAddCustomer();
      }
      // The dialog handles Escape itself, and refuses it while an ID check is
      // live (it calls preventDefault). This page-wide shortcut used to close
      // the window anyway and lose the live tracker (sheet C4.8).
      if (e.key === 'Escape' && isModalOpen && !e.defaultPrevented) {
        setIsModalOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  const handleAddCustomer = () => {
    setEditingCustomer(null);
    setIsModalOpen(true);
  };

  const handleEditCustomer = (customer: Customer) => {
    setEditingCustomer(customer);
    setIsModalOpen(true);
  };

  const handleBlockClick = (customer: Customer) => {
    setSelectedCustomer(customer);
    setBlockReason("");
    setBlockDialogOpen(true);
  };

  const handleBlockCustomer = async () => {
    if (!selectedCustomer || !blockReason.trim()) return;

    // Determine what to block: license > id_number > email
    const identityToBlock = selectedCustomer.license_number || selectedCustomer.id_number || selectedCustomer.email;
    const identityType = selectedCustomer.license_number ? 'license' :
                         selectedCustomer.id_number ? 'id_card' : 'email';

    try {
      // First block the customer
      const { error: blockError } = await (supabase as any)
        .from('customers')
        .update({
          is_blocked: true,
          blocked_at: new Date().toISOString(),
          blocked_reason: blockReason
        })
        .eq('id', selectedCustomer.id);

      if (blockError) throw blockError;

      // Then add to blocked identities list
      if (identityToBlock) {
        await addBlockedIdentity.mutateAsync({
          identityType: identityType as 'license' | 'id_card' | 'passport' | 'other',
          identityNumber: identityToBlock,
          reason: blockReason,
          notes: `Blocked from customer: ${selectedCustomer.name}`
        });
      }

      toast.success(`${selectedCustomer.name} has been blocked`);
      setBlockDialogOpen(false);
      setSelectedCustomer(null);
      setBlockReason("");
      refetchCustomers();
      queryClient.invalidateQueries({ queryKey: ['blocked-customers'] });
      queryClient.invalidateQueries({ queryKey: ['blocked-identities'] });
    } catch (error: any) {
      toast.error(error.message || 'Failed to block customer');
    }
  };

  const handleDeleteClick = (customer: Customer) => {
    setSelectedCustomer(customer);
    setDeleteDialogOpen(true);
  };

  const handleDeleteCustomer = async () => {
    if (!selectedCustomer) return;

    // The steps (sign-in lookup, delete, sign-in clean-up, audit log) and both
    // toasts live in the shared hook, which the v2 customer record's Delete
    // calls too. What stays here is this screen's own follow-up.
    await deleteCustomer(selectedCustomer, {
      onDeleted: () => {
        setDeleteDialogOpen(false);
        setSelectedCustomer(null);
        refetchCustomers();
      },
    });
  };

  const handleRejectClick = (customer: Customer) => {
    setSelectedCustomer(customer);
    setRejectDialogOpen(true);
  };

  const handleRejectConfirm = async (reason: string) => {
    if (!selectedCustomer) return;

    await rejectCustomer.mutateAsync({
      customerId: selectedCustomer.id,
      reason,
    });

    setRejectDialogOpen(false);
    setSelectedCustomer(null);
    refetchCustomers();
  };

  const handleViewRejectedDetails = (customer: Customer) => {
    setSelectedCustomer(customer);
    setRejectedDetailsDialogOpen(true);
  };

  const handleApproveCustomer = async (customerToApprove?: Customer) => {
    const customer = customerToApprove || selectedCustomer;
    if (!customer) return;

    await approveCustomer.mutateAsync({
      customerId: customer.id,
    });

    setRejectedDetailsDialogOpen(false);
    setSelectedCustomer(null);
    refetchCustomers();
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const clearFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    // On v2 the All and Blocked buttons are not a filter: stay on that list.
    if (!v2Chrome) setUserTypeFilter('all');
    setSortField(null);
    setSortOrder('asc');
    setCurrentPage(1);
    toast.success('Filters cleared');
  };

  const hasActiveFilters = debouncedSearchTerm || statusFilter !== 'all' || userTypeFilter !== 'all';
  const nobodyBlocked = showingBlocked && !debouncedSearchTerm && statusFilter === 'all';

  // Genuinely no customers at all, rather than "the filters matched none" —
  // hence the raw query result, not `filteredAndSortedCustomers`, which also
  // drops blocked customers. A tenant whose only customers are blocked is not
  // a beginner and keeps the existing state. Lean canary only.
  //
  // `devForceEmpty` is the /dev preview switch (lib/dev-overrides.ts): inert
  // outside development, and INSIDE the slug gate so it reaches nobody else.
  const devForceEmpty = useForcedEmptyState("customers");
  const leanTenant = useIsLean();
  const teachEmptyCustomers = leanTenant && (!customers?.length || devForceEmpty);
  const tourCustomerId =
    v2Chrome && !teachEmptyCustomers && (showingBlocked || filteredAndSortedCustomers.length === 0)
      ? loadedCustomers?.find((c) => c.is_blocked !== true)?.id
      : undefined;

  /**
   * v2 only: hand the top bar this page's search and filter button. `null` on
   * v1, which leaves the bar (and the v1 page) exactly as it was.
   *
   * `value` is the RAW `searchTerm` and `onChange` is the RAW setter. The bar
   * waits 400ms before pushing, and the page's own `useDebounce(searchTerm, 300)`
   * stays the single thing that feeds filtering and the URL. Passing the
   * debounced term as `value` would echo back 300ms late and overwrite what the
   * user is still typing in the bar.
   *
   * It sits down here, after every piece of state it reads, and before the
   * `isLoading` early return, so the hook runs on every render.
   */
  // No search or filters when there are no customers yet (lean only).
  usePageSearch(
    v2Chrome && !teachEmptyCustomers
      ? {
          placeholder: "Search customers…",
          scopeLabel: "Customers",
          resultCount: isLoading ? undefined : filteredAndSortedCustomers.length,
          value: searchTerm,
          onChange: setSearchTerm,
          filters: {
            open: filtersOpen,
            onOpenChange: setFiltersOpen,
            activeCount: countActiveCustomerFilters({ status: statusFilter }),
          },
        }
      : null,
  );

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="h-4 w-4 text-muted-foreground" />;
    return sortOrder === 'asc' ? <ArrowUp className="h-4 w-4 text-primary" /> : <ArrowDown className="h-4 w-4 text-primary" />;
  };

  const hasNextOfKin = (customer: Customer) => {
    return !!(customer.nok_full_name || customer.nok_relationship || customer.nok_phone || customer.nok_email);
  };

  if (isLoading && !v2Chrome) {
    // v2 (switch row alignment): the loaded page's 24px top padding at md, so this
    // skeleton starts where the title does (y=74, title centred on the sidebar
    // switch's row at 92) instead of at y=50 under the 64px top bar. v1 keeps
    // "space-y-6" byte for byte.
    return (
      <div className={`space-y-6${v2Chrome ? " md:pt-6" : ""}`}>
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-8 w-48 mb-2" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-10 w-32" />
        </div>
        {!v2Chrome && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        )}
        {/* v2 has no stat cards: hold the hero row's shape instead (the graph
            across three quarters, and the featured card only when this viewer
            gets one), so the table does not jump when the list lands. 260px is
            the loaded graph's height; 13rem is the card's when the row stacks. */}
        {v2Chrome && (
          <div className="grid grid-cols-1 gap-6 py-2 lg:grid-cols-4">
            {canEdit('customers') || (leanTenant && canView('blocked_customers')) ? (
              <>
                <Skeleton className="h-[260px] lg:col-span-3" />
                <Skeleton className="h-52 lg:h-[260px]" />
              </>
            ) : (
              <Skeleton className="h-[260px] lg:col-span-4" />
            )}
          </div>
        )}
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-48" />
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // v2 header export: the customers the table is showing, filters and search
  // applied, with the same Verified wording as the table's column.
  const handleExportCustomersCsv = () => {
    const verifiedLabel = (status?: string | null) =>
      status === 'verified' || status === 'manually_verified'
        ? 'Verified'
        : status === 'pending'
          ? 'Pending'
          : status === 'rejected' || status === 'failed'
            ? 'Rejected'
            : 'Unverified';
    downloadCsv(
      csvFilename('customers'),
      ['Name', 'Email', 'Phone', 'Type', 'Status', 'Verified', 'Gig driver', 'Balance', 'Balance status', 'Added'],
      filteredAndSortedCustomers.map((customer) => {
        const balance = customerBalances[customer.id];
        return [
          customer.name,
          customer.email,
          customer.phone,
          customer.type,
          customer.status,
          verifiedLabel((customer as any).identity_verification_status),
          (customer as any).is_gig_driver ? 'Yes' : 'No',
          // Owed to the cent; a customer with no ledger (e.g. imported) owes 0.
          balance ? (Number(balance.balance) || 0).toFixed(2) : '0.00',
          balance ? balance.status : 'Settled',
          csvDate(customer.created_at),
        ];
      }),
    );
  };

  const SkeletonRegion = v2Chrome ? AutoSkeleton : PlainRegion;

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 max-lg:sm:flex-col max-lg:sm:items-stretch">
        <div className="min-w-0" data-tour="page-header">
          <h1 className="text-2xl sm:text-3xl font-bold">Customers</h1>
          <p className="text-muted-foreground text-sm sm:text-base">Manage customers and account balances</p>
        </div>
        {/* v2: every control here is 32px and the cluster sits on the subtitle line
            (HEADER_ACTIONS_V2 / HEADER_PRIMARY_V2, team lead Sep 16 2026). v1 keeps
            "flex items-center gap-2" byte for byte. */}
        <div className={`flex items-center gap-2${v2Chrome ? ` ${HEADER_ACTIONS_V2} max-sm:flex-wrap` : ""}`}>
          {/*
            Blocked customers are a view OF this list, not a separate place. On
            v2 there is no way in up here: each row has Block, and "Blocked" is a
            user type in the filters (Ghulam, 23 Dec 2026). A lean tenant without
            the v2 chrome still gets the link to the v1 page below, gated on
            canView, because seeing who is blocked is a read.
          */}
          {/* Canary-only: self-gates on the resolved tenant slug, so this
              shared v1 header is unchanged for the other 56 tenants. */}
          {/* No customers yet (lean only): the page keeps its heading and
              nothing else up here — the empty state below carries Add and
              Import, so the header's controls all step aside. */}
          {!teachEmptyCustomers && (
          <>
          <TabTourButton tour="customers" size="h-10" />
          {/* v2 headers carry one labelled button, the main action; the rest
              are icons with their names in tooltips (team lead, Sep 15 2026).
              Each v1 control below is wrapped, unchanged, in !v2Chrome and its
              v2 icon sits beside it under the same condition. */}
          {!v2Chrome && (
            <>
          {leanTenant && canView('blocked_customers') && (
            <Link href="/blocked-customers" className="shrink-0" data-tour="customers-blocked">
              <Button variant="outline" className="flex-1 sm:flex-none">
                <Ban className="h-4 w-4 mr-2" />
                Blocked
              </Button>
            </Link>
          )}
            </>
          )}
          {/* v2 has no Analytics tab: the overview graph replaces this link. The
              /customers/analytics route itself still answers. */}
          {!v2Chrome && (
            <>
          {customers && customers.length > 0 && (
            <Link href="/customers/analytics" className="shrink-0">
              <Button variant="outline" size="icon" className="border-primary/20 hover:border-primary/40 hover:bg-primary/5">
                <BarChart3 className="h-4 w-4" />
              </Button>
            </Link>
          )}
            </>
          )}
          {!v2Chrome && (
            <>
          {canEdit('customers') && (
            <Button variant="outline" size="icon" data-tour="customer-invite" onClick={() => setInviteDialogOpen(true)} className="shrink-0">
              <Link2 className="h-4 w-4" />
            </Button>
          )}
          {canEdit('customers') && (
            <Button
              variant="outline"
              className="flex-1 sm:flex-none"
              onClick={() => setCsvImportOpen(true)}
            >
              <Upload className="h-4 w-4 mr-2" />
              Import CSV
            </Button>
          )}
            </>
          )}
          {v2Chrome && canEdit('customers') && (
            <>
              <HeaderIconButton label="Invite link" size="icon-lg" data-tour="customer-invite" onClick={() => setInviteDialogOpen(true)}>
                <Link2 className="h-4 w-4" />
              </HeaderIconButton>
              <HeaderIconButton label="Import CSV" size="icon-lg" onClick={() => setCsvImportOpen(true)}>
                <Upload className="h-4 w-4" />
              </HeaderIconButton>
            </>
          )}
          {v2Chrome && (
            <HeaderIconButton
              label="Export CSV"
              size="icon-lg"
              onClick={handleExportCustomersCsv}
              disabled={isLoading || filteredAndSortedCustomers.length === 0}
            >
              <Download className="h-4 w-4" />
            </HeaderIconButton>
          )}
          {canEdit('customers') && (
            <Button className={`bg-gradient-primary flex-1 sm:flex-none${v2Chrome ? ` ${HEADER_PRIMARY_V2}` : ""}`} data-tour="add-customer" onClick={handleAddCustomer}>
              <Plus className="h-4 w-4 mr-2" />
              Add Customer
            </Button>
          )}
          </>
          )}
        </div>
      </div>

      <SkeletonRegion loading={isLoading} className="space-y-6">
      {/* Summary Cards */}
      {!v2Chrome && customers && !teachEmptyCustomers && <CustomerSummaryCards customers={customers} />}
      {/* v2: the overview turns over to show the filter panel. Its front face is
          the hero row (one graph and a featured card) over the same rows the
          table shows, and it carries the customers-stats tour anchor on its root.
          The card is the featured deck: the invite link first, each card under
          its header control's own check. */}
      {v2Chrome && customers && !teachEmptyCustomers && (
        <OverviewFlip
          flipped={filtersOpen}
          onFlipBack={() => setFiltersOpen(false)}
          front={
            <CustomersOverview
              customers={filteredAndSortedCustomers}
              filtered={!!hasActiveFilters}
              onInvite={canEdit('customers') ? () => setInviteDialogOpen(true) : undefined}
              onImport={canEdit('customers') ? () => setCsvImportOpen(true) : undefined}
            />
          }
          back={
            <CustomersFilterPanel
              status={statusFilter}
              onStatusChange={setStatusFilter}
              onClear={clearFilters}
              onClose={() => setFiltersOpen(false)}
            />
          }
        />
      )}

      {/* Search and Filters */}
      {!v2Chrome && !teachEmptyCustomers && (
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:items-center">
        <div className="relative w-full sm:flex-1 sm:min-w-[200px]">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
          <Input
            placeholder="Search customers..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 h-8 text-sm"
          />
        </div>

        {/* Status + Type grouped */}
        <div className="grid grid-cols-2 w-full sm:w-auto sm:flex sm:items-center">
          <CustomerFilterPopover
            label="Status"
            active={statusFilter !== 'all'}
            activeLabel={statusFilter !== 'all' ? statusFilter : undefined}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'Active', label: 'Active' },
              { value: 'Inactive', label: 'Inactive' },
              { value: 'Rejected', label: 'Rejected' },
            ]}
            value={statusFilter}
            onChange={setStatusFilter}
            className="rounded-r-none border-r-0 w-full sm:w-auto"
          />
          <CustomerFilterPopover
            label="User Type"
            active={userTypeFilter !== 'all'}
            activeLabel={userTypeFilter !== 'all' ? userTypeFilter : undefined}
            options={[
              { value: 'all', label: 'All Users' },
              { value: 'Authenticated', label: 'Authenticated' },
              { value: 'Guest', label: 'Guest' },
            ]}
            value={userTypeFilter}
            onChange={setUserTypeFilter}
            className="rounded-l-none w-full sm:w-auto"
          />
        </div>

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="h-8 gap-1 text-muted-foreground hover:text-foreground self-start">
            <X className="h-3.5 w-3.5" />
            Clear
          </Button>
        )}
      </div>
      )}

      {/* The tour opens the first customer on the page. On Blocked, or a search
          that finds nobody, there may be none, and it locked every topic about a
          customer: name the one it goes back to. */}
      {tourCustomerId && <span hidden data-record-kind="customers" data-record-id={tourCustomerId} />}

      {canSeeBlocked && !teachEmptyCustomers && (
        <BlockedSwitch
          blocked={showingBlocked}
          count={loadedCustomers?.filter((c) => c.is_blocked === true).length ?? 0}
          onChange={(on) => setUserTypeFilter(on ? BLOCKED_USER_TYPE : 'all')}
        />
      )}

      {/* Table */}
      {paginatedCustomers.length > 0 && !teachEmptyCustomers ? (
        <>
        {v2Chrome ? (
          <>
            {/* v2: the rentals list's table (components/shared/list-table-v2).
                No pager, rows arrive as the table scrolls, and the body fills
                the window below the overview. Three columns: Name, Email,
                Verification (Gig driver left the list, Ghulam, 24 Dec 2026; it is
                on the record). There is no Type: everyone has a login, so nobody is a "Guest".
                Then one button, Block or Unblock (Ghulam, 23 Dec 2026). The row
                opens the customer, and the rest of the old menu (edit, verify,
                approve, delete) is on the record. Phone and Balance are on the record too, and still
                in the CSV export. Headings do not sort: newest added first. */}
            {/* On a phone the email sits under the name, so the ID check and Block
                are on the screen without scrolling sideways. */}
            <ListTable rows={customerRows} fillViewport minWidth="min-w-0 md:min-w-[720px]">
              <ListTableHeader>
                <ListHead className={canBlock ? "w-[43%] md:w-[31%]" : "w-[62%] md:w-[35%]"}>Name</ListHead>
                <ListHead className={`max-md:hidden ${canBlock ? "w-[38%]" : "w-[45%]"}`}>Email</ListHead>
                <ListHead className={canBlock ? "w-[33%] md:w-[18%]" : "w-[38%] md:w-[20%]"} data-tour="customers-verified-column">
                  <span className="md:hidden">ID check</span>
                  <span className="max-md:hidden">Verification</span>
                </ListHead>
                {canBlock && (
                  <ListHead className="w-[24%] md:w-[13%]">
                    <span className="sr-only">Block or unblock</span>
                  </ListHead>
                )}
              </ListTableHeader>
              <ListBody>
                {customerRows.visible.map((customer) => {
                  const verification = (customer as any).identity_verification_status;

                  return (
                    <ListRow
                      key={customer.id}
                      data-tour="customer-row"
                      // Read by `lib/tab-tours` to walk from this list into a record.
                      data-record-kind="customers"
                      data-record-id={customer.id}
                      onOpen={() => router.push(`/customers/${customer.id}`)}
                    >
                      <ListCell>
                        <div className="flex min-w-0 items-center gap-1.5">
                          {/* A real button, so the record stays reachable by keyboard. */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              router.push(`/customers/${customer.id}`);
                            }}
                            className={`${LIST_CLASSES.identifier} truncate text-left hover:underline`}
                          >
                            {customer.name}
                          </button>
                          {/* Sheet C14.1: Inactive / Rejected / Blocked saved on the record
                              but the list looked the same as for an Active customer. */}
                          {customer.is_blocked ? (
                            <span className="shrink-0 text-xs font-medium text-destructive">Blocked</span>
                          ) : customer.status === "Rejected" ? (
                            <span className="shrink-0 text-xs font-medium text-destructive">Rejected</span>
                          ) : customer.status === "Inactive" ? (
                            <span className="shrink-0 text-xs text-muted-foreground">Inactive</span>
                          ) : null}
                          {hasNextOfKin(customer) && (
                            <span title="Emergency contact on file" className="shrink-0">
                              <Shield className="h-3 w-3 text-muted-foreground" />
                            </span>
                          )}
                        </div>
                        {customer.email && (
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground md:hidden">{customer.email}</span>
                        )}
                        {customer.is_blocked && (
                          <p
                            className="mt-0.5 truncate text-xs text-muted-foreground"
                            title={customer.blocked_reason || undefined}
                          >
                            {customer.blocked_reason || "No reason given"}
                          </p>
                        )}
                      </ListCell>
                      <ListCell className="max-md:hidden">
                        {customer.email ? (
                          <span className={`block truncate ${LIST_CLASSES.text}`} title={customer.email}>
                            {customer.email}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </ListCell>
                      <ListCell>
                        {verificationV2 ? (
                          // The status is the button: one thing that says where it stands
                          // and opens the Verify window (Ghulam, 24 Dec 2026).
                          <VerificationCell
                            statusOpens
                            customerId={customer.id}
                            customerName={customer.name}
                            status={(customer as any).verification_status}
                            warning={(customer as any).verification_warning}
                          />
                        ) : /* manually_verified is an operator's hand check, which New
                            Rental accepts as verified; the overview graph's
                            Verified line counts the same two. */
                        verification === 'verified' || verification === 'manually_verified' ? (
                          <ListStatusText tone="success">Verified</ListStatusText>
                        ) : verification === 'pending' ? (
                          <ListStatusText tone="warning">Pending</ListStatusText>
                        ) : verification === 'rejected' || verification === 'failed' ? (
                          // The database stores a failed ID check as 'rejected'
                          // ('failed' is not an allowed value), so it showed as
                          // "Unverified" here and in the CSV.
                          <ListStatusText tone="danger">Rejected</ListStatusText>
                        ) : (
                          <ListStatusText tone="muted">Unverified</ListStatusText>
                        )}
                      </ListCell>
                      {canBlock && (
                        <ListCell className="text-right max-md:pl-0">
                          <ButtonV2
                            size="xs"
                            variant="outline"
                            className={`max-md:[&_svg]:hidden ${customer.is_blocked ? "" : "text-destructive hover:text-destructive"}`}
                            data-tour="customer-row-block"
                            aria-label={`${customer.is_blocked ? "Unblock" : "Block"} ${customer.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setBlockTarget(customer);
                            }}
                          >
                            {customer.is_blocked ? <ShieldCheck /> : <Ban />}
                            {customer.is_blocked ? "Unblock" : "Block"}
                          </ButtonV2>
                        </ListCell>
                      )}
                    </ListRow>
                  );
                })}
              </ListBody>
            </ListTable>
            <ListFooter rows={customerRows} one="customer" many="customers" />
          </>
        ) : (
        <>
        <Card>
          <CardContent className="p-0">
            <div className="max-h-[calc(100vh-380px)] min-h-[300px] overflow-auto relative">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-background">
                  <TableRow>
                    <TableHead
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => handleSort('name')}
                    >
                      <div className="flex items-center gap-2">
                        Name
                        <SortIcon field="name" />
                      </div>
                    </TableHead>
                    <TableHead
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => handleSort('type')}
                    >
                      <div className="flex items-center gap-2">
                        Type
                        <SortIcon field="type" />
                      </div>
                    </TableHead>
                    <TableHead data-tour="customers-verified-column">Verified</TableHead>
                    <TableHead>Gig Driver</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => handleSort('balance')}
                    >
                      <div className="flex items-center gap-2">
                        Balance
                        <SortIcon field="balance" />
                      </div>
                    </TableHead>
                    <TableHead className="w-12">View</TableHead>
                    <TableHead className="text-right w-12">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedCustomers.map((customer) => {
                    const balanceData = customerBalances[customer.id];

                    return (
                      <TableRow
                        key={customer.id}
                        className="table-row"
                        data-tour="customer-row"
                        // Inert markers, read by `lib/tab-tours` so the
                        // Customers tour can walk from this list INTO a customer
                        // record. The name cell navigates via a button's onClick
                        // and emits no href, so nothing else on this page names
                        // a customer id.
                        data-record-kind="customers"
                        data-record-id={customer.id}
                      >
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => router.push(`/customers/${customer.id}`)}
                              className="font-bold text-foreground hover:underline hover:opacity-80 text-left"
                            >
                              {customer.name}
                            </button>
                            {hasNextOfKin(customer) && (
                              <div title="Emergency contact on file">
                                <Shield className="h-3 w-3 text-muted-foreground" />
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              customer.user_type === 'Authenticated'
                                ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-800'
                                : 'bg-gray-50 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700'
                            }
                          >
                            {customer.user_type || 'Guest'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {(() => {
                            const status = (customer as any).identity_verification_status;
                            if (status === 'verified' || status === 'manually_verified') {
                              return <span className="text-green-600 text-sm font-medium">Verified</span>;
                            } else if (status === 'pending') {
                              return <span className="text-yellow-600 text-sm font-medium">Pending</span>;
                            } else if (status === 'rejected' || status === 'failed') {
                              return <span className="text-red-600 text-sm font-medium">Rejected</span>;
                            }
                            return <span className="text-muted-foreground text-sm">Unverified</span>;
                          })()}
                        </TableCell>
                        <TableCell>
                          {(customer as any).is_gig_driver ? (
                            <span className="text-blue-600 text-sm font-medium">Yes</span>
                          ) : (
                            <span className="text-muted-foreground text-sm">No</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1 max-w-[200px]">
                            {customer.email && (
                              <div className="flex items-center gap-1 text-sm text-muted-foreground truncate">
                                <Mail className="h-3 w-3 flex-shrink-0" />
                                <span className="truncate" title={customer.email}>{customer.email}</span>
                              </div>
                            )}
                            {customer.phone && (
                              <div className="flex items-center gap-1 text-sm text-muted-foreground">
                                <Phone className="h-3 w-3 flex-shrink-0" />
                                <span>{customer.phone}</span>
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {balanceData ? (
                            <CustomerBalanceChip
                              balance={balanceData.balance}
                              status={balanceData.status}
                              totalCharges={balanceData.totalCharges}
                              totalPayments={balanceData.totalPayments}
                              size="small"
                            />
                          ) : (
                            <CustomerBalanceChip balance={0} status="Settled" size="small" />
                          )}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => router.push(`/customers/${customer.id}`)}
                            aria-label={`View ${customer.name} details`}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="sm">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                {customer.status === 'Rejected' ? (
                                  <>
                                    <DropdownMenuItem
                                      onClick={() => handleViewRejectedDetails(customer)}
                                    >
                                      <Eye className="h-4 w-4 mr-2" />
                                      View Details
                                    </DropdownMenuItem>
                                    {canEdit('customers') && (
                                      <DropdownMenuItem onClick={() => handleEditCustomer(customer)}>
                                        <Edit className="h-4 w-4 mr-2" />
                                        Edit
                                      </DropdownMenuItem>
                                    )}
                                    <DropdownMenuSeparator />
                                    {canEdit('customers') && (
                                      <DropdownMenuItem
                                        onClick={() => handleApproveCustomer(customer)}
                                        className="text-green-600 focus:text-green-600"
                                      >
                                        <UserCheck className="h-4 w-4 mr-2" />
                                        Approve Customer
                                      </DropdownMenuItem>
                                    )}
                                  </>
                                ) : (
                                  <>
                                    {canEdit('customers') && (
                                      <DropdownMenuItem onClick={() => handleEditCustomer(customer)}>
                                        <Edit className="h-4 w-4 mr-2" />
                                        Edit
                                      </DropdownMenuItem>
                                    )}
                                    {canEdit('customers') && (
                                      <DropdownMenuItem
                                        onClick={() => {
                                          setVerificationCustomer(customer);
                                          setVerificationDialogOpen(true);
                                        }}
                                      >
                                        {(customer as any).identity_verification_status === 'verified' ? (
                                          <>
                                            <RefreshCw className="h-4 w-4 mr-2" />
                                            Re-verify
                                          </>
                                        ) : (
                                          <>
                                            <ShieldCheck className="h-4 w-4 mr-2" />
                                            Start Verification
                                          </>
                                        )}
                                      </DropdownMenuItem>
                                    )}
                                    <DropdownMenuSeparator />
                                    {canEdit('customers') && (
                                      <DropdownMenuItem
                                        onClick={() => handleBlockClick(customer)}
                                        className="text-orange-600 focus:text-orange-600"
                                      >
                                        <Ban className="h-4 w-4 mr-2" />
                                        Block Customer
                                      </DropdownMenuItem>
                                    )}
                                  </>
                                )}
                                <DropdownMenuSeparator />
                                {canEdit('customers') && (
                                  <DropdownMenuItem
                                    onClick={() => handleDeleteClick(customer)}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Delete
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {/* Pagination */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Showing {startIndex + 1}-{endIndex} of {totalCustomers} customers
          </p>
          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap justify-center sm:justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
            >
              Previous
            </Button>
            <span className="text-sm text-muted-foreground whitespace-nowrap">
              Page {currentPage} of {totalPages || 1}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage === totalPages || totalPages <= 1}
            >
              Next
            </Button>
          </div>
        </div>
        </>
        )}
        </>
      ) : teachEmptyCustomers ? (
        <CustomersTeachingEmptyState
          onAddCustomer={canEdit('customers') ? handleAddCustomer : undefined}
          onInviteCustomer={canEdit('customers') ? () => setInviteDialogOpen(true) : undefined}
        />
      ) : (
        <div className="text-center py-12">
          <Users className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium mb-2">
            {nobodyBlocked ? 'Nobody is blocked' : hasActiveFilters ? 'No customers match your filters' : 'No customers yet'}
          </h3>
          <p className="text-muted-foreground mb-4">
            {nobodyBlocked
              ? 'Press Block on a customer and they show here.'
              : hasActiveFilters
              ? 'Try adjusting your search or filter criteria'
              : 'Add your first customer to get started'
            }
          </p>
          {nobodyBlocked ? null : hasActiveFilters ? (
            <Button variant="outline" onClick={clearFilters}>
              <X className="h-4 w-4 mr-2" />
              Clear Filters
            </Button>
          ) : (
            canEdit('customers') && (
              <Button onClick={handleAddCustomer}>
                <Plus className="h-4 w-4 mr-2" />
                Add Customer
              </Button>
            )
          )}
        </div>
      )}
      </SkeletonRegion>

      <CustomerCsvImportDialog open={csvImportOpen} onOpenChange={setCsvImportOpen} />

      {/* v2 (northwind): the redesigned two-screen dialog, same save path. */}
      {v2Chrome ? (
        <CustomerFormDialogV2
          open={isModalOpen}
          onOpenChange={setIsModalOpen}
          customer={editingCustomer as never}
        />
      ) : (
        <CustomerFormModal
          open={isModalOpen}
          onOpenChange={setIsModalOpen}
          customer={editingCustomer}
        />
      )}

      {/* Block Customer Dialog */}
      <Dialog open={blockDialogOpen} onOpenChange={setBlockDialogOpen}>
        <DialogContent className={PHONE_FORM_DIALOG}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-orange-600">
              <Ban className="h-5 w-5" />
              Block Customer
            </DialogTitle>
            <DialogDescription>
              {selectedCustomer && (
                <>
                  Block <strong>{selectedCustomer.name}</strong> from making new rentals.
                  {selectedCustomer.license_number && (
                    <span className="block mt-1 text-sm">License: {selectedCustomer.license_number} will be added to blocklist</span>
                  )}
                  {!selectedCustomer.license_number && selectedCustomer.id_number && (
                    <span className="block mt-1 text-sm">ID: {selectedCustomer.id_number} will be added to blocklist</span>
                  )}
                  {!selectedCustomer.license_number && !selectedCustomer.id_number && selectedCustomer.email && (
                    <span className="block mt-1 text-sm">Email: {selectedCustomer.email} will be added to blocklist</span>
                  )}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="block-reason">Reason for blocking <span className="text-red-500">*</span></Label>
              <Textarea
                id="block-reason"
                placeholder="Enter the reason for blocking this customer..."
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBlockDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleBlockCustomer}
              disabled={!blockReason.trim() || blockingLoading}
              className="bg-orange-600 hover:bg-orange-700"
            >
              {blockingLoading ? "Blocking..." : "Block Customer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* v2: the row's Block / Unblock button */}
      {canBlock && <BlockCustomerDialogV2 target={blockTarget} onClose={() => setBlockTarget(null)} />}

      {/* Delete Customer Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" />
              Delete Customer
            </DialogTitle>
            <DialogDescription>
              {selectedCustomer && (
                <>
                  Are you sure you want to delete <strong>{selectedCustomer.name?.trim() || "this customer"}</strong>?
                  <span className="block mt-2 text-destructive font-medium">
                    This action cannot be undone. The customer and all their data will be permanently removed.
                  </span>
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteCustomer}
            >
              Delete Customer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Customer Dialog */}
      <RejectCustomerDialog
        open={rejectDialogOpen}
        onOpenChange={setRejectDialogOpen}
        customer={selectedCustomer}
        onConfirm={handleRejectConfirm}
        isLoading={statusActionLoading}
      />

      {/* Rejected Customer Details Dialog */}
      <RejectedCustomerDialog
        open={rejectedDetailsDialogOpen}
        onOpenChange={setRejectedDetailsDialogOpen}
        customer={selectedCustomer}
        onApprove={handleApproveCustomer}
        isLoading={statusActionLoading}
      />

      {/* Generate Invite Link Dialog — v2 (northwind): the redesigned dialog, same call. */}
      {v2Chrome ? (
        <InviteLinkDialogV2 open={inviteDialogOpen} onOpenChange={setInviteDialogOpen} />
      ) : (
        <GenerateInviteDialog
          open={inviteDialogOpen}
          onOpenChange={setInviteDialogOpen}
        />
      )}

      {/* Start Verification Dialog */}
      {verificationCustomer && (
        <StartVerificationDialog
          open={verificationDialogOpen}
          onOpenChange={setVerificationDialogOpen}
          customerId={verificationCustomer.id}
          customerName={verificationCustomer.name}
        />
      )}
    </div>
  );
};

export default CustomersList;
