/**
 * Manager Permission Constants
 *
 * Single source of truth for all tab keys, labels, groups, and route mappings
 * used by the manager role's granular permission system.
 */

export interface TabDefinition {
  key: string;
  label: string;
  group: string;
  /** When true, this tab has no mutation actions — only viewer access is available */
  viewOnly?: boolean;
}

export interface TabGroup {
  label: string;
  tabs: TabDefinition[];
}

// All assignable tab keys
export const TAB_KEYS = [
  'vehicles',
  'rentals',
  'pending_bookings',
  'availability',
  'vehicle_owners',
  'owner_payouts',
  'customers',
  'blocked_customers',
  'enquiries',
  'leads',
  'automations',
  // feat-035 Growth > Leads. A NEW key for the new Growth area (/growth/*). It
  // is NOT the old 'leads' key (that stays on /leads). Grantable viewer/editor.
  'growth',
  'messages',
  'payments',
  'invoices',
  'fines',
  'expenses',
  'insurances',
  'agreements',
  'reminders',
  'reports',
  'pl_dashboard',
  'cms',
  'audit_logs',
  'settings',
] as const;

export type TabKey = (typeof TAB_KEYS)[number];

// Settings sub-tab keys (only relevant when 'settings' parent is granted)
export const SETTINGS_SUB_TAB_KEYS = [
  'settings.general',
  'settings.locations',
  'settings.branding',
  'settings.rental',
  'settings.pricing',
  'settings.extras',
  'settings.payments',
  'settings.reminders',
  'settings.templates',
  'settings.integrations',
  'settings.accounting',
  'settings.subscription',
] as const;

export type SettingsSubTabKey = (typeof SETTINGS_SUB_TAB_KEYS)[number];

export type AllTabKey = TabKey | SettingsSubTabKey;

// Grouped tab definitions for the permissions selector UI
export const TAB_GROUPS: TabGroup[] = [
  {
    label: 'Fleet & Bookings',
    tabs: [
      { key: 'vehicles', label: 'Vehicles', group: 'Fleet & Bookings' },
      { key: 'rentals', label: 'Rentals', group: 'Fleet & Bookings' },
      { key: 'pending_bookings', label: 'Pending Bookings', group: 'Fleet & Bookings' },
      { key: 'availability', label: 'Availability', group: 'Fleet & Bookings' },
      { key: 'vehicle_owners', label: 'Vehicle Owners', group: 'Fleet & Bookings' },
      { key: 'owner_payouts', label: 'Owner Payouts', group: 'Fleet & Bookings' },
    ],
  },
  {
    label: 'Customers',
    tabs: [
      { key: 'customers', label: 'Customers', group: 'Customers' },
      { key: 'blocked_customers', label: 'Blocked Customers', group: 'Customers' },
      { key: 'enquiries', label: 'Inquiries', group: 'Customers' },
      { key: 'messages', label: 'Messages', group: 'Customers' },
    ],
  },
  {
    label: 'Pipeline',
    tabs: [
      { key: 'leads', label: 'Leads', group: 'Pipeline' },
      { key: 'automations', label: 'Automations', group: 'Pipeline' },
      { key: 'growth', label: 'Growth', group: 'Pipeline' },
    ],
  },
  {
    label: 'Finance',
    tabs: [
      { key: 'payments', label: 'Payments', group: 'Finance' },
      { key: 'invoices', label: 'Invoices', group: 'Finance' },
      { key: 'fines', label: 'Fines', group: 'Finance' },
      { key: 'expenses', label: 'Expenses', group: 'Finance' },
    ],
  },
  {
    label: 'Insights',
    tabs: [
      { key: 'insurances', label: 'Insurances', group: 'Insights', viewOnly: true },
      { key: 'agreements', label: 'Agreements', group: 'Insights', viewOnly: true },
      { key: 'reminders', label: 'Reminders', group: 'Insights' },
      { key: 'reports', label: 'Reports', group: 'Insights', viewOnly: true },
      { key: 'pl_dashboard', label: 'P&L Dashboard', group: 'Insights', viewOnly: true },
    ],
  },
  {
    label: 'Administration',
    tabs: [
      { key: 'cms', label: 'Website Content', group: 'Administration' },
      { key: 'audit_logs', label: 'Audit Logs', group: 'Administration', viewOnly: true },
    ],
  },
];

