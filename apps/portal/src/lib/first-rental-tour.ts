/**
 * The first-run ORIENTATION — its steps, its gate, its anchor resolver, and the
 * two things it remembers: that a user has seen it, and where they got to.
 *
 * THE PRODUCT DECISION, restated here because the shape of this file follows
 * from it, and because this file has already been the wrong size twice.
 *
 * History: three coach marks, then an eleven-step WALKTHROUGH through the New
 * Rental form (ruled out: "woh abhi woh tour nahi hai"), then an eight-step
 * ORIENTATION that visited Vehicles, Customers, Rentals and Settings.
 *
 * v5 (Ghulam's review, 28 Nov 2026): a hello card, SEVEN stops, a last card.
 *
 *   Hello                 Trax, and the least a rental needs: a vehicle, a
 *                         customer, Stripe Connect, illustrated
 *   1 Vehicles            add the first vehicle
 *   2 Customers           the person renting, and the driver check
 *   3 Stripe Connect      the strip at the top of the dashboard
 *   4 Integrations        insurance, driver verification, agreements, more
 *   5 Trax                the Help panel, opened beside the card
 *   6 Your booking site   the Website side, opened; Next comes back
 *   7 Onboarding call     Bryan's card at the foot of the sidebar
 *   The last card         every tab has its own tour, illustrated
 *
 * The counter counts the seven stops only ("2 of 7"); the hello and last
 * cards carry none. Words say "vehicle", never "car": a vehicle can be a van.
 *
 * The last card ends on one Got it button, and the Stripe and call stops
 * follow the company's real state (`bodyFor`).
 *
 * The stops sit on the dashboard except the booking site, which opens the
 * Website side so the operator sees it. On a phone the sidebar is a sheet:
 * a stop whose row lives only there opens the menu first (`menuOnMobile`);
 * Vehicles and Customers point at the bottom bar instead.
 *
 * The depth lives in the TAB TOURS (`lib/tab-tours/*`), launched from a button
 * on each tab. Anything you are tempted to add here belongs there.
 *
 * Required once for every staff member of a company created after go-live
 * (no close, no Skip, no Esc; see REQUIRED_QUICK_TOUR_SINCE), optional for
 * everyone else. Replayable from the Help menu, and a replay can be closed.
 * No videos inside it: videos live in the setup checklist and the empty states.
 *
 * ---------------------------------------------------------------------------
 * WHY THE LOGIC IS IN A .ts FILE AND NOT IN THE COMPONENT
 *
 * Everything here is pure and injectable, so the things that can actually
 * break — the gate, the step filter, the anchor resolver and the progress
 * store — are unit-testable without a DOM, without a tenant, and without
 * React. Portal builds with `ignoreBuildErrors: true`, so a type error in a
 * .tsx file ships; a test is the only thing that catches a wrong answer.
 *
 * THE TWO FAILURE MODES THIS FILE EXISTS TO PREVENT
 *
 *  - A step pointing at NOTHING. Anchors appear late (every page fetches its
 *    data), are permission-gated, and are hidden per tenant. A card anchored
 *    to nowhere is what killed the previous attempt at a tour. So a step is
 *    dropped BEFORE the tour starts when its destination is gated for this
 *    user (`buildTour`), and skipped cleanly at runtime when its anchor never
 *    mounts (the hook's wait-then-skip). A step whose anchor is absent never
 *    renders.
 *  - A tour that re-fires. "Seen" is written UP FRONT at launch; progress is
 *    written on every step change and cleared on finish, skip or dismiss.
 */

import { noteTourWrite } from '@/lib/tour-sync';

/**
 * Bump when the STEPS change in a way that makes re-showing the tour the right
 * call. The version is part of the storage key, so bumping it re-arms the tour
 * for everyone; leaving it alone keeps every operator who has already seen it
 * from meeting it twice.
 *
 * v1 → v2: the three-stop tour became the eleven-step walkthrough. Different
 * shape, worth one more run.
 * v2 → v3: the walkthrough became the eight-step orientation. Half the stops
 * are gone and the survivors say different things on different pages, so
 * anyone who sat through v2 is being offered a genuinely different tour rather
 * than a repeat — and anyone stranded mid-v2 has their saved step discarded by
 * `isProgress` rather than resumed onto a route this list no longer visits.
 * v3 → v4: the orientation became the big-picture tour (what a rental needs,
 * Stripe, the booking site, integrations, Trax), all on the dashboard.
 * v4 → v5: Ghulam's review (28 Nov 2026). One stop per thing, in the order a
 * new company does them, and the last card hands over to the tab tours.
 *
 * Older keys are not cleaned up here — the reset path in `lib/dev-actions.ts`
 * matches on the `d247.tour.` namespace, so it clears every version at once.
 */
export const FIRST_RENTAL_TOUR_VERSION = 5;

/**
 * Companies created on or after this moment get the quick tour as a REQUIRED
 * first step: no close button, no Skip, no Esc, only Back and Next, and the
 * last card is the way out. Companies that existed before keep the old
 * behaviour (offered once, closable). Every staff member of a new company
 * takes it once, on their first visit. A replay from Help is always closable.
 */
export const REQUIRED_QUICK_TOUR_SINCE = '2026-11-27T00:00:00Z';

/** Is a company created at `createdAt` one that must take the quick tour? */
export function isRequiredTourCompany(createdAt: string | null | undefined): boolean {
  if (!createdAt) return false;
  const t = Date.parse(createdAt);
  return Number.isFinite(t) && t >= Date.parse(REQUIRED_QUICK_TOUR_SINCE);
}

/** Every key this module writes starts with this. */
const KEY_PREFIX = 'd247.tour.first-rental';

function keyFor(appUserId: string | null | undefined, kind: 'seen' | 'progress'): string {
  const who = appUserId && appUserId.length > 0 ? appUserId : 'anon';
  return kind === 'seen'
    ? `${KEY_PREFIX}.v${FIRST_RENTAL_TOUR_VERSION}.${who}`
    : `${KEY_PREFIX}.v${FIRST_RENTAL_TOUR_VERSION}.progress.${who}`;
}

