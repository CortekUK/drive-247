"use client";

/**
 * The one part of New Rental that is staff's own: who the rental is for.
 * Nothing is typed here. They pick a customer the company has, or send the
 * Customers tab's invite link to somebody who is not one yet.
 */

import { useId, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link2, Search, UserRound } from "lucide-react";
import type { PickedCustomer } from "@nw/components/booking/staff-booking";
import { InviteLinkDialogV2 } from "@/components/customers-v2/invite-link-dialog-v2";
import { useTenant } from "@/contexts/TenantContext";
import { useDebounce } from "@/hooks/use-debounce";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

type Row = PickedCustomer & { is_blocked: boolean | null };

const contact = (c: PickedCustomer) => [c.email, c.phone].filter(Boolean).join(" · ") || "No contact details";

export function CustomerChoice({ customer, onPick, error }: {
  customer: PickedCustomer | null;
  onPick: (customer: PickedCustomer | null) => void;
  error?: string;
}) {
  const { tenant } = useTenant();
  const fieldId = useId();
  const [term, setTerm] = useState("");
  const [inviting, setInviting] = useState(false);
  const typed = term.trim();
  const q = useDebounce(typed, 250);

  const results = useQuery({
    queryKey: ["new-rental-customers", tenant?.id, q],
    queryFn: async () => {
      // These would break the or() filter, or match anything.
      const safe = q.replace(/[,()"\\%*]/g, " ").replace(/_/g, "\\_").trim();
      if (!safe) return [];
      const { data, error: failed } = await supabase
        .from("customers")
        .select("id, name, email, phone, is_blocked")
        .eq("tenant_id", tenant!.id)
        .or(`name.ilike.%${safe}%,email.ilike.%${safe}%,phone.ilike.%${safe}%`)
        .order("name")
        .limit(8);
      if (failed) throw failed;
      return (data ?? []) as Row[];
    },
    enabled: !!tenant?.id && q.length > 0 && !customer,
    placeholderData: keepPreviousData,
    // Somebody may have just signed up with their link.
    staleTime: 0,
  });
  const rows = results.data ?? [];

  return (
    <div className="space-y-3">
      <div className={cn("rounded-2xl border bg-pv-card/70 p-4", error ? "border-pv-danger" : "border-pv-primary")}>
        <label htmlFor={customer ? undefined : fieldId} className="flex items-center gap-2 text-[15px] font-semibold text-pv-fg">
          <UserRound aria-hidden className="size-4 text-pv-primary" />
          Select a customer
        </label>
        {customer ? (
          <div className="mt-3 flex items-center justify-between gap-4">
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-medium text-pv-fg">{customer.name}</span>
              <span className="block truncate text-[13px] text-pv-muted-fg">{contact(customer)}</span>
            </span>
            <button
              type="button"
              onClick={() => onPick(null)}
              className="shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium text-pv-primary hover:bg-pv-primary/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pv-primary/40"
            >
              Change
            </button>
          </div>
        ) : (
          <>
            <div className="mt-3 flex h-11 items-center gap-2.5 rounded-xl border border-pv-fg/[0.12] bg-pv-card px-3.5 focus-within:border-pv-primary">
              <Search aria-hidden className="size-4 shrink-0 text-pv-muted-fg" />
              <input
                id={fieldId}
                type="search"
                autoComplete="off"
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder="Search by name, email or phone"
                aria-invalid={!!error}
                className="min-w-0 flex-1 bg-transparent text-[16px] text-pv-fg outline-none placeholder:text-pv-muted-fg sm:text-[14px]"
              />
            </div>
            {typed === "" ? null : results.isError ? (
              <p role="alert" className="mt-3 text-[13.5px] text-pv-danger">We could not search your customers. Try again.</p>
            ) : results.isPending || (rows.length === 0 && (results.isFetching || q !== typed)) ? (
              <p className="mt-3 text-[13.5px] text-pv-muted-fg">Looking…</p>
            ) : rows.length === 0 ? (
              <p className="mt-3 text-[13.5px] text-pv-muted-fg">Nobody matches &ldquo;{typed}&rdquo;.</p>
            ) : (
              <ul aria-label="Customers found" className="mt-2 max-h-64 overflow-y-auto">
                {rows.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      disabled={!!row.is_blocked}
                      onClick={() => {
                        onPick({ id: row.id, name: row.name, email: row.email, phone: row.phone });
                        setTerm("");
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-pv-primary/[0.06] focus-visible:bg-pv-primary/[0.06] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-medium text-pv-fg">{row.name}</span>
                        <span className="block truncate text-[12.5px] text-pv-muted-fg">{contact(row)}</span>
                      </span>
                      {row.is_blocked ? <span className="shrink-0 text-[12.5px] font-medium text-pv-danger">Blocked</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {error ? <p role="alert" className="mt-2 text-[13px] text-pv-danger">{error}</p> : null}
      </div>

      <button
        type="button"
        onClick={() => setInviting(true)}
        className="block w-full rounded-2xl border border-pv-fg/[0.12] p-4 text-left transition-colors duration-200 hover:border-pv-fg/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pv-primary/40"
      >
        <span className="flex items-center gap-2 text-[15px] font-semibold text-pv-fg">
          <Link2 aria-hidden className="size-4 text-pv-primary" />
          Invite a new customer
        </span>
        <span className="mt-0.5 block text-[13.5px] text-pv-muted-fg">They sign up with a link, then you pick them here</span>
      </button>
      <InviteLinkDialogV2 open={inviting} onOpenChange={setInviting} />
    </div>
  );
}
