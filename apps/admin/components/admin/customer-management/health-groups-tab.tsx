'use client';

/**
 * feat-009 · Customer health in three groups (Bryan's document, item 1).
 *
 *   Fully operational · Incomplete · Trial stage  (+ At risk across the first two)
 *
 * Health is the six-item checklist from lib/customer-health/groups.ts, not a colour. The Trial
 * stage tab reads the same rows as the Signups list (admin_signups), so it includes people who
 * stopped at the card step, and adds days left and whether the onboarding call is booked.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, RefreshCw, X } from 'lucide-react';

import { cn } from '@/lib/utils';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PAGE_DESCRIPTION, PAGE_HEADER, PAGE_HEADER_TEXT, PAGE_TITLE } from '@/components/admin/header-buttons';
import { CHECK_KEYS, CHECK_LABEL, MISSING_LABEL, periodMetrics, trialDaysLeft } from '@/lib/customer-health/groups';
import { loadGroupedTenants, type GroupedTenant } from '@/lib/customer-health/load';

interface TrialRow {
  auth_user_id: string | null;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  city_state: string | null;
  fleet_size: string | null;
  heard_about: string | null;
  heard_about_other: string | null;
  plan_id: string | null;
  company_name: string | null;
  tenant_id: string | null;
  subscription_status: string | null;
  trial_end: string | null;
  signed_up_at: string;
  exit_offer_seen_at: string | null;
}

const PLAN_LABEL: Record<string, string> = { starter_2: 'Starter', growth_2: 'Growth', scale_2: 'Scale' };

/** feat-011 (item 10): the milestones recorded in tenant_activity_events, in the order a company usually reaches them. */
const MILESTONES: Array<{ key: string; label: string }> = [
  { key: 'first_login', label: 'First login' },
  { key: 'car_added', label: 'Car added' },
  { key: 'site_published', label: 'Site published' },
  { key: 'stripe_connected', label: 'Stripe connected' },
  { key: 'bonzah_submitted', label: 'Bonzah submitted' },
  { key: 'first_booking', label: 'First booking' },
];
type Activity = Map<string, Map<string, string>>;