/**
 * Where "seen" is remembered, per USER rather than per browser profile.
 *
 * Autostart is specified as once per user, and a portal login is shared far
 * more often than it should be — an operator and their ops staff on one
 * machine. Keying on the app user's id means the second person to sign in on
 * that machine still gets their own run, and the first person is not re-prompted
 * when they come back.
 *
 * A missing id yields a shared fallback key rather than `null`. Refusing to
 * store anything would make the tour re-fire on every dashboard mount, which is
 * the single worst failure mode available to a first-run surface.
 */
export function tourSeenKey(appUserId: string | null | undefined): string {
  return keyFor(appUserId, 'seen');
}

/** Where "how far did this user get" is remembered. Same per-user rule. */
export function tourProgressKey(appUserId: string | null | undefined): string {
  return keyFor(appUserId, 'progress');
}

/** A quiet supporting line on a step. Rendered only if its anchor is present. */
export interface TourNote {
  text: string;
  /**
   * Ordered candidate selectors for the thing this line points at. A note whose
   * anchor is nowhere on screen is DROPPED rather than shown — "invoices sit
   * under More → Finance" is a lie to a manager whose permissions hide Finance.
   * Omit entirely for a line that points at nothing in particular.
   */
  anchors?: readonly string[];
}

/** Which side of the anchor the card prefers. `center` is for anchorless steps. */
export type TourSide = 'right' | 'left' | 'bottom' | 'top' | 'center';

/**
 * What has to be true for a step to be OFFERED to this user.
 *
 * Route access is implied by `route` itself (`canAccessRoute`); these are the
 * extra conditions. Evaluated once, at launch, by `buildTour` — a step that
 * fails is dropped before the tour starts, so the operator is never sent to a
 * page that bounces them or shown a button they do not have.
 */
export interface TourRequirement {
  /** Manager tab key the step's action needs an EDITOR grant on. */
  tab?: string;
  /** The step points at a mutation control (Add Vehicle…); needs `canEdit(tab)`. */
  edit?: boolean;
  /** Settings sub-tab the step lands on; needs `canViewSettings(value)`. */
  settingsTab?: string;
  /** Not on a phone — the sidebar is an off-canvas Sheet there. */
  desktop?: boolean;
  /**
   * This step needs a real record to exist — a row to point at, or a record to
   * walk into. Dropped when the tab is empty.
   *
   * THE PROBLEM THIS SOLVES, because it is the whole point of an onboarding
   * tour and it is easy to get backwards. A brand-new operator has NO
   * customers, NO vehicles and NO rentals — that is what "new" means. But the
   * things worth teaching (what a record holds, weekend pricing, why a car
   * cannot be booked) all live inside a record they do not have yet.
   *
   * Without this, a step pointing at "the first row" waits the full
   * `ANCHOR_WAIT_MS` on a page whose table has been replaced by a teaching
   * empty state, then skips — so the operator watches a six-second pause at
   * nothing. Record steps at least drop cleanly via `routeFor`; a row step has
   * a perfectly valid route and no way to know its anchor is never coming.
   *
   * Names the key in `TourBuildContext.sampleIds`.
   */
  record?: 'vehicleId' | 'customerId' | 'rentalId';
  /**
   * This step only applies when the named TAB has data — and, its mirror below,
   * only when it is empty.
   *
   * The same job as `record`/`noRecord`, for a tab that has no record id to key
   * on. Payments is the case: there is no `/payments/<id>` route, so nothing on
   * the page names a payment, and a guard looking for an id would report an
   * empty tab on a busy account. Emptiness is read instead from whether the
   * page has swapped its table for a teaching empty state.
   *
   * Names a tab id ('payments'), not a field.
   */
  tabHasData?: string;
  tabIsEmpty?: string;
  /**
   * The mirror image: this step is ONLY for the empty tab.
   *
   * It is how a tour still has something to say to the operator it was built
   * for. When there is nothing to look at, the tour stops describing records
   * and starts pointing at the way to make one — which is the honest thing to
   * do, and the thing that tab is for that day.
   */
  noRecord?: 'vehicleId' | 'customerId' | 'rentalId';
}

/** What `buildTour` and the `detail` lines are given. All injectable. */
export interface TourBuildContext {
  canAccessRoute: (pathname: string) => boolean;
  canEdit: (tabKey: string) => boolean;
  canViewSettings: (tabValue: string) => boolean;
  isMobile: boolean;
  /**
   * The lean product's New Rental gate: a canary without a usable Stripe
   * Connect account gets a "connect Stripe first" dialog INSTEAD of the rental
   * form. The three in-flow steps have nothing to point at in that state, so
   * the walkthrough reroutes them — see `buildTour`.
   */
  rentalCreationBlocked: boolean;
  /** The tenant's public booking site, for the step that names it. */
  bookingUrl?: string | null;
  /** The booking site is on hold (no card yet), so visitors see "Opening soon". */
  bookingSiteHeld?: boolean;
  /**
   * One real record id per tab, for the tab tours that walk INTO a detail page.
   *
   * The brief for the tab tours is explicit that they must not stop at the
   * "Add" button — the vehicle RECORD is where the things a first-time operator
   * cannot guess actually live (rate tiers, weekend pricing, the availability
   * blockers). But a detail route is `/vehicles/<uuid>`, and `TourStep.route`
   * is a fixed string with nowhere to put the uuid.
   *
   * So the caller hands in one id it has already loaded, and a step with
   * `routeFor` turns it into a real path at BUILD time (see `buildTour`).
   *
   * Every one of these is legitimately null on a tenant with an empty tab —
   * which is the normal state of the brand-new tenant this whole feature is
   * about. A step that needs an id it does not get is DROPPED, exactly like a
   * step whose permission is missing, rather than navigating to `/vehicles/null`.
   */
  sampleIds?: {
    vehicleId?: string | null;
    customerId?: string | null;
    rentalId?: string | null;
  };
  /**
   * Tab ids whose teaching empty state is currently on screen — the tabs that
   * genuinely have nothing in them.
   *
   * Read from the DOM at launch (see `readEmptyTabs`). Absent means "not
   * known", which `stepAllowed` treats as "not empty": on a tour that never
   * populates this, a `tabHasData` step is kept and a `tabIsEmpty` step is
   * dropped, so the ordinary tour is what runs.
   */
  emptyTabs?: readonly string[];
  /**
   * A new company's first steps (`useFirstSteps`): is Stripe connected, and
   * where the free onboarding call with Bryan stands. Read by the quick
   * tour's last card. Absent means "not known", which the card treats as
   * Stripe connected and no call, so it never nags on a missing read.
   */
  firstSteps?: {
    stripeConnected: boolean;
    call: 'offer' | 'booked' | 'none';
    callTime: string | null;
  };
}

