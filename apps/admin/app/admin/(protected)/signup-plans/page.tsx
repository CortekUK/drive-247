'use client';

import { EmptyState, NoMatchState } from '@/components/admin/empty-state';
import { PlansEmptyArt } from '@/components/admin/illustrations/scenes/admin-scenes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/sonner';

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertTriangle,
  BadgeDollarSign,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  buildPatch,
  draftFromPlan,
  formatMoney,
  hasContentErrors,
  parsePriceToCents,
  validateContent,
  type PlanDraft,
  type SignupPlan,
} from '@/components/admin/signup-plan-card';
import { HEADER_ACTIONS, HEADER_PRIMARY, PAGE_HEADER, PAGE_HEADER_TEXT, PAGE_TITLE, PAGE_DESCRIPTION } from '@/components/admin/header-buttons';
import { SignupPlanEditableCard } from '@/components/admin/signup-plan-editable-card';
import { SignupEnterpriseCard } from '@/components/admin/signup-enterprise-card';
import { cn } from '@/lib/utils';

/* -------------------------------------------------------------------------- */
/*  Types local to the page                                                    */
/* -------------------------------------------------------------------------- */

interface FnFailure {
  message: string;
  code?: string;
}

interface FnResult {
  data: unknown;
  failure: FnFailure | null;
}

/* -------------------------------------------------------------------------- */
/*  Safe parsing — the edge response is `unknown`, never trusted as a shape     */
/* -------------------------------------------------------------------------- */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** `bullets` is jsonb. Postgres may hand it back as an array or, via some clients, a JSON string. */
function asBullets(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string');
  }
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === 'string');
      }
    } catch {
      // not JSON — treat as no bullets rather than crashing the page
    }
  }
  return [];
}

function parsePlan(raw: unknown): SignupPlan | null {
  if (!isRecord(raw)) return null;
  const id = asString(raw.id);
  if (!id) return null;
  return {
    id,
    plan_key: asString(raw.plan_key),
    name: asString(raw.name),
    tagline: asNullableString(raw.tagline),
    fleet_band: asNullableString(raw.fleet_band),
    max_vehicles: asNullableNumber(raw.max_vehicles),
    amount_cents: asNumber(raw.amount_cents, 0),
    currency: asString(raw.currency) || 'usd',
    interval: asString(raw.interval) || 'month',
    bullets: asBullets(raw.bullets),
    is_highlighted: raw.is_highlighted === true,
    is_visible: raw.is_visible === true,
    sort_order: asNumber(raw.sort_order, 0),
    stripe_price_id: asNullableString(raw.stripe_price_id),
    stripe_lookup_key: asNullableString(raw.stripe_lookup_key),
    price_version: asNullableNumber(raw.price_version),
    trial_days: asNumber(raw.trial_days, 0),
    updated_at: asString(raw.updated_at),
  };
}

const EMPTY_NEW_PLAN = { name: '', minVehicles: '', maxVehicles: '', tagline: '', price: '' };

function sortPlans(plans: SignupPlan[]): SignupPlan[] {
  return [...plans].sort(
    (a, b) => a.sort_order - b.sort_order || a.plan_key.localeCompare(b.plan_key),
  );
}

function parsePlanList(raw: unknown): SignupPlan[] {
  if (!Array.isArray(raw)) return [];
  const plans: SignupPlan[] = [];
  for (const item of raw) {
    const plan = parsePlan(item);
    if (plan) plans.push(plan);
  }
  return sortPlans(plans);
}

/* -------------------------------------------------------------------------- */
/*  Edge function plumbing                                                     */
/* -------------------------------------------------------------------------- */

/**
 * supabase-js returns a generic FunctionsHttpError on a non-2xx response; the real
 * `{ error, code }` body lives on `.context` (the raw Response). Same trick the
 * tenant-detail page uses — extended here to also surface `code`, because
 * STALE_WRITE and LAST_VISIBLE need distinct handling, not a generic red toast.
 */