// Settings sub-tabs for the permissions selector
export const SETTINGS_SUB_TABS: TabDefinition[] = [
  { key: 'settings.general', label: 'General', group: 'Settings' },
  { key: 'settings.locations', label: 'Locations', group: 'Settings' },
  { key: 'settings.branding', label: 'Branding', group: 'Settings' },
  { key: 'settings.rental', label: 'Bookings', group: 'Settings' },
  { key: 'settings.pricing', label: 'Dynamic Pricing', group: 'Settings' },
  { key: 'settings.extras', label: 'Extras', group: 'Settings' },
  { key: 'settings.payments', label: 'Payments', group: 'Settings' },
  { key: 'settings.reminders', label: 'Notifications', group: 'Settings' },
  { key: 'settings.templates', label: 'Templates', group: 'Settings' },
  { key: 'settings.integrations', label: 'Integrations', group: 'Settings' },
  { key: 'settings.accounting', label: 'Accounting', group: 'Settings' },
  { key: 'settings.subscription', label: 'Subscription', group: 'Settings' },
];

// Route → Tab key mapping (used by sidebar filtering and route protection)
export const ROUTE_TO_TAB: Record<string, string> = {
  '/vehicles': 'vehicles',
  // Fleet Health deliberately INHERITS the 'vehicles' tab key rather than owning
  // one. getTabKeyForRoute() returns null for any unlisted route and canAccessRoute()
  // treats null as "allowed", so leaving it out would expose the page to every
  // manager regardless of their grants — the omission, not the entry, is the risk.
  // A dedicated key would also have to be mirrored into the hardcoded
  // ALLOWED_TAB_KEYS arrays in the update-manager-permissions and admin-create-user
  // edge functions (both already behind this file) plus backfilled, to serve the
  // handful of manager/ops users on the platform. Anyone who may see a vehicle may
  // see that vehicle's service state.
  '/fleet-health': 'vehicles',
  '/rentals': 'rentals',
  // Turo Sync ("/turo-bridge" internally) INHERITS the 'rentals' tab key.
  // REQUIRED, not cosmetic: getTabKeyForRoute() returns null for any unlisted
  // route and canAccessRoute() treats null as ALLOWED, so omitting this entry
  // would open the page to every manager regardless of grants — the omission,
  // not the entry, is the risk. Reusing 'rentals' also avoids mirroring a new
  // key into the hardcoded ALLOWED_TAB_KEYS arrays in
  // update-manager-permissions / admin-create-user / admin-update-role.
  //
  // Orthogonal to both the canary gate and the tenant flag, and all three stay:
  // this answers "may this manager see the page", V2_AREAS.turo answers "is
  // this tenant on the rollout", and tenants.turo_bridge_enabled answers "does
  // this operator use the feature".
  '/turo-bridge': 'rentals',
  '/quotes': 'rentals',
  '/pending-bookings': 'pending_bookings',
  '/blocked-dates': 'availability',
  '/vehicle-owners': 'vehicle_owners',
  '/owner-payouts': 'owner_payouts',
  '/customers': 'customers',
  '/blocked-customers': 'blocked_customers',
  '/enquiries': 'enquiries',
  '/leads': 'leads',
  '/automations': 'automations',
  // feat-035 Growth. getTabKeyForRoute matches by prefix, so '/growth' covers
  // /growth/leads and /growth/leads/sources. REQUIRED (not cosmetic): an
  // unlisted route is treated as ALLOWED for every manager, so omitting this
  // would open Growth to every manager regardless of grants.
  '/growth': 'growth',
  '/messages': 'messages',
  '/payments': 'payments',
  '/invoices': 'invoices',
  '/fines': 'fines',
  // Finances (the v2 rail's one money row) IS the Invoices screen: `FinancesView`
  // renders InvoicesTab and tells anyone without the invoices grant they have no
  // access. Mapping it here keeps the rail and the route guard in step with that
  // screen — a manager without `invoices` neither sees the row nor opens the
  // page, instead of being shown a row that leads to a refusal (QA B8.5).
  '/finances': 'invoices',
  '/expenses': 'expenses',
  '/insurances': 'insurances',
  '/agreements': 'agreements',
  '/reminders': 'reminders',
  '/reports': 'reports',
  // Insights (v2, northwind-only) deliberately INHERITS the 'reports' tab key.
  // Same reasoning as /fleet-health above: getTabKeyForRoute() returns null for
  // an unlisted route and canAccessRoute() treats null as ALLOWED, so omitting
  // this entry would expose the operator's entire P&L to every manager
  // regardless of their grants — the omission, not the entry, is the risk. A
  // dedicated key would also have to be mirrored into the hardcoded
  // ALLOWED_TAB_KEYS arrays in the update-manager-permissions and
  // admin-create-user edge functions and backfilled for every existing manager.
  // Anyone who may read the reports may read this; nobody new gains access.
  '/insights': 'reports',
  // The Drive247 referral programme page: the operator's code, their reward on
  // their own Drive247 bill, and who they referred — money between the operator
  // and Drive247, so it inherits the Subscription tab's key. Unmapped routes are
  // ALLOWED for every manager, so leaving this out would open the page to all.
  '/referrals': 'settings.subscription',
  // Creator Rewards: approved videos earn money off the Drive247 bill, so the
  // same key as Billing. Unmapped would open it to every manager.
  '/rewards': 'settings.subscription',
  // `/integrations` maps to the SAME key as the Settings > Integrations tab it
  // is a full-page version of. It was missing, and this table FAILS OPEN:
  // `getTabKeyForRoute` returning null makes `canAccessRoute` treat the route as
  // allowed, so every manager could reach the board that holds the Stripe,
  // Square, Twilio, Bonzah and BoldSign credentials regardless of their grant.
  // Only the canary renders that board today, which is the only reason this was
  // not already a live problem.
  '/integrations': 'settings.integrations',
  '/pl-dashboard': 'pl_dashboard',
  '/cms': 'cms',
  '/audit-logs': 'audit_logs',
  '/settings': 'settings',
  // Developer page — local-only, northwind-only (app/(dashboard)/dev). 'dev' is
  // deliberately NOT in TAB_KEYS: the edge functions that write
  // manager_permissions validate against their ALLOWED_TAB_KEYS, so no manager
  // can ever hold this grant, and canView('dev') is therefore false for every
  // manager. The entry has to exist all the same, because getTabKeyForRoute()
  // returns null for an unlisted route and canAccessRoute() treats null as
  // ALLOWED — an unmapped /dev would be open to every manager on the canary.
  // Non-manager roles are unaffected (canAccessRoute short-circuits to true for
  // them); the page's own canary-slug gate and its notFound() decide the rest.
  // That slug gate is now the ONLY one: the NODE_ENV and localhost gates were
  // removed on Sep 20 2026 so the developer tool could be reached on live, so
  // THIS ENTRY is load-bearing in production rather than in development only.
  '/dev': 'dev',
};

