"use client";

/*
 * SHARED with the customer portal. Moved from
 * apps/portal/src/components/shared/list-table-v2.tsx, which re-exports it and
 * keeps the pieces that must stay operator-side: LIST_CLASSES / LIST_TONES
 * (list-table-v2.test.tsx keeps them word for word in step with the rentals
 * list), LIST_ROW_ACTION and ListFooter (it draws the operator's Button). The
 * kit reads the same strings in the shared `v2-*` colours (list-styles.ts;
 * shared-list-styles.test.ts proves them equal), which fall back to the shadcn
 * colours outside `.v2-theme`.
 */

/**
 * The v2 list table: the rentals list's table, as parts every v2 list uses.
 *
 * The rentals list (`rentals-v2/rentals-list-v2.tsx`) is the reference. Its
 * table is a card whose body scrolls inside itself with the scrollbar hidden,
 * under a sticky, blurred header of small uppercase column names. Headings and
 * cells read left, and only money reads right. The row's identifier is weighted
 * and everything else is plain text; status is coloured TEXT, never a pill; the
 * whole row opens the record; and there is no pager. Rows arrive 25 at a time
 * as the operator scrolls, with one quiet line under the card saying how much
 * of the set is on screen. The order is the page's own (newest added first):
 * columns do not sort.
 *
 * Every v2 list builds its table from these parts so the lists cannot drift
 * apart. The class strings are exported, and `list-table-v2.test.tsx` checks the
 * rentals list still uses the same ones, so a change on either side fails.
 *
 * v2 only. A shared v1 page mounts these inside its `useV2("chrome")` branch;
 * every other tenant keeps the page's own table and pager.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react";
import { Card, CardContent } from "./card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table";
import { cn } from "./cn";
import { scrollportFill } from "./scrollport";
import { V2_LIST_CLASSES, V2_LIST_TONES, type V2ListTone } from "./list-styles";

/** Rows on first paint, and rows each fill adds. The rentals list's figure. */
export const LIST_ROWS_PER_FILL = 25;

/**
 * Where a table sits. `card` (every list's default) is the ui-v2 Card, as the
 * rentals list draws it. `settings` is for a short table inside a settings
 * page (holidays, promo codes, extras): the flat panel `SettingsPanel` draws,
 * so the table matches the panels around it.
 *
 * Why settings tables need their own: the ui-v2 Card pads 24px above and below
 * its body (`py-[var(--card-spacing)]`), and the list body has no padding of
 * its own, so a short table showed a blank 24px band over its header and under
 * its last row, inside a rounded, shadowed card that sat beside flat, bordered
 * panels. The settings surface drops both.
 *
 * NOT in `LIST_CLASSES`: those strings are kept in lockstep with the rentals
 * list, which has no settings surface. Never add `text-card-foreground` here:
 * the v2 theme repaints any div carrying both it and `border` as a shadowed
 * card with a transparent border (`v2-theme.css`, "Card").
 */
export type ListSurface = "card" | "settings";

/**
 * A list inside a settings page.
 *
 * Flush, not a card: the settings panels lost their box so every label starts
 * on the page's own left edge, and a bordered table sitting in that column put
 * its first column 13px further right than the heading above it (the card's
 * border plus the cell's `px-3`). The team lead asked for the table to start on
 * the same letter as its heading (Sep 24), so the surface carries no border or
 * fill and the outer cells give up their side padding; the inner ones keep
 * theirs, which is what still separates the columns.
 */
export const LIST_SETTINGS_SURFACE =
  "overflow-hidden text-sm [&_td:first-child]:pl-0 [&_th:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:last-child]:pr-0";

export interface ProgressiveRows<T> {
  /** The rows to render: the first `LIST_ROWS_PER_FILL × fills` of the set. */
  visible: T[];
  total: number;
  hasMore: boolean;
  showMore: () => void;
  scrollRootRef: RefObject<HTMLDivElement>;
  /** A callback ref, so the observer starts whenever the sentinel mounts. */
  sentinelRef: (node: HTMLDivElement | null) => void;
}

