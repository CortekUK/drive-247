"use client";

import { Activity } from "lucide-react";
import { FilterChip, FilterSection, FilterShell } from "@/components/shared/filter-primitives";

/**
 * The back face of the Customers overview card (v2 chrome only).
 *
 * It replaces the Status dropdown that sat under the stat cards, and it writes to
 * the SAME page state (`statusFilter`), which the page serialises to `?status=`
 * and filters by. This file only draws controls. Blocked customers are not here:
 * All and Blocked are buttons above the table (Hamza, 23 Dec 2026).
 *
 * The option values are the exact strings in `customers.status`.
 * Change a value here and the filter quietly matches nothing.
 */

interface Props {
  status: string;
  onStatusChange: (next: string) => void;
  onClear: () => void;
  onClose: () => void;
}

/** Same design-system colours the rest of v2 uses for these states. */
const STATUS_OPTIONS = [
  { value: "all", label: "All", color: null },
  { value: "Active", label: "Active", color: "#16a34a" },
  { value: "Inactive", label: "Inactive", color: "#64748b" },
  { value: "Rejected", label: "Rejected", color: "#dc2626" },
];

/**
 * `?userType=` when the list shows blocked people, and only them (Ghulam, 23 Dec
 * 2026). Without it they are left out, whatever else is picked.
 */
export const BLOCKED_USER_TYPE = "Blocked";

/**
 * How many filters are narrowing the list. The top bar puts this number on its
 * Filters button, because once the panel is closed nothing else on screen says
 * the list is filtered.
 *
 * Search is left out on purpose: the term is already visible in the search box.
 */
export function countActiveCustomerFilters({ status }: { status: string }): number {
  return status && status !== "all" ? 1 : 0;
}

export function CustomersFilterPanel({
  status,
  onStatusChange,
  onClear,
  onClose,
}: Props) {
  const statusValue = status || "all";

  return (
    <FilterShell
      onClear={onClear}
      onClose={onClose}
      activeCount={countActiveCustomerFilters({ status })}
    >
      <FilterSection
        icon={<Activity className="size-3.5 text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]" />}
        tint="bg-primary/10"
        title="Status"
        className="lg:col-span-2"
      >
        <div className="flex flex-wrap gap-2">
          {STATUS_OPTIONS.map((o) => (
            <FilterChip
              key={o.value}
              active={statusValue === o.value}
              color={o.color}
              onClick={() => onStatusChange(o.value)}
            >
              {o.label}
            </FilterChip>
          ))}
        </div>
      </FilterSection>
    </FilterShell>
  );
}
