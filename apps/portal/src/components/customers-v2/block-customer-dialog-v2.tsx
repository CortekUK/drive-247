"use client";

/**
 * Block / Unblock, from the button at the end of a row in the Customers list
 * (Ghulam, 23 Dec 2026). One component, two questions:
 *
 *   not blocked   asks for a reason, then blocks (`block_customer`)
 *   blocked       asks "are you sure", then unblocks (`unblock_customer`)
 *
 * Both go through `useCustomerBlockingActions`, the hook the customer's own
 * page uses, so the blocked IDs, the audit log and the messages are the same
 * wherever someone is blocked from.
 *
 * It is mounted once by the page, outside the table, so a click in here never
 * reaches the row underneath (a row click opens the customer).
 */

import { useEffect, useRef, useState } from "react";
import { Ban, Loader2 } from "lucide-react";

import { useCustomerBlockingActions } from "@/hooks/use-customer-blocking";
import { Button } from "@/components/ui-v2/button";
import { Label } from "@/components/ui-v2/label";
import { Textarea } from "@/components/ui-v2/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  PHONE_FORM_DIALOG,
} from "@/components/ui-v2/dialog";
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

export interface BlockTarget {
  id: string;
  name: string;
  is_blocked?: boolean | null;
  license_number?: string | null;
  id_number?: string | null;
}

export function BlockCustomerDialogV2({
  target,
  onClose,
  onDone,
}: {
  target: BlockTarget | null;
  onClose: () => void;
  /** Once they really are blocked or unblocked. The customer page reads itself again. */
  onDone?: () => void;
}) {
  const { blockCustomer, unblockCustomer } = useCustomerBlockingActions();
  const [reason, setReason] = useState("");

  // The name stays on screen while the window fades out.
  const last = useRef<BlockTarget | null>(target);
  if (target) last.current = target;
  const shown = target ?? last.current;

  useEffect(() => {
    if (target) setReason("");
  }, [target]);

  const hasIds = !!(shown?.license_number?.trim() || shown?.id_number?.trim());
  const block = () => {
    if (!target || !reason.trim() || blockCustomer.isPending) return;
    blockCustomer.mutate({ customerId: target.id, reason: reason.trim() }, {
      onSuccess: () => {
        onDone?.();
        onClose();
      },
    });
  };

  return (
    <>
      <Dialog
        open={!!target && !target.is_blocked}
        onOpenChange={(o) => {
          if (!o && !blockCustomer.isPending) onClose();
        }}
      >
        <DialogContent className={`sm:max-w-md ${PHONE_FORM_DIALOG}`} data-tour="block-customer-dialog">
          <DialogHeader>
            <DialogTitle className="pr-8 [overflow-wrap:anywhere]">Block {shown?.name}?</DialogTitle>
            <DialogDescription>
              They can&rsquo;t sign in or book with you until you unblock them, and we&rsquo;ll email them to say so. Rentals already out carry on.
              {hasIds && " Their license or ID number is blocked too, so a new account won’t get around it."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="block-customer-reason">Reason</Label>
            <Textarea
              id="block-customer-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Returned the car damaged and did not pay"
              rows={3}
              maxLength={500}
            />
            <p className="text-xs text-muted-foreground">Only your team sees this. It is not in the email.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose} disabled={blockCustomer.isPending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={block} disabled={!reason.trim() || blockCustomer.isPending}>
              {blockCustomer.isPending ? <Loader2 className="animate-spin" /> : <Ban />}
              Block
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!target && !!target.is_blocked} onOpenChange={(o) => !o && onClose()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="[overflow-wrap:anywhere]">Unblock {shown?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They&rsquo;ll be able to book with you again, and their license and ID come off your blocked IDs.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep blocked</AlertDialogCancel>
            <AlertDialogAction onClick={() => target && unblockCustomer.mutate(target.id, { onSuccess: onDone })}>Unblock</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