/**
 * Infinite scroll over rows the page already holds in memory: growing the list
 * is a bigger slice, with no new query.
 *
 * `resetKey` must change whenever the result set does (search, filters, sort,
 * tenant) and ONLY then. It is compared as a string rather than keyed off the
 * rows array because that array is a new object on every background refetch,
 * and resetting on it would snap an operator at row 300 back to row 25.
 *
 * The reset happens during render, not in an effect, so a narrowed set never
 * paints once with the old grown count (which would leave the sentinel inside
 * its margin and fire a fill against rows about to be discarded).
 */
export function useProgressiveRows<T>(rows: readonly T[], resetKey: string): ProgressiveRows<T> {
  const [visibleCount, setVisibleCount] = useState(LIST_ROWS_PER_FILL);
  const [lastResetKey, setLastResetKey] = useState(resetKey);
  if (resetKey !== lastResetKey) {
    setLastResetKey(resetKey);
    setVisibleCount(LIST_ROWS_PER_FILL);
  }

  const hasMore = visibleCount < rows.length;
  const showMore = useCallback(() => setVisibleCount((count) => count + LIST_ROWS_PER_FILL), []);

  // The body scrolls INSIDE the card, so the observer roots on that container:
  // with the viewport as root the sentinel is clipped by the card long before
  // it reaches the viewport. `rootMargin` buys ~300px of lead inside the box.
  const scrollRootRef = useRef<HTMLDivElement>(null);

  // The sentinel is held in STATE through a callback ref, not in a ref object.
  // A page calls this hook above its `if (isLoading) return`, so rows can arrive
  // while the skeleton is still up: `hasMore` turns true with no sentinel in the
  // DOM, the effect bails, and when the table then mounts nothing it depends on
  // has changed, so it never ran again and the list sat at 25 rows. Vehicles hit
  // it whenever its list query landed before its P&L query. With the node in
  // state, the table mounting is itself the change that starts the observer.
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sentinel || !hasMore || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) showMore();
      },
      // A box that does not scroll (a phone list, which scrolls down with the
      // page) is no root at all: the sentinel would always sit inside it and
      // every row would load at once. The viewport is the root then.
      { root: scrollsItself(scrollRootRef.current) ? scrollRootRef.current : null, rootMargin: "300px 0px", threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
    // Re-armed on every fill: if the sentinel is still inside the margin after
    // a fill, the next one follows at once. That is what keeps a fast flick
    // from outrunning the list and fills a tall viewport on first paint.
  }, [sentinel, hasMore, visibleCount, showMore]);

  // A new result set starts at its first row. Without this the box kept its
  // scroll offset: 75 rows deep, a new search dropped back to 25 rows and the
  // browser clamped the offset to the bottom of those, so the top matches of
  // the new search opened scrolled out of sight. Skipped on first mount.
  const mounted = useRef(false);
  useLayoutEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (scrollRootRef.current) scrollRootRef.current.scrollTop = 0;
  }, [lastResetKey]);

  return {
    visible: rows.slice(0, visibleCount),
    total: rows.length,
    hasMore,
    showMore,
    scrollRootRef,
    sentinelRef: setSentinel,
  };
}

/** Whether a list's box scrolls down by itself, or its rows scroll with the page (a phone). */
export function scrollsItself(el: HTMLElement | null): boolean {
  if (!el || typeof getComputedStyle !== "function") return false;
  // The height cap, not `overflowY`: a box that only scrolls sideways reports
  // `auto` for both.
  return getComputedStyle(el).maxHeight !== "none";
}

/** Tailwind's `md`. Below it a list keeps the fixed 520px box. */
const FILL_VIEWPORT_MEDIA = "(min-width: 768px)";

/** The shortest a window-filling list gets, however little room is left under its top. */
export const LIST_FILL_MIN_HEIGHT = 320;

