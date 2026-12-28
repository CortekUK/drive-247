"use client";

/** The Money tab: what the car brought in and cost, what you paid for it, and its expenses. */

import { RotateCcw } from "lucide-react";
import { InfoCard, InfoRow } from "@/components/customers-v2/customer-detail/customer-parts";
import { Button } from "@/components/ui-v2/button";
import { cn } from "@/lib/utils";
import { DataRow, List, cardCls, fmtDate, todayISO, useFmt } from "./kit";
import type { VehiclePL, VehicleRecord } from "./use-vehicle-record";
import { VehicleExpensesSection } from "./vehicle-expenses-section";
import { carCost } from "./vehicle-rules";

export function TabMoney({
  vehicle,
  pl,
  showMoney,
  daysOnHire,
  usedWindow,
  canEdit,
  canEditCost,
  onEditCost,
  onUndoRetire,
  isRetiring,
}: {
  vehicle: VehicleRecord;
  pl: VehiclePL;
  /** What the car brought in needs the Payments permission. */
  showMoney: boolean;
  daysOnHire: number;
  usedWindow: number;
  canEdit: boolean;
  canEditCost: boolean;
  onEditCost: () => void;
  onUndoRetire: () => void;
  isRetiring: boolean;
}) {
  const fmt = useFmt();
  const cost = carCost(vehicle, todayISO());
  const contract = cost.kind === "contract";

  return (
    <div className="space-y-4">
      {vehicle.is_disposed && (
        <InfoCard
          title="Retired"
          tour="vehicle-retired"
          right={
            canEdit && (
              <Button variant="outline" size="sm" disabled={isRetiring} onClick={onUndoRetire}>
                <RotateCcw />
                Undo
              </Button>
            )
          }
        >
          <dl>
            <InfoRow label="Sold on">{vehicle.disposal_date && fmtDate(vehicle.disposal_date)}</InfoRow>
            <InfoRow label="Sold for">{fmt.money(vehicle.sale_proceeds)}</InfoRow>
            <InfoRow label="Buyer">{vehicle.disposal_buyer}</InfoRow>
            {vehicle.disposal_notes && <InfoRow label="Notes">{vehicle.disposal_notes}</InfoRow>}
          </dl>
        </InfoCard>
      )}

      {showMoney && (
        <div className={cn(cardCls, "grid gap-4 p-5 sm:grid-cols-3 sm:p-6")} data-tour="vehicle-totals">
          <Total label="Brought in" value={fmt.money(pl.earned)} note={`Out ${daysOnHire} of the last ${usedWindow} days`} />
          <Total label="Cost" value={fmt.money(pl.costs)} note={cost.missing ? "Without the car's own price" : undefined} />
          <Total label={pl.net >= 0 ? "Ahead by" : "Behind by"} value={fmt.money(Math.abs(pl.net))} />
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <InfoCard title="What it cost" tour="vehicle-cost" onEdit={canEditCost ? onEditCost : undefined}>
          <dl>
            <InfoRow label="Got by">{vehicle.acquisition_type}</InfoRow>
            <InfoRow label="On">{vehicle.acquisition_date && fmtDate(vehicle.acquisition_date)}</InfoRow>
            {contract ? (
              <>
                <InfoRow label="First">{Number(vehicle.initial_payment) > 0 && fmt.money(vehicle.initial_payment)}</InfoRow>
                <InfoRow label="Each month">
                  {Number(vehicle.monthly_payment) > 0 &&
                    `${fmt.money(vehicle.monthly_payment)}${cost.months ? ` for ${cost.months} months` : ""}`}
                </InfoRow>
                {Number(vehicle.balloon) > 0 && <InfoRow label="Last">{fmt.money(vehicle.balloon)}</InfoRow>}
                <InfoRow label="Starts">{vehicle.finance_start_date && fmtDate(vehicle.finance_start_date)}</InfoRow>
                {cost.total > 0 && (
                  <InfoRow label="In all">
                    {fmt.money(cost.total)}, {fmt.money(cost.paid)} paid so far
                  </InfoRow>
                )}
              </>
            ) : (
              <InfoRow label="Price">{cost.total > 0 && fmt.money(cost.total)}</InfoRow>
            )}
          </dl>
          {cost.missing ? (
            <p className="mt-1 text-xs text-warning">
              {contract ? "Add the payments, so this car's cost counts." : "Add the price, so this car's cost counts."}
            </p>
          ) : (
            !contract &&
            cost.total > 0 &&
            !vehicle.acquisition_date && <p className="mt-1 text-xs text-warning">Add the date, so the price counts in Cost.</p>
          )}
          {canEdit && !canEditCost && <p className="mt-1 text-xs text-muted-foreground">Only an admin can change this.</p>}
        </InfoCard>

        {showMoney && pl.byCategory.length > 0 && (
          <InfoCard title="In and out" tour="vehicle-in-out">
            <List>
              {pl.byCategory.map((c) => (
                <DataRow
                  key={`${c.side}:${c.category}`}
                  label={c.category === "Disposal" ? "Sale" : c.category}
                  right={
                    <span className={cn("text-sm font-medium tabular-nums", c.side === "Revenue" && "text-success")}>
                      {c.side === "Revenue" ? "+" : "−"}
                      {fmt.money(c.amount)}
                    </span>
                  }
                />
              ))}
            </List>
          </InfoCard>
        )}
      </div>

      <div className={cn(cardCls, "p-5 sm:p-6")} data-tour="vehicle-expenses">
        <VehicleExpensesSection vehicleId={vehicle.id} readOnly={!canEdit} />
      </div>
    </div>
  );
}

function Total({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-2xl font-semibold tabular-nums">{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
