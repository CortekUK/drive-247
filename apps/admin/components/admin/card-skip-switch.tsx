'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/sonner';
import { Switch } from '@/components/ui/switch';
import { SettingsRow } from '@/components/admin/settings/settings-kit';

/**
 * feat-021 · "Skip for now" on the signup card step: the one switch.
 *
 * OFF (the default) is today's signup exactly, card page included. ON shows
 * "Skip for now, I'll add it later" under the card form: the person goes
 * straight into their portal on a free trial with no card, the portal and four
 * emails ask for the card, and with no card by the end of the trial the
 * account closes, as today. Neema switches it on (planned Wed 9 Dec 2026).
 *
 * Stored as `admin_settings.card_skip_enabled` on every row, read as "on if any
 * row is on" by `card_skip_enabled()` (the website) and by signup-provision
 * (which refuses a skip while it is off). Turning it off mid-trial changes
 * nothing for people who already skipped: their banner and emails carry on;
 * only new signups lose the link.
 */
export function CardSkipSwitch() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    const { data, error } = await supabase.from('admin_settings').select('card_skip_enabled' as any);
    if (error) {
      setLoadError(error.message);
      return;
    }
    const rows = (data ?? []) as Array<{ card_skip_enabled?: boolean | null }>;
    setEnabled(rows.some((row) => row.card_skip_enabled === true));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (next: boolean) => {
    if (enabled === null || saving) return;
    const previous = enabled;
    setEnabled(next);
    setSaving(true);
    const { data, error } = await supabase
      .from('admin_settings')
      .update({ card_skip_enabled: next, updated_at: new Date().toISOString() } as any)
      .not('id', 'is', null)
      .select('id');
    setSaving(false);
    if (error || !data || data.length === 0) {
      setEnabled(previous);
      toast.error('Could not change "Skip for now"', {
        description: error?.message ?? 'No settings row was updated.',
      });
      return;
    }
    toast.success(next ? '"Skip for now" is on' : '"Skip for now" is off', {
      description: next
        ? 'New signups can skip the card page and add a card later in their portal.'
        : 'New signups add a card before their portal is built, as before.',
    });
  };

  const busy = enabled === null || saving;

  return (
    <SettingsRow
      label={'Let new signups "Skip for now" on the card page'}
      htmlFor="card-skip-enabled"
      description={
        <>
          Shows &ldquo;Skip for now, I&rsquo;ll add it later&rdquo; under the card form. People who skip get their
          portal on a free trial with no card; their booking site shows &ldquo;Opening soon&rdquo; until they add one,
          and the portal and four emails ask for it. With no card by the end of the trial the account closes, as
          today. Turning it off only affects new signups.
          {loadError && <span className="mt-1 block text-destructive">Could not read this setting: {loadError}</span>}
        </>
      }
    >
      {enabled === null && !loadError ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : (
        <Switch
          id="card-skip-enabled"
          aria-label="Let new signups skip the card page"
          checked={enabled === true}
          disabled={busy}
          onCheckedChange={(v) => void toggle(v)}
        />
      )}
    </SettingsRow>
  );
}
