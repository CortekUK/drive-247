'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';

import { useTenant } from '@/contexts/TenantContext';
import { supabase } from '@/integrations/supabase/client';
import {
  TOUR_SYNC_READY_EVENT,
  isTourSyncReady,
  noteTourWrite,
} from '@/lib/tour-sync';
import { useAuth } from '@/stores/auth-store';
import { usePortalExperience, useV2 } from '@/lib/v2-context';
import { useIsLean } from '@/lib/lean-context';
import { getBookingBaseUrl } from '@/lib/booking-url';
import { useBookingSiteHeld } from '@/hooks/use-card-for-publish';
import { useFirstRunWizard } from '@/hooks/use-first-run-wizard';
import { useManagerPermissions } from '@/hooks/use-manager-permissions';
import { useRentalCreationGate } from '@/hooks/use-rental-creation-gate';
import { arrivalHoldMs } from '@/lib/first-run-arrival';
import { toast } from '@/hooks/use-toast';
import { CONNECT_STRIPE_HREF, openOnboardingCall, useFirstSteps } from '@/hooks/use-first-steps';
import {
  getSystemAnnouncementPriority,
  useSystemAnnouncementPriority,
} from '@/lib/announcements/system-priority';
import { isOnboardingCallOpen, useOnboardingCallOpen } from '@/lib/onboarding-call-open';
import {
  AUTOSTART_DELAY_MS,
  REPLAY_TOUR_EVENT,
  buildTour,
  clearTourProgress,
  decideResume,
  hasSeenTour,
  isRequiredTourCompany,
  isTourWorthRunning,
  markTourSeen,
  readTourProgress,
  resolveStep,
  withoutHeading,
  ownThings,
  EMPTY_BOX,
  routePathname,
  routeSearch,
  safeStorage,
  shouldAutostartTour,
  stepIsOnRoute,
  tourProgressKey,
  tourSeenKey,
  writeTourProgress,
  MAX_RESUME_PROMPTS,
  type ReplayTourDetail,
  type ResolvedStep,
  type TourAction,
  type TourBuildContext,
  type TourStep,
} from '@/lib/first-rental-tour';
import {
  RUN_TAB_TOUR_EVENT,
  getTabTour,
  getTopic,
  markTopicDone,
  nextTopic,
  readEmptyTabs,
  readSampleIds,
  saveTopicStep,
  topicAvailable,
  type RunTabTourDetail,
  type TabTour,
  type TabTourTopic,
} from '@/lib/tab-tours';

/**
 * The first-rental walkthrough's state machine.
 *
 * GATING — northwind only, keyed on the tenant's SLUG.
 * ---------------------------------------------------
 * The slug comes from `tenant.slug` — the row that actually came back — and
 * never from `tenantSlug`, which TenantContext derives from
 * `window.location.hostname` in an effect before any lookup has happened.
 * Keying on the resolved row buys the third gate case for free: a bogus host
 * like `nosuchtenant.portal.…` leaves `tenant` null, so `isLeanTenant(undefined)`
 * is false and the tour cannot run; and a host that merely SPELLS the canary in
 * an environment where the canary does not exist gets the same answer.
 *
 * Never key on the id. `northwind` is 6e5c544f-… in production and 8e6bc88f-…
 * on the staging branch, so an id-keyed gate silently resolves to the ungated
 * path in whichever environment it was not written against — no error, no
 * failed build, the screen simply never changes.
 *
 * ORDERING — this is step 7, and step 6 is the wizard.
 * ---------------------------------------------------
 * `useFirstRunWizard` is consulted rather than duplicated. The tour waits not
 * only for the wizard to be closed but for it to have SAID it will not open:
 * its query settles a beat after mount, and starting inside that beat is
 * exactly how two full-screen surfaces end up stacked on a brand-new operator.
 *
 * THE PHASES
 * ----------
 *   idle        nothing on screen
 *   prompt      "pick up where you left off?" — Resume / Start over / Dismiss
 *   transit     a step just became current; decide whether to navigate
 *   navigating  we asked the router for the step's route; waiting to arrive
 *   waiting     on the route; polling for the step's anchor to mount
 *   showing     the card is up
 *
 * CROSSING PAGES
 * --------------
 * Steps carry a route. Moving to a step on another route persists progress
 * FIRST (so a reload mid-navigation lands on the right step) and then pushes
 * the route. On arrival the hook polls for the anchor — every page fetches its
 * data and its anchors mount late — and if the anchor never shows within the
 * budget it SKIPS the step. A step pointing at nothing never renders; that
 * exact failure killed the previous tour attempt.
 *
 * WANDERING OFF
 * -------------
 * If the pathname changes under a step we are showing (a sidebar click, the
 * browser back button) the tour PAUSES rather than following: it writes
 * `paused` progress and gets off the screen. The dashboard then offers to
 * resume — at most `MAX_RESUME_PROMPTS` times, and never anywhere else. The
 * same happens when the operator clicks the very thing being pointed at on a
 * step that opens a dialog (Add Vehicle, Add Customer): they are doing the
 * real thing, and a coach mark floating over the dialog would be in the way.
 *
 * SYSTEM ANNOUNCEMENTS GO FIRST
 * ----------------------------
 * A system announcement dialog outranks everything here that opens BY ITSELF
 * (lib/announcements/system-priority.ts). While one is due or open:
 *   - autostart, the silent resume after a reload, and the resume prompt do not
 *     start;
 *   - a run that STARTED BY ITSELF (autostart or silent resume) and that the
 *     operator has not touched yet (no Next, no Back) steps aside: the "seen"
 *     flag and the saved progress go back to exactly what they were before it
 *     launched, and it launches again once the dialog is closed;
 *   - the resume prompt steps aside without counting as one of its
 *     `MAX_RESUME_PROMPTS` offers, and comes back after the close.
 * Nothing is recorded as skipped, dismissed or paused for yielding. A run the
 * operator started (the menu, a tab's tour button, Resume, Start over) or has
 * pressed Next/Back in is NOT interrupted: its card carries no
 * `data-yields-to-system`, so the system dialog waits for the tour to end.
 */

