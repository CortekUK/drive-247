"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useAuth } from "@/stores/auth-store";
import { Button } from "@/components/ui/button";
import { useTenant } from "@/contexts/TenantContext";
import { flagWrongPortal, isWrongPortal } from "@/lib/wrong-portal";
import { useTenantSubscription } from "@/hooks/use-tenant-subscription";
import { useSubscriptionPlans } from "@/hooks/use-subscription-plans";
import { useTenantSubscriptionRealtime } from "@/hooks/use-tenant-subscription-realtime";
import { useSessionGuard } from "@/hooks/use-session-guard";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { useSubscriptionGateDisabled } from "@/hooks/use-subscription-gate-disabled";
import { SubscriptionGateDialog } from "@/components/subscription/subscription-gate-dialog";
import { SubscriptionSoftReminder } from "@/components/subscription/subscription-soft-reminder";
import { SubscriptionActivatedDialog } from "@/components/subscription/subscription-activated-dialog";
import { PaymentDueBar } from "@/components/subscription/payment-due-bar";
import { AccountPausedBar } from "@/components/subscription/account-paused-bar";
import { SetupReminderDialog } from "@/components/dashboard/setup-reminder-dialog";
import { MigrationBlockerDialog } from "@/components/migration/migration-blocker-dialog";
import { TenantSuspendedScreen } from "@/components/tenant/tenant-suspended-screen";
import { ThemeToggle } from "@/components/shared/layout/theme-toggle";
import { HeaderSearch } from "@/components/shared/layout/header-search";
import { UserMenu } from "@/components/shared/layout/user-menu";
import { AppSidebar } from "@/components/shared/layout/app-sidebar";
import { useV2 } from "@/lib/v2-context";
import { customerIdFromPath } from "@/components/customers-v2/customer-detail/sections";
import { ShapeSkeleton, useShapeRecorder } from "@/components/skeleton-v2/shape-snapshot";
import { AppSidebarV2 } from "@/components/shared/layout/app-sidebar-v2";
import { TopBarV2 } from "@/components/shared/layout/top-bar-v2";
import { HelplineLink } from "@/components/shared/layout/helpline-link";
import { MobileTabBar } from "@/components/shared/layout/mobile-tab-bar";
import { GlassRoot } from "@/components/glass/glass-root";
import { TraxV2Provider } from "@/components/trax/support/trax-support-context";
import { TraxPanel } from "@/components/trax/trax-panel";
import { SupportRailProvider } from "../../../../../shared/trax-support/support-rail";
import { PageSearchProvider } from "@/components/shared/layout/page-search-slot";
import { NotificationBell } from "@/components/shared/layout/notification-bell";
import { CreditBalance } from "@/components/shared/layout/credit-balance";
import { BonzahBalance } from "@/components/shared/layout/bonzah-balance";
import { DynamicThemeProvider } from "@/components/shared/layout/dynamic-theme-provider";
import { LogoLoader } from "@/components/shared/logo-loader";
import {
  SidebarProvider,
  SidebarTrigger,
  SidebarInset,
} from "@/components/ui/sidebar";
import {
  SidebarProvider as SidebarProviderV2,
  SidebarTrigger as SidebarTriggerV2,
  SidebarInset as SidebarInsetV2,
} from "@/components/ui-v2/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { TraxAIDialog } from "@/components/chat";
import { MaintenanceBanner } from "@/components/dashboard/maintenance-banner";
import { AppBannerStack } from "@/components/banners/app-banner-stack";
import { TrialTopStrip } from "@/components/banners/trial-top-strip";
import { GlobalVoiceCallProvider } from "@/components/voice/global-voice-call-provider";
import { DevBillingStatePill } from "@/components/dev/dev-billing-escape";
import { FeedbackDialog } from "@/components/feedback/feedback-dialog";
import { FeedbackDialogV2 } from "@/components/feedback/feedback-dialog-v2";
import { WelcomePackPrompt } from "@/components/welcome/welcome-pack-prompt";
import { FirstRunWizard } from "@/components/onboarding/first-run-wizard";
import { useFirstRunWizard } from "@/hooks/use-first-run-wizard";
import { useFirstRunQuestions } from "@/hooks/use-first-run-questions";
import { VerifyAccountDialogV2 } from "@/components/onboarding/verify-account-dialog-v2";
import { AddCardHost } from "@/components/card-skip/add-card-host";
import { GoogleLinkReturn } from "@/components/shared/layout/sign-in-methods-v2";
import { FirstRunHandoffGate } from "@/components/onboarding/first-run-handoff-gate";
import { LightUntilChosen } from "@/components/onboarding/light-until-chosen";
import { FirstRentalTour } from "@/components/onboarding/first-rental-tour";
import { usePortalAnnouncements } from "@/hooks/use-portal-announcements";
import { SystemAnnouncementBanner } from "@/components/announcements/system-announcement-banner";
import { V2Invite } from "@/components/v2-invite/v2-invite";
import { AnnouncementDialogHost } from "@/components/announcements/announcement-dialog-host";
import { NpsPrompt } from "@/components/nps/nps-prompt";
import { useFakeQuickTourQuiet } from "@/lib/fake-quick-tour";