/** A button on a tour card that DOES something, and ends the tour. */
export interface TourAction {
  id: 'connect-stripe' | 'book-call' | 'next-topic';
  label: string;
}

export interface TourStep {
  /** Stable key. Used for React keys, persisted progress, and test assertions. */
  id: string;
  /** Short name — the transit pill ("Heading to Vehicles…") and the outline. */
  label: string;
  title: string;
  body: string;
  /**
   * The route this step lives on, as a pathname with an optional query string
   * (`/settings?tab=branding`). `null` means "wherever you already are" — the
   * finale does not drag anyone back to the dashboard.
   */
  route: string | null;
  /**
   * Ordered candidate selectors, most specific first. EMPTY means an
   * anchorless step: a centred card with no spotlight, which is how Welcome
   * and Done are drawn.
   *
   * More than one on purpose wherever a fallback makes sense. The explicit
   * `data-tour` attributes are the intended anchor, but they live in files
   * under concurrent edit, and an anchor that goes missing does not fail
   * loudly. The fallbacks resolve against markup the page cannot render
   * without, so losing the attribute costs the tour nothing.
   */
  anchors: readonly string[];
  side: TourSide;
  notes?: readonly TourNote[];
  requires?: TourRequirement;
  /**
   * Clicking the anchor is the operator DOING the thing (opening Add Vehicle),
   * not acknowledging it. The tour steps aside — pauses — rather than sitting
   * on top of the dialog that just opened, and offers to resume from the
   * dashboard.
   */
  pauseOnAnchorClick?: boolean;
  /** The Welcome card lists what the walkthrough will cover. */
  showOutline?: boolean;
  /** An optional extra line computed from context — the booking URL, say. */
  detail?: (ctx: TourBuildContext) => string | null;
  /**
   * A route computed from context, for steps that live inside a specific
   * record — `/vehicles/<uuid>?tab=money`.
   *
   * Resolved ONCE, by `buildTour`, and written back over `route`, so every
   * consumer downstream (the hook's navigation, `stepIsOnRoute`, the renderer)
   * goes on seeing a plain string and needs no change. Returning null drops the
   * step, which is the correct behaviour when the tenant has no such record yet.
   *
   * When present this WINS over `route`; set `route` to the list page anyway so
   * the step still reads sensibly in the source.
   */
  routeFor?: (ctx: TourBuildContext) => string | null;
  /**
   * On a phone, draw this step as a centred card with no spotlight. For stops
   * anchored in the sidebar, which is an off-canvas sheet below `md`: waiting
   * for an anchor that is never on screen would stall every step. Applied by
   * `buildTour`.
   */
  centerOnMobile?: boolean;
  /**
   * If the anchor is not on screen after a short wait, show the card centred
   * instead of skipping the step. For stops whose message stands on its own
   * even when the thing it points at is hidden (an opt-in sidebar row, a
   * collapsed rail). Applied by the hook.
   */
  centerIfMissing?: boolean;
  /**
   * More selectors whose element (first visible match of each) is taken in
   * with the anchor, so one card can point at neighbouring rows together:
   * Customers and Vehicles, or the money and paperwork rows. The cursor and
   * the clear area cover the lot. Missing ones are simply left out.
   */
  span?: readonly string[];
  /**
   * Place the card beside the anchor alone, not beside the anchor and its
   * `span` together. The span is still kept clear of the veil.
   */
  cardBesideAnchor?: boolean;
  /**
   * Words that depend on the company's state, worked out when the card is
   * drawn (so a read that lands mid-tour is still used). Wins over `body`;
   * keep `body` as the version a reader of this file sees.
   */
  bodyFor?: (ctx: TourBuildContext) => string;
  /** The same for the title. */
  titleFor?: (ctx: TourBuildContext) => string;
  /** Buttons on the card. Each one ends the tour and then does its thing. */
  actionsFor?: (ctx: TourBuildContext) => readonly TourAction[];
  /**
   * On a phone, point here instead (the bottom tab bar, the menu button),
   * because the sidebar these steps point at is hidden there. Applied by
   * `buildTour`; wins over `centerOnMobile`.
   */
  mobileAnchors?: readonly string[];
  /** `span` on a phone, with `mobileAnchors`. */
  mobileSpan?: readonly string[];
  /** The words on a phone, where they name a different control. */
  mobileBody?: string;
  /** The last card's "every tab has its own tour" box. */
  tabTourHint?: boolean;
  /**
   * The step lives inside a dialog. Before its anchor is looked for, the
   * dialog is opened by clicking the first visible `trigger`, unless an
   * element matching `dialog` is already on screen. Tab tours only.
   */
  opens?: { trigger: readonly string[]; dialog: string };
  /** Close any open dialog before this step shows (a step back out of one). */
  closesDialogs?: boolean;
  /**
   * On a phone, open the menu sheet and point at the row inside it, for
   * things that live only in the sidebar there. Applied by `buildTour`.
   */
  menuOnMobile?: boolean;
  /**
   * The words when the page has nothing to show yet and the card points at its
   * empty box ("No rentals yet") instead.
   */
  whenEmpty?: { title: string; body: string };
}