/** How long to wait for a step's anchor before skipping the step. */
export const ANCHOR_WAIT_MS = 6_000;
/**
 * A shorter budget for the NEXT step on the same route once one has timed out
 * there. Three in-flow steps share `/rentals/new`; if the form never mounted
 * for the first, it will not mount for the others either, and 18 seconds of
 * "setting up…" is the tour dying slowly.
 */
export const ANCHOR_WAIT_SHORT_MS = 1_500;
export const ANCHOR_POLL_MS = 100;
/** A tab tour step's wait: records load their sections after the page itself. */
export const TAB_ANCHOR_WAIT_MS = 12_000;

/** How long a tab tour waits for a step's own thing before it settles for the page's heading. */
export const HEADING_WAIT_MS = 2_500;
/** How long a `router.push` may take before we assume it did not happen. */
export const NAV_TIMEOUT_MS = 10_000;
/**
 * `AUTOSTART_DELAY_MS` — a beat after the dashboard paints before the Welcome
 * card comes up — is imported from `lib/first-rental-tour` rather than declared
 * here, because `lib/first-run-arrival` reasons about it too.
 *
 * It is a FLOOR, not the whole wait: see the autostart effect, which adds
 * whatever is left of the first-run confetti.
 */

export type TourPhase = 'idle' | 'prompt' | 'transit' | 'navigating' | 'waiting' | 'showing';

export interface FirstRentalTourState {
  phase: TourPhase;
  /** Is a card on screen right now? (`phase === 'showing'`) */
  active: boolean;
  /** This user's steps — filtered and rerouted at launch. */
  steps: readonly TourStep[];
  /** Index into `steps`. */
  index: number;
  /** The step on screen, resolved. Null unless `phase === 'showing'`. */
  current: ResolvedStep | null;
  /** The optional context line for the current step (the booking URL). */
  detail: string | null;
  next: () => void;
  back: () => void;
  /** Skip. Ends the run for good — progress cleared, seen stays marked. */
  end: () => void;
  /** Finish from the last card and go home to the dashboard. */
  finishToDashboard: () => void;
  /** The card's anchor left the DOM. Re-resolve, or skip the step. */
  anchorLost: () => void;
  /** The operator clicked the anchor on a step that opens a dialog. */
  pause: () => void;
  /** Resume-prompt actions. */
  resume: () => void;
  startOver: () => void;
  dismissPrompt: () => void;
  /** Is this user/tenant eligible at all? Drives the menu item's visibility. */
  isEligible: boolean;
  /** The step's words for this company (`bodyFor`), when they differ from `step.body`. */
  body?: string;
  /** Buttons on the card that do something (Connect Stripe, Book a call, Next topic). */
  actions: readonly TourAction[];
  /** The card's title for this company (`titleFor`), else the step's own. */
  title: string;
  runAction: (id: TourAction['id']) => void;
  /** Opens Bryan's calendar over the tour, which stays where it is. Null unless this stop offers it. */
  bookCall: (() => void) | null;
  /** The tab tour topic on screen, for the card's heading. Null on the quick tour. */
  tabTopic: { tourLabel: string; topicTitle: string } | null;
  /**
   * A required run (a new company's first visit): no close, no Skip, no Esc,
   * the page behind is not clickable, and the last card is the only way out.
   */
  required: boolean;
  /**
   * The run on screen started by itself and the operator has not touched it, so
   * it steps aside for a system announcement dialog. Rendered as
   * `data-yields-to-system` on the card and the transit pill (the resume prompt
   * always yields).
   */
  yieldsToSystem: boolean;
}

/**
 * A run that launched by itself, with the storage it overwrote, so stepping aside
 * for a system announcement can put everything back exactly as it was.
 */
interface AutoRun {
  kind: 'autostart' | 'resume';
  seenRaw: string | null;
  progressRaw: string | null;
}

