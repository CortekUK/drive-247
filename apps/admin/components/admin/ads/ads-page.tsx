'use client';

/**
 * Ads (Internal, Ghulam 23 Dec 2026): three connections and very basic numbers.
 *
 *   Google Ads    OAuth → visitors (ad clicks) per day
 *   Meta Ads      OAuth → visitors (link clicks) per day
 *   Landing page  our own counter on drive-247.com → visitors per day
 *
 * Each card shows one state: Needs setup (an env var is missing on the server),
 * Not connected, Pick an account, Connected, or Error with Reconnect. Tokens
 * never reach the browser: the ads-connect edge function keeps them server side
 * and fetches the numbers into ad_daily_stats; the page reads that table and
 * admin_landing_visitors().
 *
 * OAuth comes back to this page (/admin/ads?code=…&state=…), which hands the
 * code to ads-connect "finish" and clears the address.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Globe,
  Loader2,
  Minus,
  RefreshCw,
  Settings2,
  Table2,
  LineChart as LineChartIcon,
} from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/ui/sonner';
import { confirmDialog } from '@/components/ui/confirm';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { HEADER_ACTIONS, HeaderIconButton, PAGE_DESCRIPTION, PAGE_HEADER, PAGE_HEADER_TEXT, PAGE_TITLE } from '@/components/admin/header-buttons';
import { SegmentedControl } from '@/components/announcements/segmented-control';
import { invokeError } from '@/components/admin/subscription-actions';

type Provider = 'google' | 'meta' | 'landing';
type AdProvider = 'google' | 'meta';

interface Connection {
  provider: Provider;
  status: 'connected' | 'error';
  account_id: string | null;
  account_name: string | null;
  currency: string | null;
  connected_at: string;
  last_sync_at: string | null;
  last_error: string | null;
}
interface AccountChoice { id: string; name: string; currency?: string | null }
interface ProviderStatus {
  configured: boolean;
  missing: string[];
  connection: Connection | null;
  accounts?: AccountChoice[] | null;
  expiresAt?: string | null;
  lastVisitAt?: string | null;
}
type Status = Record<Provider, ProviderStatus>;

interface StatRow { provider: AdProvider; day: string; visitors: number }
interface LandingRow { day: string; visitors: number; google_ads: number; meta_ads: number; search: number; referral: number; direct: number }

const NAMES: Record<Provider, string> = { google: 'Google Ads', meta: 'Meta Ads', landing: 'Landing page' };
const PERIODS = [
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
] as const;
const STALE_MS = 30 * 60_000;
const DAY_MS = 86_400_000;

/* ── dates ─────────────────────────────────────────────────────────────── */

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromYmd = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const shortDay = (s: string) => fromYmd(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const longDay = (s: string) => fromYmd(s).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

/** The last `n` days ending today, oldest first, and the `n` before them. */
function windows(n: number) {
  const today = new Date();
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = (offset: number) => Array.from({ length: n }, (_, i) => ymd(new Date(base.getTime() - (offset + n - 1 - i) * DAY_MS)));
  return { current: days(0), previous: days(n) };
}

function ago(iso: string | null | undefined) {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

async function call<T = any>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('ads-connect', { body });
  if (error) throw new Error(await invokeError(error));
  if (data?.error) throw new Error(data.error);
  return data as T;
}

const redirectUri = () => `${window.location.origin}/admin/ads`;

/* ── page ──────────────────────────────────────────────────────────────── */

export function AdsPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [period, setPeriod] = useState<number>(30);
  const [stats, setStats] = useState<StatRow[]>([]);
  const [landing, setLanding] = useState<LandingRow[]>([]);
  const [busy, setBusy] = useState<Partial<Record<Provider, string>>>({});
  const [picking, setPicking] = useState<{ provider: AdProvider; accounts: AccountChoice[] } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const autoSynced = useRef(false);
  const handledReturn = useRef(false);

  const { current, previous } = useMemo(() => windows(period), [period]);

  const loadStatus = useCallback(async () => {
    try {
      const s = await call<Status>({ action: 'status' });
      setStatus(s);
      setStatusError(null);
      return s;
    } catch (e) {
      setStatusError((e as Error).message);
      return null;
    }
  }, []);

  const loadNumbers = useCallback(async () => {
    const from = previous[0];
    const to = current[current.length - 1];
    const [a, b] = await Promise.all([
      supabase.from('ad_daily_stats').select('provider, day, visitors').gte('day', from).lte('day', to),
      supabase.rpc('admin_landing_visitors', { p_from: from, p_to: to }),
    ]);
    if (a.error) toast.error(`Could not load ad numbers: ${a.error.message}`);
    else setStats((a.data ?? []) as StatRow[]);
    if (b.error) toast.error(`Could not load landing page visitors: ${b.error.message}`);
    else setLanding((b.data ?? []) as LandingRow[]);
  }, [current, previous]);

  const sync = useCallback(
    async (provider: AdProvider | null, quiet = false) => {
      const which: AdProvider[] = provider ? [provider] : ['google', 'meta'];
      setBusy((b) => ({ ...b, ...Object.fromEntries(which.map((p) => [p, 'sync'])) }));
      try {
        const res = await call<Record<string, { ok: boolean; error?: string }>>({ action: 'sync', ...(provider ? { provider } : {}) });
        for (const p of which) {
          const r = res[p];
          if (r && !r.ok && r.error !== 'Not connected') toast.error(`${NAMES[p]}: ${r.error}`);
          else if (r?.ok && !quiet) toast.success(`${NAMES[p]} is up to date`);
        }
      } catch (e) {
        if (!quiet) toast.error((e as Error).message);
      } finally {
        setBusy((b) => {
          const next = { ...b };
          for (const p of which) delete next[p];
          return next;
        });
        await Promise.all([loadStatus(), loadNumbers()]);
      }
    },
    [loadStatus, loadNumbers],
  );

  // Back from Google or Meta: finish the sign-in, then clear the address.
  useEffect(() => {
    if (handledReturn.current) return;
    handledReturn.current = true;
    const q = new URLSearchParams(window.location.search);
    const code = q.get('code');
    const state = q.get('state');
    const oauthError = q.get('error');
    if (!code && !oauthError) return;
    window.history.replaceState(null, '', '/admin/ads');
    if (oauthError) {
      toast.error(oauthError === 'access_denied' ? 'Connect was cancelled.' : `Sign-in failed: ${q.get('error_description') ?? oauthError}`);
      return;
    }
    setFinishing(true);
    call<{ provider: AdProvider; needsPick: boolean; accounts?: AccountChoice[]; account?: AccountChoice; sync?: { ok: boolean; error?: string } }>({
      action: 'finish',
      state,
      code,
      redirectUri: redirectUri(),
    })
      .then((r) => {
        if (r.needsPick && r.accounts?.length) setPicking({ provider: r.provider, accounts: r.accounts });
        else if (r.account) {
          if (r.sync && !r.sync.ok) toast.error(`${NAMES[r.provider]} connected, but the first sync failed: ${r.sync.error}`);
          else toast.success(`${NAMES[r.provider]} connected: ${r.account.name}`);
        } else toast.error(`${NAMES[r.provider]} has no ad account this login can read.`);
      })
      .catch((e) => toast.error((e as Error).message))
      .finally(async () => {
        setFinishing(false);
        await Promise.all([loadStatus(), loadNumbers()]);
      });
  }, [loadStatus, loadNumbers]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    loadNumbers();
  }, [loadNumbers]);

  // Fresh numbers when the page opens and the last sync is over 30 minutes old.
  useEffect(() => {
    if (!status || autoSynced.current || finishing) return;
    autoSynced.current = true;
    const stale = (['google', 'meta'] as AdProvider[]).filter((p) => {
      const c = status[p].connection;
      return c?.account_id && c.status === 'connected' && (!c.last_sync_at || Date.now() - new Date(c.last_sync_at).getTime() > STALE_MS);
    });
    if (stale.length === 2) sync(null, true);
    else if (stale.length === 1) sync(stale[0], true);
  }, [status, finishing, sync]);

  async function connect(provider: AdProvider) {
    setBusy((b) => ({ ...b, [provider]: 'connect' }));
    try {
      const { url } = await call<{ url: string }>({ action: 'start', provider, redirectUri: redirectUri() });
      window.location.assign(url);
    } catch (e) {
      toast.error((e as Error).message);
      setBusy((b) => ({ ...b, [provider]: undefined }));
    }
  }

  async function disconnect(provider: Provider) {
    const ok = await confirmDialog({
      title: provider === 'landing' ? 'Stop counting landing page visitors?' : `Disconnect ${NAMES[provider]}?`,
      description:
        provider === 'landing'
          ? 'drive-247.com stops counting visitors. The days already counted stay on the chart.'
          : `The saved access to ${NAMES[provider]} is deleted from our server, and so are its numbers here. Your ads keep running; nothing changes in the ad account.`,
      confirmLabel: provider === 'landing' ? 'Stop counting' : 'Disconnect',
      destructive: true,
    });
    if (!ok) return;
    setBusy((b) => ({ ...b, [provider]: 'disconnect' }));
    try {
      await call({ action: 'disconnect', provider });
      toast.success(provider === 'landing' ? 'Landing page counting stopped' : `${NAMES[provider]} disconnected`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy((b) => ({ ...b, [provider]: undefined }));
      await Promise.all([loadStatus(), loadNumbers()]);
    }
  }

  async function startLanding() {
    setBusy((b) => ({ ...b, landing: 'connect' }));
    try {
      await call({ action: 'connect_landing' });
      toast.success('drive-247.com now counts visitors. The first ones show within a minute of a visit.');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy((b) => ({ ...b, landing: undefined }));
      await loadStatus();
    }
  }

  async function chooseAccount(provider: AdProvider, accountId: string) {
    setBusy((b) => ({ ...b, [provider]: 'pick' }));
    try {
      const r = await call<{ account: AccountChoice; sync: { ok: boolean; error?: string } }>({ action: 'choose_account', provider, accountId });
      setPicking(null);
      if (!r.sync.ok) toast.error(`${NAMES[provider]} connected, but the first sync failed: ${r.sync.error}`);
      else toast.success(`${NAMES[provider]} connected: ${r.account.name}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy((b) => ({ ...b, [provider]: undefined }));
      await Promise.all([loadStatus(), loadNumbers()]);
    }
  }

  // ── numbers ──
  const live = (p: AdProvider) => !!status?.[p].connection?.account_id;
  const series = useMemo(() => {
    const byKey = new Map(stats.map((r) => [`${r.provider}|${r.day}`, r.visitors]));
    const landingBy = new Map(landing.map((r) => [r.day, r]));
    const rows = current.map((day, i) => {
      const prevDay = previous[i];
      const l = landingBy.get(day);
      return {
        day,
        label: shortDay(day),
        google: byKey.get(`google|${day}`) ?? 0,
        meta: byKey.get(`meta|${day}`) ?? 0,
        landing: l?.visitors ?? 0,
        landingPrev: landingBy.get(prevDay)?.visitors ?? 0,
        sources: l,
      };
    });
    const sum = (days: string[], f: (d: string) => number) => days.reduce((t, d) => t + f(d), 0);
    const g = (d: string) => byKey.get(`google|${d}`) ?? 0;
    const m = (d: string) => byKey.get(`meta|${d}`) ?? 0;
    const lv = (d: string) => landingBy.get(d)?.visitors ?? 0;
    const totals = {
      google: { cur: sum(current, g), prev: sum(previous, g) },
      meta: { cur: sum(current, m), prev: sum(previous, m) },
      landing: { cur: sum(current, lv), prev: sum(previous, lv) },
    };
    const sources = { google_ads: 0, meta_ads: 0, search: 0, referral: 0, direct: 0 };
    for (const day of current) {
      const l = landingBy.get(day);
      if (!l) continue;
      for (const k of Object.keys(sources) as (keyof typeof sources)[]) sources[k] += l[k] ?? 0;
    }
    return { rows, totals, sources };
  }, [stats, landing, current, previous]);

  const combined = {
    cur: (live('google') ? series.totals.google.cur : 0) + (live('meta') ? series.totals.meta.cur : 0),
    prev: (live('google') ? series.totals.google.prev : 0) + (live('meta') ? series.totals.meta.prev : 0),
  };
  const anyAds = live('google') || live('meta');
  const landingOn = !!status?.landing.connection;

  return (
    <div className="ads-viz space-y-6">
      <style>{VIZ_CSS}</style>

      <div className={cn('flex flex-wrap items-center justify-between gap-4', PAGE_HEADER)}>
        <div className={cn('min-w-0', PAGE_HEADER_TEXT)}>
          <h1 className={cn('text-2xl font-bold tracking-tight sm:text-3xl', PAGE_TITLE)}>Ads</h1>
          <p className={cn('text-sm text-muted-foreground', PAGE_DESCRIPTION)}>
            Visitors from Google Ads, Meta Ads and the landing page, and how each is growing.
          </p>
        </div>
        <div className={HEADER_ACTIONS}>
          <HeaderIconButton label="Refresh numbers" onClick={() => (anyAds ? sync(null) : Promise.all([loadStatus(), loadNumbers()]))}>
            <RefreshCw className={cn(Object.values(busy).includes('sync') && 'animate-spin')} />
          </HeaderIconButton>
        </div>
      </div>

      {statusError && (
        <div className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>Could not read the connections: {statusError}</span>
        </div>
      )}
      {finishing && (
        <div className="flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Finishing the connection…
        </div>
      )}

      {/* Connections */}
      <div className="grid gap-4 md:grid-cols-3">
        {(['google', 'meta', 'landing'] as Provider[]).map((p) => (
          <ConnectionCard
            key={p}
            provider={p}
            status={status?.[p] ?? null}
            busy={busy[p]}
            onConnect={() => (p === 'landing' ? startLanding() : connect(p))}
            onDisconnect={() => disconnect(p)}
            onSync={p === 'landing' ? undefined : () => sync(p)}
            onPick={p === 'landing' ? undefined : () => setPicking({ provider: p, accounts: status?.[p].accounts ?? [] })}
          />
        ))}
      </div>

      {/* Period */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Visitors</h2>
        <SegmentedControl ariaLabel="Period" size="sm" options={PERIODS} value={period as 7 | 30 | 90} onChange={(v) => setPeriod(v)} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile title="Google Ads" swatch="google" connected={live('google')} cur={series.totals.google.cur} prev={series.totals.google.prev} period={period} />
        <StatTile title="Meta Ads" swatch="meta" connected={live('meta')} cur={series.totals.meta.cur} prev={series.totals.meta.prev} period={period} />
        <StatTile title="Google + Meta" connected={anyAds} cur={combined.cur} prev={combined.prev} period={period} />
        <StatTile title="Landing page" swatch="landing" connected={landingOn} cur={series.totals.landing.cur} prev={series.totals.landing.prev} period={period} />
      </div>

      <AdsChart rows={series.rows} google={live('google')} meta={live('meta')} totals={series.totals} />
      <LandingChart rows={series.rows} on={landingOn} total={series.totals.landing} sources={series.sources} period={period} />

      <AccountPicker
        picking={picking}
        busy={!!(picking && busy[picking.provider] === 'pick')}
        onClose={() => setPicking(null)}
        onChoose={chooseAccount}
      />
    </div>
  );
}

/* ── connection card ───────────────────────────────────────────────────── */

type CardState = 'loading' | 'setup' | 'off' | 'pick' | 'on' | 'error';

function cardState(p: Provider, s: ProviderStatus | null): CardState {
  if (!s) return 'loading';
  const c = s.connection;
  if (!s.configured && !c) return 'setup';
  if (!c) return 'off';
  if (c.status === 'error') return 'error';
  if (p !== 'landing' && !c.account_id) return 'pick';
  return 'on';
}

const STATE_CHIP: Record<Exclude<CardState, 'loading'>, { label: string; icon: typeof Circle; className: string }> = {
  setup: { label: 'Needs setup', icon: Settings2, className: 'bg-warning/10 text-warning' },
  off: { label: 'Not connected', icon: Circle, className: 'bg-muted text-muted-foreground' },
  pick: { label: 'Pick an account', icon: AlertCircle, className: 'bg-warning/10 text-warning' },
  on: { label: 'Connected', icon: CheckCircle2, className: 'bg-success/10 text-success' },
  error: { label: 'Error', icon: AlertCircle, className: 'bg-destructive/10 text-destructive' },
};

function ProviderMark({ provider }: { provider: Provider }) {
  if (provider === 'landing') {
    return (
      <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Globe className="size-5" />
      </span>
    );
  }
  return (
    <span className="flex size-10 items-center justify-center rounded-xl border border-border bg-background">
      {provider === 'google' ? (
        <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
          <path fill="#FBBC04" d="M3.2 16.6 9.4 5.9a3.6 3.6 0 0 1 6.2 3.6L9.4 20.2a3.6 3.6 0 0 1-6.2-3.6Z" />
          <path fill="#4285F4" d="M20.8 16.6 14.6 5.9a3.6 3.6 0 0 0-6.2 3.6l6.2 10.7a3.6 3.6 0 0 0 6.2-3.6Z" />
          <circle cx="6.3" cy="18.4" r="3.6" fill="#34A853" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
          <path
            fill="#0866FF"
            d="M6.9 6C4.4 6 2.5 9.3 2.5 12.8c0 2.6 1.2 4.3 3.2 4.3 1.5 0 2.6-.7 4.4-3.8l1.3-2.2.2-.4.2.4 1.2 2c1.9 3.1 3 4 4.8 4 2.1 0 3.6-1.8 3.6-4.7C21.4 8.9 19.3 6 16.9 6c-1.6 0-2.9 1.1-4.4 3.3L12 10l-.5-.8C10 7 8.6 6 6.9 6Zm.1 2.3c1 0 1.8.7 3.2 2.8l-1.4 2.2c-1.2 1.9-1.9 2.6-2.8 2.6-.9 0-1.4-.8-1.4-2.3 0-2.8 1.1-5.3 2.4-5.3Zm9.8 0c1.4 0 2.4 2.1 2.4 4.9 0 1.7-.6 2.6-1.5 2.6-.9 0-1.5-.6-3-3.1l-1.3-2.1c1.3-1.8 2.3-2.3 3.4-2.3Z"
          />
        </svg>
      )}
    </span>
  );
}

function ConnectionCard({
  provider,
  status,
  busy,
  onConnect,
  onDisconnect,
  onSync,
  onPick,
}: {
  provider: Provider;
  status: ProviderStatus | null;
  busy?: string;
  onConnect: () => void;
  onDisconnect: () => void;
  onSync?: () => void;
  onPick?: () => void;
}) {
  const state = cardState(provider, status);
  const c = status?.connection ?? null;
  const chip = state === 'loading' ? null : STATE_CHIP[state];
  const working = !!busy;

  let detail: React.ReactNode;
  if (state === 'loading') detail = <span className="inline-block h-4 w-40 animate-pulse rounded bg-muted" />;
  else if (state === 'setup')
    detail = (
      <>
        The server is missing {status!.missing.length === 1 ? 'a setting' : 'settings'}:{' '}
        {status!.missing.map((m, i) => (
          <span key={m}>
            {i > 0 && ', '}
            <code className="rounded bg-muted px-1 py-0.5 text-[11px] text-foreground">{m}</code>
          </span>
        ))}
        . Add {status!.missing.length === 1 ? 'it' : 'them'} to the Supabase edge function secrets, then Connect works.
      </>
    );
  else if (state === 'off')
    detail =
      provider === 'landing'
        ? 'Count the people who open drive-247.com, per day, and where they came from.'
        : `Sign in with the ${provider === 'google' ? 'Google account that runs the ads' : 'Facebook account that manages the ad account'}. Only read access is asked for.`;
  else if (state === 'pick') detail = 'Signed in. This login can read more than one ad account: pick the one to show.';
  else if (state === 'error') detail = <span className="text-destructive">{c?.last_error ?? 'Something went wrong.'}</span>;
  else if (provider === 'landing')
    detail = (
      <>
        Counting visitors on drive-247.com.{' '}
        <span className="text-muted-foreground">Last visit {ago(status?.lastVisitAt)}.</span>
      </>
    );
  else
    detail = (
      <>
        <span className="font-medium text-foreground">{c?.account_name}</span>
        <span className="text-muted-foreground"> · {c?.account_id}</span>
        <br />
        <span className="text-muted-foreground">Updated {ago(c?.last_sync_at)}</span>
        {provider === 'meta' && status?.expiresAt && new Date(status.expiresAt).getTime() - Date.now() < 10 * DAY_MS && (
          <span className="text-warning"> · access runs out {new Date(status.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, reconnect soon</span>
        )}
      </>
    );

  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5" aria-label={NAMES[provider]}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <ProviderMark provider={provider} />
          <div>
            <h3 className="text-sm font-semibold text-foreground">{NAMES[provider]}</h3>
            <p className="text-xs text-muted-foreground">
              {provider === 'google' ? 'Google Ads API' : provider === 'meta' ? 'Meta Marketing API' : 'drive-247.com'}
            </p>
          </div>
        </div>
        {chip && (
          <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', chip.className)}>
            <chip.icon className="size-3.5" />
            {chip.label}
          </span>
        )}
      </div>

      <p className="min-h-[40px] text-sm leading-5 text-foreground/80">{detail}</p>

      <div className="mt-auto flex flex-wrap items-center gap-2">
        {(state === 'off' || state === 'setup') && (
          <Button size="sm" onClick={onConnect} disabled={working || state === 'setup'}>
            {busy === 'connect' && <Loader2 className="size-4 animate-spin" />}
            {provider === 'landing' ? 'Start counting' : 'Connect'}
          </Button>
        )}
        {state === 'error' && (
          <Button size="sm" onClick={onConnect} disabled={working || !status?.configured}>
            {busy === 'connect' && <Loader2 className="size-4 animate-spin" />}
            Reconnect
          </Button>
        )}
        {state === 'pick' && onPick && (
          <Button size="sm" onClick={onPick} disabled={working || !status?.accounts?.length}>
            Pick account
          </Button>
        )}
        {state === 'on' && onSync && (
          <Button size="sm" variant="outline" onClick={onSync} disabled={working}>
            <RefreshCw className={cn('size-4', busy === 'sync' && 'animate-spin')} />
            Sync now
          </Button>
        )}
        {(state === 'on' || state === 'error' || state === 'pick') && (
          <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={onDisconnect} disabled={working}>
            {busy === 'disconnect' && <Loader2 className="size-4 animate-spin" />}
            {provider === 'landing' ? 'Stop counting' : 'Disconnect'}
          </Button>
        )}
      </div>
    </section>
  );
}

/* ── numbers ───────────────────────────────────────────────────────────── */

function Growth({ cur, prev }: { cur: number; prev: number }) {
  const diff = cur - prev;
  const pct = prev === 0 ? null : Math.round((diff / prev) * 100);
  const Icon = diff > 0 ? ArrowUpRight : diff < 0 ? ArrowDownRight : Minus;
  const text = pct === null ? (cur === 0 ? '0%' : 'New') : `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(pct)}%`;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums',
        diff > 0 ? 'bg-success/10 text-success' : diff < 0 ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground',
      )}
    >
      <Icon className="size-3.5" />
      {text}
    </span>
  );
}

function Swatch({ kind }: { kind: 'google' | 'meta' | 'landing' }) {
  return <span className="inline-block h-0.5 w-3 rounded-full" style={{ background: `var(--ads-${kind})` }} />;
}

function StatTile({
  title,
  swatch,
  connected,
  cur,
  prev,
  period,
}: {
  title: string;
  swatch?: 'google' | 'meta' | 'landing';
  connected: boolean;
  cur: number;
  prev: number;
  period: number;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-3xl border border-border bg-card p-5">
      <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        {swatch && <Swatch kind={swatch} />}
        {title}
      </span>
      {connected ? (
        <>
          <div className="flex items-center gap-2">
            <span className="text-3xl font-semibold leading-none tracking-tight tabular-nums">{cur.toLocaleString()}</span>
            <Growth cur={cur} prev={prev} />
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {prev.toLocaleString()} in the {period} days before
          </span>
        </>
      ) : (
        <>
          <span className="text-3xl font-semibold leading-none tracking-tight text-muted-foreground/50">—</span>
          <span className="text-xs text-muted-foreground">Not connected</span>
        </>
      )}
    </div>
  );
}

type Row = { day: string; label: string; google: number; meta: number; landing: number; landingPrev: number; sources?: LandingRow };

function ViewToggle({ table, onChange }: { table: boolean; onChange: (t: boolean) => void }) {
  return (
    <HeaderIconButton label={table ? 'Show chart' : 'Show table'} onClick={() => onChange(!table)}>
      {table ? <LineChartIcon /> : <Table2 />}
    </HeaderIconButton>
  );
}

const AXIS = { fontSize: 11, fill: 'hsl(var(--muted-foreground))' };
const tickEvery = (n: number) => (n <= 7 ? 0 : n <= 30 ? 4 : 13);

function AdsChart({
  rows,
  google,
  meta,
  totals,
}: {
  rows: Row[];
  google: boolean;
  meta: boolean;
  totals: { google: { cur: number }; meta: { cur: number } };
}) {
  const [table, setTable] = useState(false);
  const none = !google && !meta;
  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5" aria-label="Google Ads and Meta Ads visitors per day">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Ad visitors per day</h3>
          <p className="text-xs text-muted-foreground">Clicks from Google Ads and link clicks from Meta Ads</p>
        </div>
        <div className="flex items-center gap-4">
          {!none && (
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              {google && (
                <span className="inline-flex items-center gap-1.5">
                  <Swatch kind="google" /> Google Ads <span className="font-medium text-foreground tabular-nums">{totals.google.cur.toLocaleString()}</span>
                </span>
              )}
              {meta && (
                <span className="inline-flex items-center gap-1.5">
                  <Swatch kind="meta" /> Meta Ads <span className="font-medium text-foreground tabular-nums">{totals.meta.cur.toLocaleString()}</span>
                </span>
              )}
            </div>
          )}
          {!none && <ViewToggle table={table} onChange={setTable} />}
        </div>
      </div>

      {none ? (
        <EmptyChart text="Connect Google Ads or Meta Ads above to see visitors per day." />
      ) : table ? (
        <DayTable
          rows={rows}
          columns={[
            ...(google ? [{ key: 'google' as const, label: 'Google Ads' }] : []),
            ...(meta ? [{ key: 'meta' as const, label: 'Meta Ads' }] : []),
          ]}
          total={google && meta}
        />
      ) : (
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
              <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval={tickEvery(rows.length)} minTickGap={8} />
              <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={44} domain={[0, (max: number) => Math.max(4, max)]} />
              <Tooltip cursor={{ stroke: 'hsl(var(--border))', strokeWidth: 1 }} content={<AdsTip google={google} meta={meta} />} />
              {google && (
                <Line dataKey="google" type="monotone" stroke="var(--ads-google)" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))' }} isAnimationActive={false} />
              )}
              {meta && (
                <Line dataKey="meta" type="monotone" stroke="var(--ads-meta)" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))' }} isAnimationActive={false} />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

function AdsTip({ active, payload, google, meta }: { active?: boolean; payload?: { payload: Row }[]; google: boolean; meta: boolean }) {
  const p = active ? payload?.[0]?.payload : undefined;
  if (!p) return null;
  return (
    <div className="min-w-[160px] rounded-xl border border-border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1.5 font-medium text-foreground">{longDay(p.day)}</p>
      {google && <TipLine kind="google" label="Google Ads" value={p.google} />}
      {meta && <TipLine kind="meta" label="Meta Ads" value={p.meta} />}
      {google && meta && (
        <p className="mt-1 flex justify-between gap-4 border-t border-border pt-1 text-muted-foreground">
          Total <span className="font-medium text-foreground tabular-nums">{(p.google + p.meta).toLocaleString()}</span>
        </p>
      )}
    </div>
  );
}

function TipLine({ kind, label, value }: { kind: 'google' | 'meta' | 'landing'; label: string; value: number }) {
  return (
    <p className="flex items-center justify-between gap-4 text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <Swatch kind={kind} /> {label}
      </span>
      <span className="font-medium text-foreground tabular-nums">{value.toLocaleString()}</span>
    </p>
  );
}

const SOURCE_LABEL = { google_ads: 'Google Ads', meta_ads: 'Meta Ads', search: 'Search', referral: 'Other sites', direct: 'Direct' } as const;

function LandingChart({
  rows,
  on,
  total,
  sources,
  period,
}: {
  rows: Row[];
  on: boolean;
  total: { cur: number; prev: number };
  sources: Record<keyof typeof SOURCE_LABEL, number>;
  period: number;
}) {
  const [table, setTable] = useState(false);
  const hasData = rows.some((r) => r.landing > 0 || r.landingPrev > 0);
  const showChart = on || hasData;
  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5" aria-label="Landing page visitors per day">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Landing page visitors per day</h3>
          <p className="text-xs text-muted-foreground">People who opened drive-247.com, each counted once a day</p>
        </div>
        {showChart && (
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Swatch kind="landing" /> Last {period} days <span className="font-medium text-foreground tabular-nums">{total.cur.toLocaleString()}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t-2 border-dotted border-muted-foreground" /> {period} days before{' '}
                <span className="font-medium text-foreground tabular-nums">{total.prev.toLocaleString()}</span>
              </span>
            </div>
            <ViewToggle table={table} onChange={setTable} />
          </div>
        )}
      </div>

      {!showChart ? (
        <EmptyChart text="Press Start counting on the Landing page card above to count visitors." />
      ) : table ? (
        <DayTable rows={rows} columns={[{ key: 'landing', label: 'Visitors' }, { key: 'landingPrev', label: `${period} days before` }]} />
      ) : (
        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
              <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval={tickEvery(rows.length)} minTickGap={8} />
              <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={44} domain={[0, (max: number) => Math.max(4, max)]} />
              <Tooltip cursor={{ stroke: 'hsl(var(--border))', strokeWidth: 1 }} content={<LandingTip period={period} />} />
              <Line dataKey="landingPrev" type="monotone" stroke="hsl(var(--muted-foreground))" strokeOpacity={0.6} strokeWidth={2} strokeDasharray="2 4" strokeLinecap="round" dot={false} activeDot={false} isAnimationActive={false} />
              <Line dataKey="landing" type="monotone" stroke="var(--ads-landing)" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))' }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {showChart && total.cur > 0 && (
        <div className="flex flex-wrap gap-x-6 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Where they came from</span>
          {(Object.keys(SOURCE_LABEL) as (keyof typeof SOURCE_LABEL)[]).map((k) => (
            <span key={k}>
              {SOURCE_LABEL[k]} <span className="font-medium text-foreground tabular-nums">{sources[k].toLocaleString()}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function LandingTip({ active, payload, period }: { active?: boolean; payload?: { payload: Row }[]; period: number }) {
  const p = active ? payload?.[0]?.payload : undefined;
  if (!p) return null;
  const s = p.sources;
  return (
    <div className="min-w-[170px] rounded-xl border border-border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1.5 font-medium text-foreground">{longDay(p.day)}</p>
      <TipLine kind="landing" label="Visitors" value={p.landing} />
      {s && p.landing > 0 && (
        <div className="mt-1 space-y-0.5 border-t border-border pt-1 text-muted-foreground">
          {(Object.keys(SOURCE_LABEL) as (keyof typeof SOURCE_LABEL)[])
            .filter((k) => (s[k] ?? 0) > 0)
            .map((k) => (
              <p key={k} className="flex justify-between gap-4">
                {SOURCE_LABEL[k]} <span className="tabular-nums text-foreground">{s[k]}</span>
              </p>
            ))}
        </div>
      )}
      <p className="mt-1 text-muted-foreground">
        <span className="tabular-nums">{p.landingPrev}</span> on the same day {period} days before
      </p>
    </div>
  );
}

function DayTable({ rows, columns, total }: { rows: Row[]; columns: { key: 'google' | 'meta' | 'landing' | 'landingPrev'; label: string }[]; total?: boolean }) {
  return (
    <div className="max-h-[320px] overflow-auto rounded-2xl border border-border">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-muted/60 text-xs text-muted-foreground backdrop-blur">
          <tr>
            <th className="px-3 py-2 text-left font-medium">Day</th>
            {columns.map((c) => (
              <th key={c.key} className="px-3 py-2 text-right font-medium">{c.label}</th>
            ))}
            {total && <th className="px-3 py-2 text-right font-medium">Total</th>}
          </tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((r) => (
            <tr key={r.day} className="border-t border-border">
              <td className="px-3 py-1.5 text-muted-foreground">{longDay(r.day)}</td>
              {columns.map((c) => (
                <td key={c.key} className="px-3 py-1.5 text-right tabular-nums">{r[c.key].toLocaleString()}</td>
              ))}
              {total && <td className="px-3 py-1.5 text-right font-medium tabular-nums">{(r.google + r.meta).toLocaleString()}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EmptyChart({ text }: { text: string }) {
  return (
    <div className="flex h-[180px] items-center justify-center rounded-2xl border border-dashed border-border text-center text-sm text-muted-foreground">
      <p className="max-w-xs px-4">{text}</p>
    </div>
  );
}

function AccountPicker({
  picking,
  busy,
  onClose,
  onChoose,
}: {
  picking: { provider: AdProvider; accounts: AccountChoice[] } | null;
  busy: boolean;
  onClose: () => void;
  onChoose: (provider: AdProvider, accountId: string) => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => setChosen(picking?.accounts[0]?.id ?? null), [picking]);
  return (
    <Dialog open={!!picking} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Which {picking ? NAMES[picking.provider] : ''} account?</DialogTitle>
          <DialogDescription>This login can read several ad accounts. The Ads tab shows one.</DialogDescription>
        </DialogHeader>
        <div className="max-h-72 space-y-1.5 overflow-y-auto" role="radiogroup">
          {picking?.accounts.map((a) => (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={chosen === a.id}
              onClick={() => setChosen(a.id)}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
                chosen === a.id ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50',
              )}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium text-foreground">{a.name}</span>
                <span className="text-xs text-muted-foreground">
                  {a.id}
                  {a.currency ? ` · ${a.currency}` : ''}
                </span>
              </span>
              {chosen === a.id && <CheckCircle2 className="size-4 shrink-0 text-primary" />}
            </button>
          ))}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Later
          </Button>
          <Button onClick={() => picking && chosen && onChoose(picking.provider, chosen)} disabled={!chosen || busy}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            Show this account
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Series colours: the dataviz reference palette's first two categorical slots
 * (validated as a pair, light and dark), and the platform purple for the single
 * landing series. Text never wears these; the table view covers the orange's
 * low contrast on white.
 */
const VIZ_CSS = `
.ads-viz { --ads-google: #257de0; --ads-meta: #f47230; --ads-landing: hsl(var(--primary)); }
.dark .ads-viz { --ads-google: #338ced; --ads-meta: #e76624; }
`;
