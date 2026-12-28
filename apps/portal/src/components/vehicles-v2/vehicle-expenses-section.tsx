"use client";

/**
 * The car's own expenses, on its Money tab (feat-022, 11 Dec).
 *
 * The same `vehicle_expenses` rows, hook and Add expense dialog as the
 * Expenses page, narrowed to this car. A row lands in the car's P&L through
 * the existing `vehicle_expense_pnl_trigger`, so "Cost" moves with it.
 */

import { useState } from "react";
import { Plus } from "lucide-react";
import { useExpenses, type Expense } from "@/hooks/use-expenses";
import { ExpenseDialog } from "@/components/expenses/expense-dialog";
import { Button } from "@/components/ui-v2/button";
import { expenseDay } from "@/lib/expense-utils";
import { DataRow, EmptyHint, List, Section, fmtDate, useFmt } from "./kit";

export function VehicleExpensesSection({ vehicleId, readOnly }: { vehicleId: string; readOnly: boolean }) {
  const fmt = useFmt();
  const {
    expenses,
    isLoading,
    addExpenseAsync,
    updateExpenseAsync,
    deleteExpense,
    isDeleting,
    uploadReceipt,
    getReceiptUrl,
    removeReceiptFile,
  } = useExpenses("vehicle");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);

  const mine = expenses
    .filter((e) => e.vehicle_id === vehicleId)
    .sort((a, b) => String(b.expense_at ?? "").localeCompare(String(a.expense_at ?? "")));
  const total = mine.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  return (
    <Section
      title="Expenses"
      hint={
        mine.length > 0
          ? `${mine.length} on this car · ${fmt.money(total)} in all. Each one counts in Cost.`
          : "Repairs, tires, cleaning: anything you spend on this car. Each one counts in Cost."
      }
      action={
        readOnly ? undefined : (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-4" /> Add expense
          </Button>
        )
      }
    >
      {isLoading ? (
        <EmptyHint>Loading expenses…</EmptyHint>
      ) : mine.length === 0 ? (
        <EmptyHint>No expenses on this car yet.</EmptyHint>
      ) : (
        <List>
          {mine.map((e) => (
            <DataRow
              key={e.id}
              label={e.category}
              sub={fmtDate(expenseDay(e.expense_at))}
              stackRight
              right={
                <div className="flex items-center gap-3 max-sm:justify-between">
                  <span className="text-sm font-medium tabular-nums">{fmt.money(Number(e.amount) || 0)}</span>
                  {!readOnly && (
                    <span className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditing(e);
                          setDialogOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      {confirmingDelete === e.id ? (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={isDeleting}
                          onClick={() => {
                            deleteExpense({ id: e.id, receipt_url: e.receipt_url });
                            setConfirmingDelete(null);
                          }}
                        >
                          Delete for good
                        </Button>
                      ) : (
                        <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmingDelete(e.id)}>
                          Delete
                        </Button>
                      )}
                    </span>
                  )}
                </div>
              }
            />
          ))}
        </List>
      )}

      <ExpenseDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        expense={editing}
        defaultVehicleId={vehicleId}
        onSubmit={async (input) => {
          if (editing) await updateExpenseAsync({ id: editing.id, ...input });
          else await addExpenseAsync(input);
        }}
        uploadReceipt={uploadReceipt}
        getReceiptUrl={getReceiptUrl}
        removeReceiptFile={removeReceiptFile}
      />
    </Section>
  );
}