/** A page's or section's own heading: where a step goes only when nothing else is there. */
const isHeadingAnchor = (selector: string) =>
  /^\[data-tour="(cpanel-[^"]*|vehicle-panel)"\]$| h1$|^main h1$| h2\.font-heading$/.test(selector);

/** The box a customer's section draws when it holds nothing. */
export const EMPTY_BOX = '[data-tour="customer-empty"]';

/**
 * The step without its heading fallbacks, so a page that is still loading is
 * waited for. Its title is drawn first, and settling for it put every card of
 * a topic on the same heading. A step that is about the heading keeps it.
 */
export function withoutHeading(step: TourStep): TourStep {
  if (step.anchors.length === 0 || isHeadingAnchor(step.anchors[0])) return step;
  return { ...step, anchors: step.anchors.filter((a) => !isHeadingAnchor(a)) };
}

/** The step without its empty box too: only the things it is really about. */
export function ownThings(step: TourStep): TourStep {
  const own = withoutHeading(step);
  return { ...own, anchors: own.anchors.filter((a) => !a.endsWith(EMPTY_BOX)) };
}

/**
 * Below this many ANCHORED steps the tour does not run at all.
 *
 * Welcome and Done point at nothing and do not count. A "walkthrough" that
 * shows a manager an intro, one card, and a finale is not a walkthrough;
 * showing one to a viewer-role user who can see neither Vehicles nor
 * Customers would be worse than showing nothing.
 */
export const MIN_TOUR_STOPS = 2;

/**
 * A beat after the dashboard paints before the Welcome card comes up.
 *
 * Lives here, in the pure module, rather than in `use-first-rental-tour`
 * because it is not only the tour's business: the first-run ARRIVAL — the
 * confetti in `lib/first-run-arrival.ts` — has to be finished inside this
 * window, and a constant two modules must agree on should be importable
 * by both without dragging a React hook into the second one's tests. Both
 * modules must keep importing this same exported constant, never a locally
 * redefined duplicate, or the confetti and the tour drift out of step.
 */
export const AUTOSTART_DELAY_MS = 700;

const SIDEBAR = '[data-sidebar="sidebar"]';

/** A sidebar row, by the `data-tour` the v2 rail stamps on every item. */
const nav = (href: string) => `${SIDEBAR} [data-tour="nav-${href}"]`;

/** The Website button of the Portal / Website switch at the top of the v2 rail. */
const WEBSITE_TAB = '[data-tour="website-tab"]';

/** Trax's Help button in the v2 top bar. */
const TRAX_HELP = '[data-tour="trax-help"]';

/** The phone's bottom tab bar and its menu button (the sidebar is a sheet there). */
const TAB_BAR = (href: string) => `[data-mobile-tab-bar] a[href="${href}"]`;
const PHONE_MENU = 'button[aria-label="Open menu"]';
/** The sidebar as a sheet on a phone, open. */
const PHONE_SHEET = '[data-sidebar="sidebar"][data-mobile="true"]';

/** The Connect Stripe strip at the top of the dashboard. */
const STRIPE_STRIP = '[data-tour="dash-stripe"]';

/** Bryan's onboarding call card at the foot of the sidebar. */
const CALL_CARD = '[data-tour="onboarding-call"]';

/** The Trax panel, open. */
const TRAX_PANEL = 'aside[data-slot="trax-panel"][data-state="open"]';


/**
 * Every stop in the middle of the tour shares these: it lives on the
 * dashboard, it is a centred card on a phone, it is a centred card when its
 * row is hidden, and clicking the row (which navigates away) pauses the tour
 * cleanly instead of advancing it onto a page that is leaving.
 */
/** The booking site stop: a company with no card yet is not told its site is live. */
const SITE_LIVE_BODY =
  'This is the Website side. Customers book and pay on your site, and here you change its pages, words, photos and colours yourself. Next brings you back.';
const SITE_HELD_BODY =
  'This is the Website side. Here you change its pages, words, photos and colours yourself. Visitors see "Opening soon" until you add a card. Next brings you back.';

const STOP = {
  route: '/',
  side: 'right' as TourSide,
  centerOnMobile: true,
  centerIfMissing: true,
  pauseOnAnchorClick: true,
};

/**
 * The canonical step list. `buildTour` filters and swaps it per user; this is
 * what a head admin on a desktop sees.
 *
 * Trax speaks in the first person, no emoji anywhere. Every body is one or two
 * short sentences: this tour names things, the tab tours explain them.
 */
