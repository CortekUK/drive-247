"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Mail, MessageSquare, Plus, Send, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui-v2/dialog";
import { Button } from "@/components/ui-v2/button";
import { Switch } from "@/components/ui-v2/switch";
import { Input } from "@/components/ui-v2/input";
import { Textarea } from "@/components/ui-v2/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui-v2/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui-v2/dropdown-menu";
import { cn } from "@/lib/utils";
import { useStageAutomations, type StageStep, type StepChannel } from "./use-stage-automations";
import { GROWTH_MERGE_FIELDS, growthFill, growthMergeValues, smsSegments } from "./growth-merge";

/** The follow-ups for one column (feat-035 Part 3). Mail icon on the column opens it. */
export function StageAutomationsDialog({
  stageId, stageName, automationsOn, canEdit, open, onOpenChange,
}: {
  stageId: string | null; stageName: string; automationsOn: boolean; canEdit: boolean;
  open: boolean; onOpenChange: (o: boolean) => void;
}) {
  const auto = useStageAutomations(stageId);
  const [on, setOn] = useState(automationsOn);
  const [steps, setSteps] = useState<StageStep[]>([]);

  useEffect(() => { setOn(automationsOn); }, [automationsOn, open]);
  useEffect(() => { if (open) setSteps(auto.steps); }, [open, auto.steps]);

  const preview = growthMergeValues({ name: "Jordan Lee", company: "your company", bookingLink: "https://you.drive-247.com" });

  const update = (i: number, patch: Partial<StageStep>) =>
    setSteps((s) => s.map((st, j) => (j === i ? { ...st, ...patch } : st)));
  const remove = (i: number) => setSteps((s) => s.filter((_, j) => j !== i).map((st, j) => ({ ...st, position: j })));
  const add = () => setSteps((s) => s.length >= 5 ? s : [...s, { position: s.length, wait_minutes: s.length === 0 ? 0 : 1440, channel: "email", subject: "", body: "", enabled: true }]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Follow-ups · {stageName}</DialogTitle>
        </DialogHeader>

        <div className="flex items-center justify-between rounded-xl bg-muted/40 px-4 py-3">
          <div>
            <p className="text-sm font-medium">Send follow-ups automatically</p>
            <p className="text-xs text-muted-foreground">When a card enters this column, the steps below go out in order.</p>
          </div>
          <Switch checked={on} disabled={!canEdit}
            onCheckedChange={(v) => { setOn(v); auto.setAutomation.mutate(v); }} />
        </div>

        <div className={cn("space-y-3 max-h-[52vh] overflow-y-auto pr-1", !on && "opacity-60")}>
          {steps.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No steps yet. Add one below.</p>}
          {steps.map((step, i) => (
            <StepEditor key={i} index={i} step={step} canEdit={canEdit} preview={preview}
              onChange={(p) => update(i, p)} onRemove={() => remove(i)}
              onTest={() => auto.test.mutate({ channel: step.channel, subject: step.subject, body: step.body })} />
          ))}
          {canEdit && steps.length < 5 && (
            <Button variant="outline" size="sm" className="gap-2" onClick={add}><Plus className="size-4" /> Add step</Button>
          )}
          {steps.length >= 5 && <p className="text-xs text-muted-foreground">A column can hold up to five steps.</p>}
        </div>

        {canEdit && (
          <div className="flex justify-end gap-2 border-t border-foreground/[0.06] pt-4">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Close</Button>
            <Button disabled={auto.save.isPending} onClick={() => auto.save.mutate(steps.map((s, j) => ({ ...s, position: j })))}>Save steps</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function minutesToParts(m: number): { v: number; unit: "minutes" | "hours" | "days" } {
  if (m > 0 && m % 1440 === 0) return { v: m / 1440, unit: "days" };
  if (m > 0 && m % 60 === 0) return { v: m / 60, unit: "hours" };
  return { v: m, unit: "minutes" };
}
function partsToMinutes(v: number, unit: "minutes" | "hours" | "days"): number {
  const n = Math.max(0, Math.floor(v || 0));
  return unit === "days" ? n * 1440 : unit === "hours" ? n * 60 : n;
}

function StepEditor({
  index, step, canEdit, preview, onChange, onRemove, onTest,
}: {
  index: number; step: StageStep; canEdit: boolean; preview: Record<string, string>;
  onChange: (p: Partial<StageStep>) => void; onRemove: () => void; onTest: () => void;
}) {
  const parts = minutesToParts(step.wait_minutes);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const seg = useMemo(() => smsSegments(growthFill(step.body, preview)), [step.body, preview]);

  const insertToken = (token: string) => {
    const el = bodyRef.current;
    const ins = `{{${token}}}`;
    if (!el) { onChange({ body: step.body + ins }); return; }
    const start = el.selectionStart ?? step.body.length;
    const end = el.selectionEnd ?? step.body.length;
    onChange({ body: step.body.slice(0, start) + ins + step.body.slice(end) });
  };

  return (
    <div className="rounded-xl ring-1 ring-foreground/[0.07] p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-muted-foreground">Step {index + 1}</span>
        <div className="flex items-center gap-1">
          <Switch checked={step.enabled} disabled={!canEdit} onCheckedChange={(v) => onChange({ enabled: v })} />
          {canEdit && <Button variant="ghost" size="icon" className="size-7 text-destructive" onClick={onRemove}><Trash2 className="size-3.5" /></Button>}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {/* editor */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Wait</span>
            <Input type="number" min={0} className="h-8 w-16" disabled={!canEdit} value={parts.v}
              onChange={(e) => onChange({ wait_minutes: partsToMinutes(Number(e.target.value), parts.unit) })} />
            <Select disabled={!canEdit} value={parts.unit} onValueChange={(u) => onChange({ wait_minutes: partsToMinutes(parts.v, u as "minutes" | "hours" | "days") })}>
              <SelectTrigger className="h-8 w-28"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="minutes">minutes</SelectItem>
                <SelectItem value="hours">hours</SelectItem>
                <SelectItem value="days">days</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex gap-1">
            {(["email", "sms"] as StepChannel[]).map((c) => (
              <button key={c} type="button" disabled={!canEdit} onClick={() => onChange({ channel: c })}
                className={cn("flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-xs font-medium",
                  step.channel === c ? "border-primary bg-primary/5 text-primary" : "border-foreground/10 text-muted-foreground")}>
                {c === "email" ? <Mail className="size-3.5" /> : <MessageSquare className="size-3.5" />}
                {c === "email" ? "Email" : "Text"}
              </button>
            ))}
          </div>

          {step.channel === "email" && (
            <Input placeholder="Subject" className="h-8" disabled={!canEdit} value={step.subject ?? ""} onChange={(e) => onChange({ subject: e.target.value })} />
          )}

          <Textarea ref={bodyRef} rows={5} placeholder="Write your message…" disabled={!canEdit}
            value={step.body} onChange={(e) => onChange({ body: e.target.value })} />

          <div className="flex items-center justify-between">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-7 text-xs" disabled={!canEdit}>Insert field</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {GROWTH_MERGE_FIELDS.map((f) => (
                  <DropdownMenuItem key={f.token} onSelect={() => insertToken(f.token)}>{f.label}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="flex items-center gap-2">
              {step.channel === "sms" && <span className="text-[11px] text-muted-foreground">{seg.chars} chars · {seg.segments} text{seg.segments === 1 ? "" : "s"}</span>}
              {canEdit && <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={onTest}><Send className="size-3" /> Test</Button>}
            </div>
          </div>
        </div>

        {/* live preview */}
        <div className="rounded-lg bg-muted/40 p-3">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Preview</p>
          {step.channel === "email" && step.subject && <p className="mb-1 text-sm font-medium">{growthFill(step.subject, preview)}</p>}
          <p className="whitespace-pre-wrap text-sm text-foreground/80">{growthFill(step.body, preview) || "…"}</p>
        </div>
      </div>
    </div>
  );
}
