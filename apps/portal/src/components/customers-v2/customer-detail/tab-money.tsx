"use client";

/**
 * The Money tab: what they owe, every charge and payment, payment requests when
 * there are any, and fines. The sums are `ledgerTotals`, the same ones the list
 * and the export use (spec 04).
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, FileDown, Plus } from "lucide-react";
import { CollectPaymentDialog } from "@/components/customers/collect-payment-dialog";
import { CustomerStatementDialog } from "@/components/customers/customer-statement-dialog";
import { AddFineDialog } from "@/components/fines/add-fine-dialog";
import {
  ListBody,
  ListCell,
  ListHead,
  ListRow,
  ListStatusText,
  ListTable,
  ListTableHeader,
  useProgressiveRows,
} from "@/components/shared/list-table-v2";
import { Button } from "@/components/ui-v2/button";
import { cn } from "@/lib/utils";
import { Fold, InfoHeading } from "./customer-parts";
import type { TabProps } from "./customer-view";
import { ledgerTotals, moneyIn, signedMoney } from "./derive";
import { EmptyHint, cardCls, fmtDate } from "./kit";

export function TabMoney({
  c,
  canEdit,
  currency,
  canSeePayments,
  canSeeFines,
}: TabProps & {
  /** A manager without Payments sees no amount anywhere. */
  canSeePayments: boolean;
  canSeeFines: boolean;
}) {
  return (
    <div className="space-y-6">
      {canSeePayments ? (
        <Payments c={c} canEdit={canEdit} currency={currency} />
      ) : (
        <EmptyHint>You do not have access to payments. Ask an admin if you need it.</EmptyHint>
      )}
      <Fines c={c} canEdit={canEdit} currency={currency} showAmounts={canSeePayments || canSeeFines} />
    </div>
  );
}