function LoadingSkeleton() {
  return (
    <div className="min-h-screen bg-background">
      <div className="flex h-16 items-center justify-between px-6 border-b">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-8 w-8 rounded-full" />
      </div>
      <div className="p-6 space-y-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="rounded-lg border p-6">
              <Skeleton className="h-4 w-20 mb-2" />
              <Skeleton className="h-8 w-24" />
            </div>
          ))}
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          {[...Array(2)].map((_, i) => (
            <div key={i} className="rounded-lg border p-6">
              <Skeleton className="h-6 w-32 mb-4" />
              <div className="space-y-2">
                {[...Array(5)].map((_, j) => (
                  <Skeleton key={j} className="h-4 w-full" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, appUser, loading, profileUnavailable, refetchAppUser, signOut } = useAuth();
  // v2 chrome gate, resolved on the server in the root layout (V2_PLAN §3).
  // A plain context read: no query, no effect, no flash. Falls back to v1.
  const v2Chrome = useV2("chrome");
  // The v2 page tint. Separate from `chrome` on purpose: the wash is a THEME
  // surface, not navigation furniture, and `.v2-theme` on <body> is what
  // actually defines `.bg-app-gradient` (styles/v2-theme.css). Reading the
  // matching gate keeps the class and its definition switched by the same flag.
  const v2Theme = useV2("theme");
  // /fake-quick-tour (northwind only): while that run is on screen, every
  // dialog below stays shut so the quick tour is the only thing showing. The
  // paywall and the tour itself are NOT affected. See lib/fake-quick-tour.ts.
  const fakeTourQuiet = useFakeQuickTourQuiet();
  // The sidebar primitives carry a React CONTEXT, and ui/ and ui-v2/ each
  // define their own. AppSidebarV2 calls useSidebar() from ui-v2, so it must
  // sit inside ui-v2's SidebarProvider — pairing it with v1's provider throws
  // "useSidebar must be used within a SidebarProvider" at runtime, which no
  // amount of typechecking catches because both modules export the same names.
  // Provider, inset and trigger therefore switch together, as one set.
  const Provider = v2Chrome ? SidebarProviderV2 : SidebarProvider;
  const Inset = v2Chrome ? SidebarInsetV2 : SidebarInset;
  const Trigger = v2Chrome ? SidebarTriggerV2 : SidebarTrigger;
  const { tenant, loading: tenantLoading } = useTenant();
  const {
    isSubscribed,
    hasExpiredSubscription,
    isGraceExpired,
    isPastDue,
    owesOutstandingInvoice,
    isResolved: subscriptionResolved,
  } = useTenantSubscription();
  const { isManager, canAccessRoute, isLoading: permissionsLoading } = useManagerPermissions();
  const {
    data: plans,
    isSuccess: plansSuccess,
    isError: plansErrored,
  } = useSubscriptionPlans();

  // Global super-admin kill-switch: when on, never show the subscription
  // blocker to any tenant (everything else stays as-is).
  const subscriptionGateDisabled = useSubscriptionGateDisabled();

  // Keep subscription state fresh via Supabase realtime — webhook updates
  // invalidate the query immediately instead of waiting for a refresh.
  useTenantSubscriptionRealtime();

  // Bulletproof force-logout: sign the operator out the instant a super admin
  // revokes their session — immediately via realtime broadcast, and on tab
  // focus / reopen via a server-authoritative session check.
  useSessionGuard();

  // Announcements from the super admin (system notices for every tenant, feature
  // cards for the v2 dashboard). Called here, above every early return, so the read
  // starts while the skeleton below is still held; the banner, the dialog host and
  // the dashboard's desk band all read this same cached query.
  usePortalAnnouncements();

  // Pages where the user MUST be able to reach even without a subscription —
  // otherwise they'd have no way to subscribe or contact us.
  //
  // `/dev` joins them IN DEVELOPMENT ONLY. The blocked state is mockable from
  // that page, and `/dev` lives inside this same dashboard — so selecting
  // "Grace expired" put the blocker over the switch that turns it off, and
  // signing out did not help because the flag is in localStorage and survives
  // it. The literal comparison is folded away in a production build, so this
  // adds no bypass anywhere a real tenant can reach; the dialog also carries
  // its own exit (see dev-billing-escape.tsx).
  const isSubscriptionPage =
    pathname === "/subscription" ||
    pathname === "/credits" ||
    pathname?.startsWith("/settings") ||
    (process.env.NODE_ENV === "development" && pathname === "/dev");

  /**
   * Messages is a FULL-BLEED WORKSPACE — it takes the whole window, navigation
   * sidebar included.
   *
   * Every other page is content inside the app chrome. Messages is not: it is
   * three columns that each need real width (conversation list, thread,
   * customer overview), and with the 256px nav rail also on screen the thread —
   * the one column that actually carries the work — was the narrowest thing on
   * a 1520px display. So on this route only, the sidebar is not rendered and
   * `main` gives up its padding.
   *
   * Scoped to the route rather than the component: nothing about the sidebar
   * changes, it simply is not mounted here, so leaving Messages brings it back
   * with no state to restore and no other page affected. The rail's header
   * carries a way out (see `conversation-rail.tsx`) since the nav is gone.
   */
  const isMessagesWorkspace =
    pathname === "/messages" || !!pathname?.startsWith("/messages/");

  /* Trax's full-screen page. It needs the same HEIGHT treatment as Messages — a
     conversation must scroll inside itself rather than growing the document —
     but NOT the same chrome treatment: Messages hides the sidebar, whereas on
     Trax the sidebar stays and BECOMES the conversation rail (AppSidebarV2 →
     TraxRail), with Back at its top. Hence a second flag rather than widening
     the first. */
  const isTraxWorkspace = pathname === "/trax" || !!pathname?.startsWith("/trax/");

  /* Support is the third one: tickets, a conversation and a details panel that
     scroll inside themselves, so the reply box stays on screen instead of sitting
     at the bottom of a long page. Like Trax, the sidebar stays and BECOMES the
     ticket rail (AppSidebarV2 → SupportRail), a little wider than the nav so a
     ticket row has room; unlike Trax it keeps the top bar — hence a third flag
     rather than widening either. */
  const isSupportWorkspace = pathname === "/support" || !!pathname?.startsWith("/support/");

  /* The v2 rental control centre (`/rentals/<uuid>`, northwind). On desktop it
     drops the top bar: the stage rail and the right rail frame the record on
     their own (asked for Oct 2 2026). Phones keep the bar — it carries the
     burger, the only way from a rental to the rest of the portal there.
     Gated on the same area flag the page reads, so v1 rentals never lose it. */
  const rentalsV2 = useV2("rentals");
  /* The v2 Rentals CALENDAR (`/rentals?view=calendar`) is full screen, like
     the Messages workspace: no app sidebar, no top bar — the booking calendar
     takes the whole window (Oct 2 2026). The page's own header keeps the
     list/calendar switch, which is the way back to the list and the nav. */
  const layoutSearchParams = useSearchParams();
  const isRentalsCalendarV2 =
    rentalsV2 && v2Chrome && pathname === "/rentals" && layoutSearchParams?.get("view") === "calendar";
  const isRentalDetailV2 =
    rentalsV2 &&
    /^\/rentals\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(pathname ?? "");
  /* The v2 customer record (`/customers/<uuid>`, northwind) drops the top bar
     on desktop for the same reason (Oct 8 2026, Ghulam: "the rental detail
     page has no top bar, so why does the customer one?"). Same area flag as
     the page and its rail. */
  const customersV2 = useV2("customers");
  const isCustomerDetailV2 = customersV2 && !!customerIdFromPath(pathname);
  /* A rental's Overview (`/rentals/<id>?overview=1`): the stage rail steps
     aside so the rail's space and the pane read as one area (Oct 2 2026). */
  const isRentalOverviewV2 = isRentalDetailV2 && layoutSearchParams?.get("overview") === "1";

  /* Routes that bound their own height instead of letting the document scroll. */
  const isBoundedHeight = isMessagesWorkspace || isTraxWorkspace || isSupportWorkspace;

  /**
   * THE V2 FIXED FRAME (Sep 23 2026).
   *
   * Team lead, with a screenshot of the top-left: "the sidebar heading is fixed
   * and scrolling begins after it. Make the main view's top bar fixed the same
   * way, so scrolling starts below it. That also solves the line problem we
   * keep seeing."
   *
   * So the v2 shell is bounded to exactly one viewport and does not scroll:
   * `<Provider>` is `h-svh overflow-hidden`, the Inset is a full-height column,
   * the dunning bar / top bar / banners are non-scrolling rows in it, and
   * `<main>` is the only scroll container. The page therefore scrolls BELOW the
   * bar and nothing ever passes underneath it — which is what removed the
   * "line": the seam the lead kept reporting was the edge of the blurred veil
   * `TopBarV2` painted to hide the rows sliding under it. No rows under it, no
   * veil, no edge. The sidebar has worked this way all along (fixed header,
   * scrolling menu), so the two sides of the screen now match.
   *
   * The three bounded workspaces already did this for themselves, so the frame
   * simply WIDENS their bound to every v2 route rather than nesting a second
   * one: they keep `overflow-hidden` on their own `main` and go on scrolling
   * inside their panels.
   *
   * `h-svh`, the same unit those workspaces use — never `100vh`, which on a
   * phone is the viewport WITHOUT the address bar and so hangs the last rows of
   * every page below the fold until the bar hides.
   *
   * v1 is untouched: `boundedShell` collapses to `isBoundedHeight` there, and
   * every class string below keeps its exact v1 spelling.
   */
  const v2FixedFrame = v2Chrome;
  const boundedShell = isBoundedHeight || v2FixedFrame;

  /**
   * Keyboard scrolling, which moved with the scroller.
   *
   * With the window as the scroller, Page Down / Space / Home / End scrolled
   * the page wherever focus was, including nowhere (a fresh load, focus on
   * <body>). A scrollable ELEMENT only answers those keys when focus is inside
   * it, so `<main>` carries `tabIndex={-1}`: a click anywhere in the content
   * now lands focus on it (the browser walks up to the nearest focusable
   * ancestor), and focus is put there on arrival — but ONLY when nothing else
   * has claimed it.
   *
   * THE GUARD IS WHAT MAKES THAT SAFE, and it is deliberately strict. A page
   * that focuses its own field has already done so by the time either of these
   * runs, so `document.activeElement` is not <body> and we leave it alone; and
   * after a mouse click on a nav link focus is on the LINK, which is where it
   * belongs — the sidebar menu is itself a scroller, so those keys go on
   * scrolling the nav exactly as they do today. `preventScroll`, so restoring
   * focus can never itself scroll the page it just arrived on.
   *
   * A ref CALLBACK and not just the effect below: the layout holds four early
   * returns (loading, the gate latch, the first paint, a suspended tenant), so
   * on a cold load `main` mounts a beat AFTER `pathname` last changed and an
   * effect keyed on the route would never fire for it. The callback fires when
   * the element attaches, whichever of those paths let go.
   */
  const mainRef = useRef<HTMLElement | null>(null);
  const claimFocus = useCallback((node: HTMLElement | null) => {
    if (!node || typeof document === "undefined") return;
    const active = document.activeElement;
    if (active && active !== document.body && active !== document.documentElement) return;
    node.focus({ preventScroll: true });
  }, []);
  const attachMain = useCallback(
    (node: HTMLElement | null) => {
      mainRef.current = node;
      if (v2FixedFrame) claimFocus(node);
    },
    [v2FixedFrame, claimFocus],
  );
  // And again on each navigation, for the routes reached without a click that
  // parks focus somewhere (⌘K, a redirect, the browser's Back).
  useEffect(() => {
    if (v2FixedFrame) claimFocus(mainRef.current);
  }, [v2FixedFrame, claimFocus, pathname]);

  /* Trax's shared conversation, provided to the top bar, the floating panel and
     the full page so all three are the SAME thread. v2 only: for v1 this is a
     Fragment, so the other 56 tenants do not mount a chat hook and fire a
     conversations query for a surface they cannot reach. A context provider
     emits no DOM either way, so the flex row above is unaffected. */
  const TraxWrap = v2Chrome ? TraxV2Provider : Fragment;

  /* Lets a LIST page lend the top bar its own search field and filter button —
     the one part of the bar that changes per page. Must sit above BOTH the bar
     and `{children}`: the page registers on mount and the bar reads it. v2 only,
     for the same reason as TraxWrap. */
  const SearchSlotWrap = v2Chrome ? PageSearchProvider : Fragment;

  /* Lets the Support page lend its ticket list to the Support rail, which sits in
     the sidebar's slot (see shared/trax-support/support-rail.tsx). Mounted on every
     v2 route rather than only on /support, so navigating in or out never swaps the
     component type above the sidebar and remounts the row; off Support nothing
     publishes to it and it holds null. */
  const SupportRailWrap = v2Chrome ? SupportRailProvider : Fragment;

  const hasActivePlans = !!plans && plans.length > 0;

  // Every reason the blocker must stay hidden, in one place.
  //
  // Deliberately NO super-admin bypass. An earlier version exempted super
  // admins so support could inspect a tenant's portal, but that made the
  // paywall invisible from the exact account staff test with — it repeatedly
  // read as "the paywall is broken" when the tenant was simply unpaid. The
  // gate must look identical for everyone. When staff genuinely need to get
  // inside an unpaid tenant, use the per-tenant "Hide subscription blocker"
  // toggle in the admin panel (tenants.subscription_gate_disabled), which is
  // explicit, auditable and scoped to one tenant.
  const gateSuppressed =
    subscriptionGateDisabled || tenant?.subscription_gate_disabled === true;

  // A query that errored IS resolved — we are never getting an answer by
  // waiting longer. Keying off `isSuccess` alone wedged this flag at `false`
  // forever whenever the plans query failed, which silently disabled the
  // paywall (and the expired-subscription blocker, which doesn't even depend
  // on plans) for the rest of the session.
  const plansResolved = plansSuccess || plansErrored;

  // Plans only ever decide the never-subscribed "Finish Setup" gate. A tenant
  // with an active subscription is never blocked, and an expired one is always
  // blocked — in both cases the plans query is irrelevant, so don't make the
  // first paint wait on a second round-trip that cannot change the outcome.
  const plansNeededForGate = !isSubscribed && !hasExpiredSubscription;

  const gateStateKnown =
    !!tenant &&
    !tenantLoading &&
    subscriptionResolved &&
    (!plansNeededForGate || plansResolved);

  /* ── does the tenant's BILLING STATE block them? ──────────────────────────
   *
   * Route-independent, and the pair below is the whole answer: no
   * `isSubscriptionPage` anywhere in them. `showExpiredGate` / `showSetupGate`
   * are then these two minus the exempt routes, so the gate DIALOG behaves
   * exactly as it did.
   *
   * The split exists because `showGate` was doing two different jobs. It says
   * "the gate dialog is on screen", which is correctly false on /subscription
   * and /settings — those routes stay reachable so a blocked tenant can always
   * pay. But it was also the only suppression signal handed to the four
   * full-screen onboarding prompts below, and on exactly those routes it
   * suppressed nothing: a hard-blocked operator who had not finished onboarding
   * was shown the first-run wizard on top of the one screen that takes money.
   * `gateWouldBlock` is the signal those prompts actually wanted — "this tenant
   * is blocked", regardless of which route they are standing on.
   */
  const expiredGateApplies = gateStateKnown && hasExpiredSubscription;

  // Expired/canceled subscription — same hard modal, different copy.
  const showExpiredGate = expiredGateApplies && !isSubscriptionPage;

  // Never-subscribed — Finish Setup modal. We gate when the tenant either has a
  // plan to buy OR when we could not load their plans at all: an errored plans
  // query means "unknown", and treating unknown as "nothing to sell" left the
  // paywall bypassable by blocking a single request (or by a transient 5xx).
  // Only a plans query that genuinely SUCCEEDED with zero rows leaves a tenant
  // un-gated, so an operator with no plan configured is never locked out of a
  // product they cannot buy. With no plans loaded the dialog falls back to its
  // contact-support copy, and the sign-out escape still applies.
  const setupGateApplies =
    gateStateKnown &&
    !isSubscribed &&
    !hasExpiredSubscription &&
    (hasActivePlans || plansErrored);

  const showSetupGate = setupGateApplies && !isSubscriptionPage;

  const gateOpen = (showSetupGate || showExpiredGate) && !gateSuppressed;

  /* The same question with the route exemption taken out — see the note above
     `expiredGateApplies`. Feeds `gateWouldBlock` only; nothing about when the
     gate dialog opens, when the skeleton is held, or when the latch is set
     reads this. */
  const gateWouldOpen = (setupGateApplies || expiredGateApplies) && !gateSuppressed;

  // A latched gate with nothing left to sell is a dead end: if a super admin
  // deactivates the tenant's last plan, there is no longer anything the tenant
  // could buy to clear it. Release the latch in that case — `gateOpen` still
  // wins below, so an expired subscription (which blocks regardless of plans)
  // keeps its modal.
  //
  // Deliberately `plansSuccess`, not `plansResolved`: an errored plans query
  // means "unknown", which must stay gated rather than unlatch the paywall.
  // NOTE: nothing invalidates or refetches the plans query mid-session, so in
  // practice this releases on the tenant's next page load, not live.
  const nothingToBuy = plansSuccess && !hasActivePlans;

  // Once a session has been blocked it stays blocked until the tenant
  // actually subscribes. Without this latch a background refetch that
  // momentarily flips a query back to `pending` (or a realtime invalidation)
  // would drop `gateStateKnown` and hand the dashboard back mid-session.
  const [gateLatched, setGateLatched] = useState(false);
  useEffect(() => {
    if (gateOpen) setGateLatched(true);
    else if (isSubscribed || gateSuppressed || nothingToBuy)
      setGateLatched(false);
  }, [gateOpen, isSubscribed, gateSuppressed, nothingToBuy]);

  const showGate =
    !gateSuppressed && !isSubscriptionPage && (gateOpen || gateLatched);

  /**
   * "This tenant is blocked" — the same decision as `showGate`, minus the route
   * exemption. Only the four full-screen onboarding prompts read it.
   *
   * `gateLatched` is ORed in exactly as `showGate` does, so a tenant who met the
   * gate on a normal route and then walked to /subscription keeps the prompts
   * suppressed. The latch itself is still set from `gateOpen` (route-dependent)
   * on purpose: this fix changes what the PROMPTS see, and nothing about when
   * the gate dialog appears or when the first paint is held.
   */
  const gateWouldBlock = !gateSuppressed && (gateWouldOpen || gateLatched);

  /**
   * ...and while we do not YET know, on the routes a hard block is hidden on.
   *
   * `gateWouldOpen` is false until `gateStateKnown`, and `holdForGateState`
   * deliberately does not hold the first paint on `/subscription`, `/settings`
   * or `/credits` — so a hard-blocked tenant opening `/subscription` cold had a
   * window, however short, in which the billing queries were still in flight and
   * the full-screen first-run wizard could own the one screen that takes their
   * money. (The wizard's own query can resolve first, and the billing trio uses
   * `retry: false`, so an errored leg is slower still.)
   *
   * Suppressing an onboarding PROMPT for that window costs a healthy tenant
   * nothing — every one of these four is a nudge that reappears on the next
   * render once the answer lands — while an operator who cannot pay is a
   * cancelled subscription. Scoped to the exempt routes so no other page's
   * first-run experience changes at all.
   */
  // feat-005 (found 30 Nov): the first-rental tour pulled a company whose
  // payment was due away from Billing, every time, so it could not pay.
  // It steps aside while a payment is due, and never runs on Billing or Settings.
  const promptsSuppressed = gateWouldBlock || !!isPastDue || !!isSubscriptionPage || (!gateStateKnown && !!isSubscriptionPage);

  // Has this session ever rendered the dashboard with a *trustworthy* gate
  // decision? Only the very first paint may be held back; after that the page
  // stays mounted no matter what the billing queries do. A webhook flipping an
  // active subscription to null mid-session momentarily returns the gate state
  // to "unknown", and swapping the whole dashboard for a skeleton at that
  // point destroys unsaved form state — the modal goes over the live page
  // instead (via `gateOpen` / `gateLatched`, which don't unmount anything).
  const authReady = !loading && !!user && !!appUser?.is_active;
  const [hasPaintedOnce, setHasPaintedOnce] = useState(false);
  useEffect(() => {
    // `gateStateKnown` implies the hold below is false, i.e. this render did
    // paint the real dashboard rather than the skeleton.
    if (!hasPaintedOnce && authReady && gateStateKnown) setHasPaintedOnce(true);
  }, [hasPaintedOnce, authReady, gateStateKnown]);

  // Fail-CLOSED first paint. Previously the dashboard rendered fully
  // interactive while the billing queries were still in flight (and forever
  // if one of them errored), because every gate condition was ANDed with
  // `gateStateKnown`. Hold the skeleton instead until we actually know.
  // Applies while the tenant is still loading AND once it has resolved, so the
  // dashboard never paints ungated in the window before TenantContext lands
  // (which also removed a dashboard -> skeleton -> dashboard flash). If tenant
  // lookup itself FAILED (null, not loading) we deliberately do not hold, since
  // there is nothing to gate on and holding would strand the user forever.
  // Only until the first known-good paint (see `hasPaintedOnce`). The queries
  // it waits on are all capped at retry <= 1, so an outage settles the hold in
  // one round-trip instead of hanging the skeleton on exponential backoff.
  const holdForGateState =
    !hasPaintedOnce &&
    !gateSuppressed &&
    !isSubscriptionPage &&
    (!!tenant || tenantLoading) &&
    !gateStateKnown;

  // A new owner's first-run questions come up BEFORE the dashboard, never after
  // it (reported 21 Dec 2026 with a video: the dashboard showed for a second or
  // more after sign-up, then the questions covered it). Until we know whether
  // they will be asked, and have the questions to ask, the placeholder stays.
  // Only for the first paint, so a later refetch never unmounts the page.
  const firstRun = useFirstRunWizard();
  const firstRunQuestions = useFirstRunQuestions();
  const firstRunUnknown =
    firstRun.isCanary &&
    !promptsSuppressed &&
    !fakeTourQuiet &&
    (firstRun.isLoading || (firstRun.shouldShow && firstRunQuestions.isLoading));
  const [firstRunSettled, setFirstRunSettled] = useState(false);
  useEffect(() => {
    if (!firstRunSettled && authReady && gateStateKnown && !!tenant && !firstRunUnknown) setFirstRunSettled(true);
  }, [firstRunSettled, authReady, gateStateKnown, tenant, firstRunUnknown]);
  const holdForFirstRun = !firstRunSettled && firstRunUnknown;

  // v2: remember each route's shape once it has loaded, so the next cold load
  // can draw it while sign-in and billing are checked (shape-snapshot.tsx).
  useShapeRecorder(v2Chrome && authReady && !holdForGateState && !holdForFirstRun && tenant?.status !== "suspended");
  // The first-load skeleton: v2 draws the route as it last looked (the logo
  // loader on a first visit, so arriving from signup is one screen); v1 keeps its generic skeleton exactly as it was.
  const frameWash = v2Theme ? "bg-background bg-app-gradient" : "bg-background";
  const loadingView = v2Chrome ? (
    <>
      {/* The Glass look covers the first-load skeleton too, so it does not flash white or grey first. */}
      <GlassRoot />
      <ShapeSkeleton className={frameWash} fallback={<LogoLoader />} />
    </>
  ) : (
    <LoadingSkeleton />
  );

  useEffect(() => {
    if (!loading) {
      // Signed out — go to login. The query is kept, so an email link such
      // as `/?call=open` still works after signing in (feat-004 spec 09.20).
      if (!user) {
        router.replace(`/login?from=${encodeURIComponent(pathname + window.location.search)}`);
        return;
      }

      // Session is valid but the profile could not be LOADED (network/server
      // blip). Do NOT redirect: the login page would see the valid session and
      // send us straight back, producing an endless dashboard<->login bounce
      // that no amount of retrying by the user escapes. Show a retry screen.
      if (!appUser && profileUnavailable) {
        return;
      }

      // Valid session, and the profile genuinely does not exist.
      if (!appUser) {
        router.replace(`/login?from=${encodeURIComponent(pathname + window.location.search)}`);
        return;
      }

      // Account deactivated - redirect to login
      if (!appUser.is_active) {
        router.replace("/login");
        return;
      }

      // A login from ANOTHER company on this company's address (QA R1.12).
      // The login page refuses it; this catches a session that got here anyway.
      if (isWrongPortal(appUser, tenant?.id)) {
        flagWrongPortal();
        // The store's signOut is scope "local": only this browser, never the
        // person's own portal elsewhere.
        void Promise.resolve(signOut()).finally(() => router.replace("/login?error=wrong_portal"));
        return;
      }
    }
  }, [user, appUser, profileUnavailable, loading, router, pathname, tenant?.id, signOut]);

  // Self-heal a stale profile. When the lookup fails but we still hold a
  // profile, the dashboard keeps rendering with the pinned copy — deliberately,
  // so a blip doesn't eject anyone — but the retry button lives on the
  // no-profile screen and is unreachable from here. Re-check quietly until it
  // succeeds, so role/active changes can't stay stale indefinitely.
  useEffect(() => {
    if (!profileUnavailable || !user) return;
    const id = setInterval(() => { void refetchAppUser(); }, 60_000);
    return () => clearInterval(id);
  }, [profileUnavailable, user, refetchAppUser]);

  // Manager route protection
  useEffect(() => {
    if (!loading && !permissionsLoading && isManager && !canAccessRoute(pathname)) {
      router.replace('/');
    }
  }, [loading, permissionsLoading, isManager, canAccessRoute, pathname, router]);

  // Show loading skeleton while checking auth
  if (loading) {
    return loadingView;
  }

  // Signed in, but we could not load the profile. Offer a way out instead of
  // silently bouncing to login (which used to loop forever).
  if (user && !appUser && profileUnavailable) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md w-full rounded-lg border border-border bg-card p-6 text-center space-y-4">
          <h2 className="text-lg font-semibold">We couldn&apos;t load your account</h2>
          <p className="text-sm text-muted-foreground">
            You&apos;re signed in, but we couldn&apos;t reach the server to load your
            profile. This is usually a temporary connection problem.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
            <Button onClick={() => refetchAppUser()}>Try again</Button>
            <Button variant="outline" onClick={() => signOut()}>
              Sign out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Not authenticated - show nothing while redirecting
  // Never draw another company's portal for this login, even for one frame (QA R1.12).
  const wrongPortal = isWrongPortal(appUser, tenant?.id);
  if (!user || !appUser || !appUser.is_active || wrongPortal) {
    return loadingView;
  }

  // Billing state not yet known — do not paint an unprotected dashboard.
  if (holdForGateState) {
    return loadingView;
  }

  // The first-run questions are still being looked up (see holdForFirstRun).
  if (holdForFirstRun) {
    return loadingView;
  }

  // Suspended tenants are frozen: no dashboard, no way past this screen. Only a
  // Drive247 super admin flipping status back to 'active' restores access.
  if (tenant?.status === "suspended") {
    return <TenantSuspendedScreen />;
  }

  return (
    <DynamicThemeProvider fallback={v2Chrome ? loadingView : undefined}>
      {/* The full-width system announcement banner, for every tenant in both
          chromes. It is `position: fixed` across the top of the viewport and
          renders its own in-flow spacer, so it sits OUTSIDE the sidebar wrapper
          below and spans the sidebar column and the top bar end to end. It also
          publishes `html[data-system-banner]` + `--system-banner-h`, which the
          offsets in global.css use to move the fixed sidebars, the sticky top bar
          and the docked Trax panel down. Renders nothing (no spacer, no attribute)
          when there is no active banner, which is every tenant by default. */}
      <SystemAnnouncementBanner />
      {/* v1 only: "Drive247 V2 is here", a strip that stays and a dialog with the
          company's v2 links. Who sees it is lib/v2-invite.ts; nothing for the rest. */}
      {!v2Chrome && <V2Invite showGate={showGate} suppressed={promptsSuppressed} />}
      {/* v2 only: the free-trial strip, in the same place, across the whole page. */}
      {v2Chrome && <TrialTopStrip />}
      {/* The v2 page tint lives HERE, on the sidebar wrapper, exactly as it
          does on `improv/portal-side` — `<SidebarProvider className="bg-background
          bg-app-gradient">`. It is not a token: `--background` is plain white in
          both trees, and the wash is four radial gradients painted by the
          `.bg-app-gradient` utility. The port brought the utility across into
          styles/v2-theme.css but nothing ever applied the class, so the canary
          had the definition and no consumer — cards on flat white instead of
          floating on lavender, which is the single biggest visual gap.
          `bg-background` is carried across verbatim from the branch even though
          tailwind-merge resolves the pair down to `bg-app-gradient` alone: the
          wash needs an opaque ground under it, and `body` already paints one
          (`.v2-theme body { @apply bg-background }`), so the composite is the
          same on both trees. `undefined` outside the gate leaves the element's
          class list byte-for-byte what it was for the other 56 tenants. */}
      <Provider
        /* The floating Trax panel's size is NOT set here. It lives in
           styles/v2-theme.css as `--trax-width`/`--trax-height` (plus
           `--trax-offset`), keyed on the `data-trax-panel` attribute TraxPanel
           puts on <html>. It has to be at the root: the panel portals to
           <body>, and so does the setup guide, which keeps clear of it. v1
           never mounts TraxPanel, so no v1 page gets any of those variables. */
        className={
          [
            v2Theme ? "bg-background bg-app-gradient" : "",
            /* THE FRAME'S CEILING, for every v2 route and for the three
               bounded workspaces under either chrome (see `boundedShell`).
               The bound has to be here, at the top of the chain: this wrapper
               is `min-h-svh`, a floor and not a ceiling, so anything taller
               inside pushed the whole page — all three columns together —
               rather than scrolling within itself. Measured, not assumed: with
               only the floor, `main` came out 4250px tall in an 820px window
               and the document scrolled 3430px. */
            boundedShell ? "h-svh overflow-hidden" : "",
          ]
            .filter(Boolean)
            .join(" ") || undefined
        }
        /* The Support rail holds ticket rows (subject, reference, preview, time,
           status), so it is 19rem there instead of the nav's 16rem. */
        style={v2Chrome && isSupportWorkspace ? ({ "--sidebar-width": "19rem" } as React.CSSProperties) : undefined}
        /* Marks every wrapper that is bounded to the viewport for global.css,
           which shortens it by the system banner's height while one is showing.
           Without it the banner's in-flow spacer pushes a `h-svh` wrapper down
           by exactly the banner's height and the document scrolls by that much —
           which is how Messages and Trax found it, and is now true of every v2
           route. No attribute at all on a window-scrolling v1 page. */
        data-bounded-height={boundedShell ? "" : undefined}
        /* What the shape recorder measures (shape-snapshot.tsx); v2 only. */
        data-shape-root={v2Chrome ? "" : undefined}
      >
        {/* The Glass look (northwind only; renders nothing otherwise). v2 only. */}
        {v2Chrome && <GlassRoot />}
        <TraxWrap>
        <SearchSlotWrap>
        <SupportRailWrap>
        {isMessagesWorkspace || isRentalsCalendarV2 || isRentalOverviewV2 ? null : v2Chrome ? <AppSidebarV2 /> : <AppSidebar />}

        {/* The floating left-edge SidebarTrigger that used to live here is gone:
            it existed only because "v2 has no top bar — and the SidebarTrigger
            lived in it". There is a top bar now, so the phone-only opener sits
            in it (see TopBarV2), which is both its normal home and one less
            floating artifact over the page. Desktop is unchanged — the sidebar
            still collapses via the `SidebarRail` hairline and ⌘B. */}

        {/* `bg-transparent` is load-bearing, and the branch carries it for the
            same reason: SidebarInset's own base class is `bg-background`, an
            opaque white pane that covers the whole content column — so without
            this the wash above would be visible only in the 8px gutter and the
            screen would still read as white. Gated, so the other 56 tenants
            keep the opaque inset they have today. */}
        {/* `overflow-x-hidden` is dropped for v2 CHROME specifically, and that is
            what makes the top bar able to pin. `overflow-x: hidden` forces
            `overflow-y` to compute to `auto` (CSS Overflow 3), which turns this
            element into a scroll container — and a `sticky` child resolves
            against the nearest scroll container, not the viewport. Since the
            Inset's height grows with its content it never actually scrolls, so
            the bar would have scrolled away with the page. Horizontal overflow is
            still clamped: `html, body { overflow-x: hidden }` in global.css
            covers it for every tenant. The other 56 keep the class they have. */}
        {/* `min-w-0` (v2) is what lets the Trax panel DOCK. A flex item's
            default `min-width: auto` floors it at its content width, so without
            it the Inset could not give up room to the panel's flow gap: the row
            ran past the viewport and `body.v2-theme`'s `overflow-x: clip` cut
            the page's right edge off. With the floor gone, `flex-1` narrows the
            whole column — top bar included — and wide content scrolls inside
            its own card as designed. */}
        <Inset
          className={
            [v2Chrome ? "min-w-0" : "overflow-x-hidden", v2Theme ? "bg-transparent" : ""]
              .filter(Boolean)
              .join(" ") || undefined
          }
        >
          {/* The dunning warning FOR A PHONE, and nothing else on the screen
              carries it there.
              During grace the only billing surface is the chip in the sidebar
              footer, and below `md` both sidebars live inside a closed Sheet —
              so the chip is not off-screen, it is absent, and an operator on a
              phone was warned about nothing for the whole window before meeting
              a non-dismissible paywall. `md:hidden` inside the component, so
              desktop keeps the chip and only the chip.

              FIRST CHILD OF <Inset>, ABOVE THE HEADER ROW, and that position is
              load-bearing rather than cosmetic. `main` carries
              `md:[header+&]:pt-0 md:[header+&]:-mt-3.5` (see the long note above
              <main>), which is an ADJACENT-sibling rule, and adjacency is
              structural: `display: none` does not exempt an element from it. So
              mounting this bar between the header and main — where it is
              invisible at md and up — silently cancelled that alignment for the
              whole grace window at every desktop width, pushing every page's
              title row 30px low with no banner on screen to justify it
              (measured at 1280px: padding-top 16px / margin-top 0 instead of
              0 / -14px). Above the header row, `header + main` stays intact in
              every billing state.

              IN FLOW, never `position: fixed`. `SystemAnnouncementBanner` is the
              fixed bar at the top of the viewport and global.css offsets the
              chrome by its height; a second fixed bar would have to join that
              arithmetic. Inside <Inset> rather than above it, so it spans the
              content column and scrolls with the page instead of covering the
              sidebar too.

              Route-independent on purpose: on /subscription and /settings, which
              the hard gate leaves reachable, this bar is a phone user's only
              route to the hosted invoice. */}
          {/* `allWidths` on exactly the two routes that mount no sidebar, and so
              carry no billing chip: /messages renders null in its place and
              /trax swaps it for TraxRail. Without this, a desktop operator who
              spent the grace window in Messages saw no warning at all — the
              chip was not mounted and the bar was `md:hidden` — and then met the
              paywall with no notice, which is the very defect this bar exists to
              close, one route over. Everywhere else it stays phone-only so it
              never doubles up with the chip. */}
          <PaymentDueBar allWidths={isMessagesWorkspace || isTraxWorkspace} />
          <AccountPausedBar />
          {/* v2 only — the Stripe-style chrome row: search, messages,
              notifications. Sits in exactly the slot v1's <header> occupies, as a
              `shrink-0` flex sibling ABOVE the banners and <main>, so the flex
              pass subtracts its height the same way it already does for v1 —
              which is what keeps the /messages `h-svh` scroll bound intact. */}
          {/* Not on /trax: the full page is laid out like Claude's — the rail
              carries Back and the conversations, the page is one conversation
              column — and the bar's Trax button would only toggle a panel that
              route never shows.
              Not on /messages either: the workspace takes the whole window,
              and its rail header already carries the way back to the portal. */}
          {v2Chrome && !isTraxWorkspace && !isMessagesWorkspace && !isRentalsCalendarV2 && (
            isRentalDetailV2 || isCustomerDetailV2 ? (
              <div className="contents md:hidden">
                <TopBarV2 showNavTrigger />
              </div>
            ) : (
              <TopBarV2 showNavTrigger />
            )
          )}
          {/* v1 only. v2 renders TopBarV2 above instead, so the two never
              coexist. Where each of this row's controls went for v2: SEARCH and
              NOTIFICATIONS are in the top bar (they were briefly in the sidebar
              and the right-edge dock respectively, which is what the bar
              replaced); the user menu, carrying the theme switch, is in the
              sidebar; Trax opens from the rental and vehicle rails and the setup
              guide; credits have their own nav entry; and the Bonzah balance is
              in Settings → Insurance and the dashboard's balance widget. */}
          {!v2Chrome && (
            <header className="flex h-16 shrink-0 items-center gap-1 sm:gap-2 border-b px-2 sm:px-4">
              <Trigger className="-ml-1 flex-shrink-0" />
              <div className="min-w-0 w-auto sm:w-56 lg:w-64 shrink-0 sm:shrink">
                <HeaderSearch />
              </div>
              <TraxAIDialog />
              <div className="ml-auto flex items-center gap-0.5 sm:gap-2 flex-shrink-0">
                <div className="hidden min-[420px]:flex items-center gap-1 sm:gap-2">
                  <BonzahBalance />
                  <CreditBalance />
                </div>
                <HelplineLink />
                <NotificationBell />
                <ThemeToggle />
                <UserMenu />
              </div>
            </header>
          )}
          <MaintenanceBanner />
          {/*
            Deposit-hold alerts, and the mount point every future banner should
            move into. Kept BELOW the two legacy bars rather than replacing them:
            those render themselves and manage their own visibility, so folding
            them in is a separate migration. The stack emits at most one deposit
            banner (plus a compact chip row), so this cannot become a wall.
          */}
          <AppBannerStack scope="app" />

          {/* `pt-0` exists because the v1 header already supplies the top
              gap. With the header gone, v2 needs its own — the source's main
              is a plain `p-4`. */}
          {/* `min-h-0` is the whole fix, and it is not decoration: a flex item
              defaults to `min-height: auto`, which floors it at its CONTENT
              height. That floor beat both `flex-1` and an explicit `h-svh`, so
              a long conversation made this element as tall as the thread and
              the document scrolled instead of the history. With the floor
              removed, `flex-1` distributes the wrapper's bounded height and no
              viewport arithmetic is needed anywhere — v1's 4rem header is a
              sibling above, so the flex pass subtracts it on its own. */}
          {/* THE ONE SCROLL CONTAINER of the v2 frame, and nothing above it in
              the column scrolls at all.

              `overflow-y-auto` with `min-h-0` is the pair that makes that true:
              a flex item's `min-height: auto` floors it at its CONTENT height,
              and that floor beats `flex-1`, so without it this element grows
              past the bounded shell and the frame clips the bottom of every long
              page instead of scrolling it. `overflow-x-hidden` is spelled out
              rather than left to compute, and clamps sideways overflow exactly
              where `html, body { overflow-x: hidden }` used to.

              `data-scrollport` is the marker `lib/scrollport.ts` looks for, so
              the handful of places that measure "the room left below me on
              screen" ask THIS box instead of the window. `tabIndex={-1}` and
              `outline-none` are what keep Page Down / Space / Home / End
              working now that the window is not the scroller (see the focus
              effect above).

              v2: THE PAGE HEADER SITS ON THE SIDEBAR SWITCH'S ROW. The user asked
              for the page title row (Rentals, Customers, Vehicles and every page
              like them) to line up with the Portal / Website switch in the
              sidebar. Measured in headless Chrome on the real AppSidebarV2 and
              TopBarV2: the switch is centred 92px from the top at every desktop
              width, collapsed or not, and a page header (a 24px page padding,
              then a 36px title row) was centred at 122px, so 30px low. Dropping
              main's 16px top padding and pulling the page up 14px puts it at 92px.

              THE 14px MOVED OFF `main` AND ONTO ITS FIRST CHILD, and that is the
              whole reason the frame can be flush. A scrollport IS the padding
              box: pulling `main` itself up 14px would start the scrollport 14px
              ABOVE the bar's bottom edge, so scrolled rows would show in that
              strip — the same content-under-the-bar the frame exists to end,
              just 14px of it. On the first child the scrollport still begins
              exactly at the bar's bottom, and the 14px it borrows is above the
              scroll origin, which is unreachable and clipped. That region is the
              page's own top padding (24px), so nothing of a page is lost, every
              `h-[calc(100svh-66px)]` full-height page still ends exactly on
              main's bottom padding, and the title row lands back at 92px.

              Desktop only (md, where the sidebar is on screen). `[header+&]`
              applies both parts only when main sits directly under the top bar:
              with a maintenance or deposit banner showing in between, main keeps
              today's spacing instead of sliding under the banner. The v1 branch
              is unchanged — no bound, no scrollport, no tabindex, the window
              still scrolls the document. */}
          <main
            ref={attachMain}
            tabIndex={v2FixedFrame && !isBoundedHeight ? -1 : undefined}
            data-scrollport={v2FixedFrame ? "" : undefined}
            className={
              isBoundedHeight
                ? `flex min-h-0 flex-1 flex-col overflow-hidden p-0${v2Chrome ? " min-w-0" : ""}`
                : `flex flex-1 flex-col gap-4 p-4${v2Chrome ? " min-h-0 min-w-0 overflow-y-auto overflow-x-hidden outline-none md:[header+&]:pt-0 md:[header+&>*:first-child]:-mt-3.5 max-md:pb-[calc(env(safe-area-inset-bottom,0px)+4.5rem)]" : " pt-0"}`
            }
          >
            {children}
          </main>
        </Inset>

        {/* Trax, FLOATING. Mounted here for its context (the conversation and
            the panel state both live above this row), but it renders itself
            through a portal to <body> and is `fixed` there, so it takes no room
            from this row and never narrows the page. Nothing about the layout
            changes when it opens. See the header of trax-panel.tsx. */}
        <TraxPanel />
        </SupportRailWrap>
        </SearchSlotWrap>
        </TraxWrap>

        {/* The v2 right-edge QuickDock is no longer mounted. Its two remaining
            affordances — Messages and Notifications — moved into TopBarV2, which
            is where an operator looks for them. The component is deliberately
            NOT deleted: it is the only record of the dock design, and a revert
            here is one line rather than a rebuild. */}

        {/* Global voice call — always listening for inbound calls */}
        <GlobalVoiceCallProvider />

        {/* A standing "this is not real" marker, and the exit from wherever you
            are. It matters most for the states that only WARN: a red chip in
            the sidebar looks identical whether a card really failed or somebody
            left a preview switched on an hour ago. Renders nothing unless the
            build is development, the tenant is the canary, and a state is
            actually selected. */}
        <DevBillingStatePill />

        {/* Confirms a subscription that was paid OUTSIDE the portal — a sales
            link. Purely reassurance: dismissible, blocks nothing, and renders
            only when a live subscription exists, which is exactly when the gate
            below does not. */}
        {!fakeTourQuiet && <SubscriptionActivatedDialog />}

        {/* Hard gate modal. Same component for both states — different copy
            via `variant`. Dialog stays mounted; visibility is driven by
            `open` so we avoid Radix mount/unmount races that previously
            caused the modal to fail to appear without a page refresh. */}
        <SubscriptionGateDialog
          open={showGate}
          variant={
            // Money still owed wins over "your subscription ended", whichever
            // way the subscription got here. Stripe's default at the end of
            // dunning is to CANCEL, which moves the row off past_due — so a
            // debtor stopped matching isGraceExpired and was shown the
            // "expired" gate: pricing cards inviting them to subscribe again,
            // with no mention of the invoice they still owe and no way to pay
            // it. The past_due variant is the one carrying the pay link.
            isGraceExpired || (hasExpiredSubscription && owesOutstandingInvoice)
              ? "past_due"
              : hasExpiredSubscription
                ? "expired"
                : "setup"
          }
        />

        {/* SOFT subscription block — the dismissible half of the paywall.
            Driven by the per-tenant "Subscription blocker" toggle in the Super
            Admin record (tenants.subscription_gate_disabled), which suppresses
            the hard modal above on exactly the same condition. That toggle used
            to mean "show this tenant nothing"; it now means "remind, do not
            lock out". Self-gates on owing money and on the 24h dismissal, so a
            healthy or hard-gated tenant renders nothing here. See
            use-soft-subscription-block.ts. */}
        {!fakeTourQuiet && <SubscriptionSoftReminder />}

        {/* Recurring post-subscription nudge for outstanding setup tasks.
            Self-gates on `isSubscribed`, so it never shows while the hard
            paywall above is up. */}
        <SetupReminderDialog />

        {/* Stripe migration prompt — soft reminder or hard full-screen block,
            driven entirely by `tenants.migration_blocker` + the two derived
            operator tasks. Self-gates (renders nothing when `state === 'off'`)
            and auto-hides the moment both tasks are complete. Mounted last so
            it sits above the dashboard; the subscription paywall above still
            renders on top when both happen to be up. */}
        {!fakeTourQuiet && <MigrationBlockerDialog />}

        {/* Staff feedback channel. One dialog, mounted once here and driven
            from two places (sidebar button, rental-completion follow-up) via
            `useFeedbackStore`. It no longer opens by itself at sign-in.

            TWO COMPONENTS SINCE Sep 20 2026, and this branch is the whole of
            it. v2 asks for a rating and a few words; v1 keeps its four
            categories and its screenshot, because bug reports and screenshots
            belong to the support ticket system, which the other ~56 tenants do
            not have yet. Both read the same store, so every entry point works
            on either. `feedback-dialog.tsx` still carries a v2 branch of its
            own that nothing reaches any more — it comes out with the v1 file
            when this area is widened, not before. */}
        {v2Chrome ? <FeedbackDialogV2 /> : <FeedbackDialog />}
        {/* v2 phone navigation (mobile-tab-bar.tsx). Not in the bounded
            workspaces (Messages, Trax, Support), whose own composers own the
            bottom edge. */}
        {v2Chrome && !isBoundedHeight && <MobileTabBar />}

        {/* First-login nudge toward the welcome pack. Dismissible, and
            suppressed while the paywall owns the screen — this is the fifth
            dialog mounted here, and a new operator can already meet the
            subscription gate, the policy gate and the setup reminder before
            seeing a single screen. Same rule for every prompt here. */}
        <WelcomePackPrompt suppressed={promptsSuppressed || fakeTourQuiet} />

        {/* First-run onboarding wizard — step 5 of the signup flow, between
            "Go to portal" and the dashboard. Full screen, shown exactly once,
            and gated to the northwind canary INSIDE the component (on the
            resolved tenant's slug, never its id) so no other tenant can meet
            it. Mounted last so it sits above the dashboard, and suppressed
            while the paywall owns the screen for the same reason the two
            prompts above are: a new operator can already meet the subscription
            gate, the policy gate and the setup reminder before seeing a single
            screen, and two non-dismissible full-screen surfaces stacked on each
            other leave them unable to act on either. */}
        {/* The demo signup journey's landing pad. Renders nothing; it exists to
            catch `?firstrun=1` on arrival from apps/web, clear the wizard, tour
            and checklist state for this tenant, and hard-reload onto the clean
            URL so the sequence below runs exactly as it would for a genuinely
            new operator.

            ABOVE the wizard on purpose — it has to act before anything else has
            decided what it is. See `lib/first-run-handoff.ts` for why the URL
            carries the intent rather than /dev's reset being trusted to have
            stuck: localStorage is per-origin, and the journey returns to a
            different origin than the one /dev was usually opened on. */}
        <FirstRunHandoffGate />
        {v2Chrome && <LightUntilChosen />}

        <FirstRunWizard suppressed={promptsSuppressed || fakeTourQuiet} />

        {/* feat-001: "Check your email" then "Choose a password", for an
            account made by the 3-step signup. Waits for the first-run
            questions above; can be closed until 72 hours after signup.
            Renders nothing for anyone else. */}
        <VerifyAccountDialogV2 suppressed={promptsSuppressed || fakeTourQuiet} />
        {/* feat-021: the card form for a trial with no card (banner, Publish, the emails' link). */}
        <AddCardHost />
        {/* feat-001 spec 07: back from connecting Google. */}
        <GoogleLinkReturn />

        {/* First-rental walkthrough — step 7, immediately after the wizard
            above. Eleven steps across six pages (dashboard, Vehicles,
            Customers, New Rental, Payments, Settings) and roughly a minute;
            it shows a brand-new operator the house on the way to the one
            thing it is for — their first rental. Cross-route: it persists
            its step, navigates itself, waits for each page's anchor and
            skips a step whose anchor never mounts; wandering off pauses it
            and the dashboard offers to resume.

            Gated to the northwind canary INSIDE the hook, on the resolved
            tenant's SLUG and never its id, and additionally on the v2 chrome —
            every anchor it points at lives in `app-sidebar-v2.tsx`, so under v1
            chrome there is nothing to point at and it stays dark.

            `suppressed` carries the same paywall signal the four prompts above
            take. Unlike them this one is a coach mark rather than a blocking
            surface — its dimming layer takes no clicks — but a tour spotlighting
            the sidebar behind a non-dismissible paywall is still nonsense the
            operator cannot act on. It also self-gates on the first-run wizard
            having settled, so the two can never share the screen. */}
        <FirstRentalTour suppressed={promptsSuppressed} />

        {/* Announcement dialogs: system notices (soft or hard) for every tenant,
            and the v2 dashboard's feature dialog. Mounted LAST, and it opens
            nothing while any surface above owns the screen: it takes the same
            paywall signal as the prompts above, and reads the migration,
            wizard, tour, feedback and open-modal state itself (see
            hooks/use-announcement-blocked.ts). One dialog at a time; a hard
            blocker is not shown on the pages `isSubscriptionPage` keeps
            reachable. */}
        {!fakeTourQuiet && (
          <AnnouncementDialogHost
            showGate={showGate}
            isSubscriptionPage={!!isSubscriptionPage}
            pathname={pathname ?? "/"}
          />
        )}

        {/* NPS question (admin → Customer management → NPS Program), v1 and v2.
            The lowest-priority dialog here: it waits for the paywall, every
            onboarding surface, announcements and any open modal, using the
            same check the feature-announcement dialogs use. */}
        <NpsPrompt v2={v2Chrome} suppressed={promptsSuppressed || fakeTourQuiet} />
      </Provider>
    </DynamicThemeProvider>
  );
}