function Milestones({ done }: { done: Map<string, string> | undefined }) {
  return (
    <span className="flex flex-wrap gap-1">
      {MILESTONES.map((m) => {
        const at = done?.get(m.key);
        return (
          <span key={m.key} title={at ? `${m.label}: ${shortDate(at)}` : `${m.label}: not yet`}
            className={cn('rounded-full px-1.5 py-0.5 text-[10px] leading-none', at ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-muted text-muted-foreground')}>
            {m.label}
          </span>
        );
      })}
    </span>
  );
}

function ago(days: number | null, over = 180): string {
  if (days === null) return `over ${over} days`;
  if (days === 0) return 'today';
  return `${days}d ago`;
}
function shortDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

function Checklist({ g }: { g: GroupedTenant['grouped'] }) {
  return (
    <span className="flex flex-wrap items-center gap-1" title={CHECK_KEYS.map((k) => `${g.checks[k] ? '✓' : '✗'} ${CHECK_LABEL[k]}`).join('\n')}>
      <span className={cn('tabular-nums font-medium', g.passed === 6 ? 'text-emerald-600' : g.passed >= 4 ? 'text-amber-600' : 'text-destructive')}>{g.passed}/6</span>
      {CHECK_KEYS.map((k) => (g.checks[k]
        ? <Check key={k} className="size-3.5 text-emerald-600" aria-label={CHECK_LABEL[k]} />
        : <X key={k} className="size-3.5 text-destructive" aria-label={MISSING_LABEL[k]} />))}
    </span>
  );
}

export function HealthGroupsTab() {
  const [rows, setRows] = useState<GroupedTenant[]>([]);
  const [trial, setTrial] = useState<TrialRow[]>([]);
  const [calls, setCalls] = useState<Map<string, string | null>>(new Map());
  const [activity, setActivity] = useState<Activity>(new Map());
  // feat-018 (Bryan's item 3): renters the vehicle finder sent each company in the last 30 days.
  const [finderClicks, setFinderClicks] = useState<Map<string, number>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const db = supabase as any;
      const [grouped, signups, callRows, events, clicks] = await Promise.all([
        loadGroupedTenants(),
        db.rpc('admin_signups'),
        db.from('tenant_onboarding_calls').select('tenant_id, call_booked_at, call_scheduled_for, call_cancelled_at'),
        db.from('tenant_activity_events').select('tenant_id, event, occurred_at'),
        db.from('finder_clicks').select('tenant_id').gte('clicked_at', new Date(Date.now() - 30 * 86_400_000).toISOString()),
      ]);
      const fc = new Map<string, number>();
      for (const c of (clicks.data ?? []) as { tenant_id: string }[]) fc.set(c.tenant_id, (fc.get(c.tenant_id) ?? 0) + 1);
      setFinderClicks(fc);
      if (signups.error) throw new Error(signups.error.message);
      setRows(grouped.filter((r) => r.tenant.tenant_type !== 'test' && r.tenant.status === 'active'));
      setTrial((signups.data ?? []) as TrialRow[]);
      const act: Activity = new Map();
      for (const e of (events.data ?? []) as { tenant_id: string; event: string; occurred_at: string }[]) {
        (act.get(e.tenant_id) ?? act.set(e.tenant_id, new Map()).get(e.tenant_id)!).set(e.event, e.occurred_at);
      }
      setActivity(act);
      setCalls(new Map(((callRows.data ?? []) as any[]).map((c) => [c.tenant_id, c.call_cancelled_at ? null : c.call_scheduled_for ?? c.call_booked_at])));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const now = new Date();
  const operational = useMemo(() => rows.filter((r) => r.grouped.group === 'operational').sort((a, b) => a.grouped.passed - b.grouped.passed), [rows]);
  const incomplete = useMemo(() => rows.filter((r) => r.grouped.group === 'incomplete').sort((a, b) => b.grouped.missingSetup.length - a.grouped.missingSetup.length), [rows]);
  const atRisk = useMemo(() => [...operational, ...incomplete].filter((r) => r.grouped.atRisk), [operational, incomplete]);
  // Trial stage: on the free trial, or an account that stopped at the card step. Leads with no account are on Signups.
  const trialRows = useMemo(() => trial
    .filter((t) => t.subscription_status === 'trialing' || (t.auth_user_id && !t.subscription_status))
    .sort((a, b) => (b.signed_up_at > a.signed_up_at ? 1 : -1)), [trial]);
  const metrics = useMemo(() => periodMetrics([...operational, ...incomplete].map((r) => r.grouped)), [operational, incomplete]);

  const companyCell = (r: GroupedTenant) => (
    <div className="min-w-0">
      <p className="truncate font-medium">{r.tenant.company_name ?? r.tenant.slug ?? '—'}</p>
      <p className="truncate text-xs text-muted-foreground">{r.tenant.slug}</p>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between', PAGE_HEADER)}>
        <div className={PAGE_HEADER_TEXT}>
          <h1 className={cn('text-2xl sm:text-3xl font-bold tracking-tight', PAGE_TITLE)}>Companies by stage</h1>
          <p className={cn('text-sm text-muted-foreground', PAGE_DESCRIPTION)}>
            Health is a checklist: site published, a car, Stripe, Bonzah, a booking in 30 days, a login in 14 days.
          </p>
        </div>
        <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => void load()}>
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} /> Refresh
        </Button>
      </div>

      {error ? (
        <Card><CardHeader><CardTitle>Could not load companies</CardTitle><CardDescription>{error}</CardDescription></CardHeader></Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {(['d30', 'd60', 'd90'] as const).map((k) => (
              <Card key={k}>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">Last {k.slice(1)} days</p>
                  {loading ? <Skeleton className="mt-2 h-7 w-24" /> : (
                    <>
                      <p className="mt-1 text-2xl font-bold tabular-nums">{metrics.bookings[k]} <span className="text-sm font-normal text-muted-foreground">bookings</span></p>
                      <p className="text-xs text-muted-foreground tabular-nums">{metrics.companiesWithBookings[k]} of {operational.length + incomplete.length} companies past their trial had a booking</p>
                    </>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          <Tabs defaultValue="operational">
            <TabsList className="flex-wrap">
              <TabsTrigger value="operational">Fully operational · {operational.length}</TabsTrigger>
              <TabsTrigger value="incomplete">Incomplete · {incomplete.length}</TabsTrigger>
              <TabsTrigger value="trial">Trial stage · {trialRows.length}</TabsTrigger>
              <TabsTrigger value="risk" className={cn(atRisk.length > 0 && 'text-destructive')}>At risk · {atRisk.length}</TabsTrigger>
            </TabsList>

            {loading ? <Skeleton className="mt-4 h-64 w-full" /> : (
              <>
                <TabsContent value="operational">
                  <Card><CardContent className="overflow-x-auto p-0">
                    <Table>
                      <TableHeader><TableRow>
                        <TableHead>Company</TableHead><TableHead>Health</TableHead><TableHead>Last rental</TableHead>
                        <TableHead>Gaps between rentals</TableHead><TableHead>Last login</TableHead><TableHead className="text-right">30 / 60 / 90 days</TableHead><TableHead className="text-right">Sent by the finder (30d)</TableHead>
                      </TableRow></TableHeader>
                      <TableBody>
                        {operational.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">No fully operational companies yet.</TableCell></TableRow>}
                        {operational.map((r) => (
                          <TableRow key={r.tenant.id}>
                            <TableCell>{companyCell(r)}</TableCell>
                            <TableCell><Checklist g={r.grouped} /></TableCell>
                            <TableCell className={cn(r.grouped.daysSinceLastRental === null || r.grouped.daysSinceLastRental > 30 ? 'text-destructive' : '')}>{ago(r.grouped.daysSinceLastRental)}</TableCell>
                            <TableCell className="text-xs">{r.grouped.longestGapDays === null ? '—' : `longest ${r.grouped.longestGapDays}d${r.grouped.averageGapDays !== null ? ` · average ${r.grouped.averageGapDays}d` : ''}`}</TableCell>
                            <TableCell className={cn(!r.grouped.checks.login && 'text-destructive')}>{ago(r.grouped.daysSinceLastLogin, 90)}</TableCell>
                            <TableCell className="text-right tabular-nums">{r.grouped.rentals30} / {r.grouped.rentals60} / {r.grouped.rentals90}</TableCell>
                            <TableCell className="text-right tabular-nums">{finderClicks.get(r.tenant.id) ?? 0}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent></Card>
                </TabsContent>

                <TabsContent value="incomplete">
                  <Card><CardContent className="overflow-x-auto p-0">
                    <Table>
                      <TableHeader><TableRow>
                        <TableHead>Company</TableHead><TableHead>What&apos;s missing</TableHead><TableHead>Health</TableHead><TableHead>Activity</TableHead><TableHead>Last login</TableHead><TableHead>Subscription</TableHead>
                      </TableRow></TableHeader>
                      <TableBody>
                        {incomplete.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">Nobody is half set up.</TableCell></TableRow>}
                        {incomplete.map((r) => (
                          <TableRow key={r.tenant.id}>
                            <TableCell>{companyCell(r)}</TableCell>
                            <TableCell><div className="flex flex-wrap gap-1">{r.grouped.missingSetup.map((k) => (
                              <span key={k} className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs text-destructive">{MISSING_LABEL[k]}</span>))}</div></TableCell>
                            <TableCell><Checklist g={r.grouped} /></TableCell>
                            <TableCell><Milestones done={activity.get(r.tenant.id)} /></TableCell>
                            <TableCell>{ago(r.grouped.daysSinceLastLogin, 90)}</TableCell>
                            <TableCell className="text-xs">{r.health.parts.payment.label}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent></Card>
                </TabsContent>

                <TabsContent value="trial">
                  <Card><CardContent className="overflow-x-auto p-0">
                    <Table>
                      <TableHeader><TableRow>
                        <TableHead>Name</TableHead><TableHead>Business</TableHead><TableHead>Where</TableHead><TableHead>Fleet</TableHead>
                        <TableHead>Heard about us</TableHead><TableHead>Plan</TableHead><TableHead>Card</TableHead><TableHead>Trial ends</TableHead>
                        <TableHead>Days left</TableHead><TableHead>Call booked</TableHead><TableHead>Saw exit offer</TableHead><TableHead>Activity</TableHead>
                      </TableRow></TableHeader>
                      <TableBody>
                        {trialRows.length === 0 && <TableRow><TableCell colSpan={12} className="text-center text-muted-foreground">Nobody on a trial right now.</TableCell></TableRow>}
                        {trialRows.map((t) => {
                          const card = !!t.subscription_status;
                          const left = trialDaysLeft(t.trial_end, now);
                          const call = t.tenant_id ? calls.get(t.tenant_id) : undefined;
                          return (
                            <TableRow key={t.auth_user_id ?? t.email ?? t.signed_up_at}>
                              <TableCell><p className="font-medium">{t.full_name ?? '—'}</p><p className="text-xs text-muted-foreground">{t.email}{t.phone ? ` · ${t.phone}` : ''}</p></TableCell>
                              <TableCell>{t.company_name ?? '—'}</TableCell>
                              <TableCell className="text-xs">{t.city_state ?? '—'}</TableCell>
                              <TableCell className="text-xs">{t.fleet_size ?? '—'}</TableCell>
                              <TableCell className="text-xs">{t.heard_about === 'other' ? t.heard_about_other ?? 'Other' : t.heard_about ?? '—'}</TableCell>
                              <TableCell className="text-xs">{t.plan_id ? PLAN_LABEL[t.plan_id] ?? t.plan_id : '—'}</TableCell>
                              <TableCell>{card ? <span className="text-emerald-600">Yes</span> : <span className="text-amber-600">No · stopped at card</span>}</TableCell>
                              <TableCell className="text-xs">{shortDate(t.trial_end)}</TableCell>
                              <TableCell className={cn('tabular-nums', left !== null && left <= 3 && 'text-destructive')}>{left ?? '—'}</TableCell>
                              <TableCell className="text-xs">{call ? <span className="text-emerald-600">Yes · {shortDate(call)}</span> : 'No'}</TableCell>
                              <TableCell className="text-xs">{t.exit_offer_seen_at ? 'Yes' : 'No'}</TableCell>
                              <TableCell>{t.tenant_id ? <Milestones done={activity.get(t.tenant_id)} /> : <span className="text-xs text-muted-foreground">No account yet</span>}</TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </CardContent></Card>
                </TabsContent>

                <TabsContent value="risk">
                  <Card><CardContent className="overflow-x-auto p-0">
                    <Table>
                      <TableHeader><TableRow><TableHead>Company</TableHead><TableHead>Why</TableHead><TableHead>Next payment</TableHead><TableHead>Health</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {atRisk.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Nobody looks likely to cancel.</TableCell></TableRow>}
                        {atRisk.map((r) => (
                          <TableRow key={r.tenant.id}>
                            <TableCell>{companyCell(r)}</TableCell>
                            <TableCell><div className="flex flex-col gap-0.5 text-xs text-destructive">{r.grouped.riskReasons.map((x) => (
                              <span key={x} className="inline-flex items-center gap-1"><AlertTriangle className="size-3" />{x}</span>))}</div></TableCell>
                            <TableCell className="text-xs">{shortDate(r.nextPaymentAt)}</TableCell>
                            <TableCell><Checklist g={r.grouped} /></TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent></Card>
                </TabsContent>
              </>
            )}
          </Tabs>
        </>
      )}
    </div>
  );
}
