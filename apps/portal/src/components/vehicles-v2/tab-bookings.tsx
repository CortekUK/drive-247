"use client";

/** The Bookings tab: who has the car and when, and the days it can't be booked. */

import { useRouter } from "next/navigation";
import { CalendarOff, Pause, Play } from "lucide-react";
import { InfoCard } from "@/components/customers-v2/customer-detail/customer-parts";
import {
  ListBody,
  ListCell,
  ListHead,
  ListRow,
  ListStatusText,
  ListTable,
  ListTableHeader,
  useProgressiveRows,
  type ListTone,
} from "@/components/shared/list-table-v2";
import { Button } from "@/components/ui-v2/button";
import type { BlockedDate } from "@/hooks/use-blocked-dates";
import { DataRow, EmptyHint, List, daysBetween, fmtDate, todayISO, useFmt } from "./kit";
import type { VehicleRental } from "./use-vehicle-record";
import { sortBookings } from "./vehicle-rules";
import type { VehicleWindow } from "./vehicle-view";

const TONE: Record<string, ListTone> = {
  Active: "success",
  Completed: "muted",
  Closed: "muted",
  Cancelled: "danger",
  Rejected: "danger",
  Pending: "warning",
  Confirmed: "warning",
};

export function TabBookings({
  vehicleId,
  rentals,
  blockedDates,
  paused,
  canEdit,
  showAmounts,
  openWindow,
  onUnblock,
}: {
  vehicleId: string;
  rentals: VehicleRental[];
  blockedDates: BlockedDate[];
  paused: boolean;
  /** False for a retired car too: there is nothing left to block or pause. */
  canEdit: boolean;
  showAmounts: boolean;
  openWindow: (w: VehicleWindow) => void;
  onUnblock: (id: string) => void;
}) {
  const router = useRouter();
  const fmt = useFmt();
  const today = todayISO();
  const rows = useProgressiveRows(sortBookings(rentals, today), vehicleId);
  const status = (r: VehicleRental): [string, ListTone] =>
    r.status === "Active" && r.end_date && r.end_date < today ? ["Overdue", "danger"] : [r.status, TONE[r.status] ?? "muted"];

  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="flex gap-2" data-tour="vehicle-booking-buttons">
          <Button variant="outline" onClick={() => openWindow("block")}>
            <CalendarOff />
            Block dates
          </Button>
          <Button variant="outline" onClick={() => openWindow("pause")}>
            {paused ? <Play /> : <Pause />}
            {paused ? "Resume" : "Pause"}
          </Button>
        </div>
      )}

      {blockedDates.length > 0 && (
        <InfoCard title="Blocked dates" tour="vehicle-blocked">
          <List>
            {blockedDates.map((b) => (
              <DataRow
                key={b.id}
                label={b.start_date === b.end_date ? fmtDate(b.start_date) : `${fmtDate(b.start_date)} – ${fmtDate(b.end_date)}`}
                sub={[
                  b.reason || "No reason given",
                  `${daysBetween(b.start_date, b.end_date) + 1} day${b.start_date === b.end_date ? "" : "s"}`,
                  b.source_type === "maintenance" && "from Fleet Health",
                  b.source_type === "swap" && "from a car swap",
                  b.start_date <= today && "now",
                ]
                  .filter(Boolean)
                  .join(" · ")}
                right={
                  canEdit && (
                    <Button variant="outline" size="sm" className="shrink-0" onClick={() => onUnblock(b.id)}>
                      Unblock
                    </Button>
                  )
                }
              />
            ))}
          </List>
        </InfoCard>
      )}

      {rentals.length === 0 ? (
        <EmptyHint>No bookings yet.</EmptyHint>
      ) : (
        <div data-tour="vehicle-rentals">
          <ListTable rows={rows} minWidth="min-w-[620px]">
            <ListTableHeader>
              <ListHead className={showAmounts ? "w-[36%]" : "w-[42%]"}>Customer</ListHead>
              <ListHead className={showAmounts ? "w-[32%]" : "w-[36%]"}>Dates</ListHead>
              <ListHead className={showAmounts ? "w-[16%]" : "w-[22%]"}>Status</ListHead>
              {showAmounts && <ListHead className="w-[16%] text-right">Total</ListHead>}
            </ListTableHeader>
            <ListBody>
              {rows.visible.map((r) => {
                const [word, tone] = status(r);
                return (
                  <ListRow key={r.id} data-tour="vehicle-rental-row" onOpen={() => router.push(`/rentals/${r.id}`)}>
                    <ListCell>
                      <span className="block truncate font-medium text-foreground">{r.customer_name}</span>
                    </ListCell>
                    <ListCell>
                      {fmtDate(r.start_date)}
                      {r.end_date && ` – ${fmtDate(r.end_date)}`}
                    </ListCell>
                    <ListCell>
                      <ListStatusText tone={tone}>{word}</ListStatusText>
                    </ListCell>
                    {showAmounts && <ListCell className="text-right tabular-nums">{fmt.money(r.total)}</ListCell>}
                  </ListRow>
                );
              })}
            </ListBody>
          </ListTable>
        </div>
      )}
    </div>
  );
}
