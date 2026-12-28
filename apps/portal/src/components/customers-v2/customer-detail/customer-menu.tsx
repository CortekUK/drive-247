"use client";

/**
 * The ⋯ menu at the top of the customer page: what you do TO a customer, apart
 * from their details. Block uses the Customers list's own window, so blocking is
 * the same act wherever it starts.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, Clock, MoreHorizontal, Send, Trash2, UserCheck, UserCog } from "lucide-react";
import { BlockCustomerDialogV2, type BlockTarget } from "@/components/customers-v2/block-customer-dialog-v2";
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
import { Button } from "@/components/ui-v2/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui-v2/dropdown-menu";
import { useCustomerLogin } from "@/hooks/use-customer-login";
import { useDeleteCustomer } from "@/hooks/use-delete-customer";
import type { CustomerWindow, SetCustomer } from "./customer-view";
import type { CustomerRecord } from "./types";

export function CustomerMenu({
  c,
  set,
  canEdit,
  canBlock,
  openWindow,
}: {
  c: CustomerRecord;
  set: SetCustomer;
  canEdit: boolean;
  /** Edit access to Customers, or to Blocked Customers (spec 07.15). */
  canBlock: boolean;
  openWindow: (w: CustomerWindow) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { sendSignInDetails } = useCustomerLogin();
  const { deleteCustomer, isDeleting } = useDeleteCustomer();
  const [sending, setSending] = useState(false);
  const [blockTarget, setBlockTarget] = useState<BlockTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  const name = c.identity.name.trim() || "This customer";
  const blocked = !!c.account.blockedHere;
  const cannotSend = blocked ? "They are blocked" : !c.identity.email ? "No email yet" : null;
  const hasRentals = c.rentals.length > 0;

  const send = async () => {
    setSending(true);
    await sendSignInDetails(c.id, name);
    setSending(false);
  };

  const readBlocksAgain = () =>
    void queryClient.invalidateQueries({
      predicate: (q) => q.queryKey[0] === "customer-v2-global-blocks" || q.queryKey[0] === "customer-v2-row",
    });

  /** The delete stays open while it runs and on a refusal, where the message says why. */
  const runDelete = () =>
    deleteCustomer(
      { id: c.id, name: c.identity.name },
      {
        onDeleted: () => {
          setDeleting(false);
          queryClient.invalidateQueries({ queryKey: ["customers-list"] });
          // `replace`: Back must not return to a customer who is gone.
          router.replace("/customers");
        },
      },
    );

  return (
    <>
      {/* Not modal: its items open windows, and a modal menu closing under a
          window that is opening leaves the page unclickable. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" className="shrink-0" aria-label="More actions" data-tour="customer-menu">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {canEdit && (
            <DropdownMenuItem disabled={!!cannotSend || sending} onSelect={() => void send()}>
              <Send />
              <span className="min-w-0">
                Send sign-in details
                {cannotSend && <span className="block text-xs font-normal text-muted-foreground">{cannotSend}</span>}
              </span>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => openWindow("activity")}>
            <Clock />
            Activity
          </DropdownMenuItem>
          {canEdit && (
            <DropdownMenuItem onSelect={() => openWindow("status")}>
              <UserCog />
              Change status
            </DropdownMenuItem>
          )}
          {canBlock && (
            <DropdownMenuItem
              onSelect={() =>
                setBlockTarget({
                  id: c.id,
                  name,
                  is_blocked: blocked,
                  license_number: c.licence.number || null,
                  id_number: c.licence.idNumber || null,
                })
              }
            >
              {blocked ? <UserCheck /> : <Ban />}
              {blocked ? "Unblock customer" : "Block customer"}
            </DropdownMenuItem>
          )}
          {canEdit && (
            <>
              <DropdownMenuSeparator />
              {/* Red by hand: the menu paints its own "destructive" items black. */}
              <DropdownMenuItem
                className="text-destructive focus:bg-destructive/10 focus:text-destructive [&_svg]:!text-destructive"
                onSelect={() => setDeleting(true)}
              >
                <Trash2 />
                Delete customer
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <BlockCustomerDialogV2 target={blockTarget} onClose={() => setBlockTarget(null)} onDone={readBlocksAgain} />

      <AlertDialog open={deleting} onOpenChange={(open) => !isDeleting && setDeleting(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{hasRentals ? `${name} can't be deleted` : `Delete ${name}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {hasRentals
                ? `They have ${c.rentals.length} rental${c.rentals.length === 1 ? "" : "s"}, and the rentals and payments would be deleted with them. Set them to Inactive to stop using the account and keep the history.`
                : "This cannot be undone. The customer and all their data will be permanently removed."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>{hasRentals ? "Close" : "Keep them"}</AlertDialogCancel>
            {!hasRentals ? (
              <AlertDialogAction
                variant="destructive"
                disabled={isDeleting}
                onClick={(e) => {
                  e.preventDefault();
                  void runDelete();
                }}
              >
                {isDeleting ? "Deleting…" : "Delete customer"}
              </AlertDialogAction>
            ) : (
              c.account.status !== "Inactive" && (
                <AlertDialogAction onClick={() => set({ status: "Inactive", rejection_reason: null, rejected_at: null })}>
                  Set to Inactive
                </AlertDialogAction>
              )
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