export const FIRST_RENTAL_TOUR: readonly TourStep[] = [
  {
    id: 'welcome',
    label: 'Welcome',
    // The card draws the three things below this line (`RentalNeeds` in the
    // component), and its footer says how many stops follow.
    title: 'I am Trax. Here is the least you need to create a rental.',
    body: 'Three things, and you are ready for your first booking. After this I will show you where everything lives.',
    route: '/',
    anchors: [],
    side: 'center',
  },

  // ── 1. Vehicles ────────────────────────────────────────────────────────
  {
    ...STOP,
    id: 'vehicles',
    label: 'Vehicles',
    title: 'Start with a vehicle',
    body: 'Your vehicles live in Vehicles. Add your first one there, with its prices and photos, and it shows on your booking site.',
    anchors: [nav('vehicles')],
    mobileAnchors: [TAB_BAR('/vehicles')],
  },

  // ── 2. Customers ───────────────────────────────────────────────────────
  {
    ...STOP,
    id: 'customers',
    label: 'Customers',
    title: 'Then a customer',
    body: 'The people who rent from you live in Customers. Before anyone drives, I check their licence and that their face matches it.',
    anchors: [nav('customers')],
    mobileAnchors: [TAB_BAR('/customers')],
  },

  // ── 3. Stripe Connect ──────────────────────────────────────────────────
  {
    ...STOP,
    id: 'stripe',
    label: 'Stripe',
    title: 'Connect Stripe to get paid',
    body: 'Customers pay you directly into your own Stripe account. Connect it from this strip; it takes about 30 seconds.',
    bodyFor: (ctx) =>
      ctx.firstSteps && ctx.firstSteps.stripeConnected
        ? 'Your Stripe account is connected, so customers pay you directly into it.'
        : 'Customers pay you directly into your own Stripe account. Connect it from this strip; it takes about 30 seconds.',
    anchors: [STRIPE_STRIP],
    side: 'bottom',
    // The strip is on the phone's dashboard too.
    centerOnMobile: false,
  },

  // ── 4. Integrations ────────────────────────────────────────────────────
  {
    ...STOP,
    id: 'integrations',
    label: 'Integrations',
    title: 'Everything else plugs in here',
    body: 'Integrations is where you switch on insurance, driver verification, agreements and many more. Have a play with them when you are ready.',
    anchors: [nav('integrations')],
    menuOnMobile: true,
  },

  // ── 5. Trax ────────────────────────────────────────────────────────────
  {
    ...STOP,
    id: 'trax',
    label: 'Trax',
    title: 'And I am always here',
    body: 'Ask me how to do something, or anything about your business: who owes you, which vehicle is free, what to do next. Press Help whenever you need me.',
    // Opened beside the card, so they see me rather than read about me.
    opens: { trigger: [TRAX_HELP], dialog: TRAX_PANEL },
    // The card points at the Help button, so they know where I live, and sits
    // under it, over the empty top of the open panel (Ghulam, 28 Nov).
    anchors: [TRAX_HELP],
    // Kept clear with it, so the panel is not dimmed; the card is placed by
    // the Help button alone.
    span: [TRAX_PANEL],
    cardBesideAnchor: true,
    side: 'bottom',
    centerOnMobile: false,
    centerIfMissing: false,
    // Typing a question into the panel is not leaving the tour.
    pauseOnAnchorClick: false,
  },

  // ── 6. The booking site ────────────────────────────────────────────────
  {
    ...STOP,
    id: 'booking-site',
    label: 'Booking site',
    title: 'Your booking site is already live',
    titleFor: (ctx) => (ctx.bookingSiteHeld ? 'Your booking site is ready to set up' : 'Your booking site is already live'),
    body: SITE_LIVE_BODY,
    bodyFor: (ctx) => (ctx.bookingSiteHeld ? SITE_HELD_BODY : SITE_LIVE_BODY),
    // The one stop off the dashboard: the Website side, opened.
    route: '/cms',
    // The Website button of the Portal / Website switch, so they see there is
    // a Website side (Ghulam, 28 Nov).
    anchors: [WEBSITE_TAB],
    side: 'right',
    centerOnMobile: false,
    // On a phone the switch is in the menu.
    menuOnMobile: true,
    pauseOnAnchorClick: false,
    // The booking site's address, shown as a link that opens it.
    detail: (ctx) => ctx.bookingUrl || null,
  },

  // ── 7. The onboarding call ─────────────────────────────────────────────
  {
    ...STOP,
    id: 'onboarding-call',
    label: 'Onboarding call',
    title: 'Book a free onboarding call',
    titleFor: (ctx) => (ctx.firstSteps?.call === 'booked' ? 'Your onboarding call is booked' : 'Book a free onboarding call'),
    body: 'Bryan will set everything up with you on a free 30-minute call. Pick a time now, or book it later from this card.',
    bodyFor: (ctx) => {
      const fs = ctx.firstSteps;
      if (fs?.call === 'booked') {
        return fs.callTime
          ? `Bryan will see you on ${fs.callTime}. This card has the details.`
          : 'Bryan will email you the call link. This card has the details.';
      }
      return 'Bryan will set everything up with you on a free 30-minute call. Pick a time now, or book it later from this card.';
    },
    anchors: [CALL_CARD],
    // The calendar opens from here and the tour waits behind it; booking is
    // optional (Ghulam, 24 Dec 2026). No card on offer means no stop: the step
    // is skipped rather than drawn about nothing.
    centerIfMissing: false,
    menuOnMobile: true,
  },

  // ── The last card: every tab has its own tour ──────────────────────────
  {
    id: 'done',
    label: 'Done',
    title: 'Now have a look around',
    body: 'Do not worry, I am not leaving you hanging. Every tab has its own tour, so help is one button away wherever you are.',
    bodyFor: finaleBody,
    // Wherever they are: the last card does not drag anyone back.
    route: null,
    anchors: [],
    side: 'center',
    // The three-step picture of how a tab tour works.
    tabTourHint: true,
  },
];

/**
 * The last card's words. Stripe is the one must-do, so while it is missing
 * the card says so.
 */
export function finaleBody(ctx: TourBuildContext): string {
  const base = 'Do not worry, I am not leaving you hanging. Every tab has its own tour, so help is one button away wherever you are.';
  const fs = ctx.firstSteps;
  if (fs && !fs.stripeConnected) return `${base} Before your first real rental, connect Stripe.`;
  return base;
}

/** `/settings?tab=branding` → `/settings`. */
export function routePathname(route: string): string {
  const q = route.indexOf('?');
  return q === -1 ? route : route.slice(0, q);
}

/** `/settings?tab=branding` → `?tab=branding`; `/vehicles` → ``. */
export function routeSearch(route: string): string {
  const q = route.indexOf('?');
  return q === -1 ? '' : route.slice(q);
}

/** Is this step at home on `pathname`? A `null` route is at home anywhere. */
export function stepIsOnRoute(step: Pick<TourStep, 'route'>, pathname: string | null | undefined): boolean {
  if (step.route === null) return true;
  return routePathname(step.route) === pathname;
}