/**
 * Given a pathname, return the tab key it maps to.
 * Handles sub-routes like /rentals/new, /customers/[id], etc.
 */
export function getTabKeyForRoute(pathname: string): string | null {
  // Exact match first
  if (ROUTE_TO_TAB[pathname]) return ROUTE_TO_TAB[pathname];

  // Check prefix matches for nested routes
  for (const [route, tabKey] of Object.entries(ROUTE_TO_TAB)) {
    if (pathname.startsWith(route + '/')) return tabKey;
  }

  return null;
}

/**
 * Extra grants that also open a route, because that route REPLACED the screen
 * those grants were written for.
 *
 * On v2 the Settings → Payments tab is hidden (`lean-areas.ts`
 * SETTINGS_TAB_AREAS.payments) and `/integrations` is its only replacement —
 * it is where Stripe Connect onboarding lives. But the tab's grant is
 * `settings.payments` and the route's is `settings.integrations`, so a manager
 * given responsibility for payments and nothing else could reach NEITHER on a
 * v2 tenant: the tab is gone and the route is refused. They would have no way
 * to connect Stripe, which for a brand-new tenant means no way to take money.
 *
 * Widening the route rather than the grant keeps this to one rule and needs no
 * backfill: `settings.payments` is an EXISTING grant many managers already
 * hold, whereas minting a new key would have to be mirrored into the hardcoded
 * ALLOWED_TAB_KEYS arrays in `update-manager-permissions` and
 * `admin-create-user` and then backfilled for every current manager.
 *
 * This cannot widen v1 access: on v1 `/integrations` is not reachable at all
 * (its route gate is `serverIsV2('appearance')`), so the only managers this
 * affects are those on a v2 tenant, where the tab it substitutes for is hidden.
 */
