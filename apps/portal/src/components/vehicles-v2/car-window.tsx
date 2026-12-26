"use client";

/** A window over the car page, and the form inside the ones that change something. */

import { useCallback, useState, type ReactNode } from "react";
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
import { cn } from "@/lib/utils";
import { FormProblemsProvider } from "./kit";

export function CarWindow({
  open,
  onClose,
  title,
  note,
  wide,
  tour,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** One line under the title. */
  note?: string;
  wide?: boolean;
  tour: string;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        data-tour={tour}
        className={cn("flex max-h-[86vh] flex-col overflow-hidden", wide ? "sm:max-w-2xl" : "sm:max-w-md", PHONE_SCREEN_DIALOG)}
        onOpenAutoFocus={(e) => {
          // On a phone the first box would open the keyboard over the window.
          if (!window.matchMedia("(pointer: coarse)").matches) return;
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={cn(!note && "sr-only")}>{note ?? `${title} for this car.`}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** The part of a window that scrolls. `-m-1 p-1`: room for outlines, which the scroll box would cut. */
export function WindowBody({ children }: { children: ReactNode }) {
  return <div className="no-scrollbar -m-1 min-h-0 flex-1 space-y-5 overflow-y-auto p-1">{children}</div>;
}

/** Nothing is saved until the button is pressed, and it waits while a box shows a problem. */
export function WindowForm({
  children,
  problem,
  onSave,
  onCancel,
  saveLabel = "Save",
  disabled = false,
}: {
  children: ReactNode;
  problem?: string | null;
  onSave: () => void;
  onCancel: () => void;
  saveLabel?: string;
  disabled?: boolean;
}) {
  const [held, setHeld] = useState<Record<string, string>>({});
  const report = useCallback((id: string, p: string | null) => {
    setHeld((h) => {
      if ((h[id] ?? null) === p) return h;
      const next = { ...h };
      if (p) next[id] = p;
      else delete next[id];
      return next;
    });
  }, []);

  return (
    <form
      noValidate
      className="flex min-h-0 flex-1 flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <FormProblemsProvider value={report}>
        <WindowBody>{children}</WindowBody>
      </FormProblemsProvider>
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={disabled || Object.keys(held).length > 0}>
          {saveLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