/**
 * May this step be OFFERED to this user? Every rule fails CLOSED: a step whose
 * requirement cannot be confirmed is dropped, because the alternative is
 * sending an operator to a page that bounces them, or spotlighting a button
 * they do not have.
 */
export function stepAllowed(step: TourStep, ctx: TourBuildContext): boolean {
  if (step.route !== null && !ctx.canAccessRoute(routePathname(step.route))) return false;
  const req = step.requires;
  if (!req) return true;
  if (req.desktop && ctx.isMobile) return false;
  if (req.edit && req.tab && !ctx.canEdit(req.tab)) return false;
  if (req.settingsTab && !ctx.canViewSettings(req.settingsTab)) return false;
  // Data presence. `sampleIds` is only populated for tab tours, so a step
  // carrying `record`/`noRecord` in a tour that never sets it is treated as
  // "no record" — which is the safe direction: it drops the steps that would
  // point at nothing rather than admitting steps that would stall.
  if (req.record && !ctx.sampleIds?.[req.record]) return false;
  if (req.noRecord && ctx.sampleIds?.[req.noRecord]) return false;
  // Tab-level emptiness, for tabs with no record id to key on. An absent
  // `emptyTabs` means "not known", which resolves to NOT empty — so a tour that
  // never populates it behaves exactly as it did before these two existed.
  const empty = ctx.emptyTabs ?? [];
  if (req.tabHasData && empty.includes(req.tabHasData)) return false;
  if (req.tabIsEmpty && !empty.includes(req.tabIsEmpty)) return false;
  return true;
}

/**
 * The walkthrough THIS user will actually get — filtered and rerouted.
 *
 * Runs once, at launch. The gates it reads (`permissions.ts` via
 * `canAccessRoute`/`canEdit`/`canViewSettings`, the lean-areas gate through
 * the sidebar's own filtering, the phone breakpoint, the Stripe gate) are all
 * settled by then, so the tour that starts is the tour that can finish.
 */
export function buildTour(ctx: TourBuildContext, steps: readonly TourStep[] = FIRST_RENTAL_TOUR): TourStep[] {
  // Words that follow the company's state (Stripe, the call) are worked out
  // when each card is drawn (`bodyFor`), so a read that lands after the tour
  // starts is still used.
  const out: TourStep[] = [];
  for (const raw of steps) {
    let step = raw;
    // A sidebar stop on a phone: the rail is an off-canvas sheet there, so
    // draw the card centred rather than wait for a row that is never shown.
    if (ctx.isMobile && step.menuOnMobile) {
      // Its row lives only in the sidebar, a sheet on a phone: open it first.
      step = { ...step, opens: { trigger: [PHONE_MENU], dialog: PHONE_SHEET }, span: [], side: 'bottom' };
    } else if (ctx.isMobile && step.mobileAnchors) {
      step = {
        ...step,
        anchors: step.mobileAnchors,
        span: step.mobileSpan ?? [],
        body: step.mobileBody ?? step.body,
        side: 'top',
      };
    } else if (ctx.isMobile && step.centerOnMobile) {
      step = { ...step, anchors: [], side: 'center' };
    }
    // Resolve a record-scoped route into a real path, and drop the step if the
    // tenant has no such record. This runs BEFORE `stepAllowed` so the route
    // that gets permission-checked is the one the tour will actually navigate
    // to, not the list page standing in for it.
    if (step.routeFor) {
      const resolved = step.routeFor(ctx);
      if (!resolved) continue;
      step = { ...step, route: resolved };
    }
    if (!stepAllowed(step, ctx)) continue;
    // No call card in the sidebar (the call is not on offer): no stop about it.
    if (step.id === 'onboarding-call' && ctx.firstSteps?.call === 'none') continue;
    out.push(step);
  }
  return out;
}

/**
 * Is this a real stop, as opposed to the Welcome or Done card? A stop that
 * `buildTour` centred for a phone still counts: it was pointing at something.
 */
export function isTourStop(step: TourStep): boolean {
  return step.anchors.length > 0 || !!step.centerOnMobile;
}

/** Steps that point at something on screen. Welcome and Done do not count. */
export function countAnchoredSteps(steps: readonly TourStep[]): number {
  return steps.filter(isTourStop).length;
}

/** Enough of a walkthrough to be worth starting? */
export function isTourWorthRunning(steps: readonly TourStep[]): boolean {
  return countAnchoredSteps(steps) >= MIN_TOUR_STOPS;
}

/** A step resolved against the live DOM. `element` is null for anchorless steps. */
export interface ResolvedStep {
  step: TourStep;
  element: Element | null;
  /** Only the notes whose own anchors resolved. */
  notes: readonly string[];
}

/** @deprecated name kept for the three-stop tour's callers; same shape. */
export type ResolvedStop = ResolvedStep;

/**
 * Is this element genuinely on screen?
 *
 * `querySelector` finding a node proves nothing about whether the operator can
 * see it. The v2 sidebar renders a desktop rail AND a mobile Sheet from the
 * same primitives, both carrying `data-sidebar="sidebar"`, and a collapsed rail
 * keeps its labels in the tree as `sr-only`. Spotlighting a zero-area node
 * draws a hole in the middle of nowhere.
 */
export function isVisible(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  // Laid out is not the same as shown. The v2 overview card turns over to show
  // its filters, and the face it turns away keeps its full box, so the stat
  // cards on it still measure. That face is `inert` straight away and
  // `visibility: hidden` once the turn settles. Without these checks, a tour
  // started with the filters open spotlights an empty patch and never falls
  // back to the heading its step names next.
  if (el.closest("[inert]")) return false;
  return getComputedStyle(el).visibility !== "hidden";
}

/**
 * First VISIBLE element matching any candidate selector, in order.
 *
 * Selector order is preference order, and every match for a selector is
 * considered before moving to the next one — so a hidden duplicate never
 * shadows the real thing.
 */