/**
 * How far the page runs on below `el`, in px: everything after it in each
 * ancestor (the card's bottom padding, the count line, the gaps) plus each
 * ancestor's bottom padding and border, up to and including `<main>`.
 *
 * Read from the elements AFTER `el` rather than from an ancestor's own bottom
 * edge. `<main>` and the layout above it are stretched to at least the window,
 * so their bottom edge on a short page is the window's, and taking the space
 * down to it would count the empty gap under a short table, cap the table at
 * its current height and keep it there as rows arrived. Siblings that sit
 * beside `el` rather than under it (a flex row), are out of flow, or are hidden
 * are skipped.
 */
function spaceBelow(el: HTMLElement): number {
  let below = 0;
  let node: HTMLElement = el;
  let parent = node.parentElement;
  while (parent && parent !== document.body) {
    const nodeBottom = node.getBoundingClientRect().bottom;
    let lowest = nodeBottom;
    for (let sibling = node.nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
      const style = window.getComputedStyle(sibling);
      if (style.display === "none" || style.position === "fixed" || style.position === "absolute") continue;
      const rect = sibling.getBoundingClientRect();
      if (rect.top >= nodeBottom - 1) lowest = Math.max(lowest, rect.bottom);
    }
    const parentStyle = window.getComputedStyle(parent);
    below +=
      lowest -
      nodeBottom +
      (parseFloat(parentStyle.paddingBottom) || 0) +
      (parseFloat(parentStyle.borderBottomWidth) || 0);
    if (parent.tagName === "MAIN") break;
    node = parent;
    parent = node.parentElement;
  }
  return below;
}

/**
 * The height cap, in px, that makes a list's scroll box fill the room below
 * where it starts, with the lines under it still on screen; `undefined` below
 * `md` or while `enabled` is false, which leaves the box's 520px class in force.
 *
 * MEASURED, not `calc(100vh - Npx)`: the page above a list (header, overview
 * card, a banner, the Trax panel narrowing the column) is a different height on
 * every page and changes while the page is open, and a hardcoded offset is
 * wrong for all of them.
 *
 * MEASURED AGAINST THE SCROLLPORT, not the window (Sep 23 2026). Under v2 the
 * page scrolls inside `<main>`, not the document — see `lib/scrollport.ts`.
 * `scrollportFill` takes the box's top from the scrollport's CONTENT origin, so
 * the cap does not move as the page scrolls, and its height from the scrollport
 * rather than `window.innerHeight`; under v1, with no scrollport, it returns the
 * old window numbers unchanged. Left on `window.scrollY` the top would have slid
 * with every scroll (that value is always 0 once the window stops scrolling) and
 * a re-measure taken mid-page would have grown the list. It never depends on the
 * box's own height, so applying it cannot feed back into the next measurement.
 * It is re-measured when the window resizes and when any ancestor changes size
 * (content above growing, rows arriving). Never below LIST_FILL_MIN_HEIGHT, so
 * a short window still shows a usable list and the page scrolls instead.
 *
 * Nothing is measured or observed below `md`: the width is watched on its own,
 * and the measuring effect only arms once it is wide.
 *
 * `enabled` must turn true in the render that mounts the element `ref` points
 * at: the measurement runs in a layout effect keyed on it, so a box that mounts
 * later with `enabled` already true is never measured.
 */
export function useViewportFillCap(ref: RefObject<HTMLElement | null>, enabled: boolean): number | undefined {
  const [wide, setWide] = useState(false);
  const [cap, setCap] = useState<number | undefined>(undefined);

  useLayoutEffect(() => {
    if (!enabled || typeof window === "undefined" || typeof window.matchMedia !== "function") {
      setWide(false);
      return;
    }
    const media = window.matchMedia(FILL_VIEWPORT_MEDIA);
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener?.("change", sync);
    return () => media.removeEventListener?.("change", sync);
  }, [enabled]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!enabled || !wide || !el) {
      setCap(undefined);
      return;
    }
    const measure = () => {
      const { top, height } = scrollportFill(el);
      setCap(Math.max(LIST_FILL_MIN_HEIGHT, Math.floor(height - top - spaceBelow(el))));
    };
    measure();

    window.addEventListener("resize", measure);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => measure());
      for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
        observer.observe(node);
      }
    }
    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [ref, enabled, wide]);

  return cap;
}

