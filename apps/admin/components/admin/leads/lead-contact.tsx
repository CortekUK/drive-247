'use client';

/**
 * Leads (Ghulam, 22 Dec 2026): the two small forms, as Northwind dialogs.
 *
 * AddLeadDialog   someone Bryan met or who called us. They never get the
 *                 automatic messages (lead-contact `add`).
 * LogCallDialog   how a call went and what was said (lead-contact `call`).
 *                 Recorded calls through our own number come later.
 */

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import { Cell, CONTROL } from '@/components/admin/form-grid';
import { AREA, EMAIL_RE, LeadDialog, leadAction } from './lead-dialogs';

export function AddLeadDialog({ open, onOpenChange, onAdded }: { open: boolean; onOpenChange: (o: boolean) => void; onAdded: (leadId: string) => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName('');
      setEmail('');
      setPhone('');
      setNote('');
    }
  }, [open]);

  const add = async () => {
    if (!name.trim()) return toast.error('Type their name');
    if (!EMAIL_RE.test(email.trim())) return toast.error('Type a valid email');
    setBusy(true);
    const r = await leadAction<{ leadId: string }>({ action: 'add', fullName: name, email, phone, note });
    setBusy(false);
    if (!r.ok) return toast.error(r.data.error ?? 'Could not add the lead');
    toast.success(`${name.trim()} added`);
    onOpenChange(false);
    onAdded(r.data.leadId);
  };

  return (
    <LeadDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add a lead"
      line="Someone you met or who called us."
      width="max-w-[520px]"
      footer={
        <>
          <Button variant="ghost" className="ml-auto" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => void add()} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Add lead
          </Button>
        </>
      }
    >
      <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
        <Cell label="Name" required className="sm:col-span-2">
          <input id="a-name" value={name} onChange={(e) => setName(e.target.value)} className={CONTROL} autoFocus />
        </Cell>
        <Cell label="Email" required>
          <input id="a-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={CONTROL} />
        </Cell>
        <Cell label="Phone">
          <input id="a-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className={CONTROL} />
        </Cell>
        <Cell label="Note" className="sm:col-span-2">
          <textarea id="a-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={cn(AREA, 'min-h-[5rem]')} />
        </Cell>
      </div>
    </LeadDialog>
  );
}

export const CALL_OUTCOMES = [
  { value: 'talked', label: 'Talked' },
  { value: 'voicemail', label: 'Voicemail' },
  { value: 'no_answer', label: 'No answer' },
  { value: 'wrong_number', label: 'Wrong number' },
] as const;

export function LogCallDialog({ leadId, open, onOpenChange, onSaved }: { leadId: string; open: boolean; onOpenChange: (o: boolean) => void; onSaved: () => void }) {
  const [outcome, setOutcome] = useState<string>('talked');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setOutcome('talked');
      setNotes('');
    }
  }, [open]);

  const save = async () => {
    setBusy(true);
    const r = await leadAction({ action: 'call', leadId, outcome, notes });
    setBusy(false);
    if (!r.ok) return toast.error(r.data.error ?? 'Could not save the call');
    toast.success('Call saved');
    onOpenChange(false);
    onSaved();
  };

  return (
    <LeadDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Log a call"
      width="max-w-[520px]"
      footer={
        <>
          <Button variant="ghost" className="ml-auto" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => void save()} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Save call
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CALL_OUTCOMES.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => setOutcome(o.value)}
              className={cn(
                'h-11 rounded-xl border text-sm transition-colors',
                outcome === o.value ? 'border-primary/50 bg-primary/[0.07] font-medium text-foreground' : 'border-foreground/15 bg-background text-muted-foreground hover:border-primary/30',
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        <textarea aria-label="Notes" rows={5} placeholder="What they said, what to do next" value={notes} onChange={(e) => setNotes(e.target.value)} className={AREA} />
      </div>
    </LeadDialog>
  );
}