function readRaw(key: string): string | null {
  const storage = safeStorage();
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function restoreRaw(key: string, raw: string | null): void {
  const storage = safeStorage();
  if (!storage) return;
  try {
    if (raw === null) storage.removeItem(key);
    else storage.setItem(key, raw);
    noteTourWrite(key);
  } catch {
    // Blocked storage: nothing was written in the first place.
  }
}

export function useFirstRentalTour(suppressed: boolean): FirstRentalTourState {
  const { tenant } = useTenant();
  const { appUser, loading: authLoading } = useAuth();
  const hasV2Chrome = useV2('chrome');
  const pathname = usePathname();
  const router = useRouter();
  const wizard = useFirstRunWizard();
  const {
    isManager,
    isLoading: permissionsLoading,
    canAccessRoute,
    canEdit,
    canViewSettings,
  } = useManagerPermissions();
  const { blocked: rentalCreationBlocked, isLoading: rentalGateLoading } =
    useRentalCreationGate();
  // Stripe and the call with Bryan, for the quick tour's last card. On a
  // /fake-quick-tour run this is the pretend new company.
  const firstSteps = useFirstSteps();

  // Was this company created after the required quick tour went live?
  const createdAtQuery = useQuery({
    queryKey: ['tenant-created-at', tenant?.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('tenants')
        .select('created_at')
        .eq('id', tenant!.id)
        .maybeSingle();
      if (error) throw error;
      return (data?.created_at as string | null) ?? null;
    },
    enabled: !!tenant?.id,
    staleTime: Infinity,
    retry: 1,
  });
  // A failed read counts as an existing company: closable, as before.
  const companySettled = !tenant?.id || !createdAtQuery.isLoading;
  const isNewCompany = isRequiredTourCompany(createdAtQuery.data);

  // The saved tour state has come back from the database (TourSync).
  const [syncReady, setSyncReady] = useState(isTourSyncReady);
  useEffect(() => {
    const sync = () => setSyncReady(isTourSyncReady());
    sync();
    window.addEventListener(TOUR_SYNC_READY_EVENT, sync);
    return () => window.removeEventListener(TOUR_SYNC_READY_EVENT, sync);
  }, []);

  /** The run on screen is required. A ref for the callbacks, state for the card. */
  const requiredRef = useRef(false);
  const [required, setRequiredState] = useState(false);
  const setRequired = useCallback((value: boolean) => {
    requiredRef.current = value;
    setRequiredState(value);
  }, []);

  const [phase, setPhase] = useState<TourPhase>('idle');
  const [steps, setSteps] = useState<readonly TourStep[]>([]);
  const [index, setIndex] = useState(0);
  const [current, setCurrent] = useState<ResolvedStep | null>(null);

  // A system announcement dialog is due or on screen: it goes first.
  // Bryan's calendar open counts as busy too: the tour waits for it to close.
  const callOpen = useOnboardingCallOpen();
  const systemBusy = useSystemAnnouncementPriority() !== 'idle' || callOpen;
  /** Set while the run on screen launched by itself and is still untouched. */
  const [autoRun, setAutoRunState] = useState<AutoRun | null>(null);
  const autoRunRef = useRef<AutoRun | null>(null);
  const setAutoRun = useCallback((next: AutoRun | null) => {
    autoRunRef.current = next;
    setAutoRunState(next);
  }, []);
  /** The resume prompt stepped aside for a system dialog; bring it back without counting it again. */
  const promptYieldedRef = useRef(false);

  const isCanary = useIsLean();
  const { held: bookingSiteHeld } = useBookingSiteHeld();
  const { v2Link } = usePortalExperience();
  const appUserId = appUser?.id ?? null;
  const authReady = !authLoading && !!appUser?.is_active;

  // The wizard is "pending" while it is up AND while it has not yet decided.
  const wizardPending = wizard.shouldShow || wizard.isLoading;

  // `buildTour` reads the manager's grants and the Stripe gate. Both arrive
  // from queries; launching before they land would drop steps a manager
  // actually has, or route the rental steps the wrong way. Non-managers never
  // wait (their query is disabled), and non-lean tenants never wait on the
  // gate (same).
  const gatesSettled =
    (!isManager || !permissionsLoading) && !rentalGateLoading && companySettled && syncReady;

  // Eligible to be OFFERED the tour — the menu item's gate. Deliberately looser
  // than the autostart gate: it ignores `alreadySeen` (replaying is the whole
  // point of the menu item) and the dashboard route (the menu is reachable
  // from every page, and the walkthrough navigates itself home).
  const isEligible = isCanary && hasV2Chrome && authReady;

  // The build context is rebuilt every render — the permission callbacks are
  // new identities each time — and read through a ref so no effect has to list
  // them as dependencies and re-arm itself on every paint.
  const ctxRef = useRef<TourBuildContext>({
    canAccessRoute: () => true,
    canEdit: () => true,
    canViewSettings: () => true,
    isMobile: false,
    rentalCreationBlocked: false,
    bookingUrl: null,
  });
  ctxRef.current = {
    canAccessRoute,
    canEdit,
    canViewSettings,
    isMobile: typeof window !== 'undefined' && window.innerWidth < 768,
    rentalCreationBlocked,
    bookingUrl: getBookingBaseUrl(tenant?.slug),
    bookingSiteHeld,
    firstSteps: firstSteps.ready
      ? {
          stripeConnected: firstSteps.stripeConnected,
          // Bryan's card shows for owners only (onboarding-call-sidebar.tsx), so
          // for other staff there is no call stop either.
          call:
            firstSteps.fake || appUser?.role === 'head_admin' || appUser?.role === 'admin' ? firstSteps.call : 'none',
          callTime: firstSteps.callTime,
        }
      : undefined,
  };

  const stepsRef = useRef<readonly TourStep[]>(steps);
  stepsRef.current = steps;
  const indexRef = useRef(index);
  indexRef.current = index;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  /** Where we asked the router to take us, and from where. */
  const navRef = useRef<{ from: string | null; to: string } | null>(null);
  /** The route on which the last anchor wait timed out, for the short budget. */
  const timedOutRouteRef = useRef<string | null>(null);

  /**
   * The tab tour currently running, or null when this is the first-rental
   * walkthrough.
   *
   * ONE machine runs both kinds. The alternative — a second
   * `useFirstRentalTour` per tab — would arm a second autostart timer and a
   * second replay listener, which the header comment on
   * `useFirstRentalTourEligible` already warns about: three tab tours would
   * mean three listeners on one event and three cards stacked on one screen.
   *
   * A ref rather than state on purpose. It is read inside callbacks that must
   * not re-create themselves when it changes, and every place that reads it
   * already re-renders for its own reasons.
   */
  const activeTabTourRef = useRef<{ tour: TabTour; topic: TabTourTopic } | null>(null);
  /** The same, as state, for the card's heading. */
  const [tabTopic, setTabTopic] = useState<{ tourLabel: string; topicTitle: string } | null>(null);
  /** A dialog a tab tour step opened, to close when the tour moves out of it. */
  const openedDialogRef = useRef<string | null>(null);

  // --- Transitions -------------------------------------------------------

  const clearAll = useCallback(() => {
    navRef.current = null;
    timedOutRouteRef.current = null;
    activeTabTourRef.current = null;
    setTabTopic(null);
    if (openedDialogRef.current) {
      closeDialog(openedDialogRef.current);
      openedDialogRef.current = null;
    }
    setAutoRun(null);
    setRequired(false);
    setCurrent(null);
    setSteps([]);
    setIndex(0);
    setPhase('idle');
  }, [setAutoRun, setRequired]);

  /** Make step `i` of `list` current. Persists first, then transits. */
  const goTo = useCallback(
    (i: number, list: readonly TourStep[] = stepsRef.current) => {
      const step = list[i];
      if (!step) return;
      // Tab tours keep no progress. Ten steps mostly on one route is not a
      // journey worth restoring, and the resume path is what forces "home is
      // the dashboard" into four separate places — a paused Customers tour
      // would otherwise offer to resume itself on the dashboard. The launch
      // button is always on screen, which is a better answer than a prompt.
      const tab = activeTabTourRef.current;
      if (!tab) {
        writeTourProgress(appUserId, { stepId: step.id, status: 'active', required: requiredRef.current });
      } else {
        saveTopicStep(tab.tour.id, appUserId, tab.topic.id, step.id);
      }
      navRef.current = null;
      setCurrent(null);
      setIndex(i);
      setPhase('transit');
    },
    [appUserId],
  );

  /** Finishing, skipping and dismissing are the same act: the run is over. */
  const finish = useCallback(() => {
    // A tab tour closed part way: its topic stays in progress at this step.
    if (activeTabTourRef.current) {
      clearAll();
      return;
    }
    clearTourProgress(appUserId);
    markTourSeen(appUserId);
    clearAll();
  }, [appUserId, clearAll]);

  /** Close, Esc, Skip, Later. A required run only ends from its last card. */
  const end = useCallback(() => {
    if (requiredRef.current && indexRef.current < stepsRef.current.length - 1) return;
    finish();
  }, [finish]);

  const finishToDashboard = useCallback(() => {
    // A tab tour ends where it ran. Sending someone back to the dashboard after
    // they asked to be shown around Vehicles would undo the thing they were
    // doing — and the last step is usually pointing at something on that page.
    const wasTabTour = activeTabTourRef.current !== null;
    finish();
    if (!wasTabTour && pathnameRef.current !== '/') router.push('/');
  }, [finish, router]);

  /** Step aside, remembering where we were. The dashboard offers to resume. */
  const pause = useCallback(() => {
    const step = stepsRef.current[indexRef.current];
    if (step && !activeTabTourRef.current) {
      writeTourProgress(appUserId, { stepId: step.id, status: 'paused', required: requiredRef.current });
    }
    clearAll();
  }, [appUserId, clearAll]);

  /** One step forward, or finish from the last. Says nothing about who asked. */
  const advance = useCallback(() => {
    const i = indexRef.current;
    if (i >= stepsRef.current.length - 1) {
      const tab = activeTabTourRef.current;
      if (tab) markTopicDone(tab.tour.id, appUserId, tab.topic.id);
      finish();
      return;
    }
    goTo(i + 1);
  }, [finish, goTo, appUserId]);

  const next = useCallback(() => {
    // The operator is driving now; a system dialog waits for the tour to end.
    setAutoRun(null);
    advance();
  }, [advance, setAutoRun]);

  const back = useCallback(() => {
    setAutoRun(null);
    goTo(Math.max(0, indexRef.current - 1));
  }, [goTo, setAutoRun]);

  /**
   * The anchor never mounted (or left). Move on — or, if this was the last
   * step, finish. Remember the route so the next step on it waits less.
   */
  const skipForward = useCallback(() => {
    const step = stepsRef.current[indexRef.current];
    if (step?.route) timedOutRouteRef.current = routePathname(step.route);
    // Not the operator's doing, so an untouched run stays untouched.
    advance();
  }, [advance]);

  /** The card noticed its anchor detached. Try again, then skip. */
  const anchorLost = useCallback(() => {
    if (phaseRef.current !== 'showing') return;
    setCurrent(null);
    setPhase('waiting');
  }, []);

  /**
   * Launch. Builds THIS user's step list and refuses to start on fewer than
   * two anchored steps — a walkthrough of an intro and a finale is not one.
   */
  const launch = useCallback(
    (opts: {
      markSeen: boolean;
      fromIndex?: number;
      tour?: TabTour | null;
      /** The tab tour topic to run, and where in it to start. */
      topic?: TabTourTopic | null;
      fromStepId?: string;
      /** Launched by the page itself rather than by the operator. */
      auto?: AutoRun['kind'];
      /** A new company's first visit (quick tour only). */
      required?: boolean;
    }): boolean => {
      if (typeof document === 'undefined') return false;
      const tabTour = opts.tour ?? null;
      // `sampleIds` is read from the DOM, so it is resolved HERE — once, at
      // launch — rather than in the per-render context. It costs three
      // querySelectors, and it decides both which record steps survive and
      // which VARIANT this run is.
      const sampleIds = tabTour ? readSampleIds() : undefined;
      const ctx: TourBuildContext = tabTour
        ? { ...ctxRef.current, sampleIds, emptyTabs: readEmptyTabs() }
        : ctxRef.current;
      const topic = tabTour ? opts.topic ?? null : null;
      if (tabTour && (!topic || !topicAvailable(topic, ctx))) return false;
      const built = buildTour(ctx, topic ? topic.steps : undefined);
      // A topic only needs one step on screen; the quick tour needs two stops.
      if (topic ? built.length === 0 : !isTourWorthRunning(built)) return false;
      // Before anything below writes: what to put back if this run has to step
      // aside, untouched, for a system announcement dialog.
      const auto: AutoRun | null =
        opts.auto && !tabTour
          ? {
              kind: opts.auto,
              seenRaw: readRaw(tourSeenKey(appUserId)),
              progressRaw: readRaw(tourProgressKey(appUserId)),
            }
          : null;
      // UP FRONT, before any state flips — so a re-render, a second effect pass
      // or another tab cannot fire this twice.
      if (opts.markSeen && !tabTour) markTourSeen(appUserId);
      const fromStep = opts.fromStepId ? built.findIndex((st) => st.id === opts.fromStepId) : -1;
      const start = Math.min(Math.max(0, fromStep >= 0 ? fromStep : opts.fromIndex ?? 0), built.length - 1);
      timedOutRouteRef.current = null;
      // A new topic replaces a dialog the last one left open.
      if (openedDialogRef.current) {
        closeDialog(openedDialogRef.current);
        openedDialogRef.current = null;
      }
      activeTabTourRef.current = tabTour && topic ? { tour: tabTour, topic } : null;
      setTabTopic(tabTour && topic ? { tourLabel: tabTour.label, topicTitle: topic.title } : null);
      setRequired(!tabTour && !!opts.required);
      setSteps(built);
      goTo(start, built);
      setAutoRun(auto);
      return true;
    },
    [appUserId, goTo, setAutoRun, setRequired],
  );

  // --- Resume-prompt actions ----------------------------------------------

  const resume = useCallback(() => {
    const progress = readTourProgress(appUserId);
    const built = buildTour(ctxRef.current);
    const decision = decideResume(progress, pathnameRef.current, built);
    const from = decision.kind === 'none' ? 0 : decision.index;
    if (!launch({ markSeen: false, fromIndex: from, required: !!progress?.required })) finish();
  }, [appUserId, launch, finish]);

  const startOver = useCallback(() => {
    clearTourProgress(appUserId);
    if (!launch({ markSeen: true })) clearAll();
  }, [appUserId, launch, clearAll]);

  const dismissPrompt = useCallback(() => {
    clearTourProgress(appUserId);
    markTourSeen(appUserId);
    clearAll();
  }, [appUserId, clearAll]);

  // --- The drive: route, wait, show ---------------------------------------

  useEffect(() => {
    if (phase === 'idle') return;
    // feat-005 F26: never pull someone off a page while the tour is told to
    // step aside (Billing, Settings, a payment due). The pause effect below
    // then parks the run; without this the push back to the step's route won.
    if (suppressed) return;

    // The prompt lives on the dashboard only. Leave with it, and it goes.
    if (phase === 'prompt') {
      if (pathname !== '/') setPhase('idle');
      return;
    }

    const step = steps[index];
    if (!step) {
      finish();
      return;
    }
    const onRoute = stepIsOnRoute(step, pathname);

    if (phase === 'transit') {
      // Already here? A route with a query (settings?tab=branding) still needs
      // the push when the query differs: same pathname, but the page reads the
      // tab from the URL and the anchor lives inside that tab.
      const wantSearch = step.route ? routeSearch(step.route) : '';
      const haveSearch = typeof window === 'undefined' ? '' : window.location.search;
      const needsPush = !onRoute || (wantSearch !== '' && wantSearch !== haveSearch);
      if (!needsPush || step.route === null) {
        setPhase('waiting');
        return;
      }
      navRef.current = { from: pathname, to: routePathname(step.route) };
      setPhase('navigating');
      router.push(step.route);
      return;
    }

    if (phase === 'navigating') {
      const nav = navRef.current;
      if (onRoute) {
        navRef.current = null;
        setPhase('waiting');
        return;
      }
      if (nav && pathname === nav.from) {
        // Still on the origin. Give the router its time, then give up: an
        // operator staring at a "heading to…" pill forever is the stall we
        // are here to avoid.
        const timer = setTimeout(() => pause(), NAV_TIMEOUT_MS);
        return () => clearTimeout(timer);
      }
      // Somewhere else entirely — they clicked away mid-transition.
      pause();
      return;
    }

    // waiting | showing
    if (!onRoute) {
      // The pathname changed under us. They wandered; step aside.
      pause();
      return;
    }

    if (phase === 'showing') {
      // Load the next stop's page while this card is read, so Next is quick.
      const nextRoute = steps[index + 1]?.route;
      if (nextRoute && !stepIsOnRoute(steps[index + 1], pathname)) router.prefetch(routePathname(nextRoute));
      return;
    }

    // phase === 'waiting': poll for the anchor, then skip.
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let elapsed = 0;
    // A step that can stand without its anchor only waits briefly: on the
    // dashboard the chrome it points at is already there, or it is not coming.
    // A tab tour step often stands inside a record that is still loading, and
    // one record's sections are not another's, so it waits longer and the
    // "same route timed out" shortcut does not apply to it.
    const budget = activeTabTourRef.current
      ? step.centerIfMissing
        ? ANCHOR_WAIT_SHORT_MS
        : TAB_ANCHOR_WAIT_MS
      : step.centerIfMissing ||
          (step.route && timedOutRouteRef.current === routePathname(step.route))
        ? ANCHOR_WAIT_SHORT_MS
        : ANCHOR_WAIT_MS;

    // A step inside a dialog: open it first (once). A step that is not in that
    // dialog closes the one an earlier step opened.
    let openTimer: ReturnType<typeof setTimeout> | undefined;
    if (step.opens) {
      const { trigger: triggers, dialog } = step.opens;
      const openIt = () => {
        if (cancelled || document.querySelector(dialog)) return;
        const trigger = findVisible(triggers);
        if (trigger instanceof HTMLElement) trigger.click();
      };
      // A different one is still open from the last step (the phone menu
      // before Trax): close it first, or it eats the next Escape and covers
      // what opens next.
      const previous = openedDialogRef.current;
      // Unless the button that opens the next one is inside it: an invoice's
      // pencil is on the invoice, so closing the invoice lost the button.
      const insidePrevious = !!previous && !!findVisible([triggers[0]])?.closest(previous);
      if (previous && previous !== dialog && !insidePrevious && document.querySelector(previous)) {
        closeDialog(previous);
        openTimer = setTimeout(openIt, 350);
      } else {
        openIt();
      }
      openedDialogRef.current = dialog;
    } else if (openedDialogRef.current || step.closesDialogs) {
      closeDialog(openedDialogRef.current ?? '[role="dialog"]:not([data-first-rental-tour])');
      openedDialogRef.current = null;
    }

    const tabRun = !!activeTabTourRef.current;
    const wantSearch = step.route ? routeSearch(step.route) : '';
    /** Time spent on the step's own section, not the one the tour is leaving. */
    let settled = 0;

    const attempt = () => {
      if (cancelled) return;
      let resolved = resolveStep(tabRun ? withoutHeading(step) : step, document);
      if (tabRun && !resolved) {
        if (!wantSearch || window.location.search === wantSearch) settled += ANCHOR_POLL_MS;
        if (settled >= HEADING_WAIT_MS || elapsed >= HEADING_WAIT_MS * 2) {
          resolved = resolveStep(step, document);
          // Only the heading is there. One card on it is enough: a step in the
          // middle of the topic is left out rather than piled onto it.
          if (resolved && index > 0 && index < steps.length - 1) {
            goTo(index, steps.filter((s) => s !== step));
            setSteps(steps.filter((s) => s !== step));
            return;
          }
        }
      }
      if (resolved?.element?.matches(EMPTY_BOX)) {
        // Nothing on this page yet: this card says so, and the rest of the
        // page's steps have nothing to point at.
        const rest = steps.slice(index + 1);
        const other = rest.findIndex((s) => s.route !== step.route);
        const samePage = other < 0 ? rest : rest.slice(0, other);
        const gone = samePage.filter((s) => !s.opens && !resolveStep(ownThings(s), document));
        if (gone.length > 0) setSteps(steps.filter((s) => !gone.includes(s)));
        if (step.whenEmpty) resolved = { ...resolved, step: { ...step, ...step.whenEmpty } };
      }
      if (resolved) {
        setCurrent(resolved);
        setPhase('showing');
        return;
      }
      elapsed += ANCHOR_POLL_MS;
      if (elapsed >= budget) {
        if (step.centerIfMissing) {
          // Its row is hidden for this user (opt-in, no grant, collapsed
          // rail). The sentence still holds, so say it centred.
          setCurrent(resolveStep({ ...step, anchors: [], side: 'center' }, document));
          setPhase('showing');
          return;
        }
        skipForward();
        return;
      }
      timer = setTimeout(attempt, ANCHOR_POLL_MS);
    };
    attempt();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (openTimer) clearTimeout(openTimer);
    };
  }, [phase, index, steps, pathname, router, finish, pause, skipForward, suppressed, goTo]);

  // --- Autostart ---------------------------------------------------------
  //
  // One attempt per mount, guarded by a ref rather than by state so a re-render
  // caused by any of the queries settling cannot re-arm it.
  const autostartDone = useRef(false);

  useEffect(() => {
    if (autostartDone.current || phase !== 'idle') return;
    if (!gatesSettled) return;
    // A system announcement dialog goes first; this effect re-runs when it is closed.
    // Read the store too: the host publishes in a layout effect of the SAME commit this
    // effect belongs to, after this render took its snapshot.
    if (systemBusy || getSystemAnnouncementPriority() !== 'idle') return;
    // An interrupted run is the resume effect's business, not autostart's.
    if (readTourProgress(appUserId)) return;

    const go = shouldAutostartTour({
      // The menu still offers the tour on a v2 link; it just does not start by itself.
      isCanary: isCanary && !v2Link,
      hasV2Chrome,
      onDashboard: pathname === '/',
      authReady,
      blockingGateOpen: suppressed,
      wizardPending,
      alreadySeen: hasSeenTour(appUserId),
      syncReady,
    });
    if (!go) return;

    // A beat, so the Welcome card comes up over a painted dashboard rather
    // than a skeleton. Every step after it waits for its own anchor.
    //
    // Plus the rest of the first-run confetti, if a burst is in the air. That
    // is 0ms on every ordinary dashboard load — `arrivalHoldMs()` only returns
    // anything when this user has just come through the wizard AND the burst
    // actually drew (not under reduced motion, not on a browser without the
    // Web Animations API). Without it the Welcome card lands two seconds into
    // a 2.6s celebration and asks the operator to read it through falling
    // confetti.
    const wait = AUTOSTART_DELAY_MS + arrivalHoldMs();
    const timer = setTimeout(() => {
      if (autostartDone.current || phaseRef.current !== 'idle') return;
      if (getSystemAnnouncementPriority() !== 'idle' || isOnboardingCallOpen()) return;
      if (launch({ markSeen: true, auto: 'autostart', required: isNewCompany })) autostartDone.current = true;
    }, wait);
    return () => clearTimeout(timer);
  }, [
    phase,
    gatesSettled,
    systemBusy,
    isCanary,
    v2Link,
    hasV2Chrome,
    pathname,
    authReady,
    suppressed,
    wizardPending,
    appUserId,
    launch,
    syncReady,
    isNewCompany,
  ]);

  // --- Resume ------------------------------------------------------------
  //
  // Reload on a step's own route: pick up silently. Land on the dashboard with
  // an interrupted run: offer to. Once per dashboard visit, a few times at
  // most, and never on any other page.
  const promptedOnThisVisit = useRef(false);
  useEffect(() => {
    if (pathname !== '/') {
      promptedOnThisVisit.current = false;
      promptYieldedRef.current = false;
    }
  }, [pathname]);

  useEffect(() => {
    if (phase !== 'idle') return;
    if (!isEligible || suppressed || wizardPending || !gatesSettled) return;
    // A system announcement dialog goes first; this effect re-runs when it is closed.
    // The store as well as the snapshot, as in autostart above: never offer (and count)
    // a prompt that would only step aside in the next render.
    if (systemBusy || getSystemAnnouncementPriority() !== 'idle') return;
    const progress = readTourProgress(appUserId);
    if (!progress) return;

    const built = buildTour(ctxRef.current);
    if (!isTourWorthRunning(built)) {
      clearTourProgress(appUserId);
      return;
    }
    const decision = decideResume(progress, pathname, built);
    if (decision.kind === 'resume') {
      launch({ markSeen: false, fromIndex: decision.index, auto: 'resume', required: !!progress.required });
      return;
    }
    if (decision.kind === 'prompt') {
      if (promptYieldedRef.current) {
        // It already counted when it first came up, then stepped aside.
        promptYieldedRef.current = false;
        setPhase('prompt');
        return;
      }
      if (promptedOnThisVisit.current) return;
      if (progress.prompts >= MAX_RESUME_PROMPTS) {
        // Asked enough. Silence is their answer.
        clearTourProgress(appUserId);
        return;
      }
      promptedOnThisVisit.current = true;
      writeTourProgress(appUserId, {
        stepId: progress.stepId,
        status: progress.status,
        prompts: progress.prompts + 1,
      });
      setPhase('prompt');
    }
  }, [phase, isEligible, suppressed, wizardPending, gatesSettled, systemBusy, appUserId, pathname, launch]);

  // --- Replay, from the user menu ----------------------------------------
  useEffect(() => {
    if (!isEligible) return;
    const onReplay = (event: Event) => {
      // An explicit request bypasses `alreadySeen` and the dashboard-route
      // check — the walkthrough navigates itself home — but not the step
      // filter, which is a correctness rule rather than a preference.
      const detail = (event as CustomEvent<ReplayTourDetail | undefined>).detail ?? {};
      clearTourProgress(appUserId);
      const built = buildTour(ctxRef.current);
      const from = detail.stepId ? Math.max(0, built.findIndex((s) => s.id === detail.stepId)) : 0;
      if (!launch({ markSeen: true, fromIndex: from, required: !!detail.required })) {
        toast({
          title: 'Nothing to walk through just yet',
          description:
            'The walkthrough points at Vehicles, Customers and Rentals, and none of those are available to this account.',
        });
      }
    };
    window.addEventListener(REPLAY_TOUR_EVENT, onReplay);
    return () => window.removeEventListener(REPLAY_TOUR_EVENT, onReplay);
  }, [isEligible, launch, appUserId]);

  // --- Run a tab tour, from the button on that tab ------------------------
  //
  // One listener on one machine, told WHICH tour to run through the event's
  // detail. Three per-tour events (or three mounted machines) would mean a
  // single dispatch starting several tours at once.
  useEffect(() => {
    if (!isEligible) return;
    const onRunTab = (event: Event) => {
      const detail = (event as CustomEvent<RunTabTourDetail>).detail;
      const tour = getTabTour(detail?.tourId);
      if (!tour) return;
      const topic = getTopic(tour, detail.topicId);
      if (!topic) return;
      // Never over a required quick tour: the new company finishes that first.
      if (requiredRef.current) return;
      // An explicit request wins over whatever else is on screen; two cards
      // on one screen would both sit at z-[65].
      if (phaseRef.current !== 'idle') clearAll();
      if (!launch({ markSeen: false, tour, topic, fromStepId: detail.stepId })) {
        toast({
          title: 'Nothing to walk through just yet',
          description: tour.emptyMessage,
        });
      }
    };
    window.addEventListener(RUN_TAB_TOUR_EVENT, onRunTab);
    return () => window.removeEventListener(RUN_TAB_TOUR_EVENT, onRunTab);
  }, [isEligible, launch, appUserId, clearAll]);

  // A system announcement dialog became due while something of ours that
  // opened BY ITSELF is on screen and untouched: step aside, recording nothing.
  // The resume prompt goes idle without spending one of its offers; an untouched
  // autostart or silent resume puts "seen" and the saved progress back exactly as
  // they were, so the effects above launch it again once the dialog is closed. A
  // run the operator is driving is left alone: the dialog waits for it to end.
  useEffect(() => {
    if (!systemBusy || phase === 'idle') return;
    if (phase === 'prompt') {
      promptYieldedRef.current = true;
      setPhase('idle');
      return;
    }
    const auto = autoRunRef.current;
    if (!auto) return;
    restoreRaw(tourSeenKey(appUserId), auto.seenRaw);
    restoreRaw(tourProgressKey(appUserId), auto.progressRaw);
    if (auto.kind === 'autostart') autostartDone.current = false;
    clearAll();
  }, [systemBusy, phase, appUserId, clearAll]);

  // The paywall can come up mid-tour (a webhook lands, the gate latches). The
  // tour must get out of its way rather than sit on top of a modal the operator
  // cannot dismiss. Pausing keeps their place for when the gate clears.
  useEffect(() => {
    if (!suppressed || phase === 'idle') return;
    if (phase === 'prompt') {
      setPhase('idle');
      return;
    }
    pause();
  }, [suppressed, phase, pause]);

  const detail = current?.step.detail ? current.step.detail(ctxRef.current) : null;
  // Worked out at draw time, like `detail`, so state that lands mid-tour is used.
  const body = current ? (current.step.bodyFor ? current.step.bodyFor(ctxRef.current) : current.step.body) : '';
  const title = current ? (current.step.titleFor ? current.step.titleFor(ctxRef.current) : current.step.title) : '';
  const tabNow = activeTabTourRef.current;
  const isLastTabStep = !!tabNow && index === steps.length - 1;
  const upNext =
    isLastTabStep && tabNow
      ? nextTopic(tabNow.tour, tabNow.topic.id, (t) =>
          topicAvailable(t, { sampleIds: readSampleIds(), emptyTabs: readEmptyTabs() }),
        )
      : null;
  const actions: readonly TourAction[] = upNext
    ? [{ id: 'next-topic', label: `Next: ${upNext.title}` }]
    : current?.step.actionsFor
      ? current.step.actionsFor(ctxRef.current)
      : [];

  const callOnOffer = current?.step.id === 'onboarding-call' && ctxRef.current.firstSteps?.call === 'offer';
  const openCall = useCallback(() => {
    // Touched now, so the calendar opening does not take the tour away.
    setAutoRun(null);
    openOnboardingCall();
  }, [setAutoRun]);

  /** A button on the card: the tour ends, then the thing happens. */
  const runAction = useCallback(
    (id: TourAction['id']) => {
      if (id === 'next-topic') {
        const tab = activeTabTourRef.current;
        if (!tab) return;
        markTopicDone(tab.tour.id, appUserId, tab.topic.id);
        const ctx = { sampleIds: readSampleIds(), emptyTabs: readEmptyTabs() };
        const following = nextTopic(tab.tour, tab.topic.id, (t) => topicAvailable(t, ctx));
        clearAll();
        if (following) launch({ markSeen: false, tour: tab.tour, topic: following });
        return;
      }
      finish();
      if (id === 'connect-stripe') router.push(CONNECT_STRIPE_HREF);
      // The call button in the top bar owns Bryan's calendar; the top bar is
      // on every page, so it is always there to hear this.
      if (id === 'book-call') openOnboardingCall();
    },
    [finish, router, appUserId, clearAll, launch],
  );

  return {
    phase,
    active: phase === 'showing',
    steps,
    index,
    current,
    detail,
    body,
    actions,
    title,
    runAction,
    bookCall: callOnOffer ? openCall : null,
    next,
    back,
    end,
    finishToDashboard,
    anchorLost,
    pause,
    resume,
    startOver,
    dismissPrompt,
    isEligible,
    tabTopic,
    required,
    yieldsToSystem: phase === 'prompt' || (phase !== 'idle' && autoRun !== null),
  };
}

