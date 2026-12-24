"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui-v2/button";
import { Input } from "@/components/ui-v2/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui-v2/dialog";
import { cn } from "@/lib/utils";
import { LOST_REASONS, type LostReason } from "./use-growth-board";

/**
 * Why a lead was lost (spec 06.1-06.4). Opens when a card is dragged onto Lost
 * or "Mark lost" is pressed. Cancel saves nothing and the caller returns the
 * card to where it was.
 */
export function LostReasonDialog({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: LostReason, note: string | null) => void;
}) {
  const [reason, setReason] = useState<LostReason | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) {
      setReason(null);
      setNote("");
    }
  }, [open]);

  const canSave = !!reason && (reason !== "other" || note.trim().length > 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle>Why was this lead lost?</DialogTitle>
          <DialogDescription>This helps you see what is costing you leads.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {LOST_REASONS.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setReason(r.value)}
              className={cn(
                "flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm ring-1 transition-colors",
                reason === r.value
                  ? "bg-primary/10 text-foreground ring-primary/40"
                  : "bg-background text-foreground ring-foreground/[0.08] hover:bg-muted/60",
              )}
            >
              {r.label}
              {reason === r.value && <span className="size-1.5 rounded-full bg-primary" />}
            </button>
          ))}
          {reason === "other" && (
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="A short note"
              maxLength={200}
              autoFocus
              className="mt-1"
            />
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!canSave}
            onClick={() => reason && onConfirm(reason, reason === "other" ? note.trim() : null)}
          >
            Mark lost
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
