"use client";

/* ─────────────────────────────────────────────────────────────────────────────
 * Account — status, rejection, the two blocks with different blast radii, and
 * deleting the customer outright.
 *
 * `customers.is_blocked` stops this customer with THIS operator.
 * `blocked_identities` is keyed on a licence, an ID or an email and reaches
 * every tenant on the platform. Confusing the two is the most expensive
 * misclick on this screen, so they are never rendered as one control.
 * ────────────────────────────────────────────────────────────────────────── */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Globe, Loader2, Send, ShieldOff, Trash2 } from "lucide-react";
import { useTenant } from "@/contexts/TenantContext";
import { useCustomerBlockingActions } from "@/hooks/use-customer-blocking";
import { useCustomerLogin } from "@/hooks/use-customer-login";
import { useDeleteCustomer } from "@/hooks/use-delete-customer";
import { Button } from "@/components/ui-v2/button";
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
import {
  DangerSection,
  Field,
  OptionCard,
  Panel,
  Row,
  Section,
  Toggle,
  fmtDate,
  inputCls,
  listCls,
  textareaCls,
} from "./kit";
import type { GlobalBlock } from "./types";
import { RULE_MESSAGES, validRejection } from "@/lib/customer-rules";
import type { SectionProps } from "./sections";

const BLOCK_KINDS: { kind: GlobalBlock["kind"]; label: string; hint: string }[] = [
  { kind: "license", label: "License number", hint: "Follows the person across email addresses" },
  { kind: "id_card", label: "Other ID", hint: "Passport or national ID" },
  { kind: "email", label: "Email", hint: "Weakest — a new address defeats it" },
];

