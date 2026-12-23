"use client";

/**
 * Blocked IDs: the licence, ID, passport and email numbers a company refuses
 * (`blocked_identities`), which also catch someone who is not a customer yet.
 *
 * This is what is left of the Blocked Customers page on v2 (Ghulam, 23 Dec
 * 2026: that page goes). Blocked PEOPLE are the Customers list under the
 * Blocked button; blocked IDs have no row in that list, so they open from a
 * button beside it. The window lists them, removes one, and adds one by hand.
 *
 * Every write goes through the shared hook, so the audit log and the refreshes
 * are the ones the v1 page has.
 */

import { useMemo, useState } from "react";
import { CreditCard, Fingerprint, Loader2, Mail, Plus, Search, ShieldOff } from "lucide-react";

import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { useBlockedIdentities, useCustomerBlockingActions } from "@/hooks/use-customer-blocking";
import { FilterChip } from "@/components/shared/filter-primitives";
import { Button } from "@/components/ui-v2/button";
import { Input } from "@/components/ui-v2/input";
import { Label } from "@/components/ui-v2/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui-v2/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, PHONE_SCREEN_DIALOG } from "@/components/ui-v2/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui-v2/alert-dialog";
import { BlockedCustomersEmptyArt } from "@/components/illustrations-v2/scenes/blocked-customers";

const ID_LABEL: Record<string, string> = {
  license: "License",
  id_card: "ID card",
  passport: "Passport",
  email: "Email",
  other: "Other",
};

/** The kinds that can be added by hand: the same four the v1 page offers. */
const ADD_KINDS = ["license", "id_card", "passport", "other"] as const;
type AddKind = (typeof ADD_KINDS)[number];

const EMPTY = { type: "license" as AddKind, number: "", name: "", reason: "" };

/** All or Blocked, right above the Customers list, with how many are blocked. It
 *  sits closer to the list than the page's own gap, so a short window still fits. */
export function BlockedSwitch({ blocked, count, onChange }: { blocked: boolean; count: number; onChange: (blocked: boolean) => void }) {
  return (
    <div className="!mt-3 !-mb-4 flex min-h-8 items-center justify-between gap-3 px-1">
      <div role="group" aria-label="Which customers" className="flex items-center gap-2">
        <FilterChip active={!blocked} onClick={() => onChange(false)}>
          All
        </FilterChip>
        <FilterChip active={blocked} onClick={() => onChange(true)}>
          Blocked{count > 0 && <span className="tabular-nums"> ({count})</span>}
        </FilterChip>
      </div>
      {blocked && <BlockedIdsButton />}
    </div>
  );
}

