/**
 * What the car page shows, read from its address (feat-022 spec 06).
 *
 * Three tabs, and small windows that open over them. Both live in the URL, so a
 * refresh, a shared link and the tour all land in the same place:
 *
 *   /vehicles/<id>?tab=money                   the Money tab
 *   /vehicles/<id>?tab=money&section=activity  Activity, over the Money tab
 *
 * The page used to have nine sections, each with its own `?section=` address
 * (and before that v1's `?tab=`). Every one of those addresses still opens the
 * place its content moved to, so an old link never lands somewhere wrong.
 *
 * Pure: no React and no `@/` imports, so the spec's test loads it as it is.
 */

export type VehicleTab = "details" | "bookings" | "money";
/** A window over the page. */
export type VehicleWindow = "status" | "activity" | "block" | "pause" | "retire";
/** A folded part of the Details tab, opened by a link that asks for it. */
export type VehicleFold = "extras" | "service" | "google";

export interface VehicleView {
  tab: VehicleTab;
  window: VehicleWindow | null;
  fold: VehicleFold | null;
}

export const VEHICLE_TABS: readonly { id: VehicleTab; label: string }[] = [
  { id: "details", label: "Details" },
  { id: "bookings", label: "Bookings" },
  { id: "money", label: "Money" },
];

const isTab = (v: string | null | undefined): v is VehicleTab => VEHICLE_TABS.some((t) => t.id === v);

/** Where each address goes: the new ones, the nine old sections and v1's tabs. */
const PLACES: Record<string, Partial<VehicleView>> = {
  // windows and folds
  status: { window: "status" },
  activity: { window: "activity" },
  block: { tab: "bookings", window: "block" },
  pause: { tab: "bookings", window: "pause" },
  retire: { window: "retire" },
  extras: { fold: "extras" },
  service: { fold: "service" },
  google: { fold: "google" },
  // the old sections
  vehicle: {},
  rates: {},
  addons: { fold: "extras" },
  availability: { tab: "bookings" },
  pickup: {},
  upkeep: { fold: "service" },
  keys: { fold: "service" },
  listing: { window: "status" },
  // v1's tabs
  pl: { tab: "money" },
  expenses: { tab: "money" },
  files: { fold: "service" },
};

/** The page's address, read. Anything unknown is the Details tab, never a blank page. */
export function readVehicleView(section: string | null | undefined, tab: string | null | undefined): VehicleView {
  const base: VehicleView = { tab: isTab(tab) ? tab : "details", window: null, fold: null };
  const asked = section || tab;
  if (!asked) return base;
  if (isTab(asked)) return { ...base, tab: asked };
  return { ...base, ...(Object.prototype.hasOwnProperty.call(PLACES, asked) ? PLACES[asked] : {}) };
}

export function vehicleHref(id: string, tab: VehicleTab, open?: VehicleWindow | VehicleFold | null): string {
  return `/vehicles/${id}?tab=${tab}${open ? `&section=${open}` : ""}`;
}

/** What an Edit window holds. These open from a button on the page, not from the address. */
export type EditKind = "price" | "miles" | "car" | "pickup" | "dates" | "service" | "log" | "keys" | "cost";