export function findAnchor(
  anchors: readonly string[],
  root: ParentNode,
  visible: (el: Element) => boolean = isVisible,
): Element | null {
  for (const selector of anchors) {
    let matches: NodeListOf<Element>;
    try {
      matches = root.querySelectorAll(selector);
    } catch {
      // A malformed selector must not take the whole tour down with it.
      continue;
    }
    for (const el of Array.from(matches)) {
      if (visible(el)) return el;
    }
  }
  return null;
}

function resolveNotes(step: TourStep, root: ParentNode, visible: (el: Element) => boolean): string[] {
  return (step.notes ?? [])
    .filter((n) => !n.anchors || findAnchor(n.anchors, root, visible) !== null)
    .map((n) => n.text);
}

/**
 * Resolve ONE step against the live DOM.
 *
 * Returns null when the step points at something and that something is not on
 * screen — the hook keeps asking for a short while (anchors mount late, after
 * the page's data lands) and then SKIPS the step. An anchorless step resolves
 * immediately with `element: null`.
 */
export function resolveStep(
  step: TourStep,
  root: ParentNode,
  visible: (el: Element) => boolean = isVisible,
): ResolvedStep | null {
  if (step.anchors.length === 0) {
    return { step, element: null, notes: resolveNotes(step, root, visible) };
  }
  const element = findAnchor(step.anchors, root, visible);
  if (!element) return null;
  return { step, element, notes: resolveNotes(step, root, visible) };
}

/**
 * Resolve every step against the live DOM and DROP the ones pointing at
 * nothing. The three-stop tour's launch-time filter; kept because it is the
 * cheapest way to ask "which of these are on THIS screen right now".
 */
export function resolveStops(
  steps: readonly TourStep[],
  root: ParentNode,
  visible: (el: Element) => boolean = isVisible,
): ResolvedStep[] {
  const resolved: ResolvedStep[] = [];
  for (const step of steps) {
    const r = resolveStep(step, root, visible);
    if (r) resolved.push(r);
  }
  return resolved;
}

/** Everything that has to be true before the tour may autostart. */
export interface TourGateInput {
  /** `isLeanTenant(tenant.slug)` — the canary, keyed on SLUG and never on id. */
  isCanary: boolean;
  /**
   * Is this tenant on the v2 chrome? Every sidebar anchor lives in
   * `app-sidebar-v2.tsx`; under v1 chrome the walkthrough would be pointing at
   * a different building. Checking explicitly makes that intent legible
   * rather than accidental.
   */
  hasV2Chrome: boolean;
  /** Dashboard route only. */
  onDashboard: boolean;
  /** Auth and the app user have settled. */
  authReady: boolean;
  /**
   * Any blocking gate is up — the subscription paywall in its `setup`,
   * `expired` or `past_due` variant. A tour spotlighting the sidebar behind a
   * non-dismissible paywall is nonsense the operator cannot act on.
   */
  blockingGateOpen: boolean;
  /**
   * The first-run wizard is showing, or has not yet said whether it will.
   *
   * This is step 7 of a flow whose step 6 is the wizard, and the two must never
   * be on screen together. "Not yet resolved" counts as pending on purpose: the
   * wizard's query settles a beat after mount, and starting during that beat is
   * exactly how two full-screen surfaces end up stacked.
   */
  wizardPending: boolean;
  /** This user has already been through it (or skipped it). */
  alreadySeen: boolean;
  /**
   * The saved tour state has come back from the database (or the wait for it
   * ran out). Absent means not tracked, which counts as ready.
   */
  syncReady?: boolean;
}

/**
 * Should the tour AUTOSTART?
 *
 * Fails CLOSED on every unknown, which is the only safe direction for a
 * surface that covers the screen. Note in particular that an unresolved tenant
 * slug arrives here as `isCanary: false` — `isLeanTenant` returns false for
 * null/undefined — so the brief tick before TenantContext resolves the hostname
 * cannot flash the tour, and a bogus subdomain never resolves a tenant at all.
 *
 * Replay is deliberately NOT routed through here. Asking for the tour from the
 * user menu is an explicit act; it bypasses `alreadySeen` and `onDashboard`
 * (the menu item only exists on the canary's v2 chrome in the first place).
 * Resuming an interrupted run is not routed through here either — that is
 * `decideResume`, below.
 */
export function shouldAutostartTour(input: TourGateInput): boolean {
  return (
    input.isCanary &&
    input.hasV2Chrome &&
    input.onDashboard &&
    input.authReady &&
    !input.blockingGateOpen &&
    !input.wizardPending &&
    !input.alreadySeen &&
    input.syncReady !== false
  );
}

/**
 * Has this user seen the tour?
 *
 * Every access is wrapped: `localStorage` THROWS on access (not just returns
 * null) in Safari's private mode and wherever site data is blocked, and an
 * uncaught throw here happens during the dashboard's first paint. Fails to
 * `true` — "assume seen" — because the cost of wrongly staying quiet is one
 * operator who has to replay from the menu, while the cost of wrongly starting
 * is an unskippable-feeling tour that returns on every single page load.
 */
export function hasSeenTour(
  appUserId: string | null | undefined,
  storage: Pick<Storage, 'getItem'> | null = safeStorage(),
): boolean {
  if (!storage) return true;
  try {
    return storage.getItem(tourSeenKey(appUserId)) !== null;
  } catch {
    return true;
  }
}

/**
 * Record that this user has seen the tour.
 *
 * Called UP FRONT, the moment the tour is about to start — never on finish.
 * Writing at the end leaves a window in which a re-render, a route change or a
 * second tab re-fires the autostart, and a first-run surface that appears twice
 * reads as broken. Skipping and finishing therefore need no separate bookkeeping
 * at all: both are already recorded.
 */
export function markTourSeen(
  appUserId: string | null | undefined,
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(tourSeenKey(appUserId), new Date().toISOString());
    noteTourWrite(tourSeenKey(appUserId));
  } catch {
    // Storage full or blocked. The tour still runs this once; the only loss is
    // that it may offer itself again next load. Never worth throwing for.
  }
}

