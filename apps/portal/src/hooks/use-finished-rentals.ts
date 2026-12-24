import { useQuery } from "@tanstack/react-query";
import { supabaseUntyped } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { tenantToday } from "@/components/timeline-v2/model";

/** Later than this past its last day, a rental is one nobody closed, not a car running late. */
export const FINISHED_AFTER_DAYS = 7;

export interface FinishedRental {
  id: string;
  number: string;
  status: "Pending" | "Active";
  endDate: string;
  customer: string;
  car: string;
  /** Dollars still owed, the refundable deposit left out. */
  owed: number;
  /** Why it must be opened and not closed from a list. */
  blocked: string | null;
  /** Why it is not ticked to begin with. */
  caution: string | null;
}

const DEPOSIT = "Security Deposit";
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/**
 * Rentals whose last day is over a week behind them and which were never closed.
 * They keep a car looking busy and a home page looking late. Auto-renewing
 * rentals are left out: their last day moves by itself.
 *
 * RLS is off on `rentals`: every read here names the tenant.
 */
export function useFinishedRentals({ enabled = true }: { enabled?: boolean } = {}) {
  const { tenant } = useTenant();
  return useQuery({
    queryKey: ["finished-rentals", tenant?.id],
    enabled: enabled && !!tenant?.id,
    staleTime: 60_000,
    queryFn: async (): Promise<FinishedRental[]> => {
      const before = new Date(`${tenantToday(tenant!.timezone)}T00:00:00Z`);
      before.setUTCDate(before.getUTCDate() - FINISHED_AFTER_DAYS);
      const { data, error } = await supabaseUntyped
        .from("rentals")
        .select(
          "id, rental_number, status, end_date, deposit_hold_status, is_extended, " +
            "customers!rentals_customer_id_fkey!inner(name), vehicles!rentals_vehicle_id_fkey!inner(reg, make, model), " +
            "rental_key_handovers(handover_type, handed_at)"
        )
        .eq("tenant_id", tenant!.id)
        .in("status", ["Pending", "Active"])
        .not("auto_extend_enabled", "is", true)
        .lt("end_date", before.toISOString().slice(0, 10))
        .order("end_date", { ascending: true })
        .limit(200);
      if (error) throw error;
      const rows = (data ?? []) as any[];

      // What each still owes, and any deposit taken and not yet given back. A few at a time: the API stops at 1,000 rows.
      const owed = new Map<string, number>();
      const deposit = new Map<string, number>();
      const add = (m: Map<string, number>, id: string, n: number) => m.set(id, (m.get(id) ?? 0) + n);
      for (let i = 0; i < rows.length; i += 25) {
        const ids = rows.slice(i, i + 25).map((r) => r.id);
        const [charges, deposits] = await Promise.all([
          supabaseUntyped
            .from("ledger_entries")
            .select("rental_id, remaining_amount")
            .eq("tenant_id", tenant!.id)
            .eq("type", "Charge")
            .neq("category", DEPOSIT)
            .neq("remaining_amount", 0)
            .in("rental_id", ids),
          supabaseUntyped
            .from("ledger_entries")
            .select("rental_id, type, amount, remaining_amount")
            .eq("tenant_id", tenant!.id)
            .eq("category", DEPOSIT)
            .in("type", ["Charge", "Refund"])
            .in("rental_id", ids),
        ]);
        if (charges.error) throw charges.error;
        if (deposits.error) throw deposits.error;
        for (const c of (charges.data ?? []) as any[]) add(owed, c.rental_id, Number(c.remaining_amount) || 0);
        for (const d of (deposits.data ?? []) as any[]) {
          const amount = Number(d.amount) || 0;
          add(deposit, d.rental_id, d.type === "Charge" ? amount - (Number(d.remaining_amount) || 0) : -Math.abs(amount));
        }
      }

      return rows.map((r) => {
        const car = one<any>(r.vehicles);
        const keys = (r.rental_key_handovers ?? []) as { handover_type: string; handed_at: string | null }[];
        const handed = (type: string) => keys.some((k) => k.handover_type === type && k.handed_at);
        const held = ["held", "needs_review", "pending"].includes(r.deposit_hold_status ?? "");
        const due = Math.max(0, Math.round((owed.get(r.id) ?? 0) * 100) / 100);
        return {
          id: r.id,
          number: r.rental_number ?? "Rental",
          status: r.status,
          endDate: String(r.end_date).slice(0, 10),
          customer: one<any>(r.customers)?.name || "No name",
          car: [car?.make, car?.model].filter(Boolean).join(" ") || car?.reg || "No car",
          owed: due,
          blocked: held
            ? "The deposit is still held. Open it to release the deposit."
            : (deposit.get(r.id) ?? 0) > 0.005
              ? "The deposit has not been given back. Open it to refund it."
              : null,
          caution: handed("giving") && !handed("receiving")
            ? "The car was never marked as returned"
            : r.is_extended
              ? "The customer asked to keep it longer"
              : null,
        };
      });
    },
  });
}
