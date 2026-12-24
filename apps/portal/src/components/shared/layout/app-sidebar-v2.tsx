"use client";

import { cmsEditorHref } from "@/lib/cms-editor-href";
import { Fragment, useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { runThroughLeaveGuard } from "@/lib/leave-guard";
// The source worktree draws this sidebar in `@phosphor-icons/react`, which is
// not a dependency here and is not being added for a canary. Every icon below
// is the closest lucide equivalent; the aliases keep the source's own names so
// the markup reads the same:
//   SquaresFour→LayoutGrid  CalendarDots→CalendarDays  Prohibit→Ban
//   WarningCircle→BadgeAlert  ChartBar→BarChart3  ClockCounterClockwise→History
//   Gear→Settings  House→Home  EnvelopeSimple→Mail  Article→Newspaper
//   CaretRight→ChevronRight  MagnifyingGlass→Search  Tray→Inbox  Money→Banknote
//   ChatCircle→MessageSquare  Buildings→Building2  Plugs→Plug
//   CurrencyCircleDollar→CircleDollarSign  TrendUp→TrendingUp  Lightning→Zap/Bolt
//   Signature→FileSignature  ShieldSlash→ShieldX  FlowArrow→Workflow
import {
  Clock,
  ChevronRight,
  CircleDollarSign,
  Zap,
  Bolt,
  FileSignature,
  ArrowLeft,
  Building2,
  MapPin,
  Palette,
  TrendingUp,
  Package,
  CreditCard,
  Bell,
  BellRing,
  FileText,
  Shield,
  Crown,
  Lock,
  Receipt,
  Banknote,
  MessageSquare,
  ShieldX,
  Search,
  X,
  Wallet,
  AlertTriangle,
  BookOpen,
  Wrench,
  UserPlus,
  Workflow,
  Sparkles,
  LayoutGrid,
  CalendarDays,
  Users,
  BadgeAlert,
  LifeBuoy,
  BarChart3,
  Settings,
  Globe,
  Home,
  Info,
  Star,
  Megaphone,
  Mail,
  Newspaper,
  Plug,
  Copy,
  Check,
} from "lucide-react";
import { CarMark } from "@/components/ui/car-mark";
// CRITICAL: `ui/sidebar` and `ui-v2/sidebar` each define their OWN React
// context. The dashboard layout pairs this component with ui-v2's
// SidebarProvider, so `useSidebar` MUST come from ui-v2 or every render throws
// "useSidebar must be used within a SidebarProvider".
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  SidebarRail,
  useSidebar,
} from "@/components/ui-v2/sidebar";
import {
  NavAgreements,
  NavAvailability,
  NavBilling,
  NavCustomers,
  NavDashboard,
  NavFinances,
  NavInsights,
  NavInsurances,
  NavIntegrations,
  NavLeads,
  NavRentals,
  NavVehicles,
} from "@/components/icons/nav-icons";
import { Input } from "@/components/ui-v2/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui-v2/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui-v2/tooltip";
import { useReminderStats } from "@/hooks/use-reminders";
import { useOrgSettings } from "@/hooks/use-org-settings";
import { useRentalSettings } from "@/hooks/use-rental-settings";
import { useFleetHealthStats } from "@/hooks/use-fleet-health";
import { useTenant } from "@/contexts/TenantContext";
import { useIsAreaHidden } from "@/lib/lean-context";
import { useOpenBookingRequests } from "@/hooks/use-open-booking-requests";
import { useAuthStore } from "@/stores/auth-store";
import { useTenantSubscription } from "@/hooks/use-tenant-subscription";
import { useSoftSubscriptionBlock } from "@/hooks/use-soft-subscription-block";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { LOCKED_PUBLISHED_SLUG, useCMSPages } from "@/hooks/use-cms-pages";
import { useCmsOutline } from "@/stores/cms-outline-store";
import { getTabKeysForRoute } from "@/lib/permissions";
import { isGrowthEnabled } from "@/lib/v2";
import { UserMenuV2, SettingsLinkV2 } from "@/components/shared/layout/user-menu-v2";
import { OrgSwitcher } from "@/components/shared/layout/org-switcher";
import { OnboardingCallSidebarCard } from "@/components/onboarding/onboarding-call-sidebar";
import { SidebarCustomizerDialog } from "@/components/shared/layout/sidebar-customizer-dialog";
import { useNavPreferences } from "@/hooks/use-nav-preferences";
import { dropRetiredDefaultOrder } from "@/lib/nav-preferences";
import { applyNavPreferences } from "@/lib/nav-preferences";
// The Trax conversation rail — the scoped rail this sidebar becomes on /trax.
import { TraxRail } from "@/components/trax/trax-rail";
import { SupportRail } from "@/components/support/support-rail";
// The rental control centre's stage rail. The sidebar becomes it on a rental
// detail page, the same way it becomes the Settings rail on /settings — see
// `isRentalDetailPage` below.
import { useV2 } from "@/lib/v2-context";
import { useRentalDetailV2 } from "@/components/rentals-v2/rental-detail/use-rental-detail-v2";
import { useExtrasOverview } from "@/components/rentals-v2/rental-detail/use-extras-overview";
import {
  STAGES,
  readStage,
  stageHref,
  stageValues,
  stageNotes,
} from "@/components/rentals-v2/rental-detail/stages";
import { StageItem, HeroChip } from "@/components/rentals-v2/rental-detail/_kit";
import { EXTENSION_STEPS, EXTENSION_TITLE, extensionHref, extensionValues, periodHref, readExtension, readPeriod } from "@/components/rentals-v2/rental-detail/extension-flow";
import { periodValues } from "@/components/rentals-v2/rental-detail/period-view";
import { previewPeriods } from "@/components/rentals-v2/rental-detail/rail-preview";
// The vehicle record's section rail — the third scoped rail this sidebar
// becomes, after Settings and the rental control centre. See
// `isVehicleDetailPage` below.
import {
  SECTION_GROUPS,
  SECTIONS,
  readSection,
  sectionHref,
  vehicleIdFromPath,
} from "@/components/vehicles-v2/sections";
import { useVehicleRecord } from "@/components/vehicles-v2/use-vehicle-record";
// The customer record's section rail — the fourth scoped rail this sidebar
// becomes, after Settings, the rental control centre and the vehicle record.
// Aliased on import because the vehicle rail above already owns the unaliased
// names, and both records live behind the same `?section=` param with DIFFERENT
// id sets — so each has to read that param through its own `readSection`, or a
// vehicle's section name would resolve on a customer and land on the wrong tab.
// See `isCustomerDetailPage` below.
import {
  SECTION_GROUPS as CUSTOMER_SECTION_GROUPS,
  SECTIONS as CUSTOMER_SECTIONS,
  customerIdFromPath,
  readSectionFrom as readCustomerSection,
  sectionHref as customerSectionHref,
} from "@/components/customers-v2/customer-detail/sections";
import { useCustomerRailHeader } from "@/components/customers-v2/customer-detail/use-customer-detail-v2";
import { useCardForPublish } from "@/hooks/use-card-for-publish";

/** The rail's three sides: the portal, the booking site's pages, and Growth. */
type RailView = "admin" | "cms" | "growth";
/** Growth has no dashboard yet, so its side opens on Leads. */
const GROWTH_HOME = "/growth/leads";
const railViewFor = (path: string | null | undefined): RailView =>
  path?.startsWith("/cms") ? "cms" : path?.startsWith("/growth") ? "growth" : "admin";

/** Website nav order — matches the order the pages appear on the live site. */
const CMS_PAGE_ORDER = [
  "home",
  "about",
  "fleet",
  "reviews",
  "promotions",
  "contact",
  "blog",
  "privacy",
  "terms",
];

const CMS_PAGE_ICONS: Record<string, any> = {
  home: Home,
  about: Info,
  fleet: CarMark,
  reviews: Star,
  promotions: Megaphone,
  contact: Mail,
  blog: Newspaper,
  privacy: Shield,
  terms: FileText,
};

interface NavItem {
  name: string;
  href: string;
  icon: any;
  badge?: number;
  /** Defaults to `destructive`. See BADGE_TONE_CLASS. */
  badgeTone?: "destructive" | "amber";
  /** What the count means, for the row's accessible name: "Support, 2 unread messages". */
  badgeLabel?: (count: number) => string;
  headAdminOnly?: boolean;
  superAdminOnly?: boolean;
  /**
   * Offered in the sidebar customiser but OFF until the user switches it on
   * (`NavPreferences.shown`). Used for the rows that were deliberately taken
   * off this rail while their pages stayed live — see `rawMoreItems`.
   */
  optional?: boolean;
}

/**
 * Every other count in this sidebar is red because it reports something wrong or
 * unread. Fleet Health's count reports scheduled work that has come due, which the
 * design system renders in the status orange (#d97706 ≡ amber-600). Red here would
 * put routine servicing at the same visual weight as an unpaid invoice.
 */
const BADGE_TONE_CLASS: Record<NonNullable<NavItem["badgeTone"]>, string> = {
  destructive: "text-destructive-foreground bg-destructive",
  amber: "text-white bg-amber-600",
};

interface NavGroup {
  label: string;
  icon: any;
  items: NavItem[];
}

/**
 * Every nav row in this rail, styled once.
 *
 * "A little bolder, slightly more 3D — don't make it too prominent, just a bit
 * more" (team lead, Sep 20 2026). Taken as a NUDGE, not a redesign, and kept
 * inside the two things a nav row can say without leaving the design system's
 * flat rule behind:
 *
 *   - BOLDER: the resting label is `font-medium` rather than the primitive's
 *     regular weight. The ACTIVE row already had `font-medium` from
 *     `sidebarMenuButtonVariants`, which meant the only weight difference in
 *     the rail was carrying the whole burden of "where am I"; lifting the
 *     resting weight and leaning on colour for the active state reads as a
 *     firmer rail without shouting. Nothing changes size, so no row moves.
 *
 *   - 3D: the ACTIVE row only, and only just. A 1px inset rim plus a single
 *     1px drop, both in the brand at 8–12% — about as light as a shadow can
 *     be and still be seen. The design system's "flat, 1px borders, no
 *     shadows" rule is a v1 rule about CARDS; this is one row in the chrome,
 *     it is a deliberate, requested exception, and it stops at the rail. If it
 *     ever reads as heavy, delete the `data-[active=true]:shadow-…` and
 *     nothing else has to change.
 *
 * Written as arbitrary values in `--primary` rather than a `/` modifier on a
 * token that might carry its own alpha: `--primary` is a plain HSL triple in
 * both v2 trees (see styles/v2-theme.css), whereas `--border` is `0 0% 100% /
 * 10%` in dark and would expand to an invalid colour.
 */
/*
 * The MOBILE half of the size pair, added Sep 24 2026.
 *
 * Below `md` this sidebar is not a rail at all — it is the sheet behind the
 * top bar's trigger, and the only navigation on the screen. At the rail's own
 * 32px it was a list of 32px rows and 13px labels on a phone: under the 44px
 * every other tappable thing in the app now meets, and small enough that
 * operators were reading it at arm's length.
 *
 * So the rail's density is moved behind `md:` and the sheet gets its own:
 * 44px rows, a 15px label and an 18px icon. Nothing about the desktop rail
 * moves — every `md:` value here is exactly what the row had before — and the
 * sheet is the only place the larger set can apply, because at `md` and up
 * this component renders as the rail instead.
 */
