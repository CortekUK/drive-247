"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

/**
 * The in-place editor. Mounted ONLY in edit mode (see `app/layout.tsx`), and
 * even then it does nothing until the portal that embedded us says hello.
 *
 * ── the contract with the portal ──────────────────────────────────────────
 *
 * The site never writes. It has no session, no service key, and no idea who
 * is looking at it. Everything it does is:
 *
 *   1. wait for a `cms:hello` from a parent window whose origin is a portal
 *      host (`*.portal.drive-247.com`, or `*.portal.localhost:*` in dev);
 *   2. report the page's sections — `[data-cms-section]` — so the portal can
 *      draw a rail;
 *   3. make every `[data-cms]` node editable in place, and post `cms:edit`
 *      with the path and the new text when one changes;
 *   4. draw a small handle over everything that cannot be typed into: an
 *      image (`cms:image-click`), a section or item that can be hidden, a list
 *      that can grow or shrink, a link (`cms:link-click`), a car that can move
 *      or hide. List and hide changes go back as `cms:edit` with the new
 *      value; table rows as `cms:row-add` / `cms:row-remove`. The portal owns
 *      every write;
 *   5. scroll to a section or refresh the server render when told to.
 *
 * The PORTAL owns the write: it is the thing with an authenticated session and
 * a tenant, and it already has a tenant-scoped write path. Keeping every write
 * on that side means edit mode adds no trust surface here — a stranger who
 * opens `?cms-edit=1` on the public URL sees the draft copy (which they could
 * read from PostgREST anyway; RLS is off on these tables) and can type into
 * boxes that post to a parent window that is not listening.
 *
 * ── why contentEditable and not a form ────────────────────────────────────
 *
 * Because the entire point is that there is no form. The operator sees the
 * page as their customer sees it and changes the words where they are. The
 * blast radius of contentEditable — pasted markup, nested elements — is
 * contained by writing back `textContent` only and by the rule in
 * `lib/cms/editable.tsx` that a marked node contains nothing but its field.
 */

const PORTAL_ORIGIN = /^https?:\/\/[a-z0-9-]+\.portal\.(drive-247\.com|localhost)(:\d+)?$/i;

type Inbound =
  | { type: "cms:hello" }
  | { type: "cms:scroll"; id: string }
  | { type: "cms:refresh" }
  | { type: "cms:focus"; path: string }
  /** Undo/redo of a typed text: put the words back at once, before the refresh lands. */
  | { type: "cms:set"; path: string; value: string }
  /** A value picked in a portal dialog for a field inside a movable list; saved here, with the whole list. */
  | { type: "cms:apply"; path: string; value: string };