function Payments({ c, canEdit, currency }: Pick<TabProps, "c" | "canEdit" | "currency">) {
  const [collecting, setCollecting] = useState(false);
  const [statement, setStatement] = useState(false);
  const money = moneyIn(currency);
  const totals = ledgerTotals(c);

  // The balance is counted from the oldest row; the table shows the newest first.
  let balance = 0;
  const ledger = c.ledger
    .map((row) => {
      // A refund is money given back: it never lowers the balance (spec 04.4).
      balance += row.kind === "refund" ? Math.abs(row.amount) : row.amount;
      return { ...row, balance };
    })
    .reverse();
  const rows = useProgressiveRows(ledger, c.id);

  return (
    <div className="space-y-4">
      <div
        className={cn(cardCls, "flex flex-wrap items-center justify-between gap-x-6 gap-y-4 p-5 sm:p-6")}
        data-tour="customer-money-net"
      >
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {totals.net > 0 ? "They owe you" : totals.net < 0 ? "They are in credit" : "Nothing owed"}
          </p>
          <p className={cn("font-heading text-3xl font-semibold tabular-nums", totals.net > 0 && "text-warning")}>
            {money(Math.abs(totals.net))}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {money(totals.charges)} charged · {money(totals.received)} received
            {totals.refunded > 0 && ` · ${money(totals.refunded)} refunded`}
          </p>
          {totals.credit > 0 && totals.outstanding > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">
              {money(totals.outstanding)} is unpaid, and {money(totals.credit)} already paid is not used yet.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && totals.net > 0 && (
            <Button data-tour="customer-money-collect" onClick={() => setCollecting(true)}>
              Collect a payment
            </Button>
          )}
          {c.ledger.length > 0 && (
            <Button variant="outline" data-tour="customer-money-statement" onClick={() => setStatement(true)}>
              <FileDown />
              Statement
            </Button>
          )}
        </div>
      </div>

      <div data-tour="customer-money-ledger">
        {ledger.length === 0 ? (
          <EmptyHint>No charges or payments yet.</EmptyHint>
        ) : (
          <ListTable rows={rows} minWidth="min-w-[620px]">
            <ListTableHeader>
              <ListHead className="w-[40%]">Charge or payment</ListHead>
              <ListHead className="w-[22%]">Date</ListHead>
              <ListHead className="w-[19%] text-right">Amount</ListHead>
              <ListHead className="w-[19%] text-right">Balance</ListHead>
            </ListTableHeader>
            <ListBody>
              {rows.visible.map((row) => (
                <ListRow key={row.id}>
                  <ListCell>
                    <span className="block truncate font-medium text-foreground">{row.label}</span>
                    {(row.ref || !!row.unallocated) && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {[row.ref, row.unallocated ? "not used yet" : null].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </ListCell>
                  <ListCell>{fmtDate(row.date)}</ListCell>
                  <ListCell className={cn("text-right tabular-nums", row.amount < 0 && "text-success")}>
                    {signedMoney(row.amount, money)}
                  </ListCell>
                  <ListCell className="text-right tabular-nums text-muted-foreground">{signedMoney(row.balance, money)}</ListCell>
                </ListRow>
              ))}
            </ListBody>
          </ListTable>
        )}
      </div>

      {c.links.length > 0 && (
        <Fold title={`Payment requests (${c.links.length})`} tour="customer-payment-requests">
          <ul className="divide-y divide-foreground/5">
            {c.links.map((l) => (
              <li key={l.id} className="flex items-center gap-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium [overflow-wrap:anywhere]">{l.label}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Sent {fmtDate(l.sentAt)} · {l.status}
                  </p>
                </div>
                <span className="shrink-0 tabular-nums">{money(l.amount)}</span>
                {l.url && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Open the payment link"
                    onClick={() => window.open(l.url!, "_blank", "noopener")}
                  >
                    <ExternalLink />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Fold>
      )}

      <CollectPaymentDialog open={collecting} onOpenChange={setCollecting} customerId={c.id} />
      <CustomerStatementDialog open={statement} onOpenChange={setStatement} customerId={c.id} />
    </div>
  );
}

function Fines({
  c,
  canEdit,
  currency,
  showAmounts,
}: Pick<TabProps, "c" | "canEdit" | "currency"> & { showAmounts: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const money = moneyIn(currency);
  const rows = useProgressiveRows(c.fines, c.id);
  return (
    <section className="space-y-3" data-tour="customer-fines">
      <InfoHeading
        title="Fines"
        right={
          canEdit && (
            <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
              <Plus />
              Add a fine
            </Button>
          )
        }
      />
      {c.fines.length === 0 ? (
        <p className="text-sm text-muted-foreground">No fines.</p>
      ) : (
        <ListTable rows={rows} minWidth="min-w-[620px]">
          <ListTableHeader>
            <ListHead className="w-[30%]">Fine</ListHead>
            <ListHead className="w-[30%]">Car</ListHead>
            <ListHead className={showAmounts ? "w-[20%]" : "w-[25%]"}>Due</ListHead>
            <ListHead className={showAmounts ? "w-[10%]" : "w-[15%]"}>Status</ListHead>
            {showAmounts && <ListHead className="w-[10%] text-right">Amount</ListHead>}
          </ListTableHeader>
          <ListBody>
            {rows.visible.map((f) => (
              <ListRow key={f.id} onOpen={() => router.push(`/fines/${f.id}`)}>
                <ListCell>
                  <span className="block truncate font-medium text-foreground">{f.type}</span>
                  <span className="block truncate text-xs text-muted-foreground">{f.reference}</span>
                </ListCell>
                <ListCell>
                  <span className="block truncate">{f.vehicle}</span>
                </ListCell>
                <ListCell>{fmtDate(f.dueOn)}</ListCell>
                <ListCell>
                  <ListStatusText tone={f.status === "Open" ? "warning" : f.status === "Paid" ? "success" : "muted"}>
                    {f.status}
                  </ListStatusText>
                </ListCell>
                {showAmounts && <ListCell className="text-right tabular-nums">{money(f.amount)}</ListCell>}
              </ListRow>
            ))}
          </ListBody>
        </ListTable>
      )}
      <AddFineDialog open={adding} onOpenChange={setAdding} preselectedCustomerId={c.id} />
    </section>
  );
}