/**
 * May this tenant be OFFERED the tour? The user menu's gate, and nothing more.
 *
 * A separate, effect-free hook rather than a second call to `useFirstRentalTour`
 * on purpose: that one owns an autostart timer and a replay listener, and
 * mounting it twice would arm both twice — two cards, or a replay handled by a
 * copy of the state machine that nothing renders.
 *
 * Same slug-keyed canary gate as everything else here, plus the v2 chrome check.
 * The v2 menu only renders under v2 chrome today, so that half is belt and
 * braces — but it means the whole gate can be read off this one function
 * instead of inferred from where the component happens to be mounted.
 */
export function useFirstRentalTourEligible(): boolean {
  const { tenant } = useTenant();
  const hasV2Chrome = useV2('chrome');
  const isCanary = useIsLean();
  return isCanary && hasV2Chrome;
}

/** Ask the mounted tour to run again. See `REPLAY_TOUR_EVENT`. */
export function replayFirstRentalTour(detail?: ReplayTourDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ReplayTourDetail>(REPLAY_TOUR_EVENT, { detail: detail ?? {} }));
}

/** First visible element for any of the selectors, in order. */
function findVisible(selectors: readonly string[]): Element | null {
  for (const sel of selectors) {
    let list: NodeListOf<Element>;
    try {
      list = document.querySelectorAll(sel);
    } catch {
      continue;
    }
    for (const el of Array.from(list)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && !el.closest('[inert]')) return el;
    }
  }
  return null;
}

/**
 * Close a dialog a tour step opened, the way a person would: Escape on it.
 * Marked, so the tour's own Escape handler knows it was not the operator.
 */
function closeDialog(selector: string): void {
  if (typeof document === 'undefined') return;
  let el: Element | null = null;
  try {
    el = document.querySelector(selector);
  } catch {
    return;
  }
  if (!el) return;
  const event = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true });
  (event as KeyboardEvent & { __tour?: boolean }).__tour = true;
  el.dispatchEvent(event);
}