export function CmsEditOverlay() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const parentOrigin = useRef<string | null>(null);

  useEffect(() => {
    if (window.parent === window) return; // not embedded — stay inert

    const post = (message: unknown) => {
      if (parentOrigin.current) window.parent.postMessage(message, parentOrigin.current);
    };

    // A real button on the page (`data-cms-button`) sends its action to the portal, with no frame drawn round it.
    const onButton = (event: MouseEvent) => {
      const button = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-cms-button]");
      if (!button) return;
      event.preventDefault();
      post({ type: "cms:action", action: button.dataset.cmsButton });
    };
    document.addEventListener("click", onButton);

    const reportSections = () => {
      const items = Array.from(document.querySelectorAll<HTMLElement>("[data-cms-section]")).map(
        (el) => ({
          id: el.dataset.cmsSection ?? "",
          label: el.dataset.cmsLabel ?? el.dataset.cmsSection ?? "",
          hidden:
            el.closest("[data-cms-hidden='true']") !== null ||
            el.querySelector(":scope > [data-cms-hidden='true']") !== null,
          top: Math.round(el.getBoundingClientRect().top + window.scrollY),
        }),
      );
      post({ type: "cms:sections", items });
    };

    /* ── make the marked nodes editable ─────────────────────────────────── */

    const armed = new WeakSet<HTMLElement>();
    const armText = () => {
      document.querySelectorAll<HTMLElement>("[data-cms]").forEach((el) => {
        if (armed.has(el)) return;
        armed.add(el);
        el.contentEditable = "plaintext-only";
        el.spellcheck = false;
        el.classList.add("cms-editable");

        // A link's text is editable too; clicking it must not navigate. The
        // same guard stops a host widget reacting — the FAQ question lives
        // inside the accordion's own <button>, and without this every click
        // into it would collapse the answer underneath.
        el.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
        });
        el.addEventListener("mousedown", (e) => e.stopPropagation());
        el.addEventListener("focus", () => post({ type: "cms:focused", path: el.dataset.cms }));
        el.addEventListener("keydown", (e) => {
          // Typing inside a <button> must not reach the button: Space would
          // otherwise activate it instead of inserting a space.
          e.stopPropagation();
          // Single-line by default: Enter commits. Shift+Enter is allowed only
          // where the field is genuinely multi-line (a textarea in the portal).
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            el.blur();
          }
          if (e.key === "Escape") {
            el.textContent = el.dataset.cmsOriginal ?? el.textContent;
            el.blur();
          }
        });
        // The browser "clicks" a button when Space is let go, so that is stopped too.
        el.addEventListener("keyup", (e) => {
          e.stopPropagation();
          if (e.key === " " && el.closest("button")) e.preventDefault();
        });
        el.addEventListener("focusin", () => {
          el.dataset.cmsOriginal = el.textContent ?? "";
        });
        el.addEventListener("blur", () => {
          const value = (el.textContent ?? "").replace(/ /g, " ");
          if (value === el.dataset.cmsOriginal) return;
          // `prev` is what the portal's Undo puts back.
          if (saveInList(el, el.dataset.cms ?? "", value)) return;
          post({ type: "cms:edit", path: el.dataset.cms, value, prev: el.dataset.cmsOriginal ?? "" });
        });
      });
    };

    /* ── the handles ────────────────────────────────────────────────────────
     *
     * Anything that cannot be typed into gets a small pill instead: an image
     * ("Change image"), a section or item that can be hidden, a list that can
     * grow, a row that can be removed, a link whose target can change, a car
     * that can move or hide. All of them live in ONE absolutely-positioned
     * layer on <body> rather than next to their element, for two reasons that
     * are both load-bearing here:
     *
     *  - several images are unreachable by a click where they are (under a
     *    card, `pointer-events-none`, a `fill` image behind a scrim). A handle
     *    in its own layer is reachable regardless;
     *  - React owns the page's DOM. Anything inserted INSIDE the tree is
     *    liable to be removed on the next server re-render.
     *
     * Frames are `pointer-events: none`; only the pills take clicks, so a
     * frame the size of a section never covers the text inside it.
     */

    const layer = document.createElement("div");
    layer.className = "cms-image-layer";
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);

    type Kind = "image" | "hide" | "list" | "item" | "link" | "car" | "cycle" | "rich" | "fields" | "action";
    type Handle = { el: HTMLElement; kind: Kind; frame: HTMLElement; group: HTMLElement; corner: "tl" | "tr" | "bottom" | "side" | "below" };
    let handles: Handle[] = [];
    let signature = "";

    const readJson = <T,>(raw: string | undefined, fallback: T): T => {
      try {
        return raw ? (JSON.parse(raw) as T) : fallback;
      } catch {
        return fallback;
      }
    };

    const pill = (label: string, onClick: () => void, variant: "solid" | "soft" | "danger" = "solid") => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `cms-image-btn cms-pill-${variant}`;
      button.textContent = label;
      button.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
      });
      return button;
    };

    /** The list this row belongs to, and where it sits in it. */
    const listOf = (el: HTMLElement) => el.closest<HTMLElement>("[data-cms-list]");

    /**
     * Movable lists (`data-cms-list-move`) are saved whole, through the
     * outermost movable list around them. A footer link sits in a list inside
     * a list of columns: writing just `columns.0.links.1.label` to a section
     * that was never saved would store a list with holes in it.
     */
    const setIn = (obj: unknown, keys: string[], value: unknown): unknown => {
      if (keys.length === 0) return value;
      const [head, ...rest] = keys;
      if (Array.isArray(obj)) {
        const copy = [...obj];
        copy[Number(head)] = setIn(copy[Number(head)], rest, value);
        return copy;
      }
      const base = obj && typeof obj === "object" ? { ...(obj as Record<string, unknown>) } : {};
      base[head] = setIn(base[head], rest, value);
      return base;
    };
    const outerList = (from: HTMLElement, path: string): HTMLElement | null => {
      let found: HTMLElement | null = null;
      for (let at = from.closest<HTMLElement>("[data-cms-list-move]"); at; at = at.parentElement?.closest<HTMLElement>("[data-cms-list-move]") ?? null) {
        const lp = at.dataset.cmsList ?? "";
        if (!lp.startsWith("table:") && (path === lp || path.startsWith(`${lp}.`))) found = at;
      }
      return found;
    };
    /** Writes `value` at `path` as part of the whole outer list. False when no movable list holds it. */
    const saveInList = (from: HTMLElement, path: string, value: unknown): boolean => {
      const outer = outerList(from, path);
      if (!outer) return false;
      const lp = outer.dataset.cmsList ?? "";
      const rows = readJson<unknown[]>(outer.dataset.cmsListValue, []);
      const rel = path === lp ? [] : path.slice(lp.length + 1).split(".");
      if (rel.length && /^\d+$/.test(rel[0]) && Number(rel[0]) >= rows.length) return false;
      const next = setIn(rows, rel, value) as unknown[];
      // Inner lists keep their own copy in step, for their next add or remove.
      outer.querySelectorAll<HTMLElement>("[data-cms-list-move]").forEach((inner) => {
        const ip = inner.dataset.cmsList ?? "";
        if (!ip.startsWith(`${lp}.`)) return;
        const keys = ip.slice(lp.length + 1).split(".");
        const sub = keys.reduce<unknown>((o, k) => (o == null ? o : (o as Record<string, unknown>)[k]), next);
        if (Array.isArray(sub)) inner.dataset.cmsListValue = JSON.stringify(sub);
      });
      outer.dataset.cmsListValue = JSON.stringify(next);
      post({ type: "cms:edit", path: lp, value: next, prev: rows });
      return true;
    };
    /** A list's new rows: through the outer list when it is movable, else at its own path. */
    const commitList = (list: HTMLElement, next: unknown[], prev: unknown[]) => {
      const path = list.dataset.cmsList ?? "";
      if (list.dataset.cmsListMove && saveInList(list, path, next)) return;
      list.dataset.cmsListValue = JSON.stringify(next);
      post({ type: "cms:edit", path, value: next, prev });
    };

    const buildPills = (el: HTMLElement, kind: Kind): HTMLElement[] => {
      switch (kind) {
        case "image":
          return [
            pill("Change image", () =>
              post({
                type: "cms:image-click",
                path: el.dataset.cmsImage,
                // The RAW stored value, not `img.src`: next/image rewrites that.
                src: el.dataset.cmsImageSrc ?? "",
                alt: el.getAttribute("alt") ?? "",
              }),
            ),
          ];
        case "hide": {
          const hidden = el.dataset.cmsHidden === "true";
          const noun = el.dataset.cmsHideLabel ?? "section";
          return [
            pill(hidden ? `Show ${noun}` : `Hide ${noun}`, () => {
              el.dataset.cmsHidden = hidden ? "false" : "true";
              post({ type: "cms:edit", path: el.dataset.cmsHide, value: !hidden, prev: hidden });
            }, hidden ? "solid" : "soft"),
          ];
        }
        case "list": {
          const path = el.dataset.cmsList ?? "";
          const noun = el.dataset.cmsListNoun ?? "item";
          return [
            pill(`+ Add ${noun}`, () => {
              if (path.startsWith("table:")) {
                post({ type: "cms:row-add", table: path.slice("table:".length) });
                return;
              }
              const rows = readJson<unknown[]>(el.dataset.cmsListValue, []);
              commitList(el, [...rows, readJson<unknown>(el.dataset.cmsListTemplate, "")], rows);
            }),
          ];
        }
        case "item": {
          const list = listOf(el);
          const path = list?.dataset.cmsList ?? "";
          const key = el.dataset.cmsItem ?? "";
          const remove = pill(list?.dataset.cmsListRemove ?? "Remove", () => {
            if (path.startsWith("table:")) {
              post({ type: "cms:row-remove", path: `${path}.${key}` });
              return;
            }
            if (!list) return;
            const rows = readJson<unknown[]>(list.dataset.cmsListValue, []);
            commitList(list, rows.filter((_, index) => String(index) !== key), rows);
          }, "danger");
          const link = el.dataset.cmsLink
            ? [
                pill("Change link", () =>
                  post({
                    type: "cms:link-click",
                    path: el.dataset.cmsLink,
                    href: el.dataset.cmsLinkHref ?? "",
                    label: (el.textContent ?? "").trim(),
                    inList: !!outerList(el, el.dataset.cmsLink ?? ""),
                  }),
                ),
              ]
            : [];
          const axis = list?.dataset.cmsListMove;
          if (!list || !axis) return [...link, remove];
          const move = (step: -1 | 1) => {
            const rows = readJson<unknown[]>(list.dataset.cmsListValue, []);
            const from = Number(key);
            const to = from + step;
            if (to < 0 || to >= rows.length) return;
            const next = [...rows];
            [next[from], next[to]] = [next[to], next[from]];
            commitList(list, next, rows);
          };
          return [
            pill(axis === "x" ? "‹" : "↑", () => move(-1), "soft"),
            pill(axis === "x" ? "›" : "↓", () => move(1), "soft"),
            ...link,
            remove,
          ];
        }
        case "link":
          return [
            pill("Change link", () =>
              post({
                type: "cms:link-click",
                path: el.dataset.cmsLink,
                href: el.dataset.cmsLinkHref ?? "",
                label: (el.textContent ?? "").trim(),
                inList: !!outerList(el, el.dataset.cmsLink ?? ""),
              }),
            ),
          ];
        case "rich":
          return [
            pill(`Edit ${el.dataset.cmsRichLabel ?? "text"}`, () =>
              post({ type: "cms:rich-click", path: el.dataset.cmsRich, html: el.dataset.cmsRichValue ?? "" }),
            ),
          ];
        case "action":
          return [
            pill(el.dataset.cmsActionLabel ?? "Do this", () => post({ type: "cms:action", action: el.dataset.cmsAction }), "solid"),
          ];
        case "fields":
          return [
            pill(`Edit ${el.dataset.cmsFieldsTitle ?? "details"}`, () =>
              post({
                type: "cms:fields-click",
                title: el.dataset.cmsFieldsTitle ?? "details",
                fields: readJson<unknown[]>(el.dataset.cmsFields, []),
              }),
            ),
          ];
        case "cycle": {
          const options = readJson<(string | number)[]>(el.dataset.cmsCycleOptions, []);
          const current = el.dataset.cmsCycleValue ?? "";
          const at = options.findIndex((option) => String(option) === current);
          const next = options[(at + 1) % Math.max(1, options.length)];
          return [
            pill(`${el.dataset.cmsCycleLabel ?? "Value"}: ${current}`, () => {
              if (next === undefined) return;
              el.dataset.cmsCycleValue = String(next);
              post({ type: "cms:edit", path: el.dataset.cmsCycle, value: next, prev: at >= 0 ? options[at] : current });
            }, "soft"),
          ];
        }
        case "car": {
          const row = el.closest<HTMLElement>("[data-cms-cars]");
          if (!row) return [];
          const id = el.dataset.cmsCar ?? "";
          const path = row.dataset.cmsCars ?? "";
          const hidden = readJson<string[]>(row.dataset.cmsCarsHidden, []).includes(id);
          const move = (step: -1 | 1) => {
            const order = readJson<string[]>(row.dataset.cmsCarsOrder, []);
            const before = [...order];
            const from = order.indexOf(id);
            const to = from + step;
            if (from < 0 || to < 0 || to >= order.length) return;
            [order[from], order[to]] = [order[to], order[from]];
            row.dataset.cmsCarsOrder = JSON.stringify(order);
            post({ type: "cms:edit", path: `${path}.car_order`, value: order, prev: before });
          };
          return [
            pill("‹", () => move(-1), "soft"),
            pill("›", () => move(1), "soft"),
            pill(hidden ? "Show car" : "Hide car", () => {
              const list = readJson<string[]>(row.dataset.cmsCarsHidden, []);
              const next = hidden ? list.filter((x) => x !== id) : [...list, id];
              row.dataset.cmsCarsHidden = JSON.stringify(next);
              post({ type: "cms:edit", path: `${path}.hidden_cars`, value: next, prev: list });
            }, hidden ? "solid" : "soft"),
          ];
        }
      }
    };

    const CORNER: Record<Kind, Handle["corner"]> = {
      image: "tl",
      hide: "tr",
      list: "bottom",
      item: "tr",
      link: "bottom",
      car: "tl",
      cycle: "side",
      rich: "tl",
      fields: "tl",
      action: "tr",
    };

    const SELECTORS: [Kind, string][] = [
      ["image", "[data-cms-image]"],
      ["hide", "[data-cms-hide]"],
      ["list", "[data-cms-list]"],
      ["item", "[data-cms-item]"],
      ["link", "[data-cms-link]"],
      ["car", "[data-cms-car]"],
      ["cycle", "[data-cms-cycle]"],
      ["rich", "[data-cms-rich]"],
      ["fields", "[data-cms-fields]"],
      ["action", "[data-cms-action]"],
    ];

    /** What the handles depend on, so they are rebuilt only when it changes. */
    const describe = (el: HTMLElement, kind: Kind) =>
      [
        kind,
        el.dataset.cmsImage ?? "",
        el.dataset.cmsHide ?? "",
        el.dataset.cmsHidden ?? "",
        el.dataset.cmsList ?? "",
        el.dataset.cmsItem ?? "",
        el.dataset.cmsLink ?? "",
        el.dataset.cmsCar ?? "",
        el.dataset.cmsCycleValue ?? "",
        el.dataset.cmsRichValue ?? "",
        el.dataset.cmsLinkHref ?? "",
        el.dataset.cmsFields ?? "",
        el.dataset.cmsAction ?? "",
        kind === "car" ? (el.closest<HTMLElement>("[data-cms-cars]")?.dataset.cmsCarsHidden ?? "") : "",
      ].join("|");

    const positionHandles = () => {
      // Pills pinned to the top of a tall section stay below the site's sticky header.
      const header = document.querySelector<HTMLElement>("header.sticky, header.fixed");
      const inset = Math.max(8, (header?.getBoundingClientRect().bottom ?? 0) + 8);
      // Frames and pills never reach past the screen's sides, so the editor never scrolls sideways
      // (a carousel's off-screen cars, a pill beside the last footer column on a phone).
      const vw = document.documentElement.clientWidth;
      for (const handle of handles) {
        const full = handle.el.getBoundingClientRect();
        const clipLeft = Math.max(0, full.left);
        const rect = { top: full.top, height: full.height, left: clipLeft, width: Math.max(0, Math.min(vw, full.right) - clipLeft) };
        const { frame, group } = handle;
        // Document coordinates: the layer has no positioned ancestor.
        frame.style.top = `${rect.top + window.scrollY}px`;
        frame.style.left = `${rect.left + window.scrollX}px`;
        frame.style.width = `${rect.width}px`;
        frame.style.height = `${rect.height}px`;
        // A marker inside a `hidden lg:block` wrapper still exists; skip it.
        frame.style.display = rect.width < 8 || rect.height < 8 ? "none" : "";

        // Keep the pills inside the viewport as well as the frame: several
        // images bleed past the page edge, and a section is taller than a screen.
        const width = group.offsetWidth || 120;
        if (handle.corner === "side") {
          // Beside a short element (a row of stars), so it covers nothing.
          group.style.left = `${rect.width + 8}px`;
          group.style.top = `${Math.round((rect.height - (group.offsetHeight || 23)) / 2)}px`;
        } else if (handle.corner === "below") {
          // Under the element, in the gap the page leaves for it in the editor.
          group.style.left = "0px";
          group.style.top = `${rect.height + 4}px`;
        } else if (handle.corner === "bottom") {
          group.style.left = `${Math.max(0, (rect.width - width) / 2)}px`;
          group.style.top = `${Math.max(0, rect.height - 14)}px`;
        } else {
          const top = Math.max(8, Math.min(Math.max(8, rect.height - 40), -rect.top + inset));
          const left =
            handle.corner === "tl"
              ? Math.max(8, Math.min(Math.max(8, rect.width - width - 8), -rect.left + 8))
              : Math.max(8, rect.width - width - 8);
          group.style.top = `${top}px`;
          group.style.left = `${left}px`;
        }
        const groupWidth = group.offsetWidth || 120;
        const maxLeft = vw - rect.left - groupWidth - 4;
        if ((parseFloat(group.style.left) || 0) > maxLeft) {
          if (handle.corner === "side") group.style.top = `${rect.height + 4}px`;
          group.style.left = `${Math.max(4 - rect.left, Math.min(maxLeft, handle.corner === "side" ? 0 : maxLeft))}px`;
        }
      }
    };

    const armHandles = () => {
      const found: { el: HTMLElement; kind: Kind }[] = [];
      for (const [kind, selector] of SELECTORS) {
        document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
          // The fleet row's marquee copy repeats every car; one set of handles is enough.
          if (el.closest("[inert]")) return;
          // A list row that is also a link gets one row of pills (the item's), not two that overlap.
          if (kind === "link" && el.hasAttribute("data-cms-item")) return;
          found.push({ el, kind });
        });
      }
      const next = found.map(({ el, kind }) => describe(el, kind)).join("\n");
      const sameElements =
        found.length === handles.length && found.every((f, i) => f.el === handles[i].el && f.kind === handles[i].kind);

      if (!sameElements || next !== signature) {
        signature = next;
        layer.replaceChildren();
        handles = found.map(({ el, kind }) => {
          const frame = document.createElement("div");
          frame.className = `cms-image-frame cms-frame-${kind}`;
          const group = document.createElement("div");
          group.className = "cms-pill-group";
          for (const button of buildPills(el, kind)) group.appendChild(button);
          frame.appendChild(group);
          layer.appendChild(frame);
          const corner = (el.dataset.cmsCorner as Handle["corner"] | undefined) ?? CORNER[kind];
          const handle: Handle = { el, kind, frame, group, corner };
          return handle;
        });
      }
      positionHandles();
    };

    /** Light up the handles of whatever the pointer is over (and its parents). */
    const onPointerOver = (event: PointerEvent) => {
      const target = event.target as Node | null;
      for (const handle of handles) {
        // An "Add" button shows across its whole section: an empty list has nothing to point at.
        // The stars button shows across its whole review card.
        const area =
          handle.kind === "list"
            ? (handle.el.closest("[data-cms-section]") ?? handle.el)
            : handle.kind === "cycle"
              ? (handle.el.closest("[data-cms-item]") ?? handle.el)
              : handle.el;
        const over = !!target && (area.contains(target) || handle.frame.contains(target));
        // Leaving: wait a moment, so the pointer can cross the gap to the buttons.
        const timer = leaveTimers.get(handle.frame);
        if (timer) clearTimeout(timer);
        leaveTimers.delete(handle.frame);
        if (over) handle.frame.classList.add("is-hover");
        else if (handle.frame.classList.contains("is-hover"))
          leaveTimers.set(handle.frame, setTimeout(() => handle.frame.classList.remove("is-hover"), 350));
      }
    };
    const leaveTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
    document.addEventListener("pointerover", onPointerOver);

    /**
     * A link in the editor must not take the frame to another page: the portal
     * would be editing a page it is no longer showing. Same-site links are
     * handed to the portal instead, which opens that page's editor (or says it
     * cannot be edited); anything else simply does nothing here.
     */
    const onLinkClick = (event: MouseEvent) => {
      if (!parentOrigin.current) return;
      const target = event.target as Element | null;
      // Text being edited inside a link handles its own click.
      if (!target?.closest || target.closest("[data-cms]")) return;
      const link = target.closest("a[href]") as HTMLAnchorElement | null;
      if (!link) return;
      event.preventDefault();
      event.stopPropagation();
      if (link.origin === location.origin) post({ type: "cms:navigate", href: link.pathname });
    };
    document.addEventListener("click", onLinkClick, true);

    const arm = () => {
      armText();
      armHandles();
    };

    /* ── listen to the portal ───────────────────────────────────────────── */

    const onMessage = (event: MessageEvent<Inbound>) => {
      if (!PORTAL_ORIGIN.test(event.origin)) return;
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;

      if (msg.type === "cms:hello") {
        parentOrigin.current = event.origin;
        document.documentElement.classList.add("cms-edit-mode");
        arm();
        reportSections();
        post({ type: "cms:ready", href: location.pathname });
        return;
      }
      if (!parentOrigin.current) return;

      if (msg.type === "cms:scroll") {
        document
          .querySelector<HTMLElement>(`[data-cms-section="${CSS.escape(msg.id)}"]`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (msg.type === "cms:set") {
        if (typeof msg.value !== "string") return;
        document.querySelectorAll<HTMLElement>(`[data-cms="${CSS.escape(msg.path)}"]`).forEach((el) => {
          if (document.activeElement !== el) el.textContent = msg.value;
        });
      } else if (msg.type === "cms:apply") {
        if (typeof msg.value !== "string" || typeof msg.path !== "string") return;
        const el = document.querySelector<HTMLElement>(`[data-cms-link="${CSS.escape(msg.path)}"]`);
        if (el) el.dataset.cmsLinkHref = msg.value;
        if (!el || !saveInList(el, msg.path, msg.value)) post({ type: "cms:edit", path: msg.path, value: msg.value });
      } else if (msg.type === "cms:focus") {
        document.querySelector<HTMLElement>(`[data-cms="${CSS.escape(msg.path)}"]`)?.focus();
      } else if (msg.type === "cms:refresh") {
        /*
          `router.refresh()` re-runs the SERVER tree, which is where every
          section's copy comes from — so a section edit lands with it alone.

          The FAQ questions and the customer quotes do not. They are table rows
          rendered by client components that hold them in React Query with a
          60-second staleTime, so a refresh hands them a new `seed` prop they
          ignore and the operator watches their own edit fail to appear. These
          two keys are invalidated by hand for that reason.

          Only these two. Invalidating the CMS page query would be actively
          wrong: the client fetch does not ask for `draft_content`, so it would
          replace the draft the operator is previewing with the LIVE copy.
        */
        void queryClient.invalidateQueries({ queryKey: ["faqs"] });
        void queryClient.invalidateQueries({ queryKey: ["testimonials"] });
        router.refresh();
      }
    };

    window.addEventListener("message", onMessage);

    // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y anywhere in the preview go to the portal's
    // Undo and Redo. A text being typed in stops its own keys (see armText), so
    // the browser's undo still works inside it.
    const onKeyDown = (e: KeyboardEvent) => {
      if (!parentOrigin.current || !(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      const target = e.target as HTMLElement | null;
      if (target?.isContentEditable || target?.closest("input, textarea, select")) return;
      e.preventDefault();
      post({ type: key === "y" || e.shiftKey ? "cms:redo" : "cms:undo" });
    };
    document.addEventListener("keydown", onKeyDown);
    // Nothing on the site sends while it is being edited, like the contact form.
    const onSubmit = (e: SubmitEvent) => e.preventDefault();
    document.addEventListener("submit", onSubmit, true);

    // An icon whose choice is editable: clicking it asks the portal for the
    // picker. Capture phase, so the icon's own button (a date cell) stays shut.
    const onIconClick = (e: MouseEvent) => {
      if (!parentOrigin.current) return;
      const icon = (e.target as Element | null)?.closest<SVGElement>("[data-cms-icon]");
      if (!icon) return;
      e.preventDefault();
      e.stopPropagation();
      post({
        type: "cms:icon-click",
        path: icon.dataset.cmsIcon,
        value: icon.dataset.cmsIconStored ?? "",
        shown: icon.dataset.cmsIconValue ?? "",
        fallback: icon.dataset.cmsIconDefault ?? "",
      });
    };
    document.addEventListener("click", onIconClick, true);

    // Re-arm after a server refresh swaps the DOM under us, and keep the rail's
    // offsets — and every image handle — honest as images load and shift the
    // layout.
    const observer = new MutationObserver(() => {
      if (!parentOrigin.current) return;
      // The handle layer lives on <body>, so building it is itself a mutation.
      // This settles rather than looping: the second pass finds the same set of
      // images, rebuilds nothing, and only re-reads positions.
      arm();
      reportSections();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-cms-hidden", "data-cms-list-value", "data-cms-cars-hidden", "data-cms-cycle-value"],
    });

    const onResize = () => {
      if (!parentOrigin.current) return;
      positionHandles();
      reportSections();
    };
    window.addEventListener("resize", onResize);
    // Fonts and images settle after paint and move everything below them.
    const settle = window.setInterval(() => {
      if (parentOrigin.current) positionHandles();
    }, 1000);

    // Announce ourselves so a portal that loaded first can hello us back.
    window.parent.postMessage({ type: "cms:embedded" }, "*");

    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("click", onIconClick, true);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("pointerover", onPointerOver);
      document.removeEventListener("click", onLinkClick, true);
      document.removeEventListener("click", onButton);
      window.clearInterval(settle);
      observer.disconnect();
      layer.remove();
    };
  }, [router, queryClient]);

  return null;
}