type RowsShell = Pick<ProgressiveRows<unknown>, "scrollRootRef" | "sentinelRef" | "hasMore">;

/**
 * For `phoneCards`: gives every body cell its column's name as `data-label`,
 * read from the header row by position, so the phone layout can print it.
 * Re-run whenever rows or headings change (rows arrive as the list scrolls).
 * Attributes only: React does not own `data-label`, so it never fights this.
 */
function usePhoneCardLabels(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!enabled || !root || typeof MutationObserver === "undefined") return;
    const sync = () => {
      // Screen-reader-only text is not a heading the eye sees: an actions
      // column headed `<span class="sr-only">Actions</span>` stays unlabelled,
      // so its ⋯ goes to the card's corner instead of a labelled row.
      const heads = Array.from(root.querySelectorAll("thead tr:first-child > th")).map((th) => {
        const copy = th.cloneNode(true) as HTMLElement;
        copy.querySelectorAll(".sr-only").forEach((el) => el.remove());
        return (copy.textContent ?? "").trim();
      });
      root.querySelectorAll("tbody tr").forEach((tr) => {
        let col = 0;
        Array.from(tr.children).forEach((td) => {
          const label = heads[col] ?? "";
          if (td.getAttribute("data-label") !== label) td.setAttribute("data-label", label);
          col += Number((td as HTMLTableCellElement).colSpan) || 1;
        });
      });
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(root, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, [ref, enabled]);
}

/**
 * The card, its scrolling body (the observer's root), the table and the "more
 * coming" bars.
 *
 * ui-v2's `Table` wraps the `<table>` in its own `overflow-x-auto` div. An
 * overflow box is a scroll container, so the sticky header pinned to THAT div,
 * which never scrolls vertically, and scrolled away with the rows. It also put
 * a native horizontal scrollbar under the rows whenever the table was wider
 * than the card. The scroll root's classes turn that wrapper's overflow off, so
 * the card body alone scrolls both ways, with its scrollbar hidden.
 */
export function ListTable({
  rows,
  minWidth = "min-w-[720px]",
  fillViewport = false,
  surface = "card",
  phoneCards = false,
  phoneScroll = false,
  children,
}: {
  rows: RowsShell;
  /** Below this the table scrolls sideways instead of crushing its columns. */
  minWidth?: string;
  /**
   * From `md` up, cap the body at the room left in the window under the table
   * (see `useViewportFillCap`) instead of 520px, and keep a scroll that reaches
   * the last row from moving the page. For a page whose list is the screen
   * (vehicles, customers; rentals does the same in its own copy).
   */
  fillViewport?: boolean;
  /** `settings` for a table on a settings page; see `ListSurface`. Leave it off everywhere else. */
  surface?: ListSurface;
  /**
   * Below `md`, each row as a compact block instead of a sideways-scrolling
   * table: the first cell on top, every other cell under it with its column's
   * name as a small label (`data-label`, copied from the header here), and the
   * rows scrolling with the page rather than inside a 520px box. The layout
   * itself is the host app's CSS, keyed on `data-phone-cards`. Off by default,
   * so an app that does not style it keeps the table.
   */
  phoneCards?: boolean;
  /**
   * Below `md` the table stays a table that scrolls sideways, and its rows
   * scroll down with the page instead of inside a 520px box. The rule is the
   * host app's CSS, keyed on `data-phone-scroll` (the operator portal's; the
   * customer portal uses `phoneCards`). Off by default.
   */
  phoneScroll?: boolean;
  children: ReactNode;
}) {
  // ListTable only renders with its table, so the scroll root is mounted by
  // the time the hook's layout effect first runs.
  const fillCap = useViewportFillCap(rows.scrollRootRef, fillViewport);
  usePhoneCardLabels(rows.scrollRootRef, phoneCards);
  const body = (
    <CardContent
      ref={rows.scrollRootRef}
      data-phone-cards={phoneCards ? "" : undefined}
      data-phone-scroll={phoneScroll ? "" : undefined}
      className={cn(V2_LIST_CLASSES.scrollRoot, fillViewport && V2_LIST_CLASSES.fillViewport)}
      style={fillCap !== undefined ? { maxHeight: fillCap } : undefined}
    >
      {/* `table-fixed`: columns keep their declared widths instead of auto
          layout handing every spare pixel to the one unsized column. */}
      <Table className={cn(minWidth, "table-fixed")}>{children}</Table>

      {/* The sentinel, inside the scroll container after the last row. The
          bars read as "more coming" on a slow frame; `aria-hidden` because
          the footer line says the same thing in words. With `phoneScroll` it
          is as wide as the table: at the box's own width it left the view once
          the table was swiped sideways, and no more rows arrived. */}
      {rows.hasMore && (
        <div ref={rows.sentinelRef} aria-hidden="true" className={cn("space-y-3 px-4 py-4", phoneScroll && minWidth)}>
          {[0, 1].map((row) => (
            <div key={row} className={cn("flex items-center gap-4", phoneScroll && "sticky left-4 w-fit")}>
              <div className="h-3 w-20 animate-pulse rounded-full bg-v2-muted" />
              <div className="h-3 w-28 animate-pulse rounded-full bg-v2-muted" />
              <div className="h-3 w-16 animate-pulse rounded-full bg-v2-muted" />
              <div className="h-3 w-24 animate-pulse rounded-full bg-v2-muted" />
            </div>
          ))}
        </div>
      )}
    </CardContent>
  );
  if (surface === "settings") {
    return (
      <div data-list-surface="settings" className={LIST_SETTINGS_SURFACE}>
        {body}
      </div>
    );
  }
  return <Card>{body}</Card>;
}