// ── Progress: where the operator got to ────────────────────────────────────

export type TourProgressStatus = 'active' | 'paused';

/**
 * Where an interrupted walkthrough was.
 *
 *  - `active`  the tour was running when the page went away — a reload, a
 *              closed tab, the tour's OWN navigation between steps. Landing
 *              back on that step's route resumes it silently.
 *  - `paused`  the operator stepped out on purpose — clicked the thing being
 *              pointed at, wandered to another page, or the paywall came up.
 *              The dashboard offers Resume / Start over / Dismiss.
 *
 * `prompts` counts how many times the dashboard has offered to resume. Past
 * `MAX_RESUME_PROMPTS` the record is dropped: an operator who keeps ignoring
 * the offer has answered it.
 */
export interface TourProgress {
  version: number;
  stepId: string;
  status: TourProgressStatus;
  updatedAt: string;
  prompts: number;
  /** A required run: it comes back on its own, and it is never dropped. */
  required?: boolean;
}

export const MAX_RESUME_PROMPTS = 3;

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function isProgress(value: unknown): value is TourProgress {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    v.version === FIRST_RENTAL_TOUR_VERSION &&
    typeof v.stepId === 'string' &&
    v.stepId.length > 0 &&
    (v.status === 'active' || v.status === 'paused') &&
    typeof v.updatedAt === 'string' &&
    typeof v.prompts === 'number' &&
    (v.required === undefined || typeof v.required === 'boolean')
  );
}

/**
 * The saved progress, or null. Null for anything unreadable — a different
 * version, a hand-edited value, a throwing store — because the only thing a
 * bad record could do is resume the wrong tour.
 */
export function readTourProgress(
  appUserId: string | null | undefined,
  storage: Pick<Storage, 'getItem'> | null = safeStorage(),
): TourProgress | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(tourProgressKey(appUserId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isProgress(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Save progress. Never throws; a failed write just means no resume offer. */
export function writeTourProgress(
  appUserId: string | null | undefined,
  progress: { stepId: string; status: TourProgressStatus; prompts?: number; required?: boolean },
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  if (!storage) return;
  const record: TourProgress = {
    version: FIRST_RENTAL_TOUR_VERSION,
    stepId: progress.stepId,
    status: progress.status,
    updatedAt: new Date().toISOString(),
    prompts: progress.prompts ?? 0,
    ...(progress.required ? { required: true } : {}),
  };
  try {
    storage.setItem(tourProgressKey(appUserId), JSON.stringify(record));
    noteTourWrite(tourProgressKey(appUserId));
  } catch {
    // Storage full or blocked. The tour keeps running in memory.
  }
}

export function clearTourProgress(
  appUserId: string | null | undefined,
  storage: Pick<Storage, 'removeItem'> | null = safeStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(tourProgressKey(appUserId));
    noteTourWrite(tourProgressKey(appUserId));
  } catch {
    // Nothing to do; the record simply survives until the next clear.
  }
}

/** Never throws. Storage is a real `Storage`, never a partial, when present. */
export function safeStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

// ── Resume ─────────────────────────────────────────────────────────────────

export type ResumeDecision =
  /** Pick up silently, right here, at `index`. */
  | { kind: 'resume'; index: number }
  /** Offer Resume / Start over / Dismiss (dashboard only). */
  | { kind: 'prompt'; index: number }
  /** Nothing to do on this page. */
  | { kind: 'none' };

/**
 * Given saved progress and where the operator is now, what should happen?
 *
 *  - `active` progress whose step lives on THIS route: the page reloaded (or
 *    the tour itself navigated here). Resume without asking.
 *  - anything else, on the DASHBOARD: ask. Never anywhere else — a resume
 *    offer popping up on the invoice they came back to pay is a nag.
 *  - anything else, elsewhere: nothing.
 *
 * A step id the eligible list no longer contains (a grant was revoked between
 * visits) resumes from the first step at or after where it would have been,
 * which is the next thing they had not yet seen.
 */
export function decideResume(
  progress: TourProgress | null,
  pathname: string | null | undefined,
  steps: readonly TourStep[],
): ResumeDecision {
  if (!progress || steps.length === 0) return { kind: 'none' };
  let index = steps.findIndex((s) => s.id === progress.stepId);
  if (index === -1) {
    // The saved step was dropped from this user's walkthrough. Land on the
    // nearest surviving step AFTER its canonical position — never before it.
    const canonical = FIRST_RENTAL_TOUR.findIndex((s) => s.id === progress.stepId);
    if (canonical === -1) return { kind: 'none' };
    const after = FIRST_RENTAL_TOUR.slice(canonical + 1).map((s) => s.id);
    index = steps.findIndex((s) => after.includes(s.id));
    if (index === -1) return { kind: 'none' };
  }
  // A required run is not offered, it comes back: on any page, at its card.
  if (progress.required) return { kind: 'resume', index };
  if (progress.status === 'active' && stepIsOnRoute(steps[index], pathname)) {
    return { kind: 'resume', index };
  }
  if (pathname === '/') return { kind: 'prompt', index };
  return { kind: 'none' };
}

/**
 * The replay signal, fired by the user menu.
 *
 * A window event rather than a store or a prop, matching what the v2 chrome
 * already does for `open-sidebar-customizer` and `open-global-search`. The menu
 * and the tour sit in different subtrees of the dashboard layout and share no
 * ancestor that could hold the state.
 */
export const REPLAY_TOUR_EVENT = 'replay-first-rental-tour';

/**
 * What a replay can ask for. Both optional: a plain replay (from Help) starts
 * at the first card and can be closed.
 */
export interface ReplayTourDetail {
  /** Run it as a new company meets it: required, no way out but the last card. */
  required?: boolean;
  /** Start on this card instead of the first. */
  stepId?: string;
}