async function readFnFailure(err: unknown, fallback: string): Promise<FnFailure> {
  if (isRecord(err)) {
    const context = err.context;
    if (isRecord(context) && typeof context.json === 'function') {
      try {
        const json = context.json as () => Promise<unknown>;
        const body: unknown = await json();
        if (isRecord(body)) {
          const message = typeof body.error === 'string' ? body.error : undefined;
          const code = typeof body.code === 'string' ? body.code : undefined;
          if (message || code) return { message: message ?? fallback, code };
        }
      } catch {
        // body already consumed or not JSON — fall through
      }
    }
  }
  if (err instanceof Error && err.message) return { message: err.message };
  return { message: fallback };
}

async function callPlansFn(
  body: Record<string, unknown>,
  fallback: string,
): Promise<FnResult> {
  const { data, error } = await supabase.functions.invoke<unknown>(
    'manage-signup-plans',
    { body },
  );

  if (error) {
    return { data: null, failure: await readFnFailure(error, fallback) };
  }

  // A 200 can still carry `{ error, code }`.
  if (isRecord(data) && typeof data.error === 'string') {
    return {
      data: null,
      failure: {
        message: data.error,
        code: typeof data.code === 'string' ? data.code : undefined,
      },
    };
  }

  return { data, failure: null };
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function SignupPlansPage() {
  const [plans, setPlans] = useState<SignupPlan[]>([]);
  const [drafts, setDrafts] = useState<Record<string, PlanDraft>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [staleWrite, setStaleWrite] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  /** `${planId}:${action}` while a mutation is in flight. Blocks every mutating control. */
  const [pending, setPending] = useState<string | null>(null);
  const busy = pending !== null;

  const [pricePlanId, setPricePlanId] = useState<string | null>(null);
  const cancelPriceRef = useRef<HTMLButtonElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);

  /** The New plan dialog. */
  const [createOpen, setCreateOpen] = useState(false);
  const [newPlan, setNewPlan] = useState(EMPTY_NEW_PLAN);

  /** The plan waiting on the Delete confirmation. */
  const [deletePlanId, setDeletePlanId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setStatus('Loading signup plans…');

    const { data, failure } = await callPlansFn(
      { action: 'list' },
      'Could not load signup plans.',
    );

    if (failure) {
      setLoadError(failure.message);
      setStatus(`Could not load signup plans. ${failure.message}`);
      setLoading(false);
      return;
    }

    const parsed = parsePlanList(isRecord(data) ? data.plans : null);
    setPlans(parsed);
    setDrafts(
      Object.fromEntries(parsed.map((plan) => [plan.id, draftFromPlan(plan)])),
    );
    setStaleWrite(null);
    setStatus(`Loaded ${parsed.length} signup plan${parsed.length === 1 ? '' : 's'}.`);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleCount = useMemo(
    () => plans.filter((plan) => plan.is_visible).length,
    [plans],
  );

  const deletePlan = useMemo(
    () => plans.find((plan) => plan.id === deletePlanId) ?? null,
    [plans, deletePlanId],
  );

  const pricePlan = useMemo(
    () => plans.find((plan) => plan.id === pricePlanId) ?? null,
    [plans, pricePlanId],
  );

  /** Replace one row in place, leaving every other plan's unsaved draft untouched. */
  const replacePlan = useCallback((next: SignupPlan) => {
    setPlans((current) =>
      sortPlans(current.map((plan) => (plan.id === next.id ? next : plan))),
    );
  }, []);

  const updateDraft = useCallback((planId: string, patch: Partial<PlanDraft>) => {
    setDrafts((current) => {
      const existing = current[planId];
      if (!existing) return current;
      return { ...current, [planId]: { ...existing, ...patch } };
    });
  }, []);

  /** STALE_WRITE must not silently reload — that would eat whatever the admin just typed. */
  const handleFailure = useCallback(
    (plan: SignupPlan, failure: FnFailure) => {
      if (failure.code === 'STALE_WRITE') {
        setStaleWrite(plan.name || plan.plan_key);
        setStatus(
          `Could not save ${plan.name}. Another admin changed this plan since you loaded it.`,
        );
        toast.error(`"${plan.name}" changed while you were editing it.`, {
          description:
            'Another admin saved this plan since you loaded the page. Reload to get their version — your unsaved edits here will be replaced.',
          duration: 10000,
        });
        return;
      }

      if (failure.code === 'LAST_VISIBLE') {
        setStatus(`Could not hide ${plan.name}. ${failure.message}`);
        toast.error(failure.message || 'At least one plan must stay visible.');
        void load();
        return;
      }

      setStatus(`Could not update ${plan.name}. ${failure.message}`);
      toast.error(failure.message);
    },
    [load],
  );

  /* ---------------------------- mutations -------------------------------- */

  const handleSaveContent = async (plan: SignupPlan) => {
    const draft = drafts[plan.id];
    if (!draft || busy) return;

    const errors = validateContent(draft);
    if (hasContentErrors(errors)) {
      setStatus(`${plan.name} was not saved — fix the highlighted fields.`);
      toast.error('Fix the highlighted fields before saving.');
      return;
    }

    const patch = buildPatch(plan, draft);
    if (Object.keys(patch).length === 0) return;

    setPending(`${plan.id}:content`);
    setStatus(`Saving ${plan.name}…`);

    const { data, failure } = await callPlansFn(
      { action: 'update', id: plan.id, patch, updated_at: plan.updated_at },
      `Could not save "${plan.name}".`,
    );

    if (failure) {
      handleFailure(plan, failure);
      setPending(null);
      return;
    }

    const next = parsePlan(isRecord(data) ? data.plan : null);
    if (next) {
      replacePlan(next);
      // Resync the content fields from the server's canonical row, but keep whatever
      // price the admin has typed — price is a separate action and saving the card
      // must not silently throw away a pending price edit.
      setDrafts((current) => ({
        ...current,
        [next.id]: { ...draftFromPlan(next), price: draft.price },
      }));
    }

    setStatus(`${plan.name} saved.`);
    toast.success(`"${next?.name ?? plan.name}" updated — the pricing page shows it now.`);
    setPending(null);
  };

  const handleConfirmPrice = async () => {
    if (!pricePlan || busy) return;
    const draft = drafts[pricePlan.id];
    if (!draft) return;

    const parsed = parsePriceToCents(draft.price);
    if (!parsed.ok) {
      toast.error(parsed.error);
      return;
    }

    setPending(`${pricePlan.id}:price`);
    setStatus(`Creating a new Stripe price for ${pricePlan.name}…`);

    const { data, failure } = await callPlansFn(
      {
        action: 'update-price',
        id: pricePlan.id,
        amount_cents: parsed.cents,
        updated_at: pricePlan.updated_at,
      },
      `Could not change the price of "${pricePlan.name}".`,
    );

    if (failure) {
      handleFailure(pricePlan, failure);
      setPending(null);
      // Close the dialog: it covers the stale-write banner, which is the only place
      // the Reload affordance lives. The typed price stays in the field.
      setPricePlanId(null);
      return;
    }

    const next = parsePlan(isRecord(data) ? data.plan : null);
    if (next) {
      replacePlan(next);
      // Only the price is authoritative here — any unsaved card-content edits stay put.
      setDrafts((current) => {
        const existing = current[next.id];
        const fresh = draftFromPlan(next);
        return {
          ...current,
          [next.id]: existing ? { ...existing, price: fresh.price } : fresh,
        };
      });
    }

    const amount = formatMoney(parsed.cents, pricePlan.currency);
    setStatus(`${pricePlan.name} is now ${amount} per ${pricePlan.interval} for new signups.`);
    toast.success(
      `New price saved for new signups only — "${pricePlan.name}" is now ${amount}/${pricePlan.interval}.`,
      {
        description:
          'Everyone already subscribed keeps being billed the old amount — move them in Stripe to change it.',
        duration: 9000,
      },
    );
    setPending(null);
    setPricePlanId(null);
  };

  const handleSaveTrial = async (plan: SignupPlan, days: number) => {
    if (busy) return;

    setPending(`${plan.id}:trial`);
    setStatus(days > 0 ? `Setting a ${days}-day trial on ${plan.name}…` : `Turning off the trial on ${plan.name}…`);

    const { data, failure } = await callPlansFn(
      { action: 'set-trial', id: plan.id, trial_days: days, updated_at: plan.updated_at },
      `Could not change the free trial for "${plan.name}".`,
    );

    if (failure) {
      handleFailure(plan, failure);
      setPending(null);
      return;
    }

    const next = parsePlan(isRecord(data) ? data.plan : null);
    if (next) replacePlan(next);

    const done =
      days > 0
        ? `New ${plan.name} signups now get a ${days}-day free trial.`
        : `${plan.name} no longer has a free trial — new signups pay today.`;
    setStatus(done);
    toast.success(done);
    setPending(null);
  };

  const handleVisibility = async (plan: SignupPlan, nextVisible: boolean) => {
    if (busy) return;

    setPending(`${plan.id}:visibility`);
    setStatus(`${nextVisible ? 'Showing' : 'Hiding'} ${plan.name}…`);

    const { data, failure } = await callPlansFn(
      {
        action: 'set-visibility',
        id: plan.id,
        is_visible: nextVisible,
        updated_at: plan.updated_at,
      },
      `Could not change visibility for "${plan.name}".`,
    );

    if (failure) {
      handleFailure(plan, failure);
      setPending(null);
      return;
    }

    const next = parsePlan(isRecord(data) ? data.plan : null);
    if (next) replacePlan(next);

    setStatus(
      nextVisible
        ? `${plan.name} is now on the public pricing page.`
        : `${plan.name} is hidden from the public pricing page.`,
    );
    toast.success(
      nextVisible
        ? `"${plan.name}" is live on the pricing page.`
        : `"${plan.name}" is hidden — new customers can no longer pick it.`,
    );
    setPending(null);
  };

  /**
   * A toggle in both directions. `set-highlighted` takes an optional
   * `is_highlighted`; sending `false` clears the badge, and zero highlighted plans
   * is a legitimate state. Without this the control could only ever select — which
   * is exactly the "selects but will not deselect" the admins hit.
   */
  const handleToggleHighlight = async (plan: SignupPlan, nextHighlighted: boolean) => {
    if (busy) return;

    setPending(`${plan.id}:highlight`);
    setStatus(
      nextHighlighted
        ? `Marking ${plan.name} as most popular…`
        : `Removing the most popular badge from ${plan.name}…`,
    );

    const { data, failure } = await callPlansFn(
      {
        action: 'set-highlighted',
        id: plan.id,
        updated_at: plan.updated_at,
        is_highlighted: nextHighlighted,
      },
      nextHighlighted
        ? `Could not mark "${plan.name}" as most popular.`
        : `Could not clear the most popular badge on "${plan.name}".`,
    );

    if (failure) {
      handleFailure(plan, failure);
      setPending(null);
      return;
    }

    // This action rewrites more than one row — the badge moves off whichever plan
    // held it — so the server returns the whole list, not a single plan.
    const next = parsePlanList(isRecord(data) ? data.plans : null);
    if (next.length > 0) setPlans(next);

    setStatus(
      nextHighlighted
        ? `${plan.name} is now the most popular plan.`
        : `No plan is marked most popular.`,
    );
    toast.success(
      nextHighlighted
        ? `"${plan.name}" is now the Most popular plan — the badge moved to it.`
        : `Badge removed — no plan is marked Most popular now.`,
    );
    setPending(null);
  };

  const newPrice = parsePriceToCents(newPlan.price);
  const newMin = Number(newPlan.minVehicles);
  const newMax = Number(newPlan.maxVehicles);
  const newName = newPlan.name.trim();
  const newTagline = newPlan.tagline.trim();
  const newMaxOk = newPlan.maxVehicles !== '' && Number.isInteger(newMax) && newMax >= 1 && newMax <= 10000;
  const newMinOk = newPlan.minVehicles !== '' && Number.isInteger(newMin) && newMin >= 1;
  // Say why a typed number is refused, rather than only greying out Create.
  const newRangeError =
    newPlan.minVehicles !== '' && !newMinOk
      ? 'The first number of vehicles must be at least 1.'
      : newPlan.maxVehicles !== '' && !newMaxOk
        ? 'The last number of vehicles must be between 1 and 10,000.'
        : newMinOk && newMaxOk && newMin > newMax
          ? 'The first number of vehicles must not be above the last.'
          : null;
  const newBand = newMin === newMax ? `${newMax} vehicle${newMax === 1 ? '' : 's'}` : `${newMin}–${newMax} vehicles`;
  const newValid =
    newName.length >= 2 &&
    newName.length <= 40 &&
    newTagline.length <= 160 &&
    newPrice.ok &&
    newMinOk &&
    newMaxOk &&
    !newRangeError;

  /** A new card: Stripe price first, then the row. It arrives switched off. */
  const handleCreate = async () => {
    if (busy || !newValid || !newPrice.ok) return;
    setPending('new:create');
    setStatus(`Creating ${newName}…`);
    const { data, failure } = await callPlansFn(
      {
        action: 'create',
        name: newName,
        amount_cents: newPrice.cents,
        min_vehicles: newMin,
        max_vehicles: newMax,
        tagline: newTagline,
      },
      `Could not create "${newName}".`,
    );
    setPending(null);
    if (failure) {
      setStatus(`Could not create ${newName}. ${failure.message}`);
      toast.error(failure.message);
      return;
    }
    const created = parsePlan(isRecord(data) ? data.plan : null);
    if (created) {
      setPlans((current) => sortPlans([...current, created]));
      setDrafts((current) => ({ ...current, [created.id]: draftFromPlan(created) }));
    }
    setCreateOpen(false);
    setNewPlan(EMPTY_NEW_PLAN);
    setStatus(`${newName} created. It is off until you switch it on.`);
    toast.success(`"${newName}" created — it stays off the pricing page until you switch it on.`);
  };

  /**
   * Gone for good. Anyone already subscribed keeps being billed by Stripe; the
   * server refuses the last visible plan and a plan with a signup in flight.
   */
  const handleConfirmDelete = async () => {
    if (!deletePlan || busy) return;
    const plan = deletePlan;

    setPending(`${plan.id}:delete`);
    setStatus(`Deleting ${plan.name}…`);

    const { data, failure } = await callPlansFn(
      { action: 'delete', id: plan.id, updated_at: plan.updated_at },
      `Could not delete "${plan.name}".`,
    );

    if (failure) {
      setDeletePlanId(null);
      if (failure.code === 'STALE_WRITE' || failure.code === 'LAST_VISIBLE') {
        handleFailure(plan, failure);
      } else {
        setStatus(`Could not delete ${plan.name}. ${failure.message}`);
        toast.error(failure.message);
      }
      setPending(null);
      return;
    }

    const next = parsePlanList(isRecord(data) ? data.plans : null);
    setPlans((current) => (next.length > 0 ? next : current.filter((p) => p.id !== plan.id)));
    // Every other card keeps whatever is half-typed on it.
    setDrafts((current) => {
      const rest = { ...current };
      delete rest[plan.id];
      return rest;
    });

    setStatus(`${plan.name} deleted.`);
    toast.success(`"${plan.name}" deleted — it is off the pricing page.`, {
      description: 'Anyone already subscribed to it keeps their plan and price.',
    });
    setPending(null);
    setDeletePlanId(null);
  };

  /* ------------------------------- render -------------------------------- */

  const priceDraft = pricePlan ? drafts[pricePlan.id] : undefined;
  const priceParsed = priceDraft ? parsePriceToCents(priceDraft.price) : null;


  return (
    /*
      `relative` is load-bearing, not decoration.
      Tailwind's `.sr-only` is `position: absolute`. With no positioned ancestor its
      containing block is the INITIAL containing block, so it escapes <main>'s
      overflow clip and stretches the document's own scroll height to the full
      length of the page — which is what put a second, useless scrollbar on the
      window next to <main>'s real one. Making the page root a containing block
      keeps every absolutely positioned descendant inside the one scrollport.
    */
    <div className="relative space-y-6">
      {/* ------------------------------- Header ------------------------------ */}
      <div className={cn('flex flex-wrap items-start justify-between gap-4', PAGE_HEADER)}>
        <div className={cn('flex items-start gap-3', PAGE_HEADER_TEXT)}>
          <div className={cn('min-w-0', PAGE_HEADER_TEXT)}>
            <h1 className={cn('text-2xl sm:text-3xl font-bold tracking-tight', PAGE_TITLE)}>Signup Plans</h1>
            {/*
              This used to read "Changes go live immediately", which is not true and
              cost real debugging time: the public page is ISR-cached, so an admin
              toggled a plan, reloaded drive-247.com, still saw the old grid, and
              concluded the toggle was broken when the database had in fact updated
              correctly. Say what actually happens instead.
            */}
            <p className={cn('mt-0.5 max-w-2xl text-sm text-muted-foreground', PAGE_DESCRIPTION)}>
              Plans on the drive-247.com pricing page
            </p>
          </div>
        </div>
        <div className={HEADER_ACTIONS}>
          <Button className={HEADER_PRIMARY} onClick={() => setCreateOpen(true)} disabled={loading || busy}>
            <Plus />
            New plan
          </Button>
        </div>
      </div>

      {/* The landing page version and signup email
          verification live in Settings now (Website and Signup). */}

      {/* Async status for screen readers */}
      <p role="status" aria-live="polite" className="sr-only">
        {status}
      </p>

      {/* Stale-write banner — deliberately manual, so nothing typed gets thrown away */}
      {staleWrite && (
        <div className="flex flex-wrap items-start gap-3 rounded-lg border border-warning/40 bg-warning/10 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              Another admin changed &ldquo;{staleWrite}&rdquo; while you were editing it
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Your change was refused so it could not overwrite theirs. Reload to pull in
              their version &mdash; any unsaved edits on this page will be replaced.
            </p>
          </div>
          <Button size="sm" onClick={() => void load()} disabled={loading || busy}>
            <RotateCcw className="h-4 w-4" />
            Reload
          </Button>
        </div>
      )}

      {/* Load failure */}
      {loadError && !loading && (
        <div className="flex flex-wrap items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Could not load signup plans</p>
            <p className="mt-0.5 text-sm text-muted-foreground">{loadError}</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      )}

      {/* Loading — mirrors the real two-column shape so nothing jumps when data lands */}
      {loading && (
        <div className="grid items-start gap-6 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="space-y-3">
              <Skeleton className="h-7 w-48 rounded-full" />
              <Skeleton className="h-[440px] w-full rounded-3xl" />
              <Skeleton className="h-28 w-full rounded-3xl" />
            </div>
          ))}
        </div>
      )}

      {/* Empty */}
      {!loading && !loadError && plans.length === 0 && (
        <Card>
          <EmptyState
            illustration={<PlansEmptyArt />}
            headline="No signup plans yet"
            body={
              <>
                The plans a new operator chooses from at signup. They are seeded in the database, in{' '}
                <code className="rounded bg-secondary px-1 py-0.5 text-xs">public.signup_plans</code>.
              </>
            }
          />
        </Card>
      )}

      {/*
        --------------------------- Plans -----------------------------------
        ONE grid, ONE row: the editors on the left, a single preview rail on the
        right. The rail is a direct grid item, so its containing block is a grid
        area that spans the entire row — the full height of the editor column —
        which is what lets `sticky` pin it for the whole page. The previous shape
        put a preview inside every card, where the grid area was one card tall and
        the rail could only ever stick within that card.

        Nothing here sets `overflow`, `max-height` or a viewport-relative height,
        so the layout's <main> stays the only scrollport on the screen.
      */}
      {/*
        --------------------------- Plans -----------------------------------
        The cards themselves, side by side as the public pricing page shows
        them, each edited in place (signup-plan-editable-card.tsx). The card
        is its own preview, so there is no separate preview rail.
      */}
      {!loading && plans.length > 0 && (
        <div>
          {/* pt-4: room above the tags that sit on each card's top edge. */}
          <div className="grid items-start gap-x-6 gap-y-10 pt-4 md:grid-cols-2 xl:grid-cols-3">
            {/* First here so it is easy to find; last on the pricing page. Never a checkout. */}
            <SignupEnterpriseCard />
            {plans.map((plan) => {
              const draft = drafts[plan.id];
              if (!draft) return null;
              return (
                <SignupPlanEditableCard
                  key={plan.id}
                  plan={plan}
                  draft={draft}
                  busy={busy}
                  pending={pending}
                  lastVisible={plan.is_visible && visibleCount <= 1}
                  onDraftChange={(patch) => updateDraft(plan.id, patch)}
                  onSaveContent={() => void handleSaveContent(plan)}
                  onDiscard={() =>
                    setDrafts((current) => ({
                      ...current,
                      [plan.id]: draftFromPlan(plan),
                    }))
                  }
                  onRequestPriceChange={() => setPricePlanId(plan.id)}
                  onToggleVisibility={(next) => void handleVisibility(plan, next)}
                  onToggleHighlight={(next) => void handleToggleHighlight(plan, next)}
                  onSaveTrial={(days) => void handleSaveTrial(plan, days)}
                  onRequestDelete={() => setDeletePlanId(plan.id)}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* ------------------------------ New plan ------------------------------ */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (pending !== 'new:create') setCreateOpen(open);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New plan</DialogTitle>
            <DialogDescription>
              It starts switched off, so you can finish the card before it shows on the pricing page.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="new-plan-name">Name</Label>
              <Input
                id="new-plan-name"
                autoFocus
                maxLength={40}
                placeholder="e.g. Starter"
                value={newPlan.name}
                onChange={(e) => setNewPlan((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-plan-min">Vehicles</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="new-plan-min"
                  inputMode="numeric"
                  placeholder="1"
                  aria-label="From (vehicles)"
                  value={newPlan.minVehicles}
                  onChange={(e) => setNewPlan((p) => ({ ...p, minVehicles: e.target.value.replace(/\D/g, '') }))}
                />
                <span className="shrink-0 text-sm text-muted-foreground">to</span>
                <Input
                  id="new-plan-max"
                  inputMode="numeric"
                  placeholder="5"
                  aria-label="To (vehicles), the most a signup can add"
                  value={newPlan.maxVehicles}
                  onChange={(e) => setNewPlan((p) => ({ ...p, maxVehicles: e.target.value.replace(/\D/g, '') }))}
                />
              </div>
              {newRangeError ? (
                <p className="text-xs text-destructive">{newRangeError}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {newMinOk && newMaxOk ? `Shown as “${newBand}”. ` : ''}The last number is the plan's max vehicles: a company on this plan can't add more cars than that.
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-plan-tagline">Description</Label>
              <Textarea
                id="new-plan-tagline"
                rows={2}
                maxLength={160}
                placeholder="e.g. For smaller independent operators"
                value={newPlan.tagline}
                onChange={(e) => setNewPlan((p) => ({ ...p, tagline: e.target.value }))}
                className="resize-none"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-plan-price">Price per month ($)</Label>
              <Input
                id="new-plan-price"
                inputMode="decimal"
                placeholder="129"
                value={newPlan.price}
                onChange={(e) => setNewPlan((p) => ({ ...p, price: e.target.value }))}
              />
            </div>
            {newPlan.price && !newPrice.ok && <p className="text-xs text-destructive">{newPrice.error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending === 'new:create'} onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !newValid}>
                {pending === 'new:create' && <Loader2 className="h-4 w-4 animate-spin" />}
                {pending === 'new:create' ? 'Creating…' : 'Create plan'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ------------------------------ Delete -------------------------------- */}
      <Dialog
        open={deletePlan !== null}
        onOpenChange={(open) => {
          if (!open && pending?.endsWith(':delete') !== true) setDeletePlanId(null);
        }}
      >
        <DialogContent
          className="max-w-md"
          onOpenAutoFocus={(event) => {
            // Cancel, not Delete, takes focus: a stray Enter must not delete.
            event.preventDefault();
            cancelDeleteRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Delete {deletePlan?.name || deletePlan?.plan_key}?</DialogTitle>
            <DialogDescription>
              {deletePlan &&
                `${formatMoney(deletePlan.amount_cents, deletePlan.currency)}/${deletePlan.interval}${deletePlan.fleet_band ? ` · ${deletePlan.fleet_band}` : ''}`}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <div className="space-y-1.5">
              <p className="font-medium">This removes the plan for good.</p>
              <p className="text-muted-foreground">
                It leaves the pricing page and new customers can no longer pick it. Anyone already
                subscribed keeps their plan and keeps being billed the same amount. To take it off
                the page for now, turn it off instead.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button ref={cancelDeleteRef} variant="outline" disabled={busy} onClick={() => setDeletePlanId(null)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void handleConfirmDelete()}>
              {pending?.endsWith(':delete') ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              {pending?.endsWith(':delete') ? 'Deleting…' : 'Delete plan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------- Price confirmation ------------------------- */}
      <Dialog
        open={pricePlan !== null}
        onOpenChange={(open) => {
          if (!open && pending?.endsWith(':price') !== true) setPricePlanId(null);
        }}
      >
        <DialogContent
          className="max-w-lg"
          onOpenAutoFocus={(event) => {
            // Land focus on Cancel, not Confirm — this is the most consequential
            // action on the page and must not be confirmable by a stray Enter.
            event.preventDefault();
            cancelPriceRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {pricePlan && priceParsed?.ok
                ? `Change ${pricePlan.name} to ${formatMoney(priceParsed.cents, pricePlan.currency)}/${pricePlan.interval}?`
                : 'Change price?'}
            </DialogTitle>
            <DialogDescription>
              {pricePlan && priceParsed?.ok && (
                <>
                  {formatMoney(pricePlan.amount_cents, pricePlan.currency)} &rarr;{' '}
                  <span className="font-medium text-foreground">
                    {formatMoney(priceParsed.cents, pricePlan.currency)}
                  </span>{' '}
                  per {pricePlan.interval}
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <div className="space-y-1.5">
                <p className="font-medium">
                  This mints a new Stripe Price and applies to new signups only.
                </p>
                <p className="text-muted-foreground">
                  It does <span className="font-medium text-foreground">not</span> change
                  what existing subscribers already pay. Anyone on this plan today keeps
                  being billed{' '}
                  {pricePlan
                    ? formatMoney(pricePlan.amount_cents, pricePlan.currency)
                    : 'the old amount'}{' '}
                  &mdash; move them in Stripe if you want them on the new amount.
                </p>
              </div>
            </div>
            <p className="text-muted-foreground">
              The public pricing page will show the new amount immediately. The old Stripe
              Price stays in place for everyone already attached to it.
            </p>
          </div>

          <DialogFooter>
            <Button
              ref={cancelPriceRef}
              variant="outline"
              disabled={busy}
              onClick={() => setPricePlanId(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={busy || !priceParsed?.ok}
              onClick={() => void handleConfirmPrice()}
            >
              {pending?.endsWith(':price') && <Loader2 className="h-4 w-4 animate-spin" />}
              {pending?.endsWith(':price') ? 'Creating price…' : 'Create new price'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
