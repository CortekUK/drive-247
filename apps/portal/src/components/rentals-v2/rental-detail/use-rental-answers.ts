"use client";

/**
 * What the rental page says without opening a part (feat-044 spec 02): how late
 * the car is, what is owed, and where the car is.
 *
 * Read by the left list, by the bar above every part and by the phone heading,
 * so the three can never disagree. The money is the Payments part's own read
 * (`useRentalLedgerRows`, one shared request), so it cannot differ from that
 * either. `rentals.payment_status` is not used: it is often wrong.
 */

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { usePortalExperience } from "@/lib/v2-context";
import { getRentalStatus } from "@/lib/rental-utils";
import { handoverAnswer, lateWords, openRentalStatus, owedState, rentalDaysLate, type OwedState } from "../rental-late";
import { totals, usd, useRentalLedgerRows } from "./payments-model";
import type { RentalDetailV2, StatusTone } from "./use-rental-detail-v2";

/* Stable identities, so the ledger is not rebuilt on every render. */
const NO_ROWS: any[] = [];
const NO_LINKS = new Map<string, string>();

export interface RentalAnswers {
  daysLate: number;
  /** "27 days late", "Active", "Completed": the list's own words. */
  status: { text: string; tone: StatusTone };
  /** Null while it loads, or for a manager without Payments. */
  money: { state: OwedState; cents: number; text: string } | null;
  /** Null while it loads. */
  handover: ReturnType<typeof handoverAnswer> | null;
  /** The pickup was written down, so the return is the next thing to record. */
  pickupRecorded: boolean;
}

const TONES: Record<string, StatusTone> = {
  Active: "success",
  Upcoming: "primary",
  Pending: "warning",
  Cancelled: "destructive",
  Rejected: "destructive",
};

export function useRentalAnswers(detail: RentalDetailV2 | null | undefined): RentalAnswers | null {
  const { tenant } = useTenant();
  const { canSeePayments } = useManagerPermissions();
  const { v2Link } = usePortalExperience();
  const rental = detail?.rental;
  const id = rental?.id ?? null;

  const { ledger } = useRentalLedgerRows(canSeePayments ? id : null, NO_ROWS, NO_LINKS);

  // Under "key-handover-status", which a handover and its undo already refresh.
  const { data: keys } = useQuery({
    queryKey: ["key-handover-status", id, "answers", tenant?.id],
    enabled: !!id && !!tenant?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rental_key_handovers")
        .select("handover_type, handed_at")
        .eq("rental_id", id!);
      if (error) throw error;
      const done = (type: string) => (data ?? []).some((k) => k.handover_type === type && k.handed_at);
      return { given: done("giving"), received: done("receiving") };
    },
  });

  // The clock, once a minute, so "2 days late" keeps up without a reload.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!id) return;
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [id]);

  return useMemo(() => {
    if (!detail || !rental) return null;
    // Old v1 rentals seen on the v2 link were never closed: they are not late.
    const daysLate = v2Link ? 0 : rentalDaysLate(rental, tenant?.timezone, now);
    const clock = getRentalStatus(rental.start_date, rental.end_date, rental.status ?? "", {
      returnTime: rental.return_time,
      autoExtendEnabled: rental.auto_extend_enabled,
      autoExtendStatus: rental.auto_extend_status,
    });
    const word = v2Link ? clock : openRentalStatus(clock, rental.status, daysLate);
    const status: RentalAnswers["status"] =
      detail.status.value === "draft"
        ? { text: "Draft", tone: "muted" }
        : daysLate > 0
          ? { text: lateWords(daysLate), tone: "destructive" }
          : { text: word, tone: TONES[word] ?? "muted" };

    let money: RentalAnswers["money"] = null;
    if (ledger) {
      const t = totals(ledger);
      const state = owedState(rental.status, t.charged, t.outstanding);
      money = {
        state,
        cents: state === "owed" ? t.outstanding : 0,
        text: state === "owed" ? `${usd(t.outstanding)} owed` : state === "paid" ? "Paid" : "Nothing to pay",
      };
    }
    return {
      daysLate,
      status,
      money,
      handover: keys ? handoverAnswer(rental.status, keys.given, keys.received, daysLate) : null,
      pickupRecorded: keys?.given ?? false,
    };
  }, [detail, rental, tenant?.timezone, v2Link, now, ledger, keys]);
}
