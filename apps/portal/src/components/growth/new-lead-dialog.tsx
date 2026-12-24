"use client";

import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui-v2/button";
import { Input } from "@/components/ui-v2/input";
import { Label } from "@/components/ui-v2/label";
import { Textarea } from "@/components/ui-v2/textarea";
import { Checkbox } from "@/components/ui-v2/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  PHONE_FORM_DIALOG,
} from "@/components/ui-v2/dialog";
import { cn } from "@/lib/utils";
import type { AddLeadInput } from "./use-growth-board";

type EntryMethod = "phone_call" | "walk_in" | "other";
const ENTRY_METHODS: { value: EntryMethod; label: string }[] = [
  { value: "phone_call", label: "Phone call" },
  { value: "walk_in", label: "Walk-in" },
  { value: "other", label: "Other" },
];

/**
 * Add a lead by hand (spec 05.1-05.6). Two screens, like the portal's other
 * add dialogs: screen 1 is who they are and how they came; screen 2 is a note
 * and the text-consent tick. A phone or an email is required; the name is not.
 */
export function NewLeadDialog({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (input: AddLeadInput) => Promise<void>;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [entryMethod, setEntryMethod] = useState<EntryMethod>("phone_call");
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(1);
      setName("");
      setPhone("");
      setEmail("");
      setEntryMethod("phone_call");
      setNote("");
      setConsent(false);
      setSaving(false);
    }
  }, [open]);

  const hasContact = phone.trim().length > 0 || email.trim().length > 0;

  const submit = async () => {
    if (!hasContact || saving) return;
    setSaving(true);
    try {
      await onCreate({
        name: name.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        entryMethod,
        textsConsent: consent,
        note: note.trim() || null,
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`sm:max-w-[420px] ${PHONE_FORM_DIALOG}`}>
        <DialogHeader>
          <DialogTitle>Add a lead</DialogTitle>
          <DialogDescription>
            {step === 1 ? "Someone who called or walked in. They go into New." : "Anything else worth keeping."}
          </DialogDescription>
        </DialogHeader>

        {step === 1 ? (
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="growth-lead-name">Name</Label>
              <Input id="growth-lead-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={80} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="growth-lead-phone">Phone</Label>
                <Input id="growth-lead-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="growth-lead-email">Email</Label>
                <Input id="growth-lead-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label>How did they come?</Label>
              <div className="grid grid-cols-3 gap-2">
                {ENTRY_METHODS.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setEntryMethod(m.value)}
                    className={cn(
                      "rounded-lg px-2 py-1.5 text-[13px] ring-1 transition-colors",
                      entryMethod === m.value
                        ? "bg-primary/10 text-foreground ring-primary/40"
                        : "bg-background text-muted-foreground ring-foreground/[0.08] hover:bg-muted/60",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            {!hasContact && <p className="text-xs text-muted-foreground">Add a phone or an email so you can reach them.</p>}
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="growth-lead-note">Note</Label>
              <Textarea
                id="growth-lead-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="What did they ask for?"
                className="resize-none"
              />
            </div>
            <label className="flex items-start gap-2.5 rounded-xl bg-muted/40 px-3 py-2.5 text-sm">
              <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
              <span>They agreed to get texts</span>
            </label>
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          {step === 1 ? (
            <>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="button" disabled={!hasContact} onClick={() => setStep(2)}>
                Next
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="ghost" onClick={() => setStep(1)}>
                <ArrowLeft /> Back
              </Button>
              <Button type="button" disabled={!hasContact || saving} onClick={submit}>
                {saving ? "Adding…" : "Add lead"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
