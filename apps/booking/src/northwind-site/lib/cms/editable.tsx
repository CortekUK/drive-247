import type { ElementType, ReactNode } from "react";

/**
 * Marks ONE piece of CMS-bound text so the portal's visual editor can find it.
 *
 * On the public site this is inert: it renders the same element it is asked
 * for, plus a `data-cms` attribute nobody reads. It carries no client
 * JavaScript and no styling, so wrapping a headline in it changes nothing a
 * visitor can see or a crawler can index.
 *
 * In edit mode — the site embedded in the portal with `?cms-edit=1` — the
 * overlay in `components/cms/edit-overlay.tsx` queries `[data-cms]`, makes
 * each one editable in place, and posts the new value back to the portal
 * keyed by this path. So the path IS the write address:
 *
 *   `home.home_hero.headline`            → cms page `home`, section
 *                                           `home_hero`, field `headline`
 *   `about.why_choose_us.items.2.title`  → third item's title in that list
 *   `contact.contact_info.phone.number`  → a nested field, as stored
 *
 * Two constraints keep this honest:
 *
 *   1. The element must contain ONLY the text of that field — no icon, no
 *      sibling copy — because its textContent is what gets written back.
 *   2. The path must name a real stored field, in the shape booking already
 *      parses. Nothing is flattened or renamed; the portal writes the same
 *      rows v1's forms write.
 *
 * `as` defaults to `span` so it can sit inside an `h1` or a `p` without
 * changing the block structure a stylesheet is keyed on.
 *
 * ── the `table:` prefix ───────────────────────────────────────────────────
 *
 * A handful of things on the page are rows in their own table rather than
 * fields in a section's JSON — the FAQ questions (`faqs`) and the customer
 * quotes (`testimonials`). Those carry `table:<table>.<row id>.<column>`, and
 * the portal writes them straight to the row. They have no `draft_content`
 * column to stage into, so such an edit is LIVE the moment it is made — the
 * same thing the portal's own FAQ and Reviews screens have always done. The
 * prefix is what tells the portal which of the two write paths to take, and it
 * is why a row id must never contain a dot.
 */
export function Editable({
  path,
  as: Tag = "span",
  className,
  placeholder,
  children,
}: {
  path: string;
  as?: ElementType;
  className?: string;
  /**
   * Shown, greyed, when the field is empty AND the page is in edit mode.
   *
   * Without it an operator cannot fill in a field that is blank: an empty node
   * collapses to nothing, so there is no target to click. See the `:empty`
   * rule in `globals.css`. Never rendered on the public site.
   */
  placeholder?: string;
  children: ReactNode;
}) {
  return (
    <Tag data-cms={path} data-cms-placeholder={placeholder} className={className}>
      {children}
    </Tag>
  );
}

/** What the editor says over an optional block that is empty. */
export const GHOST_NOTE = "Empty, so visitors do not see this. Write something to show it.";

/**
 * Marks an optional block the editor shows only so it can be filled in: the
 * live site leaves it out while it is empty. In the editor it is faded, and
 * hovering says why. Pass `editing && <is empty>`.
 */
export function cmsGhost(empty: boolean, note: string = GHOST_NOTE) {
  return empty ? { "data-cms-ghost": "", title: note } : {};
}

/**
 * Attributes for a section's root element, so the editor's rail can list the
 * page's sections by name and scroll to them.
 *
 *   <section {...cmsSection("home.home_hero", "Hero")}>
 */
export function cmsSection(id: string, label: string) {
  return { "data-cms-section": id, "data-cms-label": label } as const;
}

/**
 * Attributes for an IMAGE whose source is a CMS field.
 *
 * Text is edited in place because the operator can type into it. An image
 * cannot be typed into, so the overlay instead draws a "Change image" handle
 * over anything carrying `data-cms-image` and posts the path to the portal,
 * which owns the media library and the write. Same split of trust as the text
 * path: the site marks, the portal writes.
 *
 * `value` is the RAW stored value, not the rendered `src`. `next/image`
 * rewrites the latter into `/_next/image?url=…`, which is not something the
 * portal could show back to the operator or compare against the library.
 *
 *   <Image {...cmsImage("home.home_hero.hero_image", hero.hero_image)} … />
 *
 * `next/image` forwards unknown props to the underlying `<img>`, so this works
 * on both `Image` and a plain `img`.
 */
export function cmsImage(path: string, value: string) {
  return { "data-cms-image": path, "data-cms-image-src": value } as const;
}

/*
 * The controls below are drawn by the overlay in edit mode only. On the public
 * site they are plain data attributes nobody reads.
 */