function BlockedIdsButton() {
  const [open, setOpen] = useState(false);
  const { data } = useBlockedIdentities();
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Fingerprint />
        Blocked IDs
        {!!data && <span className="tabular-nums text-muted-foreground">{data.length}</span>}
      </Button>
      <BlockedIdsDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

function BlockedIdsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { canEdit } = useManagerPermissions();
  const canManage = canEdit("blocked_customers");
  const { addBlockedIdentity, removeBlockedIdentity } = useCustomerBlockingActions();
  const { data, isLoading } = useBlockedIdentities();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(EMPTY);
  const [confirm, setConfirm] = useState<{ id: string; name: string } | null>(null);

  const total = data?.length ?? 0;
  const q = query.trim().toLowerCase();
  const rows = useMemo(
    () => (data ?? []).filter((i) => !q || [i.identity_number, i.customer_name, i.reason].some((v) => v?.toLowerCase().includes(q))),
    [data, q],
  );
  const removingId = removeBlockedIdentity.isPending ? removeBlockedIdentity.variables : null;

  const close = (o: boolean) => {
    if (!o && addBlockedIdentity.isPending) return;
    onOpenChange(o);
    if (!o) {
      setAdding(false);
      setDraft(EMPTY);
      setQuery("");
    }
  };

  const ready = !!draft.number.trim() && !!draft.reason.trim() && !addBlockedIdentity.isPending;
  const add = () => {
    if (!ready) return;
    addBlockedIdentity.mutate(
      {
        identityType: draft.type,
        identityNumber: draft.number.trim(),
        reason: draft.reason.trim(),
        customerName: draft.name.trim() || undefined,
      },
      {
        onSuccess: () => {
          setAdding(false);
          setDraft(EMPTY);
        },
      },
    );
  };

  return (
    <>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent className={`flex max-h-[86vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg ${PHONE_SCREEN_DIALOG}`}>
          <DialogHeader className="space-y-1 px-6 pb-4 pr-14 pt-6 max-sm:px-4 max-sm:pr-14">
            <DialogTitle className="text-xl font-medium">{adding ? "Block an ID" : "Blocked IDs"}</DialogTitle>
            <DialogDescription>
              {adding
                ? "Anyone who uses this number is refused, and a customer who already has it is blocked."
                : "Numbers you refuse, even when they come with a new name or account."}
            </DialogDescription>
          </DialogHeader>

          {adding ? (
            <form
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                add();
              }}
            >
              <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto border-t px-6 py-5 max-sm:px-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <Label htmlFor="blocked-id-type">Type</Label>
                    <Select value={draft.type} onValueChange={(v) => setDraft((d) => ({ ...d, type: v as AddKind }))}>
                      <SelectTrigger id="blocked-id-type" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ADD_KINDS.map((k) => (
                          <SelectItem key={k} value={k}>
                            {ID_LABEL[k]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="blocked-id-number">Number</Label>
                    <Input
                      id="blocked-id-number"
                      autoComplete="off"
                      value={draft.number}
                      onChange={(e) => setDraft((d) => ({ ...d, number: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="blocked-id-name">Name (optional)</Label>
                  <Input
                    id="blocked-id-name"
                    autoComplete="off"
                    value={draft.name}
                    onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="blocked-id-reason">Reason</Label>
                  <Input
                    id="blocked-id-reason"
                    autoComplete="off"
                    value={draft.reason}
                    onChange={(e) => setDraft((d) => ({ ...d, reason: e.target.value }))}
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 border-t px-6 py-3 max-sm:px-4">
                <Button type="button" variant="outline" onClick={() => setAdding(false)} disabled={addBlockedIdentity.isPending}>
                  Back
                </Button>
                <Button type="submit" variant="destructive" disabled={!ready}>
                  {addBlockedIdentity.isPending && <Loader2 className="animate-spin" />}
                  Block this ID
                </Button>
              </div>
            </form>
          ) : (
            <>
              {total > 0 && (
                <div className="border-b px-6 pb-3 max-sm:px-4">
                  <label className="flex h-9 w-full items-center gap-2 rounded-full border bg-background px-3.5 focus-within:border-primary/50 focus-within:ring-3 focus-within:ring-ring/30">
                    <Search className="size-4 shrink-0 text-muted-foreground" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search a number, name or reason"
                      className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
                    />
                  </label>
                </div>
              )}

              <div className="no-scrollbar min-h-[280px] flex-1 overflow-y-auto px-3 py-2 max-sm:min-h-0 max-sm:px-1">
                {isLoading ? (
                  <div className="space-y-2 p-3">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="flex items-center gap-3">
                        <div className="size-9 animate-pulse rounded-full bg-muted" />
                        <div className="h-3 w-40 animate-pulse rounded-full bg-muted" />
                      </div>
                    ))}
                  </div>
                ) : rows.length === 0 ? (
                  <div className="flex flex-col items-center px-6 py-6 text-center">
                    <BlockedCustomersEmptyArt className="max-w-[240px]" />
                    <p className="mt-3 text-sm font-medium text-foreground">
                      {total === 0 ? "No blocked IDs." : "Nothing matches that search."}
                    </p>
                    {total === 0 && (
                      <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                        A blocked customer&rsquo;s license and ID land here, and you can add a number yourself.
                      </p>
                    )}
                  </div>
                ) : (
                  <ul className="divide-y">
                    {rows.map((i) => {
                      const Icon = i.identity_type === "email" ? Mail : i.identity_type === "license" ? CreditCard : Fingerprint;
                      const label = ID_LABEL[i.identity_type] ?? "ID";
                      return (
                        <li key={i.id} className="flex items-center gap-3 px-3 py-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                            <Icon className="size-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-foreground [overflow-wrap:anywhere]">{i.identity_number}</p>
                            <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                              {[label, i.customer_name, i.reason].filter(Boolean).join(" · ")}
                            </p>
                          </div>
                          {canManage && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={removingId === i.id}
                              onClick={() => setConfirm({ id: i.id, name: `${label} ${i.identity_number}` })}
                            >
                              {removingId === i.id ? <Loader2 className="animate-spin" /> : <ShieldOff />}
                              Remove
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {canManage && (
                <div className="flex justify-end border-t px-6 py-3 max-sm:px-4">
                  <Button onClick={() => setAdding(true)}>
                    <Plus />
                    Block an ID
                  </Button>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="[overflow-wrap:anywhere]">Remove {confirm?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This number won&rsquo;t be refused any more, and a customer who was blocked because of it can book again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirm) removeBlockedIdentity.mutate(confirm.id);
                setConfirm(null);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
