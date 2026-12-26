/**
 * What the customer page shows, read from its address (feat-024 spec 10).
 *
 * Three tabs, and three windows that open over them. Both live in the URL, so a
 * refresh, a shared link and the tour all land in the same place:
 *
 *   /customers/<id>?tab=money                   the Money tab
 *   /customers/<id>?tab=money&section=activity  Activity, over the Money tab
 *
 * The page used to have eleven sections, each with its own `?section=` address
 * (and before that v1's `?tab=`). Every one of those addresses still opens the
 * place its content moved to, so an old link never lands somewhere wrong.
 *
 * Pure: no React and no `@/` imports, so the spec's test loads it as it is.
 */

import type { CustomerRecord, EditableColumn } from "./types";

export type CustomerTab = "details" | "rentals" | "money";
/** A window over the page. */
export type CustomerWindow = "verification" | "activity" | "status";
/** A folded part of the Details tab, opened by a link that asks for it. */
export type CustomerFold = "files" | "more";

export interface CustomerView {
  tab: CustomerTab;
  window: CustomerWindow | null;
  fold: CustomerFold | null;
}

export const CUSTOMER_TABS: readonly { id: CustomerTab; label: string }[] = [
  { id: "details", label: "Details" },
  { id: "rentals", label: "Rentals" },
  { id: "money", label: "Money" },
];

const isTab = (v: string | null | undefined): v is CustomerTab => CUSTOMER_TABS.some((t) => t.id === v);

/** Where each address goes: the new ones, the eleven old sections and v1's tabs. */
const PLACES: Record<string, Partial<CustomerView>> = {
  // windows and folds
  verification: { window: "verification" },
  activity: { window: "activity" },
  status: { window: "status" },
  files: { fold: "files" },
  more: { fold: "more" },
  // the old sections
  identity: {},
  licence: {},
  documents: { fold: "files" },
  account: { window: "status" },
  consent: { fold: "more" },
  reviews: { tab: "rentals" },
  fines: { tab: "money" },
  // v1's tabs
  payments: { tab: "money" },
  vehicles: { tab: "rentals" },
  "gig-driver": { fold: "more" },
};

/** The page's address, read. Anything unknown is the Details tab, never a blank page. */
export function readCustomerView(section: string | null | undefined, tab: string | null | undefined): CustomerView {
  const base: CustomerView = { tab: isTab(tab) ? tab : "details", window: null, fold: null };
  const asked = section || tab;
  if (!asked) return base;
  if (isTab(asked)) return { ...base, tab: asked };
  return { ...base, ...(Object.prototype.hasOwnProperty.call(PLACES, asked) ? PLACES[asked] : {}) };
}

export function customerHref(id: string, tab: CustomerTab, open?: CustomerWindow | CustomerFold | null): string {
  return `/customers/${id}?tab=${tab}${open ? `&section=${open}` : ""}`;
}

export type SetCustomer = (patch: Partial<Record<EditableColumn, string | boolean | null>>) => void;

/** What each tab is handed. */
export type TabProps = {
  c: CustomerRecord;
  /** Shows on screen at once, then saves. */
  set: SetCustomer;
  /** False for a viewer, and for a manager who may only look at Customers. */
  canEdit: boolean;
  currency: string;
};