/**
 * A "Hide" / "Show" handle. `path` names a boolean field; the overlay writes
 * the opposite of `hidden` to it. Used on whole sections and on single items
 * (a number, a built-in question).
 */
export function cmsHide(path: string, hidden: boolean, label = "section", corner?: "tl" | "tr" | "bottom") {
  return {
    "data-cms-hide": path,
    "data-cms-hidden": hidden ? "true" : "false",
    "data-cms-hide-label": label,
    ...(corner ? { "data-cms-corner": corner } : {}),
  } as const;
}

/**
 * A list the operator can add to and remove from.
 *
 * For a list stored in a section (`home.home_cta.trust_points`) `value` is the
 * WHOLE list as the page shows it, defaults included, and `template` is one new
 * row. The overlay builds the new list and writes it in one go, so the portal
 * never has to guess which defaults sat under a list it has not stored yet.
 *
 * For table rows (`table:testimonials`) there is no value: the portal inserts
 * or deletes the row itself.
 */
export function cmsList(
  path: string,
  noun: string,
  value?: unknown,
  template?: unknown,
  removeLabel?: string,
  /** Rows can be moved: "x" for a row of links, "y" for a column. Needs `value`. */
  move?: "x" | "y",
) {
  return {
    "data-cms-list": path,
    "data-cms-list-noun": noun,
    ...(removeLabel ? { "data-cms-list-remove": removeLabel } : {}),
    ...(move ? { "data-cms-list-move": move } : {}),
    ...(value === undefined ? {} : { "data-cms-list-value": JSON.stringify(value) }),
    ...(template === undefined ? {} : { "data-cms-list-template": JSON.stringify(template) }),
  } as const;
}

/**
 * One row of a `cmsList`: draws a remove handle. `key` is the row's index in a
 * stored list, or the row id for a table (`table:testimonials.<id>`).
 */
export function cmsItem(key: string | number, corner?: "tl" | "tr" | "bottom" | "side" | "below") {
  return { "data-cms-item": String(key), ...(corner ? { "data-cms-corner": corner } : {}) } as const;
}

/**
 * A row of cars the operator can reorder and hide. `path` is the section that
 * stores `car_order` (car ids, first to last) and `hidden_cars` (car ids). `order` is
 * every car in the row as it is shown now, hidden ones included.
 */
export function cmsCars(path: string, order: string[], hidden: string[]) {
  return {
    "data-cms-cars": path,
    "data-cms-cars-order": JSON.stringify(order),
    "data-cms-cars-hidden": JSON.stringify(hidden),
  } as const;
}

/** One car in a `cmsCars` row. */
export function cmsCar(id: string) {
  return { "data-cms-car": id } as const;
}

/**
 * A value picked from a short list by pressing a handle that steps through it
 * (a review's stars). `label` names it on the handle: "Stars: 4".
 */
export function cmsCycle(path: string, value: string | number, options: readonly (string | number)[], label: string) {
  return {
    "data-cms-cycle": path,
    "data-cms-cycle-value": String(value),
    "data-cms-cycle-options": JSON.stringify(options),
    "data-cms-cycle-label": label,
  } as const;
}

/** A link whose target the operator can change: `path` names the stored href. */
export function cmsLink(path: string, href: string) {
  return { "data-cms-link": path, "data-cms-link-href": href } as const;
}

/**
 * Formatted text (paragraphs, headings, lists) stored as HTML: the About
 * story, Privacy, Terms, a blog post. It is too rich to type into in place,
 * so the overlay draws an "Edit text" handle and the portal opens its text
 * editor. `html` is the stored value, handed to that editor as it is.
 */
/**
 * A button the portal acts on, like "Turn the blog on". Only actions the
 * portal knows are ever carried out; anything else is ignored there.
 */
export function cmsAction(action: string, label: string, corner?: "tl" | "tr" | "bottom") {
  return {
    "data-cms-action": action,
    "data-cms-action-label": label,
    ...(corner ? { "data-cms-corner": corner } : {}),
  } as const;
}

/** One field in a `cmsFields` form. */
export type CmsField = { path: string; label: string; value: string; placeholder?: string; long?: boolean };

/**
 * Several values that cannot be typed in place (an address in parts, a map
 * link, the hints inside form boxes). The overlay draws an "Edit <title>"
 * handle and the portal opens a small form with one box per field.
 */
export function cmsFields(title: string, fields: CmsField[]) {
  return { "data-cms-fields": JSON.stringify(fields), "data-cms-fields-title": title } as const;
}

export function cmsRich(path: string, html: string, label = "text") {
  return { "data-cms-rich": path, "data-cms-rich-value": html, "data-cms-rich-label": label } as const;
}
