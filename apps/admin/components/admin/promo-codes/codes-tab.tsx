'use client';

import { HEADER_ACTIONS, HEADER_PRIMARY, HeaderIconButton } from '@/components/admin/header-buttons';
import { EmptyState, NoMatchState } from '@/components/admin/empty-state';
import { PromotionsEmptyArt } from '@/components/admin/illustrations/scenes/promotions';
import { useCallback, useEffect, useState } from 'react';
import { easternDateLabel, easternEndOfDayIso, easternYmd } from '@/lib/eastern-time';
import { Loader2, Pencil, Plus, Power, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/sonner';
import { FilterChip, FilterSearch, FilterSection, FilterShell } from '@/components/admin/filter-primitives';
import { FilterReveal } from '@/components/admin/overview-flip';
import { money, promoApi, type PromoCode } from './api';
import { TermsFields, draftFromTerms, termsFromDraft, type TermsDraft } from './shared';

type Status = 'all' | 'active' | 'inactive' | 'superseded';

/**
 * Drive247's own campaign codes (LAUNCH50 and the like). Operators' referral
 * codes are a list of their own — see the Referral Links tab.
 */
export function CodesTab({ canEdit }: { canEdit: boolean }) {
  const [codes, setCodes] = useState<PromoCode[]>([]);
  // Plan names for the "Plans:" line, so it reads "Starter · $129", not the
  // internal key "starter_2" (found in the admin recheck, 4 Dec).
  const [planNames, setPlanNames] = useState<Record<string, string>>({});
  useEffect(() => {
    promoApi<{ plans: Array<{ plan_key: string; name: string; amount_cents: number }> }>('list_signup_plans')
      .then(r => setPlanNames(Object.fromEntries((r.plans ?? []).map(p => [p.plan_key, `${p.name} · $${(p.amount_cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`]))))
      .catch(() => setPlanNames({}));
  }, []);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<Status>('active');
  const [search, setSearch] = useState('');
  /* Whether the filter panel is showing. Filters start hidden. */
  const [filtersOpen, setFiltersOpen] = useState(false);
  /* 'active' is the default view, so it is not counted as a narrowing. */
  const activeFilterCount = (status !== 'active' ? 1 : 0) + (search.trim() ? 1 : 0);
  const [editing, setEditing] = useState<PromoCode | 'new' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await promoApi<{ codes: PromoCode[] }>('list', {
        kind: 'campaign',
        ...(status !== 'all' ? { status } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      setCodes(res.codes);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [status, search]);

  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const toggle = async (c: PromoCode) => {
    setBusyId(c.id);
    try {
      await promoApi('set_status', { id: c.id, status: c.status === 'active' ? 'inactive' : 'active' });
      toast.success(c.status === 'active' ? `${c.code} switched off` : `${c.code} switched on`);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search with the toggle inside it, and the status choices behind it —
          the same surface every list in this app now uses. The pair used to sit
          here permanently as two labelled controls. */}
      <div className="flex flex-wrap items-center gap-3">
        <FilterSearch
        scopeLabel="Campaign codes"
          value={search}
          onChange={setSearch}
          placeholder="SUNSET, LAUNCH50…"
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          activeCount={activeFilterCount}
          className="min-w-[200px] flex-1"
        />
        <HeaderIconButton label="Reload" onClick={load}><RefreshCw /></HeaderIconButton>
        {canEdit && (
          <Button className={HEADER_PRIMARY} onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> New campaign code</Button>
        )}
      </div>

      <FilterReveal open={filtersOpen}>
        <FilterShell
          activeCount={activeFilterCount}
          onClear={() => { setStatus('active'); setSearch(''); }}
          onClose={() => setFiltersOpen(false)}
        >
          <FilterSection
            icon={<Power className="size-3 text-primary" />}
            tint="bg-primary/10"
            title="Status"
          >
            <div className="flex flex-wrap gap-1.5">
              {([
                ['active', 'Active'],
                ['inactive', 'Switched off'],
                ['superseded', 'Old versions'],
                ['all', 'All'],
              ] as const).map(([value, label]) => (
                <FilterChip key={value} active={status === value} onClick={() => setStatus(value)}>
                  {label}
                </FilterChip>
              ))}
            </div>
          </FilterSection>
        </FilterShell>
      </FilterReveal>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          {/* With rows, scrolls sideways inside the card on phones rather than squashing;
              the empty state keeps the card's width. */}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>New operator gets</TableHead>
                <TableHead>Used</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={5} className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></TableCell></TableRow>
              ) : codes.length === 0 ? (
                <TableRow className="hover:bg-transparent"><TableCell colSpan={5} className="p-0">
                  {search.trim() ? (
                    <NoMatchState size="section" noun="campaign codes" onClear={() => setSearch('')} />
                  ) : (
                    <EmptyState
                      size="section"
                      illustration={<PromotionsEmptyArt />}
                      headline="No campaign codes yet"
                      body="Codes that take money off a Drive247 subscription, for a launch or a partner, live here."
                    />
                  )}
                </TableCell></TableRow>
              ) : codes.map(c => (
                <TableRow key={c.id}>
                  <TableCell className="min-w-[220px]">
                    <span className="font-mono text-sm font-semibold">{c.code}</span>
                  </TableCell>
                  <TableCell className="text-sm">
                    {c.discountText} <span className="text-muted-foreground">{c.durationText}</span>
                    {c.expires_at && <p className="text-xs text-muted-foreground">Expires {easternDateLabel(c.expires_at)} (ET)</p>}
                    {c.restrict_signup_plan_keys && c.restrict_signup_plan_keys.length > 0 && (
                      <p className="text-xs text-muted-foreground">Plans: {c.restrict_signup_plan_keys.map(k => planNames[k] ?? k).join(', ')}</p>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{c.redemptions ?? 0}{c.max_redemptions ? ` / ${c.max_redemptions}` : ''}</TableCell>
                  <TableCell>
                    {/* Found in the ray2 recheck (3 Dec): BF30 expired on 1 Dec but still
                        read "Active". Signups refuse it already; the label now agrees. */}
                    {c.status === 'active' && c.expires_at && new Date(c.expires_at).getTime() <= Date.now() ? (
                      <Badge variant="outline">Expired</Badge>
                    ) : (
                      <Badge variant={c.status === 'active' ? 'success' : c.status === 'inactive' ? 'warning' : 'outline'}>
                        {c.status === 'active' ? 'Active' : c.status === 'inactive' ? 'Off' : 'Old version'}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {canEdit && c.status !== 'superseded' && (
                      <div className="flex justify-end gap-1">
                        {c.status === 'active' && (
                          <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setEditing(c)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                        )}
                        <Button variant="ghost" size="sm" className="gap-1.5" disabled={busyId === c.id} onClick={() => toggle(c)}>
                          {busyId === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Power className="h-3.5 w-3.5" />}
                          {c.status === 'active' ? 'Switch off' : 'Switch on'}
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {editing && (
        <CodeTermsDialog
          code={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await load(); }}
        />
      )}
    </div>
  );
}

export function CodeTermsDialog({ code, onClose, onSaved }: { code: PromoCode | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const isCampaign = !code || code.kind === 'campaign';
  const [codeText, setCodeText] = useState(code?.code ?? '');
  const [terms, setTerms] = useState<TermsDraft>(draftFromTerms(code ?? { discount_type: 'percent', discount_value: 50, duration: 'repeating', duration_months: 3 }));
  const [maxUses, setMaxUses] = useState(code?.max_redemptions ? String(code.max_redemptions) : '');
  const [expires, setExpires] = useState(code?.expires_at ? easternYmd(code.expires_at) : '');
  // feat-002: the plan limit is picked from the plans on sale, not typed.
  const [plans, setPlans] = useState<string[]>(code?.restrict_signup_plan_keys ?? []);
  const [planOptions, setPlanOptions] = useState<Array<{ plan_key: string; name: string; amount_cents: number }>>([]);
  useEffect(() => {
    promoApi<{ plans: Array<{ plan_key: string; name: string; amount_cents: number }> }>('list_signup_plans')
      .then(r => setPlanOptions(r.plans ?? []))
      .catch(() => setPlanOptions([]));
  }, []);
  const togglePlan = (key: string) => setPlans(p => (p.includes(key) ? p.filter(k => k !== key) : [...p, key]));
  const [note, setNote] = useState(code?.note ?? '');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        ...termsFromDraft(terms),
        ...(isCampaign ? {
          max_redemptions: maxUses.trim() ? Number(maxUses) : null,
          // End of the chosen day in US Eastern (Ghulam, 4 Dec), like campaigns:
          // "expires 31 Oct" means usable until 23:59:59 on 31 Oct in New York.
          expires_at: expires ? easternEndOfDayIso(expires) : null,
          restrict_signup_plan_keys: plans,
        } : {}),
        note,
      };
      if (!code) {
        await promoApi('create_campaign', { code: codeText, terms: payload });
        toast.success(`${codeText.toUpperCase()} created`);
      } else {
        await promoApi('update_code', { id: code.id, terms: payload, ...(isCampaign ? { code: codeText } : {}) });
        toast.success(`${code.code} updated`);
      }
      await onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{code ? `Edit ${code.code}` : 'New Drive247 campaign code'}</DialogTitle>
          <DialogDescription>
            {code
              ? 'Saving makes a new version of this code. Operators who already used it keep the terms they got.'
              : 'Money off a new operator’s Drive247 subscription. Nobody’s referral tier changes when a campaign code is used.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-1">
          {isCampaign && (
            <div className="space-y-1.5">
              <Label htmlFor="campaign-code">Code</Label>
              <Input id="campaign-code" className="font-mono uppercase" placeholder="LAUNCH50" value={codeText}
                onChange={e => setCodeText(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))} />
              <p className="text-xs text-muted-foreground">Letters, numbers and single dashes. Not case-sensitive for customers.</p>
            </div>
          )}
          <TermsFields value={terms} onChange={setTerms} />
          {isCampaign && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="max-uses">Maximum uses</Label>
                <Input id="max-uses" type="number" min={1} placeholder="No limit" value={maxUses} onChange={e => setMaxUses(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="expires">Expires on</Label>
                <Input id="expires" type="date" value={expires} onChange={e => setExpires(e.target.value)} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Only for these signup plans</Label>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Signup plans">
                  {planOptions.map(p => (
                    <Button key={p.plan_key} type="button" size="sm" variant={plans.includes(p.plan_key) ? 'default' : 'outline'}
                      aria-pressed={plans.includes(p.plan_key)} onClick={() => togglePlan(p.plan_key)}>
                      {p.name} · {money(p.amount_cents)}
                    </Button>
                  ))}
                  {plans.filter(k => !planOptions.some(p => p.plan_key === k)).map(k => (
                    <Button key={k} type="button" size="sm" variant="destructive" onClick={() => togglePlan(k)} title="No plan has this key. Click to remove it.">
                      {k} (not a plan) ×
                    </Button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  None picked: any plan. A plan-limited code works on self-serve signup only, not on sales payment links.
                </p>
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="note">Internal note</Label>
            <Textarea id="note" rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="Why this code exists (not shown to operators)" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving || (isCampaign && !codeText.trim())}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {code ? 'Save new version' : 'Create code'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
