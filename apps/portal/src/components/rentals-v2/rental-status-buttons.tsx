"use client";

/**
 * Which rentals to look at, right above the list, with how many of each
 * (feat-044 spec 01). They used to be behind the filter icon. The same buttons
 * as All and Blocked on Customers; on a phone the row slides sideways.
 */

import { FilterChip } from "@/components/shared/filter-primitives";
import { RENTAL_STATUS_BUTTONS } from "./rental-late";

export function RentalStatusButtons({
  value,
  counts,
  onChange,
}: {
  /** "all", or a status in any case ("late", "Active"). */
  value: string;
  /** How many each button would show, with the search and the other filters applied. */
  counts: Record<string, number>;
  onChange: (status: string) => void;
}) {
  const current = value.toLowerCase();
  const all = Object.values(counts).reduce((n, count) => n + count, 0);
  const count = (n: number) => (n > 0 ? <span className="tabular-nums"> ({n})</span> : null);
  return (
    <div
      role="group"
      aria-label="Which rentals"
      data-tour="rentals-status-buttons"
      className="!mt-3 !-mb-4 flex min-h-8 items-center gap-2 overflow-x-auto px-1 py-0.5 no-scrollbar max-sm:-mx-4 max-sm:px-5 [&>*]:shrink-0"
    >
      <FilterChip active={current === "all"} onClick={() => onChange("all")}>
        All{count(all)}
      </FilterChip>
      {RENTAL_STATUS_BUTTONS.filter((s) => s !== "Rejected" || counts[s] || current === "rejected").map((s) => (
        <FilterChip key={s} active={current === s.toLowerCase()} onClick={() => onChange(s.toLowerCase())}>
          {s}
          {count(counts[s] ?? 0)}
        </FilterChip>
      ))}
    </div>
  );
}
