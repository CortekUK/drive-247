'use client';

/**
 * feat-016 · Team accounts (Bryan's document, item 9).
 *
 * The addresses that are the team's own. A signup from one runs on Stripe test mode (no real card is
 * charged), its company is a test company, and it is hidden from the Signups list unless shown. A rule
 * is '@domain' (everyone there) or one full address.
 */

import { useState } from 'react';
import { X } from 'lucide-react';

import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { matchesTeam } from '@/lib/team-email';

export { matchesTeam };

export function TeamAccountsCard({ patterns, onChange }: { patterns: string[]; onChange: () => void }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const db = supabase as any;

  const add = async () => {
    const p = value.trim().toLowerCase();
    if (!/^@[a-z0-9.-]+\.[a-z]{2,}$/.test(p) && !/^[^@\s]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(p)) {
      toast.error('Type @domain.com or one full email address');
      return;
    }
    setBusy(true);
    const { error } = await db.from('team_email_rules').insert({ pattern: p });
    setBusy(false);
    if (error) {
      toast.error(error.code === '23505' ? 'Already on the list' : error.message);
      return;
    }
    setValue('');
    onChange();
  };
  const remove = async (p: string) => {
    const { error } = await db.from('team_email_rules').delete().eq('pattern', p);
    if (error) toast.error(error.message);
    onChange();
  };

  return (
    <div className="space-y-2 rounded-xl border p-3">
      <p className="text-sm font-medium">Team accounts</p>
      <p className="text-xs text-muted-foreground">
        A signup from these addresses runs on Stripe test mode (no real card is charged), becomes a test company, and is left out of reports.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {patterns.map((p) => (
          <span key={p} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs">
            {p}
            <button type="button" aria-label={`Remove ${p}`} onClick={() => void remove(p)} className="text-muted-foreground hover:text-foreground"><X className="size-3" /></button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="@cortek.uk or name@gmail.com" className="h-8 max-w-xs text-sm" />
        <Button size="sm" variant="outline" disabled={busy || !value.trim()} onClick={() => void add()}>Add</Button>
      </div>
    </div>
  );
}