/*
 * HOVER GROWS THE LABEL BY A PIXEL (Oct 6 2026): it scales up by about 1px
 * (13→14) and goes a step bolder, over 200ms. The ICON does neither (Oct 7
 * 2026: it grew and thickened too, and only its own gesture should move it —
 * the way the wallet behaves).
 * Scaled rather than resized so nothing in the row reflows — the label grows
 * from its left edge. The weight change rides on the
 * v2 face (Manrope) being a variable font, so it eases instead of snapping.
 * Desktop only (`md:`): a phone has no hover. Targets the row's LABEL — the
 * `truncate` span — wherever it sits (some rows wrap icon and label in a div),
 * so badges and other spans in the row are left alone.
 */
const NAV_HOVER =
  "md:[&_span.truncate]:origin-left md:[&_span.truncate]:[transition:transform_200ms_ease-out,font-weight_200ms_ease-out] " +
  "md:hover:[&_span.truncate]:scale-[1.077] md:hover:[&_span.truncate]:font-semibold " +
  "motion-reduce:[&_span.truncate]:transition-none ";

const NAV_ROW =
  NAV_HOVER +
  "h-11 md:h-8 [&>svg]:size-[18px] md:[&>svg]:size-4 font-medium transition-colors " +
  "data-[active=true]:shadow-[inset_0_0_0_1px_hsl(var(--primary)_/_0.12),0_1px_2px_hsl(var(--primary)_/_0.08)]";

/** The same, for the group rows that are a button spanning the full width. */
const NAV_ROW_WIDE = NAV_ROW + " w-full";

/**
 * v2 sidebar. A NEW file beside `app-sidebar.tsx` — the v1 sidebar keeps
 * serving the other 56 tenants byte for byte (V2_PLAN §3). The only edit to v1
 * is the single branch in `(dashboard)/layout.tsx`.
 *
 * `onAskAI` is optional and currently unused by the layout: the header keeps
 * its own Trax button, so this row renders only when a caller supplies an
 * opener. Two openers into two Trax instances would mean two conversations.
 */
