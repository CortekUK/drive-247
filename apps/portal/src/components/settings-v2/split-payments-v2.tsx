"use client";

/**
 * Settings → Split payments (feat-033, v2 only).
 *
 * The company's two settings: on or off, and the days between payments. Off
 * until the company switches it on itself. The booking site follows them; in
 * New Rental staff start from them and may change them for one rental.
 *
 * It saves by itself: the switch as it flips, the number when Save is pressed
 * (a number is only saved once it is a whole number of days). A view-only
 * person sees the settings and cannot change them.
 */

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { SPLIT_SETTINGS_KEY, useSplitSettings } from "@nw/hooks/use-split-settings";
import { MAX_EVERY_DAYS, MIN_EVERY_DAYS, buildSchedule, cleanEveryDays } from "@nw/lib/split/split-rules";
import { Button } from "@/components/ui-v2/button";
import { Input } from "@/components/ui-v2/input";
import { Switch } from "@/components/ui-v2/switch";
import { SettingsPanel, SettingsRow, SettingsRowAlignProvider } from "@/components/settings-v2/settings-kit";
import { SettingsLoadError, SettingsSectionSkeleton } from "@/components/settings-v2/section-states";
import { useTenant } from "@/contexts/TenantContext";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

/** A 30-day rental at 60 a day, in the company's money: enough to show what the number does. */
function exampleFor(everyDays: number, currency: string): string {
  const money = (cents: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);
  const plan = buildSchedule({
    startDate: "2027-01-01", today: "2027-01-01", days: 30, everyDays, rentalCents: 180_000, taxCents: 0, oneOffCents: 0, depositCents: 0,
  });
  if (!plan.split) return `A 30-day rental is not longer than ${everyDays} days, so it is paid all at once: ${money(180_000)}.`;
  const [first, ...rest] = plan.periods;
  const last = rest[rest.length - 1];
  const same = rest.filter((p) => p.totalCents === first.totalCents).length;
  const tail = last.totalCents !== first.totalCents ? ` and a last one of ${money(last.totalCents)}` : "";
  return `A 30-day rental at ${money(6_000)} a day: ${money(first.totalCents)} at booking, then ${same} more ${same === 1 ? "payment" : "payments"} of ${money(first.totalCents)}${tail}. Each is taken the day before the days it covers.`;
}

export function SplitPaymentsSettingsV2({ canEdit }: { canEdit: boolean }) {
  const { tenant } = useTenant();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const settings = useSplitSettings(tenant?.id);
  const [saving, setSaving] = useState(false);
  // What is typed, as text, so the field can be emptied while typing.
  const [typed, setTyped] = useState("");
  const saved = settings.data;
  useEffect(() => {
    if (saved) setTyped(String(saved.everyDays));
  }, [saved?.everyDays]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!tenant || settings.isPending) return <SettingsSectionSkeleton variant="form" rows={2} label="Loading Split payments" />;
  if (settings.isError || !saved) {
    return <SettingsLoadError thing="Split payments" error={settings.error} onRetry={() => settings.refetch()} retrying={settings.isFetching} />;
  }

  const every = cleanEveryDays(typed);
  const changed = every !== null && every !== saved.everyDays;
  const currency = (tenant as { currency_code?: string | null }).currency_code || "USD";

  const save = async (next: { enabled: boolean; everyDays: number }, done: string) => {
    if (saving) return;
    setSaving(true);
    try {
      // Newer than the generated types.
      const { error } = await (supabase as unknown as { from: (table: string) => any }) // eslint-disable-line @typescript-eslint/no-explicit-any
        .from("tenant_payment_settings")
        .upsert(
          { tenant_id: tenant.id, split_payments_enabled: next.enabled, split_every_days: next.everyDays, updated_at: new Date().toISOString() },
          { onConflict: "tenant_id" },
        );
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: [SPLIT_SETTINGS_KEY, tenant.id] });
      toast({ title: done });
    } catch (cause) {
      console.error("[split-payments] setting not saved:", cause);
      toast({ title: "Not saved", description: "Nothing was changed. Try again.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsRowAlignProvider align="end">
      <fieldset disabled={!canEdit} className="min-w-0">
        <SettingsPanel>
          <SettingsRow
            label="Split payments"
            description="Let a long rental be paid in parts: the first part when it is booked, each later part the day before the days it covers. Customers can still choose to pay everything at once."
          >
            <Switch
              checked={saved.enabled}
              disabled={!canEdit || saving}
              aria-label="Split payments"
              onCheckedChange={(on) => void save({ enabled: on, everyDays: every ?? saved.everyDays }, on ? "Split payments is on" : "Split payments is off")}
            />
          </SettingsRow>
          {saved.enabled ? (
            <SettingsRow
              label="Days between payments"
              htmlFor="split-every-days"
              description={`Only a rental longer than this is split. ${exampleFor(every ?? saved.everyDays, currency)}`}
              note={every === null ? <p className="text-[13px] text-destructive">Type a whole number of days from {MIN_EVERY_DAYS} to {MAX_EVERY_DAYS}.</p> : undefined}
            >
              <Input
                id="split-every-days"
                inputMode="numeric"
                value={typed}
                aria-invalid={every === null}
                onChange={(event) => setTyped(event.target.value.replace(/[^\d]/g, "").slice(0, 3))}
                className="w-20 text-center tabular-nums"
              />
              <span className="text-sm text-muted-foreground">days</span>
              {changed ? (
                <Button size="sm" disabled={saving} onClick={() => void save({ enabled: true, everyDays: every }, `A payment every ${every} ${every === 1 ? "day" : "days"}`)}>
                  {saving ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null}
                  Save
                </Button>
              ) : null}
            </SettingsRow>
          ) : null}
        </SettingsPanel>
      </fieldset>
    </SettingsRowAlignProvider>
  );
}
