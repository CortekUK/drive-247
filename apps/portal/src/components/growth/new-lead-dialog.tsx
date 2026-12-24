"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui-v2/button";
import { Input } from "@/components/ui-v2/input";
import { Label } from "@/components/ui-v2/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, PHONE_FORM_DIALOG } from "@/components/ui-v2/dialog";
import { uid, type Lead, type Stage } from "./growth-store";

/** A lead typed in by hand: a walk-in, a call, a message. */
export function NewLeadDialog({
  stage,
  onOpenChange,
  onCreate,
}: {
  stage: Stage | null;
  onOpenChange: (open: boolean) => void;
  onCreate: (lead: Lead) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    if (stage) {
      setName("");
      setPhone("");
      setEmail("");
    }
  }, [stage]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stage || !name.trim()) return;
    onCreate({
      id: uid(),
      stageId: stage.id,
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      source: "manual",
      campaign: "",
      formName: "",
      createdAt: new Date().toISOString(),
      answers: [],
      notes: [],
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={!!stage} onOpenChange={onOpenChange}>
      <DialogContent className={`sm:max-w-[400px] ${PHONE_FORM_DIALOG}`}>
        <form onSubmit={submit} className="grid gap-6">
          <DialogHeader>
            <DialogTitle>New lead</DialogTitle>
            <DialogDescription>Goes into {stage?.name ?? "this stage"}.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="growth-lead-name">Name</Label>
              <Input id="growth-lead-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={80} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="growth-lead-phone">Phone</Label>
              <Input id="growth-lead-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="growth-lead-email">Email</Label>
              <Input id="growth-lead-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim()}>
              Add lead
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