/** Sticky while the body scrolls: nearly opaque, blurred behind. */
export function ListTableHeader({ children }: { children: ReactNode }) {
  return (
    <TableHeader className={V2_LIST_CLASSES.header}>
      <TableRow className={V2_LIST_CLASSES.headerRow}>{children}</TableRow>
    </TableHeader>
  );
}

/**
 * A column name. Pass `className` for its width (`w-[20%]`), or `text-right`
 * for a money column or the trailing actions column — the only two that leave
 * the left edge.
 *
 * Plain text, never a sort control: every v2 list shows its rows newest added
 * first and the operator cannot re-order them (team lead, Sep 2026). No button,
 * no arrow, no `aria-sort`.
 */
export function ListHead({
  className,
  children,
  ...props
}: Omit<ComponentProps<"th">, "children"> & {
  children?: ReactNode;
}) {
  return (
    <TableHead className={cn(V2_LIST_CLASSES.head, className)} {...props}>
      {children}
    </TableHead>
  );
}

export const ListBody = TableBody;

/** A body row. `onOpen` makes the whole row open the record. */
export function ListRow({
  className,
  onOpen,
  ...props
}: ComponentProps<"tr"> & { onOpen?: () => void }) {
  const handleClick = onOpen
    ? () => {
        // Letting go of a drag-select inside the row fires a click on the row.
        // That is someone copying an email or a registration, not asking to
        // open the record.
        if (typeof window !== "undefined" && window.getSelection()?.toString()) return;
        onOpen();
      }
    : undefined;
  return <TableRow className={cn(onOpen && "cursor-pointer", className)} onClick={handleClick} {...props} />;
}

export function ListCell({ className, ...props }: ComponentProps<"td">) {
  return <TableCell className={cn(V2_LIST_CLASSES.cell, className)} {...props} />;
}

export function ListStatusText({ tone, children }: { tone: V2ListTone; children: ReactNode }) {
  return <span className={cn("text-sm font-medium", V2_LIST_TONES[tone])}>{children}</span>;
}

/** Secondary facts beside a value: one quiet, uncoloured treatment for all of them. */
export function ListMetaChip({ children }: { children: ReactNode }) {
  return <span className={V2_LIST_CLASSES.metaChip}>{children}</span>;
}

