"use client";

/** The three windows over the customer page: Verification, Activity and Change status. */

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui-v2/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  PHONE_SCREEN_DIALOG,
} from "@/components/ui-v2/dialog";
import { Label } from "@/components/ui-v2/label";
import { Textarea } from "@/components/ui-v2/textarea";
import { RULE_MESSAGES, validRejection } from "@/lib/customer-rules";
import { cn } from "@/lib/utils";
import type { CustomerWindow, SetCustomer } from "./customer-view";
import { OptionCard, Timeline, fmtDate, type Drift } from "./kit";
import { SectionVerification } from "./section-verification";
import type { Account, CustomerRecord } from "./types";

export function CustomerWindows({
  open,
  onClose,
  onTextPermission,
  c,
  set,
  canEdit,
  verifyDrift,
}: {
  open: CustomerWindow | null;
  onClose: () => void;
  /** Goes to the text message permission, under More details. */
  onTextPermission: () => void;
  c: CustomerRecord;
  set: SetCustomer;
  canEdit: boolean;
  verifyDrift: Drift[];
}) {
  return (
    <>
      <Shell open={open === "verification"} onClose={onClose} title="Verification" wide tour="customer-verification-window">
        <SectionVerification c={c} canEdit={canEdit} drift={verifyDrift} onTextPermission={onTextPermission} />
      </Shell>
      {/* What happened, newest first. Their bookings are the Rentals tab. */}
      <Shell open={open === "activity"} onClose={onClose} title="Activity" tour="customer-activity-window">
        {c.events.length > 0 ? (
          <Timeline steps={[...c.events].reverse().map((e) => ({ ...e, at: e.at ? fmtDate(e.at) : undefined }))} />
        ) : (
          <p className="text-sm text-muted-foreground">Nothing has happened yet.</p>
        )}
      </Shell>
      <Shell open={open === "status" && canEdit} onClose={onClose} title="Change status" tour="customer-status-window">
        <StatusForm c={c} set={set} onClose={onClose} />
      </Shell>
    </>
  );
}

function Shell({
  open,
  onClose,
  title,
  wide,
  tour,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  wide?: boolean;
  tour: string;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        data-tour={tour}
        className={cn("flex max-h-[86vh] flex-col overflow-hidden", wide ? "sm:max-w-2xl" : "sm:max-w-md", PHONE_SCREEN_DIALOG)}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">{title} of this customer.</DialogDescription>
        </DialogHeader>
        {/* `-m-1 p-1`: room for the cards' outlines, which the scroll box would cut. */}
        <div className="no-scrollbar -m-1 min-h-0 flex-1 space-y-5 overflow-y-auto p-1">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

const STATUSES: { value: Account["status"]; hint: string }[] = [
  { value: "Active", hint: "Can book and rent" },
  { value: "Inactive", hint: "Not in use. Their history stays" },
  { value: "Rejected", hint: "Turned down, with a reason" },
];

/** Rejected never saves without a reason (spec 02.6). */
function StatusForm({ c, set, onClose }: { c: CustomerRecord; set: SetCustomer; onClose: () => void }) {
  const [status, setStatus] = useState(c.account.status);
  const [reason, setReason] = useState(c.account.rejection?.reason ?? "");
  const ok = validRejection(status, reason);

  const save = () => {
    if (!ok) return;
    if (status !== "Rejected") {
      if (status !== c.account.status) set({ status, rejection_reason: null, rejected_at: null });
    } else if (c.account.status !== "Rejected") {
      set({ status, rejection_reason: reason.trim(), rejected_at: new Date().toISOString() });
    } else if (reason.trim() !== (c.account.rejection?.reason ?? "")) {
      set({ rejection_reason: reason.trim() });
    }
    onClose();
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2.5">
        {STATUSES.map((s) => (
          <OptionCard key={s.value} selected={status === s.value} onClick={() => setStatus(s.value)} title={s.value} subtitle={s.hint} />
        ))}
      </div>
      {status === "Rejected" && (
        <div className="grid gap-2">
          <Label htmlFor="reject-reason">Reason</Label>
          <Textarea id="reject-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          <p className={cn("text-xs", ok ? "text-muted-foreground" : "text-destructive")}>
            {ok ? "Only your staff see this." : RULE_MESSAGES.rejection}
          </p>
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!ok} onClick={save}>
          Save
        </Button>
      </DialogFooter>
    </div>
  );
}