export const ROUTE_ALSO_ALLOWED_BY: Record<string, readonly string[]> = {
  '/integrations': ['settings.payments'],
};

/**
 * Every grant that opens `pathname`: the primary mapping first, then any
 * substitute grants. `canAccessRoute` allows the route when the manager holds
 * ANY of them. Empty means the route is not permission-mapped at all — see the
 * FAILS OPEN note on `ROUTE_TO_TAB`.
 */
export function getTabKeysForRoute(pathname: string): string[] {
  const primary = getTabKeyForRoute(pathname);
  if (!primary) return [];

  const extras = Object.entries(ROUTE_ALSO_ALLOWED_BY)
    .filter(([route]) => pathname === route || pathname.startsWith(route + '/'))
    .flatMap(([, keys]) => keys);

  return [primary, ...extras.filter((k) => k !== primary)];
}

// Dashboard widget → required tab key mapping
export const WIDGET_TAB_REQUIREMENTS: Record<string, string | null> = {
  ActionItems: 'payments',
  CalendarWidget: 'rentals',
  FleetOverview: 'vehicles',
  BonzahBalanceWidget: 'payments',
  AIInsightsPanel: 'rentals',
  RecentActivity: null, // always shown
  SetupHub: null, // always shown
  GoLiveBanner: null, // always shown
};

// Settings tab value → settings sub-tab key mapping
// New granular tabs map back to existing DB permission keys (no migration needed)
export const SETTINGS_VALUE_TO_KEY: Record<string, string> = {
  // Business
  general: 'settings.general',
  locations: 'settings.locations',
  branding: 'settings.branding',
  // Booking Rules (all map to settings.rental)
  rental: 'settings.rental',
  requirements: 'settings.rental',
  duration: 'settings.rental',
  lockbox: 'settings.rental',
  // Pricing & Money
  pricing: 'settings.pricing',
  fees: 'settings.rental',
  preauth: 'settings.rental',
  'auto-extend': 'settings.rental',
  promos: 'settings.rental',
  extras: 'settings.extras',
  payments: 'settings.payments',
  // Finance Sync (Xero / Zoho Books) — Growth+ tier, mapped to its own key
  accounting: 'settings.accounting',
  // Communication
  reminders: 'settings.reminders',
  // Push reuses the notifications permission key — no new grant to backfill for
  // managers who already have it.
  push: 'settings.reminders',
  // v2 only: the Notifications page (Team emails and Push in one place). Same
  // key again, so a manager keeps exactly the access they had. Load-bearing:
  // an unmapped tab would fail OPEN in canViewSettings / canEditSettings.
  notifications: 'settings.reminders',
  templates: 'settings.templates',
  // Integrations (all map to settings.integrations)
  integrations: 'settings.integrations',
  messaging: 'settings.integrations',
  insurance: 'settings.integrations',
  // Load-bearing in the wrong direction: canViewSettings() fails OPEN for an
  // unmapped tab value, so omitting this line would expose the INSHUR ABI
  // credentials to every manager regardless of their granted permissions.
  inshur: 'settings.integrations',
  esign: 'settings.integrations',
  tesla: 'settings.integrations',
  blacklist: 'settings.integrations',
  // Account
  subscription: 'settings.subscription',
};