export function SectionAccount({ c, set, onJump, canEdit }: SectionProps) {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const [globalKind, setGlobalKind] = useState<GlobalBlock["kind"]>("license");
  const [globalReason, setGlobalReason] = useState("");
  const { blockCustomer, unblockCustomer, addBlockedIdentity, removeBlockedIdentity, isLoading } =
    useCustomerBlockingActions();
  const router = useRouter();
  const { deleteCustomer, isDeleting } = useDeleteCustomer();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { sendSignInDetails } = useCustomerLogin();
  const [sendingLogin, setSendingLogin] = useState(false);
  const sendLogin = async () => {
    setSendingLogin(true);
    await sendSignInDetails(c.id, c.identity.name || "This customer");
    setSendingLogin(false);
  };

  /**
   * The same delete the v1 customers list runs (`hooks/use-delete-customer`),
   * so both screens remove a customer identically. The dialog stays open while
   * it runs and on a refusal, where the toast says why. On success the list is
   * refreshed and the operator leaves a record that no longer exists; `replace`
   * so Back does not return to it.
   */
  const runDelete = () =>
    deleteCustomer(
      { id: c.id, name: c.identity.name },
      {
        onDeleted: () => {
          setConfirmDelete(false);
          queryClient.invalidateQueries({ queryKey: ["customers-list"] });
          router.replace("/customers");
        },
      }
    );

  const refreshBlocks = () =>
    queryClient.invalidateQueries({
      predicate: (q) => q.queryKey[0] === "customer-v2-global-blocks" || q.queryKey[0] === "customer-v2-row",
    });

  const valueFor = (kind: GlobalBlock["kind"]) =>
    kind === "license" ? c.licence.number : kind === "email" ? c.identity.email : c.licence.idNumber;

  /*
   * Spec 02.6 (QA C6): Rejected never saves without a reason. Choosing it opens
   * the reason box; the status is written only with a reason that is not blank.
   */
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const setStatus = (status: "Active" | "Inactive" | "Rejected") => {
    if (status === "Rejected") {
      if (c.account.status !== "Rejected") {
        setRejectReason("");
        setRejecting(true);
      }
      return;
    }
    setRejecting(false);
    set({ status, rejection_reason: null, rejected_at: null });
  };
  const confirmReject = () => {
    if (!validRejection("Rejected", rejectReason)) return;
    set({ status: "Rejected", rejection_reason: rejectReason.trim(), rejected_at: new Date().toISOString() });
    setRejecting(false);
  };
  const savedReason = c.account.rejection?.reason ?? "";

  const hasActiveRental = c.rentals.some((r) => r.status === "Active");

  return (
    <Panel
      title="Account"
      description="Whether this person can rent — from you, and from anybody else on the platform."
    >
      <Section
        title="Status"
        description="Inactive keeps the history and stops the account being used. Rejected is a decision with a reason attached."
      >
        <div className="grid gap-3 lg:grid-cols-3">
          <OptionCard
            selected={c.account.status === "Active"}
            disabled={!canEdit}
            onClick={() => setStatus("Active")}
            title="Active"
            subtitle="Can book and rent"
          />
          <OptionCard
            selected={c.account.status === "Inactive"}
            disabled={!canEdit}
            onClick={() => setStatus("Inactive")}
            title="Inactive"
            subtitle="Dormant, not refused"
          />
          <OptionCard
            selected={c.account.status === "Rejected" || rejecting}
            disabled={!canEdit}
            onClick={() => setStatus("Rejected")}
            title="Rejected"
            subtitle="Turned down, with a reason"
          />
        </div>

        {rejecting && c.account.status !== "Rejected" && (
          <div className="mt-5">
            <Field label="Why they are being rejected" hint="Required. Shown to any member of staff who opens this record.">
              <textarea
                rows={3}
                className={textareaCls}
                autoFocus
                value={rejectReason}
                placeholder="e.g. Could not evidence a license held for the minimum 12 months."
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </Field>
            {!validRejection("Rejected", rejectReason) && (
              <p className="mt-2 text-xs text-destructive">{RULE_MESSAGES.rejection}</p>
            )}
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="destructive" disabled={!validRejection("Rejected", rejectReason)} onClick={confirmReject}>
                Reject customer
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setRejecting(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {c.account.status === "Rejected" && (
          <div className="mt-5">
            <Field
              label="Why they were rejected"
              hint="Shown to any member of staff who opens this record."
            >
              <textarea
                rows={3}
                className={textareaCls}
                disabled={!canEdit}
                value={c.account.rejection?.reason ?? ""}
                placeholder="e.g. Could not evidence a license held for the minimum 12 months."
                onChange={(e) => set({ rejection_reason: e.target.value })}
              />
            </Field>
            {!validRejection("Rejected", savedReason) && (
              <p className="mt-2 text-xs text-destructive">{RULE_MESSAGES.rejection} A blank reason is not saved.</p>
            )}
            {c.account.rejection?.at && (
              <p className="mt-2 text-xs text-muted-foreground">
                Recorded on {fmtDate(c.account.rejection.at)}.
              </p>
            )}
          </div>
        )}
      </Section>

      {canEdit && (
        <Section
          title="Sign-in details"
          description="Emails them the link to sign in to your booking site, with a new temporary password. Someone already using their own password keeps it."
        >
          <Button variant="outline" disabled={sendingLogin || !c.identity.email || !!c.account.blockedHere} onClick={() => void sendLogin()}>
            {sendingLogin ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            Send sign-in details
          </Button>
          {(!c.identity.email || c.account.blockedHere) && (
            <p className="mt-2 text-xs text-muted-foreground">
              {c.account.blockedHere ? "They are blocked, so they can't sign in." : "They have no email yet. Add one on Identity first."}
            </p>
          )}
        </Section>
      )}

      {/* ── local block ──────────────────────────────────────────────────
          Deliberately an ordinary Section. It is reversible, it affects only
          this operator, and treating it as a red-alert decision makes the
          genuinely irreversible one below it look no worse than this. */}
      <Section
        title="Blocked with you"
        description="Stops new bookings on your account only. Rentals already out are unaffected, and you can lift it at any time."
      >
        {/* `Toggle` takes a fixed prop list and spreads nothing, so the tour's
            anchor rides an inert wrapper rather than widening a primitive that
            all eleven sections share. The div carries no classes — Toggle is
            `w-full` and the Surface around it sets no gap — so it renders
            exactly as it did before. */}
        <div data-tour="customer-block">
          <Toggle
            tone="destructive"
            disabled={!canEdit || isLoading}
            checked={!!c.account.blockedHere}
            onChange={(v) =>
              v
                ? blockCustomer.mutate(
                    { customerId: c.id, reason: "Blocked from the customer record" },
                    { onSuccess: refreshBlocks }
                  )
                : unblockCustomer.mutate(c.id, { onSuccess: refreshBlocks })
            }
            label="Block this customer with us"
            hint="They can't sign in or book, and we email them to say so. They stay in your records."
          />
        </div>

        {c.account.blockedHere && (
          <div className="mt-5">
            <div className={listCls}>
              <Row label="Reason" value={c.account.blockedHere.reason || "No reason recorded"} />
              <Row label="Blocked on" value={fmtDate(c.account.blockedHere.at)} tone="muted" />
            </div>
          </div>
        )}
      </Section>

      {/* ── global block ─────────────────────────────────────────────────
          A blocklist entry is a different ACT from blocking someone with you:
          it is keyed on an identity rather than on this row, so it follows the
          person into a new account and outlives this record. Collapsing the two
          into one switch hides the larger of them behind the smaller. */}
      <DangerSection
        title="Blocklist"
        description="Keyed on the identity, not on this record — so it follows the person into a new account and outlives the row you are looking at."
      >
        {c.account.globalBlocks.length === 0 ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Nothing listed. Add an entry only for fraud, a stolen vehicle, or something you would
            phone another operator about.
          </p>
        ) : (
          <div className={listCls}>
            {c.account.globalBlocks.map((b) => (
              <div key={b.id} className="flex items-center gap-4 px-5 py-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-2xl bg-destructive/10">
                  <Globe className="size-4 text-destructive" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate max-lg:overflow-visible max-lg:whitespace-normal max-lg:[overflow-wrap:anywhere] text-sm font-medium">
                    {BLOCK_KINDS.find((k) => k.kind === b.kind)?.label ?? b.kind} · {b.value}
                  </p>
                  <p className="mt-0.5 truncate max-lg:overflow-visible max-lg:whitespace-normal max-lg:[overflow-wrap:anywhere] text-xs text-muted-foreground">
                    {b.reason || "No reason recorded"} · added {fmtDate(b.addedAt)}
                  </p>
                </div>
                {canEdit && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Remove from the blocklist"
                    disabled={isLoading}
                    onClick={() => removeBlockedIdentity.mutate(b.id, { onSuccess: refreshBlocks })}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}

        {canEdit && (
          <div className="mt-5 rounded-3xl bg-card p-5 ring-1 ring-foreground/5">
            <p className="mb-4 text-xs font-medium">Add an entry</p>
            <div className="grid gap-3 lg:grid-cols-3">
              {BLOCK_KINDS.map((k) => (
                <OptionCard
                  key={k.kind}
                  selected={globalKind === k.kind}
                  onClick={() => setGlobalKind(k.kind)}
                  title={k.label}
                  subtitle={valueFor(k.kind) || "Nothing on file"}
                  meta={<span className="mt-1 block text-[11px] text-muted-foreground">{k.hint}</span>}
                />
              ))}
            </div>

            <div className="mt-4">
              <Field label="Reason" hint="Write it for someone who has never met this person.">
                <input
                  className={inputCls}
                  value={globalReason}
                  placeholder="e.g. Vehicle reported stolen, recovered by police in another state."
                  onChange={(e) => setGlobalReason(e.target.value)}
                />
              </Field>
            </div>

            <div className="mt-5">
              <Button
                variant="destructive"
                disabled={!valueFor(globalKind) || !globalReason.trim() || isLoading}
                onClick={() =>
                  addBlockedIdentity.mutate(
                    {
                      identityType: globalKind,
                      identityNumber: valueFor(globalKind),
                      reason: globalReason.trim(),
                      customerName: c.identity.name,
                    },
                    {
                      onSuccess: () => {
                        setGlobalReason("");
                        refreshBlocks();
                      },
                    }
                  )
                }
              >
                <ShieldOff className="size-4" />
                Add to the blocklist
              </Button>
              {!valueFor(globalKind) && (
                <p className="mt-2 text-xs text-muted-foreground">
                  There is no {BLOCK_KINDS.find((k) => k.kind === globalKind)?.label.toLowerCase()} on
                  this record to block. Add one on{" "}
                  <button
                    type="button"
                    onClick={() => onJump(globalKind === "email" ? "identity" : "licence")}
                    className="cursor-pointer font-medium text-primary dark:text-[hsl(var(--v2-link,var(--primary)))] underline-offset-2 hover:underline"
                  >
                    {globalKind === "email" ? "Identity" : "License & driving"}
                  </button>
                  .
                </p>
              )}
            </div>
          </div>
        )}
      </DangerSection>

      {hasActiveRental && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          A car is out with this customer right now. Blocking them stops new bookings; it does not end
          the rental already running — close that from{" "}
          <button
            type="button"
            onClick={() => onJump("rentals")}
            className="cursor-pointer font-medium text-primary dark:text-[hsl(var(--v2-link,var(--primary)))] underline-offset-2 hover:underline"
          >
            Rentals
          </button>
          .
        </p>
      )}

      {/* ── delete ───────────────────────────────────────────────────────
          The one act on this screen that cannot be taken back, so it comes
          last, behind a confirmation. It used to live only in the customers
          list's row menu, which v2's list no longer has. */}
      {canEdit && (
        <div data-tour="customer-delete">
          <DangerSection
            title="Delete customer"
            description="Removes this customer for good, and their sign-in if nothing else uses it. Their rentals, payments and fines can go with them, so to keep that history set them to Inactive instead."
          >
            {c.rentals.length > 0 ? (
              <p className="text-xs leading-relaxed text-muted-foreground">
                {c.identity.name || "This customer"} has {c.rentals.length} rental{c.rentals.length === 1 ? "" : "s"},
                so they can&apos;t be deleted: their rentals, payments and ledger would be erased with them. Set them to
                Inactive above instead — that keeps the history and stops the account being used.
              </p>
            ) : (
              <Button variant="destructive" disabled={isDeleting} onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" />
                Delete customer
              </Button>
            )}
          </DangerSection>
        </div>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={(open) => !isDeleting && setConfirmDelete(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {c.identity.name?.trim() || "this customer"}?</AlertDialogTitle>
            <AlertDialogDescription>
              This cannot be undone. The customer and all their data will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Keep them</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={(e) => {
                // Radix closes the dialog on click. Keep it open until the
                // delete settles: `onDeleted` closes it, a refusal leaves it up.
                e.preventDefault();
                void runDelete();
              }}
            >
              {isDeleting ? "Deleting…" : "Delete customer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Panel>
  );
}