export function AppSidebarV2({ onAskAI }: { onAskAI?: () => void } = {}) {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Close the mobile sheet immediately on nav tap — gives instant perceived
  // feedback while the destination page/tab is still rendering.
  const closeMobileOnNav = useCallback(() => {
    if (isMobile) setOpenMobile(false);
  }, [isMobile, setOpenMobile]);

  const { data: reminderStats } = useReminderStats();
  const { settings } = useOrgSettings();
  const { tenant, tenantSlug } = useTenant();
  // Every lean-hidden area this rail asks about, resolved ONCE here.
  //
  // `useIsAreaHidden` is a hook, and the questions below are asked from inside
  // array spreads and JSX branches — positions a hook cannot be called from.
  // Hoisting them also means the rail asks each question exactly once, so two
  // sites can no longer disagree about the same area.
  const quotesHidden = useIsAreaHidden("quotes");
  const leadsHidden = useIsAreaHidden("leads");
  const automationsHidden = useIsAreaHidden("automations");
  const ownersHidden = useIsAreaHidden("owners");
  const expensesHidden = useIsAreaHidden("expenses");
  const remindersHidden = useIsAreaHidden("reminders");
  const reportsHidden = useIsAreaHidden("reports");
  const plDashboardHidden = useIsAreaHidden("pl-dashboard");
  const welcomeHidden = useIsAreaHidden("welcome");
  const fleetHealthHidden = useIsAreaHidden("fleet-health");
  // Website rail + its publish switches. React Query dedupes this against the
  // /cms dashboard's own read, so the extra mount costs nothing.
  const {
    pages: cmsPages,
    publishPage,
    unpublishPage,
    isPublishing,
    isUnpublishing,
  } = useCMSPages();
  // feat-021: publishing a page on a site that is on hold asks for the card first.
  const { ensureCard: ensureCardToPublish } = useCardForPublish();
  const leadManagementEnabled = (tenant as { lead_management_enabled?: boolean } | null)?.lead_management_enabled === true;
  const automationsEnabled = (tenant as { automations_enabled?: boolean } | null)?.automations_enabled === true;
  const vehicleOwnersEnabled = (tenant as { vehicle_owners_enabled?: boolean } | null)?.vehicle_owners_enabled === true;
  // `fleet_health_enabled` is not in TenantContext's explicit column list, so it is
  // read from the rental-settings row (a SELECT * on `tenants`) — which is also the
  // cache the settings toggle writes through, so flipping it moves this entry with
  // no refetch. `=== true` keeps the item hidden while that query is still in flight
  // rather than flashing a nav entry the tenant has not turned on.
  const { settings: rentalSettings } = useRentalSettings();
  // The lean gate is applied here as well as in useFleetHealthEnabled(): both
  // sidebars compute this inline from the rental-settings row rather than calling
  // that hook, so the hook's choke point does not reach them. Northwind renders
  // app-sidebar-v2; the other 35 render app-sidebar. Gating one proves nothing
  // about the other.
  const fleetHealthEnabled =
    (rentalSettings as unknown as { fleet_health_enabled?: boolean }).fleet_health_enabled === true &&
    !fleetHealthHidden;
  // Fleet Health alerting is pull-only by design — nothing is emailed or pushed —
  // so this badge is the only standing signal that work has come due.
  const { needsAttention: fleetNeedsAttention } = useFleetHealthStats();
  const pendingBookingsCount = useOpenBookingRequests().data?.length;
  const { appUser } = useAuthStore();
  const {
    isInGracePeriod,
    isGraceExpired,
    graceSeverity,
  } = useTenantSubscription();
  const { isManager, canView, canViewSettings } = useManagerPermissions();

  // A failed payment outranks everything else in the footer badge: it is the
  // one state that needs the operator to DO something, and it escalates
  // amber → red as the 7-day grace window runs out.
  //
  // Covers the EXPIRED state too. Gating on isInGracePeriod alone meant that the
  // moment the window closed the badge fell back to a green "Live" chip sitting
  // behind a modal telling the operator their access had been canceled — the two
  // surfaces flatly contradicting each other at the worst possible moment.
  // SOFT BLOCK also lights this chip. That tenant sits at `canceled`, not
  // `past_due`, so neither grace flag is ever true for them — see the note in
  // payment-due-bar.tsx. Restored after the Northwind v2 rewrite of this file
  // dropped it; v1's sidebar kept it, and the two must agree or the same tenant
  // is told different things by the two chromes.
  const { active: softBlock } = useSoftSubscriptionBlock();
  const paymentDue = isInGracePeriod || isGraceExpired || softBlock;
  const paymentDueCritical = graceSeverity === "critical" || isGraceExpired;
  // The client's wording, verbatim.
  const paymentDueLabel = "Your payment is due.";
  /**
   * NO COUNTDOWN. This used to read "4d left", and the decision was taken to
   * stop showing one: a countdown invites an operator to wait it out, it turns
   * a fixable card problem into a deadline to manage, and the window itself is
   * now a super admin setting that can change under them mid-count. The state
   * is what matters, so the chip says which state they are in and the action
   * stays one click away.
   */
  const paymentDueDetail = isGraceExpired ? "Overdue" : "Action needed";
  const paymentDueClass = paymentDueCritical
    ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400"
    : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400";

  // Feedback is no longer a sidebar row — its entry point lives in the user
  // menu now (`user-menu-v2.tsx`), which also carries v1's `formEnabled` gate.

  const showPendingBookings = settings?.payment_mode === 'manual';
  const collapsed = state === "collapsed";

  const [customizerOpen, setCustomizerOpen] = useState(false);
  const { preferences: navPreferences } = useNavPreferences();
  // The open page's sections, published by the CMS visual editor. Empty
  // whenever that editor is not mounted, so this costs the rest of the portal
  // nothing — see stores/cms-outline-store.ts.
  const outlineSections = useCmsOutline((s) => s.sections);
  const outlineActiveId = useCmsOutline((s) => s.activeId);
  const outlineDirtyIds = useCmsOutline((s) => s.dirtyIds);
  const outlinePick = useCmsOutline((s) => s.pick);

  const [activeView, setActiveView] = useState<RailView>(railViewFor(pathname));
  const [drillGroup, setDrillGroup] = useState<NavGroup | null>(null);

  // Arriving on /cms or /growth some other way (a link, the quick tour) turns
  // the rail too.
  useEffect(() => {
    setActiveView(railViewFor(pathname));
  }, [pathname]);

  // /cms maps to the `cms` tab key, so the Website view is behind the same
  // manager grant that hides "Website Content" from the v1 sidebar. Without
  // this a restricted manager would reach every CMS page from the section tabs.
  const canSeeCms = !isManager || canView("cms");
  // Growth (feat-035): the third side. Northwind only for now — the same strict
  // gate the server route uses (serverGrowthEnabled), so a non-northwind v2
  // tenant never sees the tab. On top of that, a manager needs the 'growth'
  // grant (viewer or editor) like any other side.
  const growthEnabled = isGrowthEnabled(tenantSlug);
  const growthKeys = getTabKeysForRoute("/growth");
  const canSeeGrowth =
    growthEnabled && (!isManager || growthKeys.length === 0 || growthKeys.some((k) => canView(k)));
  const view: RailView =
    activeView === "cms" ? (canSeeCms ? "cms" : "admin") : activeView === "growth" ? (canSeeGrowth ? "growth" : "admin") : "admin";
  const showSideTabs = canSeeCms || canSeeGrowth;
  const sideTabs = (
    [
      { key: "admin", label: "Portal", kbd: "⌥1", show: true },
      { key: "cms", label: "Website", kbd: "⌥2", show: canSeeCms },
      { key: "growth", label: "Growth", kbd: "⌥3", show: canSeeGrowth },
    ] as const
  ).filter((t) => t.show);
  const sideTabIndex = Math.max(0, sideTabs.findIndex((t) => t.key === view));

  /**
   * Switching side always lands on that side's dashboard. Flipping the rail
   * without moving left the nav describing one half of the product while the
   * page still showed the other.
   */
  const switchView = useCallback(
    (next: RailView) => {
      if (next === "cms" && !canSeeCms) return;
      if (next === "growth" && !canSeeGrowth) return;
      closeMobileOnNav();
      // Through the leave guard: a v2 settings page with unsaved edits asks
      // first, and the rail flips only when the page really changes.
      const target = next === "cms" ? "/cms" : next === "growth" ? GROWTH_HOME : "/";
      runThroughLeaveGuard(target, () => {
        setActiveView(next);
        router.push(target);
      });
    },
    [router, closeMobileOnNav, canSeeCms, canSeeGrowth]
  );

  // Keyboard shortcuts to switch sidebar tabs (Alt+1 / Alt+2 / Alt+3 — avoids
  // the browser's Cmd/Ctrl+number tab switching).
  useEffect(() => {
    if (!showSideTabs) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.code === "Digit1") {
        e.preventDefault();
        switchView("admin");
      } else if (e.code === "Digit2" && canSeeCms) {
        e.preventDefault();
        switchView("cms");
      } else if (e.code === "Digit3" && canSeeGrowth) {
        e.preventDefault();
        switchView("growth");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showSideTabs, canSeeCms, canSeeGrowth, switchView]);

  // Opened from the ORG ROW at the top of the rail (org-switcher.tsx; it was
  // the user menu at the foot until Sep 23 2026). The dialog needs the computed
  // nav, which only exists here, so the trigger and the dialog are joined by an
  // event rather than by threading props through OrgSwitcher.
  useEffect(() => {
    const openCustomizer = () => setCustomizerOpen(true);
    window.addEventListener("open-sidebar-customizer", openCustomizer);
    return () =>
      window.removeEventListener("open-sidebar-customizer", openCustomizer);
  }, []);

  // NOTE — no `open-global-search` / ⌘K listener here, unlike the source
  // worktree. That worktree deleted the top header; this branch keeps it, and
  // `HeaderSearch` already registers its own ⌘K handler while `providers.tsx`
  // separately dispatches `open-global-search` on the same chord. A listener
  // here would therefore open two dialogs at once. The ⌘K badge on the field
  // still tells the truth — the header answers it.

  // Trax mode: on the full Trax page the sidebar becomes the conversation rail
  // (Back, New conversation, history) — the Claude layout. A plain derivation,
  // not a hook; the branch that uses it sits below the last hook call. No area
  // flag is needed: this component and the Trax provider both exist only under
  // the v2 chrome gate.
  const isTraxPage = pathname === "/trax" || !!pathname?.startsWith("/trax/");
  const isSupportPage = pathname === "/support" || !!pathname?.startsWith("/support/");

  /* ── rental control centre mode ────────────────────────────────────────
   *
   * The v2 rental detail screen is three columns, and the leftmost of them is
   * this sidebar. The prototype drew its own rail because it was a full-screen
   * page with no app chrome; inside `(dashboard)/layout.tsx` that would stack
   * two sidebars side by side. So the sidebar BECOMES the stage rail while a
   * rental is open.
   *
   * Matched on a UUID rather than "anything after /rentals/", because
   * `/rentals`, `/rentals/new` and `/rentals/analytics` are all real routes and
   * every one of them still wants the ordinary nav. A stricter test is also the
   * safe one: an unrecognised path falls through to the normal sidebar, which
   * is a working screen, whereas a false positive is a rail with no rental
   * behind it.
   */
  const rentalDetailId =
    pathname?.match(
      /^\/rentals\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/
    )?.[1] ?? null;
  // Gated on the SAME area flag the page reads. Without this, a tenant with v2
  // chrome but v1 rentals would get a stage rail alongside the v1 detail page —
  // a sidebar navigating stages that screen does not have.
  const rentalsV2 = useV2("rentals");
  // `/insights` 404s for any tenant not on the v2 area, so the nav entry has to
  // ask the same gate the route does. The v2 sidebar is northwind-only today,
  // which makes this look redundant — it stops being redundant the moment
  // `chrome` widens ahead of `insights`, and a nav item that leads to a 404 is
  // exactly the kind of quiet breakage this ordering produces.
  const isRentalDetailPage = !!rentalDetailId && rentalsV2;
  const activeStage = readStage(searchParams.get("stage"));
  // Called unconditionally (hooks may not be conditional) but fetches nothing
  // off a rental page: `enabled` is false without an id. On a rental page it
  // shares a query key with the screen itself, so the two read one request.
  const { detail: rentalDetail } = useRentalDetailV2(isRentalDetailPage ? rentalDetailId : null);
  const rentalStageValues = stageValues(rentalDetail);
  const rentalStageNotes = stageNotes(rentalDetail);
  // Extras' answer lives in two tables the shared read does not join.
  const extrasOverview = useExtrasOverview(isRentalDetailPage ? rentalDetailId : null);

  /* ── vehicle record mode ───────────────────────────────────────────────
   *
   * The same move as the rental rail above, for the same reason: the v2 vehicle
   * screen wants a scoped left rail, and inside `(dashboard)/layout.tsx` drawing
   * its own would stack two sidebars side by side. So the sidebar BECOMES the
   * section rail while a car is open.
   *
   * The path test lives in `sections.ts` (`vehicleIdFromPath`) rather than here,
   * because it is a fact about the vehicle route and both this file and anything
   * else that needs it should read one copy. It matches a UUID only, so
   * `/vehicles` and `/vehicles/analytics` — both real routes — keep the ordinary
   * nav.
   *
   * Unlike the rental rail, this one shows no per-section values: a vehicle's
   * sections are PLACES on a record, not decisions with answers, so the rail
   * stays identical on every car and is learned by position. See `sections.ts`.
   */
  const vehicleDetailId = vehicleIdFromPath(pathname);
  // Gated on the SAME area flag the page reads. Without it a tenant on v2 chrome
  // but v1 vehicles would get a rail navigating sections their screen does not
  // have.
  const vehiclesV2 = useV2("vehicles");
  const isVehicleDetailPage = !!vehicleDetailId && vehiclesV2;
  const activeSection = readSection(searchParams.get("section"));
  // Called unconditionally (hooks may not be conditional) but fetches nothing
  // off a vehicle page: `enabled` is false without an id. On a vehicle page it
  // shares a query key with the screen itself, so the two read one request. This
  // instance never calls `patch`, so its write path is inert.
  const { vehicle: railVehicle } = useVehicleRecord(isVehicleDetailPage ? vehicleDetailId : "");

  /* ── customer record mode ──────────────────────────────────────────────
   *
   * The same move again, for the same reason. Nothing new here except what the
   * rail is allowed to say: a customer's sections are PLACES on a record that
   * already exists, so the rail shows a label and an icon and nothing else, and
   * looks identical on every customer — which is what makes it findable by
   * position. The verdict an operator actually wants ("can I hand this person
   * keys, and what is stopping it") is a whole column of its own on the far side
   * of the screen, and restating a thinner version of it here would give the
   * screen two summaries that drift apart.
   */
  const customerDetailId = customerIdFromPath(pathname);
  // Gated on the SAME area flag the page reads. Without it a tenant on v2 chrome
  // but v1 customers would get a rail navigating sections their screen does not
  // have.
  const customersV2 = useV2("customers");
  const financesV2 = useV2("finances");
  const isCustomerDetailPage = !!customerDetailId && customersV2;
  const activeCustomerSection = readCustomerSection(searchParams.get("section"), searchParams.get("tab"));
  // Called unconditionally (hooks may not be conditional) but fetches nothing off
  // a customer page: it is handed null and `useCustomerRow` is `enabled` on a
  // truthy id. On a customer page it shares that query's key with the screen, so
  // the two read one request — and it reads the ROW, not the assembled record,
  // because a rail needs a name and a line of contact, not twelve subscriptions.
  const customerRail = useCustomerRailHeader(isCustomerDetailPage ? customerDetailId : null);

  const isActive = (path: string) => {
    if (path === "/") return pathname === "/";
    // The three lists' own routes (details, analytics, new fine) still exist
    // and are still linked to; Finances stays lit on all of them.
    if (path === "/finances") {
      return ["/finances", "/payments", "/invoices", "/fines"].some((p) => pathname?.startsWith(p));
    }
    return pathname?.startsWith(path) || false;
  };

  /**
   * Role + manager visibility filter applied to EVERY nav item, in every list.
   *
   * This is v1's filter, restated as a predicate instead of a `.map().filter()`
   * chain. All three rules are carried across unchanged: `superAdminOnly`,
   * `headAdminOnly`, and the route → grant lookup that decides what a manager
   * may see. A route missing from ROUTE_TO_TAB is allowed for everyone, exactly
   * as `getTabKeyForRoute` treats it.
   *
   * The lookup is `getTabKeysForRoute`, the same one `canAccessRoute` uses, so
   * the rail and the route guard cannot disagree: a row is shown exactly when
   * the page behind it opens. (`/integrations` opens for `settings.payments`
   * as well as `settings.integrations`; a primary-key-only lookup hid the row
   * from the payments manager the route lets in.)
   */
  const filterItem = (item: NavItem) => {
    if (item.superAdminOnly && !appUser?.is_super_admin) return false;
    if (item.headAdminOnly && appUser?.role !== "head_admin") return false;
    if (isManager) {
      const tabKeys = getTabKeysForRoute(item.href);
      if (tabKeys.length > 0 && !tabKeys.some((key) => canView(key))) return false;
    }
    return true;
  };
  // Integrations is a fixed row in the JSX below, not one of the lists, so it
  // goes through the same filter by hand. Without this every manager saw the
  // row and was bounced to the dashboard on clicking it (QA B8.5, 2026-11-10).
  const canSeeIntegrations = filterItem({ name: "Integrations", href: "/integrations", icon: NavIntegrations });

  // --- Section 2: the daily work ---
  //
  // Sits directly under Dashboard, in this order (Nov 19 2026).
  const rawTopLevel: NavItem[] = ([
    { name: "Rentals", href: "/rentals", icon: NavRentals },
    { name: "Customers", href: "/customers", icon: NavCustomers },
    { name: "Vehicles", href: "/vehicles", icon: NavVehicles },
    // `/blocked-dates` is the route; "Availability" is what the page is FOR,
    // which is why the two do not match.
    { name: "Availability", href: "/blocked-dates", icon: NavAvailability },
  ] as NavItem[]).filter(filterItem);

  // --- Section 3: "Money & paperwork" ---
  //
  // Named `more` in the stored preferences (`moreOrder`), which is why these
  // variables keep that name: renaming the key would orphan saved sidebars.
  const rawMoreItems: NavItem[] = ([
    // Agreements is an ordinary row: individual agreements are sent from it and
    // the agreement templates live on it.
    { name: "Agreements", href: "/agreements", icon: NavAgreements },
    // Finances — Payments, Invoices and Fines as one row opening one screen
    // (`/finances`), behind its own area gate. Tenants outside it keep the
    // three separate rows. `/finances` is the Invoices screen and sits under
    // the `invoices` grant in ROUTE_TO_TAB, so `filterItem` hides the row from
    // a manager the screen would refuse.
    ...(financesV2
      ? [{ name: "Finances", href: "/finances", icon: NavFinances }]
      : [
          { name: "Payments", href: "/payments", icon: CreditCard },
          { name: "Invoices", href: "/invoices", icon: Receipt },
          { name: "Fines", href: "/fines", icon: BadgeAlert },
        ]),
    // Insights is on by default as of Nov 19 2026. Insurances stays off until a
    // user adds it in the customiser, which writes its href into
    // `NavPreferences.shown`. Both routes are in ROUTE_TO_TAB, so `filterItem`
    // decides whether a manager may see them BEFORE any preference is read:
    // customisation can never widen access.
    { name: "Insights", href: "/insights", icon: NavInsights },
    { name: "Insurances", href: "/insurances", icon: NavInsurances, optional: true },
    // NOTE: Credits is deliberately NOT here. `/credits` reads
    // `tenant_credit_wallets` — platform credit this tenant BUYS FROM US, with
    // its own packages and checkout. It is not renter money like the four
    // above, and listing it beside them read as if it were. It sits with
    // Subscription in the account section at the top of the rail.
  ] as NavItem[]).filter(filterItem);

  // --- Second-level groups (drilled into on click) ---
  //
  // Every gate and badge below is v1's, unchanged: the pages are all still
  // live, and without an entry here they are reachable only by typing the URL —
  // Pending Bookings especially, where an unseen queue means bookings nobody
  // approves. Rentals, Vehicles and Customers stay top-level, so these groups
  // hold what v1 nested under "Fleet & Bookings" and "Customers".
  const rawGroups: NavGroup[] = ([
    {
      label: "Bookings",
      icon: CalendarDays,
      items: [
        ...(quotesHidden
          ? []
          : [{ name: "Fleet Quotes", href: "/quotes", icon: CircleDollarSign }]),
        ...(showPendingBookings
          ? [{ name: "Pending Bookings", href: "/pending-bookings", icon: Clock, badge: pendingBookingsCount || 0 }]
          : []),
        // Availability was lifted to top level; see `rawTopLevel`. Both entries
        // left here are conditional, so this group can empty out entirely — the
        // `.filter(g => g.items.length > 0)` below then drops the "Bookings"
        // row rather than leaving a dead one.
      ],
    },
    // Kept from v1: the source worktree dropped Fleet Health entirely. It is
    // still behind the same `fleet_health_enabled` flag and keeps its amber
    // badge tone — the page exists and its queue is pull-only.
    ...(fleetHealthEnabled
      ? [{
          label: "Fleet",
          icon: Wrench,
          items: [
            {
              name: "Fleet Health",
              href: "/fleet-health",
              icon: Wrench,
              badge: fleetNeedsAttention || 0,
              badgeTone: "amber" as const,
            },
          ],
        } as NavGroup]
      : []),
    {
      // Blocked Customers and Messages used to live here. Blocked Customers is
      // now a button in the header of /customers itself — it is a view OF the
      // customer list, not a separate place, and a second "Customers" entry in
      // the sidebar to reach it was one level of nesting too many. Messages was
      // dropped outright.
      //
      // Inquiries was the last entry here and has been removed from the portal
      // flow. THE GROUP IS THEREFORE ALWAYS EMPTY, and an empty group must not
      // render as a dead "Customers" row sitting under the real one. It does
      // not: the `.filter(g => g.items.length > 0)` below removes it — the same
      // filter that already handled the case where Inquiries was conditionally
      // absent. That filter is load-bearing, which is why it is called out here
      // as well as at its own definition.
      //
      // The group is kept rather than deleted because it is the anchor the
      // sibling comments above refer to, and because whatever replaces
      // Inquiries under Customers belongs here. /enquiries itself still exists
      // as a route and the data behind it is untouched; what went is the way in.
      label: "Customers",
      icon: Users,
      items: [] as NavItem[],
    },
    ...(leadManagementEnabled && !leadsHidden
      ? [{
          label: "Pipeline",
          icon: Users,
          items: [
            { name: "Leads", href: "/leads", icon: UserPlus },
            ...(automationsEnabled && !automationsHidden
              ? [{ name: "Automations", href: "/automations", icon: Workflow }]
              : []),
          ],
        } as NavGroup]
      : []),
    // Vehicle Owners + Owner Payouts. The `vehicle_owners_enabled` flag is the
    // tenant's own switch and stays first; the lean gate is the second half and
    // must stay, because the canary can flip that switch on from
    // Settings -> Features. Nothing is removed -- the 7 tenants with the flag
    // on, Global Motion Transport among them (3 owners, 15 payouts), are
    // untouched.
    ...(vehicleOwnersEnabled && !ownersHidden
      ? [{
          label: "Owners",
          icon: Users,
          items: [
            { name: "Vehicle Owners", href: "/vehicle-owners", icon: Users },
            { name: "Owner Payouts", href: "/owner-payouts", icon: Banknote },
          ],
        } as NavGroup]
      : []),
    {
      // Payments, Invoices, Fines and Credits were promoted to top level; see
      // `rawTopLevel`. Expenses is what is left, and it is lean-gated, so this
      // group empties on any tenant with expenses hidden — the
      // `.filter(g => g.items.length > 0)` below then drops the "Finance" row
      // rather than leaving a dead one.
      label: "Finance",
      icon: CreditCard,
      items: [
        ...(expensesHidden
          ? []
          : [{ name: "Expenses", href: "/expenses", icon: Wallet }]),
      ],
    },
    {
      label: "Records",
      icon: BarChart3,
      items: [
        // Insurances, Agreements and Insights are not missing — they were
        // promoted to top level; see `rawTopLevel` above. What is left here is
        // genuine filing.
        //
        // On the canary that is Reminders alone, since Reports and P&L are
        // lean-hidden. If Reminders is hidden too this group empties, and the
        // `.filter(g => g.items.length > 0)` below drops the whole "Records"
        // row rather than leaving a dead one.
        ...(remindersHidden
          ? []
          : [{ name: "Reminders", href: "/reminders", icon: Bell, badge: reminderStats?.due || 0 }]),
        ...(reportsHidden
          ? []
          : [{ name: "Reports", href: "/reports", icon: BarChart3 }]),
        ...(plDashboardHidden
          ? []
          : [{ name: "P&L Dashboard", href: "/pl-dashboard", icon: TrendingUp }]),
      ],
    },
  ] as NavGroup[])
    .map((g) => ({ ...g, items: g.items.filter(filterItem) }))
    .filter((g) => g.items.length > 0);

  // No Support row (Ghulam, 23 Nov 2026: "no support tab"). /support still
  // opens by its URL and from TRAX's Support control.

  /**
   * The rows this rail renders itself and the customiser does not move:
   * Dashboard at the top, the rest under Account. They never go through the
   * overlay, so they are not in `rawTopLevel`.
   *
   * Declared here only so the customiser's preview can show them in place. They
   * are not rendered from this list (the JSX below still owns that, with its
   * tooltips, active states and comments), so keep the names in step if one of
   * them is ever renamed.
   */
  const fixedRows: NavItem[] = [
    { name: "Dashboard", href: "/", icon: NavDashboard },
    { name: "Integrations", href: "/integrations", icon: NavIntegrations },
    { name: "Billing", href: "/subscription", icon: NavBilling },
  ];

  // The user's own arrangement, laid over the nav the app just computed.
  // Deliberately applied AFTER `filterItem`: a stored href for a page this
  // user may not see then matches nothing, so customisation can only ever
  // hide or reorder — never reveal.
  const arrangedNav = applyNavPreferences({
    topLevel: rawTopLevel,
    groups: rawGroups,
    // The flat "More" rows go through the overlay too, as of Sep 20 2026.
    // They used to be excluded because the helper understood two buckets and a
    // third would have changed the stored shape — which is exactly what was
    // done: `moreOrder` and `shown` were ADDED to `NavPreferences`, and
    // `parseNavPreferences` defaults both, so every row stored before that
    // date still produces the sidebar it produced then.
    more: rawMoreItems,
    preferences: dropRetiredDefaultOrder(navPreferences),
  });
  const topLevel = arrangedNav.topLevel as NavItem[];
  const groups = arrangedNav.groups as NavGroup[];
  const moreItems = arrangedNav.more as NavItem[];

  /** A plain link row: Money & paperwork, and Support under Account. */
  const renderFlatRow = (item: NavItem) => {
    const count = item.badge ?? 0;
    return (
      <SidebarMenuItem
        key={item.href}
        className="relative"
        data-tour={`nav-${item.href.replace(/^\//, "")}`}
      >
        <SidebarMenuButton
          asChild
          isActive={isActive(item.href)}
          tooltip={collapsed ? item.name : undefined}
          className={NAV_ROW}
        >
          <Link
            href={item.href}
            onClick={closeMobileOnNav}
            aria-label={count > 0 && item.badgeLabel ? `${item.name}, ${item.badgeLabel(count)}` : undefined}
          >
            <item.icon className="!size-[17px] shrink-0" />
            <span className={`text-[15px] md:text-[13px] ${collapsed ? "sr-only opacity-0 w-0" : "min-w-0 flex-1 truncate opacity-100"}`}>
              {item.name}
            </span>
            {/* Right-aligned inside the row; the label is flex-1 and the digits
                tabular, so a changing count never moves it. */}
            {!collapsed && count > 0 && (
              <span aria-hidden className={`ml-auto inline-flex min-w-[18px] shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums animate-in fade-in-0 duration-200 ease-out motion-reduce:animate-none ${BADGE_TONE_CLASS[item.badgeTone ?? "destructive"]}`}>
                {count > 99 ? "99+" : count}
              </span>
            )}
            {collapsed && count > 0 && (
              <span aria-hidden className={`absolute -top-1 -right-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-0.5 text-[10px] font-bold leading-none tabular-nums animate-in fade-in-0 duration-200 ease-out motion-reduce:animate-none ${BADGE_TONE_CLASS[item.badgeTone ?? "destructive"]}`}>
                {count > 9 ? "9+" : count}
              </span>
            )}
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  // --- Website view: the site's pages, and nothing else ---
  // Driven off the `cms_pages` rows rather than a hardcoded list, so the rail
  // can never drift from what actually exists.
  const cmsPageNav = useMemo(() => {
    return [...(cmsPages ?? [])]
      // Site Settings is configuration, not a page a visitor can land on, and
      // it has no publish state worth toggling — it gets its own static row
      // below instead (v1 offers that route, so it must stay reachable).
      .filter((p: any) => p.slug !== "site-settings")
      .sort((a: any, b: any) => {
        const ia = CMS_PAGE_ORDER.indexOf(a.slug);
        const ib = CMS_PAGE_ORDER.indexOf(b.slug);
        return (
          (ia === -1 ? CMS_PAGE_ORDER.length : ia) - (ib === -1 ? CMS_PAGE_ORDER.length : ib)
        );
      })
      .map((p: any) => ({
        id: p.id as string,
        slug: p.slug as string,
        name: p.name as string,
        href: cmsEditorHref(p.slug),
        icon: CMS_PAGE_ICONS[p.slug] || FileText,
        published: p.status === "published",
      }));
  }, [cmsPages]);

  const isCmsActive = (href: string) =>
    href === "/cms" ? pathname === "/cms" : (pathname?.startsWith(href) ?? false);


  // --- Rental Control Centre Mode ---
  //
  // Deliberately built from the Settings branch below rather than beside it:
  // the h-11 back-link row, the title block, the footer slot and the collapsed
  // behaviour are all its markup, so the two scoped rails read as the same
  // piece of furniture wearing different contents. What differs is the body —
  // Settings lists tabs, this lists DECISIONS, and each row shows the rental's
  // answer where it has one and the stage's question where it does not.
  /* Messages HAS NO BACK RAIL, and that is deliberate.
     Settings and rental detail replace this sidebar because each is a
     destination you go into and come out of. Messages is not: it is a
     persistent three-column workspace (see app/(dashboard)/messages/layout.tsx)
     where the conversation list is always on screen, so there is nothing to go
     "back" to — and replacing the nav would strand somebody inside an inbox
     with no way to reach the rest of the portal. */

  // --- Trax Mode ---
  // Its own component because everything it reads comes from the Trax provider,
  // not from the navigation hooks above — which have all already run, so this
  // early return keeps the hook order identical on every route.
  // Not on a phone (Nov 20 2026): there this sidebar is the burger menu, and
  // swapping it for a rail left the burger opening nothing you could use. The
  // Trax and Support pages carry their own lists on a phone, so the burger
  // opens the navigation — the same rule the record rails follow below.
  if (isTraxPage && !isMobile) return <TraxRail />;

  // --- Support Mode ---
  // The ticket list takes the sidebar's slot (support-rail.tsx), so Support is
  // tickets | conversation | details rather than four columns. Same early-return
  // position as Trax, for the same hook-order reason.
  if (isSupportPage && !isMobile) return <SupportRail />;

  /*
   * A record rail REPLACES the nav on a desktop, where the record's own dock
   * does not exist and the rail is the only way between a rental's stages.
   *
   * On a phone it must not: this sidebar is a closed sheet there, so the rail
   * took the nav's place behind the one trigger in the top bar, and the only
   * way out of a record was its Back link — Rentals, Vehicles, Settings and
   * everything else were unreachable without leaving the record first.
   *
   * Below `md` the record's panels live on its dock (`ui-v2/record-dock.tsx`),
   * so the sheet goes back to being the navigation, which is what a burger
   * menu is for.
   */
  if (isRentalDetailPage && rentalDetailId && !isMobile) {
    /* An open extension (Management → Add period) swaps the eight stages for
       its own four steps, read from the same URL the main pane reads
       (rentals-v2/rental-detail/extension-flow.ts). */
    const railExtension = readExtension(searchParams);
    const extValues = railExtension ? extensionValues(railExtension, rentalDetail?.rental.end_date ?? null) : null;
    /* Or an existing period opened from its Management card (`?period=`) —
       the same four steps, answered. Preview periods only, on the v2 canary. */
    const railPeriodView = railExtension ? null : readPeriod(searchParams);
    const railPeriod =
      railPeriodView && rentalDetail ? previewPeriods(rentalDetail).find((p) => p.id === railPeriodView.period) ?? null : null;
    const periodVals = railPeriod ? periodValues(railPeriod) : null;
    const railItems = railPeriodView && railPeriod
      ? EXTENSION_STEPS.map((s) => ({
          id: s.id, label: s.label, icon: s.icon, prompt: s.prompt,
          value: periodVals![s.id] as string | null,
          active: railPeriodView.step === s.id,
          href: periodHref(rentalDetailId, { period: railPeriodView.period, step: s.id }),
        }))
      : railExtension
      ? EXTENSION_STEPS.map((s) => ({
          id: s.id, label: s.label, icon: s.icon, prompt: s.prompt,
          value: extValues![s.id],
          active: railExtension.step === s.id,
          href: extensionHref(rentalDetailId, { ...railExtension, step: s.id }),
        }))
      : STAGES.map((s) => ({
          id: s.id, label: s.label, icon: s.icon, prompt: s.prompt,
          value: s.id === "extras" ? extrasOverview.value : rentalStageValues[s.id],
          note: s.id === "extras" ? extrasOverview.note : (rentalStageNotes[s.id] ?? null),
          active: activeStage === s.id,
          href: stageHref(rentalDetailId, s.id),
        }));

    return (
      <Sidebar collapsible="icon" className="transition-all duration-300 ease-in-out">
        {/* No "All rentals" link up here (removed Oct 2 2026, at Ghulam's
            ask) — the record starts with its reference. On desktop the
            browser's Back is now the way out; phones keep the dock's Back. */}

        {/* The rental's reference, in bold — copy it on hover. */}
        {!collapsed && rentalDetail?.rentalNumber && (
          <div className="px-4 pt-4 pb-1">
            <CopyableRef value={rentalDetail.rentalNumber} />
            {(railExtension || railPeriod) && (
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]">
                {EXTENSION_TITLE[(railExtension?.kind ?? railPeriod?.kind)!]}
              </p>
            )}
          </div>
        )}

        <SidebarContent className="transition-all duration-300 ease-in-out gap-0">
          {collapsed ? (
            // Collapsed, a stage has no room for its answer — so it falls back
            // to its icon with the label in a tooltip, which is what the rest
            // of this sidebar does at this width.
            <SidebarGroup className="p-1.5">
              <SidebarMenu>
                {railItems.map((s) => (
                  <SidebarMenuItem key={s.id}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <SidebarMenuButton
                          asChild
                          isActive={s.active}
                          className="h-8 transition-all duration-200 ease-in-out"
                        >
                          <Link
                            href={s.href}
                            replace
                            scroll={false}
                            prefetch={false}
                            onClick={closeMobileOnNav}
                          >
                            <s.icon className="h-4 w-4 shrink-0" />
                          </Link>
                        </SidebarMenuButton>
                      </TooltipTrigger>
                      <TooltipContent side="right">
                        {s.value ? `${s.label} — ${s.value}` : s.label}
                      </TooltipContent>
                    </Tooltip>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          ) : (
            <div className="space-y-2 p-3">
              {railItems.map((s, i) => (
                <StageItem
                  key={s.id}
                  index={i}
                  label={s.label}
                  value={s.value}
                  note={"note" in s ? (s.note as any) : null}
                  prompt={s.prompt}
                  active={s.active}
                  href={s.href}
                  onClick={closeMobileOnNav}
                />
              ))}
            </div>
          )}
        </SidebarContent>

        {/* No status / dates chips in the footer (removed Oct 2 2026, at
            Ghulam's ask). */}
        <SidebarRail />
      </Sidebar>
    );
  }

  // --- Vehicle Record Mode ---
  //
  // The third scoped rail, built from the Settings branch below like the rental
  // one above it — same h-16 back-link header, same title block, same grouped
  // nav, same collapsed popover behaviour — so all three read as one piece of
  // furniture wearing different contents.
  //
  // It is closer to Settings than to the rental rail on purpose. A rental's rail
  // lists decisions and shows each one's answer; a vehicle's lists nine PLACES
  // on a record that already exists, with no answer to show. So this rail reads
  // no record state beyond the car's own identity, and looks identical on every
  // vehicle — which is what makes it findable by position.
  if (isVehicleDetailPage && vehicleDetailId && !isMobile) {
    // Registration is hidden for operators who have turned it off fleet-wide, so
    // the subtitle falls back to the make and model rather than leaking a plate
    // into a rail that is on screen all day.
    const hidePlate =
      (tenant as { hide_vehicle_registration?: boolean } | null)?.hide_vehicle_registration === true;
    const modelLine = railVehicle
      ? [railVehicle.year, railVehicle.make, railVehicle.model].filter(Boolean).join(" ").trim()
      : "";
    // The plate leads when there is one — it is what an operator says out loud —
    // and the model line leads when there is not. Never a placeholder for a car
    // that has neither; "Vehicle" is honest, an invented name would not be.
    const heroTitle = railVehicle
      ? (hidePlate ? modelLine : railVehicle.reg) || modelLine || railVehicle.reg || "Vehicle"
      : "Vehicle";
    const heroSubtitle = railVehicle
      ? heroTitle === modelLine
        ? ""
        : modelLine
      : "Loading…";

    return (
      <Sidebar collapsible="icon" className="transition-all duration-300 ease-in-out">
        <SidebarHeader className="h-16">
          <div className="flex items-center w-full h-full px-2 transition-all duration-300 ease-in-out">
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link href="/vehicles" className="flex items-center justify-center w-full h-8 rounded-full hover:bg-primary/10 hover:text-primary dark:hover:bg-[hsl(var(--v2-hover,var(--muted)))] dark:hover:text-[hsl(var(--v2-link,var(--primary)))] transition-colors">
                    <ArrowLeft className="h-4 w-4 shrink-0" />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right">Back to vehicles</TooltipContent>
              </Tooltip>
            ) : (
              <Link href="/vehicles" className="flex items-center gap-2 h-8 px-1 rounded-xl hover:bg-primary/10 transition-colors text-muted-foreground hover:text-primary dark:hover:bg-[hsl(var(--v2-hover,var(--muted)))] dark:hover:text-[hsl(var(--v2-link,var(--primary)))]">
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span className="text-[15px] md:text-[13px]">All vehicles</span>
              </Link>
            )}
          </div>
        </SidebarHeader>

        {/* Which car this is — the identity of the record, in the same slot
            Settings puts its own title and the rental rail puts the customer. */}
        {!collapsed && (
          <div className="px-4 pt-4 pb-1">
            <h2 className="truncate text-sm font-semibold text-foreground">{heroTitle}</h2>
          </div>
        )}

        <SidebarContent className="transition-all duration-300 ease-in-out gap-0">
          {collapsed ? (
            // Collapsed there is no room for group headings, so the nine
            // sections flatten into one icon list with labels in tooltips —
            // what the rest of this sidebar does at this width.
            <SidebarGroup className="p-1.5">
              <SidebarMenu>
                {SECTIONS.map((s) => (
                  <SidebarMenuItem key={s.id}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <SidebarMenuButton
                          asChild
                          isActive={activeSection === s.id}
                          className="h-8 transition-all duration-200 ease-in-out"
                        >
                          <Link
                            href={sectionHref(vehicleDetailId, s.id)}
                            replace
                            scroll={false}
                            prefetch={false}
                            onClick={closeMobileOnNav}
                          >
                            <s.icon className="h-4 w-4 shrink-0" />
                          </Link>
                        </SidebarMenuButton>
                      </TooltipTrigger>
                      <TooltipContent side="right">{s.label}</TooltipContent>
                    </Tooltip>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          ) : (
            SECTION_GROUPS.map((group, groupIndex) => (
              <SidebarGroup key={group.label} className="p-1.5 pb-0">
                <SidebarGroupContent>
                  {groupIndex > 0 && <div className="mx-2.5 mb-1.5 border-t" />}
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/50 px-2.5 pt-0.5 pb-1">
                    {group.label}
                  </p>
                  <SidebarMenu>
                    {group.items.map((s) => (
                      <SidebarMenuItem key={s.id}>
                        <SidebarMenuButton
                          asChild
                          isActive={activeSection === s.id}
                          className="h-8 transition-all duration-200 ease-in-out"
                        >
                          <Link
                            href={sectionHref(vehicleDetailId, s.id)}
                            replace
                            scroll={false}
                            prefetch={false}
                            onClick={closeMobileOnNav}
                            className="flex items-center gap-2.5"
                          >
                            <s.icon className="h-4 w-4 shrink-0" />
                            <span className="text-[15px] md:text-[13px]">{s.label}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))
          )}
        </SidebarContent>

        {/* The footer carries only what stops a car being booked, and only when
            it is true. Both facts are columns on the vehicle row itself, so
            neither asserts that some other record exists — everything richer
            (blockers, compliance, utilisation) is computed on the screen and
            belongs in its right rail, not in 280px an operator reads at a
            glance. Nothing shows on a healthy car, which is the point. */}
        {/* `pb-14`, not `p-3`: the v2 chrome floats its account button over the
            bottom-left corner of the sidebar, and at `p-3` this chip sits
            directly underneath it — visible enough to notice, not enough to
            read. The clearance is on this branch alone so the ordinary nav and
            the other two rails are untouched. */}
        <SidebarFooter className="p-3 pb-14">
          {!collapsed && railVehicle && (railVehicle.is_disposed || railVehicle.is_paused) && (
            <div className="flex flex-wrap gap-1.5">
              {railVehicle.is_disposed ? (
                <HeroChip tone="muted">Disposed</HeroChip>
              ) : (
                <HeroChip tone="warning">Paused</HeroChip>
              )}
            </div>
          )}
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
    );
  }

  // --- Customer Record Mode ---
  //
  // The fourth scoped rail, and built from the same markup as the three above —
  // h-16 back-link header, title block, grouped nav, collapsed popover-free icon
  // list — so all four read as one piece of furniture wearing different
  // contents.
  if (isCustomerDetailPage && customerDetailId && !isMobile) {
    return (
      <Sidebar collapsible="icon" className="transition-all duration-300 ease-in-out">
        <SidebarHeader className="h-16">
          <div className="flex items-center w-full h-full px-2 transition-all duration-300 ease-in-out">
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link href="/customers" className="flex items-center justify-center w-full h-8 rounded-full hover:bg-primary/10 hover:text-primary dark:hover:bg-[hsl(var(--v2-hover,var(--muted)))] dark:hover:text-[hsl(var(--v2-link,var(--primary)))] transition-colors">
                    <ArrowLeft className="h-4 w-4 shrink-0" />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right">Back to customers</TooltipContent>
              </Tooltip>
            ) : (
              <Link href="/customers" className="flex items-center gap-2 h-8 px-1 rounded-xl hover:bg-primary/10 transition-colors text-muted-foreground hover:text-primary dark:hover:bg-[hsl(var(--v2-hover,var(--muted)))] dark:hover:text-[hsl(var(--v2-link,var(--primary)))]">
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span className="text-[15px] md:text-[13px]">All customers</span>
              </Link>
            )}
          </div>
        </SidebarHeader>

        {/* Who this record is — the identity of it, in the same slot Settings
            puts its own title. A name and a line of contact, never a status:
            the status has a column of its own on the far side of the screen. */}
        {!collapsed && (
          <div className="px-4 pt-4 pb-1">
            <h2 className="truncate text-sm font-semibold text-foreground">{customerRail.title}</h2>
            {customerRail.subtitle && (
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{customerRail.subtitle}</p>
            )}
          </div>
        )}

        <SidebarContent className="transition-all duration-300 ease-in-out gap-0">
          {collapsed ? (
            // Collapsed there is no room for group headings, so the eleven
            // sections flatten into one icon list with labels in tooltips —
            // what the rest of this sidebar does at this width.
            <SidebarGroup className="p-1.5">
              <SidebarMenu>
                {CUSTOMER_SECTIONS.map((s) => (
                  <SidebarMenuItem key={s.id}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <SidebarMenuButton
                          asChild
                          isActive={activeCustomerSection === s.id}
                          className="h-8 transition-all duration-200 ease-in-out"
                        >
                          <Link
                            href={customerSectionHref(customerDetailId, s.id)}
                            replace
                            scroll={false}
                            prefetch={false}
                            onClick={closeMobileOnNav}
                          >
                            <s.icon className="h-4 w-4 shrink-0" />
                          </Link>
                        </SidebarMenuButton>
                      </TooltipTrigger>
                      <TooltipContent side="right">{s.label}</TooltipContent>
                    </Tooltip>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          ) : (
            CUSTOMER_SECTION_GROUPS.map((group, groupIndex) => (
              <SidebarGroup key={group.label} className="p-1.5 pb-0">
                <SidebarGroupContent>
                  {groupIndex > 0 && <div className="mx-2.5 mb-1.5 border-t" />}
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/50 px-2.5 pt-0.5 pb-1">
                    {group.label}
                  </p>
                  <SidebarMenu>
                    {group.items.map((s) => (
                      <SidebarMenuItem key={s.id}>
                        <SidebarMenuButton
                          asChild
                          isActive={activeCustomerSection === s.id}
                          className="h-8 transition-all duration-200 ease-in-out"
                        >
                          <Link
                            href={customerSectionHref(customerDetailId, s.id)}
                            replace
                            scroll={false}
                            prefetch={false}
                            onClick={closeMobileOnNav}
                            className="flex items-center gap-2.5"
                          >
                            <s.icon className="h-4 w-4 shrink-0" />
                            <span className="text-[15px] md:text-[13px]">{s.label}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))
          )}
        </SidebarContent>

        {/* The footer carries only what stops this person renting, and only when
            it is true — `customers.is_blocked`, a column on the row itself, so
            it asserts nothing about any other record. Everything richer (the
            global blocklist, an expired licence, an unpaid balance) is computed
            on the screen and belongs in its overview column, not in 280px an
            operator reads at a glance. Nothing shows on a customer in good
            standing, which is the point. */}
        <SidebarFooter className="p-3">
          {!collapsed && customerRail.blocked && (
            <div className="flex flex-wrap gap-1.5">
              <HeroChip tone="destructive">Blocked</HeroChip>
            </div>
          )}
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
    );
  }

  // --- Main Sidebar Mode ---
  return (
    <Sidebar collapsible="icon" className="transition-all duration-300 ease-in-out">
      {/* Organization switcher at the very top */}
      {/* With the switch in here, the header's bottom padding and the
          content's top padding shrink to 4px + 0, the 4px the switch had under
          it, so the first nav row does not move either. */}
      <SidebarHeader className={`p-1.5 pt-4${showSideTabs ? " pb-1" : ""}`}>
        <OrgSwitcher collapsed={collapsed} onNavigate={closeMobileOnNav} />

        {/* Section tabs: Portal / Website. Hidden entirely from a manager
            without the `cms` grant — v1 hides "Website Content" from them too.

            In the HEADER, not the scrolling content (Ghulam, 23 Nov 2026:
            "these should be fixed always"): once the onboarding call card took
            room at the foot of the rail, the nav scrolled and carried the
            switch up under the org row. The header does not scroll. Spacing
            keeps the switch at the same height it had (12px under the org
            row), so the pages lined up against it do not move. */}
        {showSideTabs && !collapsed && (
          <div className="pt-1">
            {/* `website-switch` is a tour anchor (lib/tab-tours/vehicles.ts), and
                `website-tab` (the Website button alone) is the quick tour's
                booking site stop (lib/first-rental-tour.ts). */}
            <div
              data-tour="website-switch"
              className="relative grid rounded-full p-1"
              style={{ gridTemplateColumns: `repeat(${sideTabs.length}, minmax(0, 1fr))` }}
            >
              {/* Sliding active pill: one column wide, moved a whole column per
                  step (translateX in % of its own width). */}
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-1 left-1 rounded-full bg-background shadow-sm ring-1 ring-primary/20 transition-transform duration-300 ease-out"
                style={{
                  width: `calc((100% - 8px) / ${sideTabs.length})`,
                  transform: `translateX(${sideTabIndex * 100}%)`,
                }}
              />
              {sideTabs.map((tab) => (
                <button
                  key={tab.key}
                  data-tour={tab.key === "cms" ? "website-tab" : tab.key === "growth" ? "growth-tab" : undefined}
                  onClick={() => switchView(tab.key)}
                  title={sideTabs.length > 2 ? `${tab.label} (${tab.kbd})` : undefined}
                  /* Same mobile/desktop split as the nav rows below: a 44px
                     tap target and readable type in the sheet, the rail's own
                     compact strip from `md` up. */
                  className={`relative z-10 flex h-10 min-w-0 items-center justify-center gap-1.5 cursor-pointer rounded-full px-3 text-[14px] font-medium transition-colors md:h-auto md:px-2.5 md:py-1 md:text-[12px] ${sideTabs.length > 2 ? "" : "md:justify-between"} ${
                    view === tab.key
                      ? "text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span>{tab.label}</span>
                  {/* The ⌥1 / ⌥2 hints are for a keyboard the phone does not
                      have, and on a 288px sheet they were the widest thing in
                      a row whose label is the point. */}
                  {/* Three sides leave no room for three hints in a 256px rail:
                      the shortcut moves to the tooltip (title) instead. */}
                  {sideTabs.length <= 2 && (
                  <kbd
                    className={`hidden rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors md:inline-block ${
                      view === tab.key
                        ? "bg-primary/15 text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]"
                        : "bg-foreground/10 text-foreground/70"
                    }`}
                  >
                    {tab.kbd}
                  </kbd>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Collapsed rail equivalent of the tab strip. Without it the whole
            Website section — v1's "Website Content" entry — is unreachable from
            the rail, since the strip above needs the full width. */}
        {showSideTabs && collapsed && (
          <SidebarGroup className="p-0 pt-1">
            <SidebarGroupContent>
              <SidebarMenu>
                {canSeeCms && (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    onClick={() => switchView(view === "cms" ? "admin" : "cms")}
                    isActive={view === "cms"}
                    tooltip={view === "cms" ? "Back to Portal" : "Website"}
                    className={NAV_ROW}
                  >
                    <Globe className="h-4 w-4 shrink-0" />
                  </SidebarMenuButton>
                </SidebarMenuItem>
                )}
                {canSeeGrowth && (
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      onClick={() => switchView(view === "growth" ? "admin" : "growth")}
                      isActive={view === "growth"}
                      tooltip={view === "growth" ? "Back to Portal" : "Growth"}
                      className={NAV_ROW}
                    >
                      <TrendingUp className="h-4 w-4 shrink-0" />
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarHeader>

      {/* Navigation — fingertip items + drill-in groups */}
      <SidebarContent className={`gap-0 ${showSideTabs ? "pt-0" : "pt-1"} transition-all duration-300 ease-in-out`}>
        {view === "growth" ? (
          /* Growth — sales and marketing. Leads for now; its dashboard and the
             rest of the funnel arrive here next. */
          <SidebarGroup className="p-1.5 pb-0">
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname?.startsWith("/growth/leads") ?? false}
                    tooltip={collapsed ? "Leads" : undefined}
                    className={NAV_ROW}
                  >
                    <Link href="/growth/leads" onClick={closeMobileOnNav}>
                      <NavLeads className="!size-[17px] shrink-0" />
                      <span className={`text-[15px] md:text-[13px] ${collapsed ? "sr-only opacity-0 w-0" : "truncate opacity-100"}`}>
                        Leads
                      </span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : view === "cms" ? (
          /* Website — the site's pages, each with its live/off switch. Anything
             that is not a page (blog posts, promos, branding, SEO) is managed
             from the Website dashboard instead. */
          <SidebarGroup className="p-1.5 pb-0">
            <SidebarGroupContent>
              <SidebarMenu>
                {/* The one non-page row: everything that isn't a page — blog
                    posts, promos, branding, SEO — is managed from here. */}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname === "/cms"}
                    tooltip={collapsed ? "Dashboard" : undefined}
                    className={NAV_ROW}
                  >
                    <Link href="/cms" onClick={closeMobileOnNav}>
                      <NavDashboard className="!size-[17px] shrink-0" />
                      <span
                        className={`text-[15px] md:text-[13px] ${collapsed ? "sr-only opacity-0 w-0" : "truncate opacity-100"}`}
                      >
                        Dashboard
                      </span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>

                {!collapsed && <div className="mx-2 my-1.5 h-px bg-sidebar-border/60" />}

                {cmsPageNav.map((item) => {
                  const editing = isCmsActive(item.href);
                  return (
                  <Fragment key={item.id}>
                  <SidebarMenuItem className="flex items-center gap-1">
                    <SidebarMenuButton
                      asChild
                      isActive={isCmsActive(item.href)}
                      tooltip={collapsed ? item.name : undefined}
                      className="h-11 md:h-8 [&>svg]:size-[18px] md:[&>svg]:size-4 min-w-0 flex-1 transition-colors"
                    >
                      <Link href={item.href} onClick={closeMobileOnNav}>
                        <item.icon className="!size-[17px] shrink-0" />
                        <span
                          className={`text-[15px] md:text-[13px] ${collapsed ? "sr-only opacity-0 w-0" : "truncate opacity-100"} ${
                            !collapsed && !item.published ? "text-muted-foreground" : ""
                          }`}
                        >
                          {item.name}
                        </span>
                      </Link>
                    </SidebarMenuButton>
                    {/* Trailing status button — green when the page is live on
                        the website, grey when it is not. Kept outside the Link
                        so toggling a page never also navigates to it. */}
                    {!collapsed && (() => {
                      // Home is always on the site: a live home page has no off switch.
                      const locked = item.slug === LOCKED_PUBLISHED_SLUG && item.published;
                      return (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={item.published}
                            aria-label={
                              locked ? `${item.name} is always on your website` : `${item.published ? "Unpublish" : "Publish"} ${item.name}`
                            }
                            aria-disabled={locked || undefined}
                            disabled={isPublishing || isUnpublishing}
                            onClick={() => {
                              if (locked) return;
                              if (item.published) unpublishPage(item.id);
                              // feat-021: a company with no card adds one before a page goes live.
                              else void ensureCardToPublish().then((ok) => ok && publishPage(item.id));
                            }}
                            className={`mr-1 h-3.5 w-3.5 shrink-0 rounded-full ${locked ? "cursor-default" : "cursor-pointer"} ring-offset-1 ring-offset-sidebar transition-all hover:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                              item.published
                                ? "bg-green-500 hover:ring-green-500/40"
                                : "bg-muted-foreground/25 hover:ring-muted-foreground/30"
                            }`}
                          />
                        </TooltipTrigger>
                        <TooltipContent side="right">
                          {locked
                            ? "Published. Home is always published"
                            : item.published
                              ? "Published. Click to unpublish"
                              : "Not published. Click to publish"}
                        </TooltipContent>
                      </Tooltip>
                      );
                    })()}
                  </SidebarMenuItem>

                  {/* The page's own sections, dropped under it while you are
                      editing it. They are reported by the embedded website
                      rather than guessed from a spec, so the list is always
                      exactly what is on the screen — and it replaces a second
                      rail that used to sit inside the editor, repeating this
                      nav a few pixels to its right. */}
                  {editing && !collapsed && outlineSections.length > 0 && (
                    <SidebarMenuItem className="block">
                      <div className="mb-1 ml-[19px] border-l border-sidebar-border pl-2">
                        {outlineSections.map((section) => (
                          <button
                            key={section.id}
                            type="button"
                            onClick={() => outlinePick?.(section.id)}
                            className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1 text-left text-[12px] leading-tight transition-colors ${
                              outlineActiveId === section.id
                                ? "font-medium text-primary dark:text-[hsl(var(--v2-link,var(--primary)))]"
                                : "text-sidebar-foreground/55 hover:text-foreground"
                            }`}
                          >
                            <span className={`min-w-0 flex-1 truncate ${section.hidden ? "line-through opacity-60" : ""}`}>
                              {section.label}
                            </span>
                            {section.hidden && <span className="shrink-0 text-[10px] text-muted-foreground">Hidden</span>}
                            {outlineDirtyIds.includes(section.id) && (
                              <span className="size-1 shrink-0 rounded-full bg-amber-500" />
                            )}
                          </button>
                        ))}
                      </div>
                    </SidebarMenuItem>
                  )}
                  </Fragment>
                  );
                })}

                {/* Site Settings, kept from v1's Website list. The source
                    worktree filters it out of the page rail because it has no
                    publish state, but `/cms/site-settings` is a real route this
                    branch already offers — dropping the row would strand it. */}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={isCmsActive("/cms/site-settings")}
                    tooltip={collapsed ? "Site Settings" : undefined}
                    className={NAV_ROW}
                  >
                    <Link href="/cms/site-settings" onClick={closeMobileOnNav}>
                      <Settings className="h-4 w-4 shrink-0" />
                      <span className={`text-[15px] md:text-[13px] ${collapsed ? "sr-only opacity-0 w-0" : "truncate opacity-100"}`}>
                        Site Settings
                      </span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>

                {/* Apply form — the public "apply to rent" form on the website.
                    Its editor is a settings route (`/settings/apply-form`) and
                    STAYS one; only the way in moves here, because what it
                    configures is a page on the site, not a portal preference.
                    Until now it had no entry point anywhere in either sidebar:
                    the route answered a typed URL and nothing linked to it.

                    Gated on the same predicate the page itself uses. The apply
                    form feeds Leads, `/settings/apply-form` calls notFound()
                    when `leads` is hidden, and the form is only rendered by the
                    v1 booking site — so a row here for a lean tenant would be a
                    link to a 404. That makes it dark for `northwind` today,
                    which is the only tenant on this rail; it lights up on its
                    own for the next tenant that has Leads. A row that 404s
                    would be worse than a row that waits. */}
                {!leadsHidden && (
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname === "/settings/apply-form"}
                      tooltip={collapsed ? "Apply form" : undefined}
                      className={NAV_ROW}
                    >
                      <Link href="/settings/apply-form" onClick={closeMobileOnNav}>
                        <UserPlus className="h-4 w-4 shrink-0" />
                        <span className={`text-[15px] md:text-[13px] ${collapsed ? "sr-only opacity-0 w-0" : "truncate opacity-100"}`}>
                          Apply form
                        </span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : (
          <>
            {/* Dashboard, then the daily work. */}
            <SidebarGroup className="p-1.5 pb-0">
              <SidebarGroupContent>
                <SidebarMenu>
                  {/* Dashboard */}
                  <SidebarMenuItem className="relative">
                    <SidebarMenuButton
                      asChild
                      isActive={isActive("/")}
                      tooltip={collapsed ? "Dashboard" : undefined}
                      className={NAV_ROW}
                    >
                      <Link href="/" onClick={closeMobileOnNav}>
                        <NavDashboard className="!size-[17px] shrink-0" />
                        <span className={`text-[15px] md:text-[13px] ${collapsed ? "sr-only opacity-0 w-0" : "truncate opacity-100"}`}>Dashboard</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>

                  {!drillGroup && topLevel.map((item) => (
                    // `data-tour` is the first-rental tour's anchor (see
                    // `lib/first-rental-tour.ts`). An attribute rather than a
                    // wrapper element, so it changes nothing about layout,
                    // and derived from the href so it cannot drift from the
                    // route: /vehicles → nav-vehicles. The tour also carries
                    // an href-based fallback selector, so losing this line
                    // degrades it rather than breaking it.
                    <SidebarMenuItem
                      key={item.href}
                      className="relative"
                      data-tour={`nav-${item.href.replace(/^\//, "")}`}
                    >
                      <SidebarMenuButton
                        asChild
                        isActive={isActive(item.href)}
                        tooltip={collapsed ? item.name : undefined}
                        className={NAV_ROW}
                      >
                        <Link href={item.href} onClick={closeMobileOnNav} className="flex items-center justify-between w-full">
                          <div className="flex items-center gap-2 min-w-0">
                            <item.icon className="!size-[17px] shrink-0" />
                            <span className={`text-[15px] md:text-[13px] transition-all duration-200 ease-in-out ${collapsed ? "sr-only opacity-0 w-0" : "truncate opacity-100"}`}>
                              {item.name}
                            </span>
                          </div>
                          {!collapsed && item.badge !== undefined && item.badge > 0 && (
                            <span className={`inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-semibold leading-none rounded-full shrink-0 animate-in fade-in-0 duration-200 ease-out motion-reduce:animate-none ${BADGE_TONE_CLASS[item.badgeTone ?? "destructive"]}`}>
                              {item.badge}
                            </span>
                          )}
                          {collapsed && item.badge !== undefined && item.badge > 0 && (
                            <span className={`absolute -top-1 -right-1 inline-flex items-center justify-center w-4 h-4 text-[10px] font-bold leading-none rounded-full animate-in fade-in-0 duration-200 ease-out motion-reduce:animate-none ${BADGE_TONE_CLASS[item.badgeTone ?? "destructive"]}`}>
                              {item.badge > 9 ? '9+' : item.badge}
                            </span>
                          )}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            {drillGroup ? (
              /* Drill-in view — replaces the nav with the selected section */
              <SidebarGroup className="p-1.5 pb-0">
                <SidebarGroupContent>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        onClick={() => setDrillGroup(null)}
                        tooltip={collapsed ? "Back" : undefined}
                        className={NAV_ROW}
                      >
                        <ArrowLeft className="h-4 w-4 shrink-0" />
                        <span className={`text-[15px] md:text-[13px] font-medium ${collapsed ? "sr-only opacity-0 w-0" : "truncate opacity-100"}`}>
                          {drillGroup.label}
                        </span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    {drillGroup.items.map((item) => (
                      <SidebarMenuItem key={item.href} className="relative">
                        <SidebarMenuButton
                          asChild
                          isActive={isActive(item.href)}
                          tooltip={collapsed ? item.name : undefined}
                          className={NAV_ROW}
                        >
                          <Link href={item.href} onClick={closeMobileOnNav} className="flex items-center justify-between w-full">
                            <div className="flex items-center gap-2 min-w-0">
                              <item.icon className="!size-[17px] shrink-0" />
                              <span className={`text-[15px] md:text-[13px] ${collapsed ? "sr-only opacity-0 w-0" : "truncate opacity-100"}`}>
                                {item.name}
                              </span>
                            </div>
                            {!collapsed && item.badge !== undefined && item.badge > 0 && (
                              <span className={`inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-semibold leading-none rounded-full shrink-0 ${BADGE_TONE_CLASS[item.badgeTone ?? "destructive"]}`}>
                                {item.badge}
                              </span>
                            )}
                            {collapsed && item.badge !== undefined && item.badge > 0 && (
                              <span className={`absolute -top-1 -right-1 inline-flex items-center justify-center w-4 h-4 text-[10px] font-bold leading-none rounded-full ${BADGE_TONE_CLASS[item.badgeTone ?? "destructive"]}`}>
                                {item.badge > 9 ? '9+' : item.badge}
                              </span>
                            )}
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ) : (
              <>
                {/* Money & paperwork */}
                {moreItems.length > 0 && (
                  <SidebarGroup className="p-1.5 pt-2 pb-0">
                    {!collapsed && (
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground px-2.5 pb-1">
                        Money &amp; paperwork
                      </p>
                    )}
                    <SidebarGroupContent>
                      <SidebarMenu>{moreItems.map(renderFlatRow)}</SidebarMenu>
                    </SidebarGroupContent>
                  </SidebarGroup>
                )}

                {/* Account: the tenant's own relationship with Drive247. */}
                <SidebarGroup className="p-1.5 pt-2 pb-0">
                    {!collapsed && (
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground px-2.5 pb-1">
                        Account
                      </p>
                    )}
                  <SidebarGroupContent>
                    <SidebarMenu>
                      {/* Integrations — from the source worktree. `/integrations`
                          is in ROUTE_TO_TAB (settings.integrations, or
                          settings.payments on v2), so a manager sees the row only
                          when the route would let them in (QA B8.5). */}
                      {canSeeIntegrations && (
                      <SidebarMenuItem data-tour="nav-integrations">
                        <SidebarMenuButton
                          asChild
                          isActive={isActive("/integrations")}
                          tooltip={collapsed ? "Integrations" : undefined}
                          className={NAV_ROW}
                        >
                          <Link href="/integrations" onClick={closeMobileOnNav}>
                            <NavIntegrations className="!size-[17px] shrink-0" />
                            <span className={`text-[15px] md:text-[13px] ${collapsed ? "sr-only opacity-0 w-0" : "truncate opacity-100"}`}>Integrations</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      )}

                      {/* Billing — one row for the tenant's whole account with
                          Drive247: the plan, its invoices, and the credit wallet.

                          These were two rail entries and are now one. They are the
                          same question asked twice ("what do I owe / what have I
                          got left"), and `/subscription` already rendered a Tabs
                          strip, so Credits joins Plan and Invoices as a third tab
                          rather than living somewhere else entirely.

                          Credits was previously under Finance, beside Payments,
                          Invoices and Fines. That was wrong in a way worth naming:
                          those are money between the operator and their RENTERS,
                          while `/credits` is `tenant_credit_wallets` — credit the
                          operator buys FROM US. Same word, opposite direction.

                          `/credits` still resolves; it is not orphaned. This row
                          just stops being the way in. */}
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          asChild
                          isActive={isActive("/subscription") || isActive("/credits") || isActive("/referrals")}
                          tooltip={collapsed ? "Billing" : undefined}
                          className={NAV_ROW}
                        >
                          <Link href="/subscription" onClick={closeMobileOnNav}>
                            <NavBilling className="!size-[17px] shrink-0" />
                            <span className={`text-[15px] md:text-[13px] ${collapsed ? "sr-only opacity-0 w-0" : "truncate opacity-100"}`}>Billing</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>

                      {/* Rewards is not in this rail any more (Ghulam, 23 Nov
                          2026: "we don't need that rewards tab"). /rewards
                          still opens by its URL. */}

                      {/* Welcome pack, kept from v1 — the source worktree dropped
                          it, but `/welcome` is a live route this branch's v1 rail
                          links to, so removing the row would strand it.
                          Deliberately NOT in ROUTE_TO_TAB: unmapped routes are
                          allowed for every role, so a `viewer` or a restricted
                          `manager` keeps it. They hit the same confusion as a head
                          admin — gating the guide would silence exactly the people
                          most likely to need it.

                          Hidden from the lean canary only. This is the rail
                          northwind actually renders, so this is the gate the owner
                          sees; the v1 rail below carries the identical predicate so
                          the two cannot drift. Everyone else keeps the row — 16
                          operators across 14 tenants have read the pack. */}
                      {!welcomeHidden && (
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          asChild
                          isActive={isActive("/welcome")}
                          tooltip={collapsed ? "Welcome Pack" : undefined}
                          className={NAV_ROW}
                        >
                          <Link href="/welcome" onClick={closeMobileOnNav}>
                            <BookOpen className="h-4 w-4 shrink-0" />
                            <span className={`text-[15px] md:text-[13px] ${collapsed ? "sr-only opacity-0 w-0" : "truncate opacity-100"}`}>Welcome Pack</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      )}

                      {/* No "Booking site" row here any more (Sep 21 2026). Its
                          behaviour — open the site in a new tab, the arrow always
                          showing, a Branding pencil on hover — moved onto the org
                          row at the top of this rail, under the tenant's own name
                          instead of a "Booking site" title. See org-switcher.tsx. */}

                      {/* Ask AI — only when the caller owns a Trax instance to open. */}
                      {onAskAI && (
                        <SidebarMenuItem>
                          <SidebarMenuButton
                            onClick={onAskAI}
                            tooltip={collapsed ? "Ask AI" : undefined}
                            className={NAV_ROW}
                          >
                            <Sparkles className="h-4 w-4 shrink-0" />
                            <span className={`text-[15px] md:text-[13px] ${collapsed ? "sr-only opacity-0 w-0" : "truncate opacity-100"}`}>Ask AI</span>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      )}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </SidebarGroup>

                {/* Second-level groups — drill into the section on click. Only
                    the features a company has switched on appear here. */}
                {groups.length > 0 && (
                  <SidebarGroup className="p-1.5 pt-1 pb-2">
                    {!collapsed && (
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground px-2.5 pb-1">
                        More
                      </p>
                    )}
                    <SidebarGroupContent>
                      <SidebarMenu>
                        {groups.map((group) => {
                          const GroupIcon = group.icon;
                          const hasActive = group.items.some((i) => isActive(i.href));
                          const totalBadge = group.items.reduce((s, i) => s + (i.badge || 0), 0);
                          return (
                            // See the `data-tour` note on the top-level items
                            // above; same idea, derived from the group label —
                            // "Records" → nav-group-records. Nothing in the
                            // first-rental tour points here TODAY (its three
                            // stops are Vehicles, Customers and Rentals), but
                            // any future coach mark that wants to name a section
                            // needs a handle on it, and `resolveStops` drops a
                            // step or a note whose anchor is absent — so a
                            // manager whose permissions hide a group is never
                            // told to look somewhere they cannot go.
                            <SidebarMenuItem
                              key={group.label}
                              className="relative"
                              data-tour={`nav-group-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                            >
                              <SidebarMenuButton
                                onClick={() => setDrillGroup(group)}
                                isActive={hasActive}
                                tooltip={collapsed ? group.label : undefined}
                                className={NAV_ROW_WIDE}
                              >
                                {collapsed ? (
                                  <GroupIcon className="h-4 w-4 shrink-0" />
                                ) : (
                                  <>
                                    <div className="flex items-center gap-2 min-w-0">
                                      <GroupIcon className="h-4 w-4 shrink-0" />
                                      <span className="text-[15px] md:text-[13px] truncate">{group.label}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {totalBadge > 0 && <span className="w-1.5 h-1.5 rounded-full bg-destructive" />}
                                      <ChevronRight className="h-4 w-4 text-muted-foreground/60" />
                                    </div>
                                  </>
                                )}
                              </SidebarMenuButton>
                              {collapsed && totalBadge > 0 && (
                                <span className="absolute -top-1 -right-1 inline-flex items-center justify-center w-4 h-4 text-[10px] font-bold leading-none text-destructive-foreground bg-destructive rounded-full pointer-events-none">
                                  {totalBadge > 9 ? "9+" : totalBadge}
                                </span>
                              )}
                            </SidebarMenuItem>
                          );
                        })}
                      </SidebarMenu>
                    </SidebarGroupContent>
                  </SidebarGroup>
                )}
              </>
            )}
          </>
        )}
      </SidebarContent>

      {/* Pinned Footer */}
      <SidebarFooter className="p-1.5">
        {/* Dunning warning. Same slot, same wording and same escalation as v1 —
            see the settings-mode footer above for why this one branch stays
            when the "Setup Mode" and "Live" chips went. */}
        {paymentDue && (
          <SidebarMenu>
            <SidebarMenuItem>
              {collapsed ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="flex items-center justify-center h-8">
                      <AlertTriangle
                        className={`h-4 w-4 ${paymentDueCritical ? "text-red-500" : "text-amber-500"}`}
                      />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="right">
                    {`${paymentDueLabel} ${paymentDueDetail}`}
                  </TooltipContent>
                </Tooltip>
              ) : (
                <div
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium ${paymentDueClass}`}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>{paymentDueLabel}</span>
                  <span className="opacity-70">{paymentDueDetail}</span>
                </div>
              )}
            </SidebarMenuItem>
          </SidebarMenu>
        )}

        {/* The free onboarding call with Bryan, as a card (23 Nov 2026). It
            took the Developer link's place: that link is gone from the rail
            on Ghulam's word, and /dev still opens by its URL. Renders nothing
            once the call is done, hidden or not on offer, and only for the
            owner. */}
        <div className={collapsed ? "pb-1" : "px-0.5"}>
          <OnboardingCallSidebarCard collapsed={collapsed} />
        </div>

        <SidebarMenu>
          {/* Profile row — the name opens the user menu, and the row carries
              Settings and the menu caret at its right end as one group (team
              lead, Sep 21 2026: Settings moved down here from the org row at
              the top, which is the booking site now; Sep 23 2026: the sidebar
              customiser went the other way, up to that same org row). Collapsed,
              the rail shows the avatar alone, so the Settings gear is stacked
              above it rather than lost. See `SettingsLinkV2` in user-menu-v2.tsx. */}
          <SidebarMenuItem>
            {collapsed ? (
              <div className="flex flex-col items-center gap-1 py-1">
                <SettingsLinkV2 variant="rail" onNavigate={closeMobileOnNav} />
                <UserMenuV2 />
              </div>
            ) : (
              <UserMenuV2 variant="row" settings onNavigate={closeMobileOnNav} />
            )}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />

      {/* Given the RAW nav, not the arranged one — the customiser has to show
          the user everything they could have, including what they've hidden. */}
      <SidebarCustomizerDialog
        open={customizerOpen}
        onOpenChange={setCustomizerOpen}
        topLevel={rawTopLevel}
        groups={rawGroups}
        more={rawMoreItems}
        fixed={fixedRows}
      />
    </Sidebar>
  );
}

/**
 * A reference number that copies itself. The copy icon fades in on hover
 * (200ms, Trax motion) and turns into a tick for a moment once copied.
 */
function CopyableRef({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked — nothing to do; the text is still selectable */
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      title={copied ? "Copied" : "Copy rental reference"}
      className="group flex max-w-full items-center gap-2 rounded-lg text-left"
    >
      {/* Same size as the stage panel's title (`Panel` in rentals-v2 _kit), bolder, and
          both start 16px down, so the reference sits on the title's line. */}
      <span className="truncate font-heading text-2xl font-extrabold tracking-tight text-foreground">{value}</span>
      <span
        className={
          "shrink-0 text-muted-foreground transition-opacity duration-200 ease-in group-hover:opacity-100 group-hover:ease-out group-focus-visible:opacity-100 motion-reduce:transition-none " +
          (copied ? "opacity-100" : "opacity-0")
        }
      >
        {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
      </span>
    </button>
  );
}
