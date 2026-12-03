"use client";

/**
 * Website Content — the visual editor.
 *
 * The page the operator is editing is the page their customers see: the v2
 * website itself, embedded in an iframe with `?cms-edit=1`. There is no form.
 * Every piece of CMS-bound text on that page carries its own address (see
 * v2/apps/web/src/lib/cms/editable.tsx); the site makes those nodes editable
 * in place and posts each change here; this component writes it as a DRAFT
 * (`cms_page_sections.draft_content`, which the public site never reads) and
 * asks the iframe to re-render. Publish moves the drafts into the live content.
 *
 * Why an iframe and not the section components rendered here: the portal is
 * React 18 on Tailwind 3, the site is React 19 on Tailwind 4. A preview built
 * from shared components would be a second copy of the design that drifts
 * from the first; the iframe IS the site, so it cannot drift.
 *
 * The split of trust is deliberate and worth keeping: the site never writes,
 * has no session, and only speaks to a parent on a portal origin. Every write
 * happens here, on the side that already has an authenticated, tenant-scoped
 * session.
 */

import { cmsEditorHref } from "@/lib/cms-editor-href";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Ellipsis,
  ExternalLink,
  History,
  Loader2,
  Monitor,
  Redo2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Undo2,
  UploadCloud,
  X,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui-v2/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui-v2/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui-v2/dropdown-menu";
import { CmsImagePicker, type ImageTarget } from "@/components/cms-v2/cms-image-picker";
import { CmsIconPicker, type IconTarget } from "./cms-icon-picker";
import { CmsLinkDialog, type LinkTarget } from "./cms-link-dialog";
import { CmsRichTextDialog, type RichTarget } from "./cms-rich-text-dialog";
import { CmsSeoPanel } from "@/components/cms-v2/cms-seo-panel";
import { CmsSiteLoading } from "@/components/cms-v2/cms-site-loading";
import { VersionHistoryDialog } from "@/components/website-content/version-history-dialog";
import { useTenant } from "@/contexts/TenantContext";
import { LOCKED_PUBLISHED_SLUG, useCMSPage, useCMSPages } from "@/hooks/use-cms-pages";
import { useCmsDraftWrite } from "@/hooks/use-cms-draft-write";
import { useCmsRowWrite } from "@/hooks/use-cms-row-write";
import { useRentalSettings } from "@/hooks/use-rental-settings";
import { NewPromoCodeDialog } from "@/components/settings-v2/new-promo-code-dialog";
import { CmsFieldsDialog, type CmsFieldTarget } from "./cms-fields-dialog";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { useToast } from "@/hooks/use-toast";
import { getSiteV2BaseUrl } from "@/lib/site-v2-url";
import { useCmsOutline } from "@/stores/cms-outline-store";
import { useCardForPublish } from "@/hooks/use-card-for-publish";

/** Where each CMS page renders on the v2 site. `reviews` is /reviews here (v1 served it at /testimonials). */
export const SITE_V2_PATHS: Record<string, string> = {
  home: "/",
  about: "/about",
  fleet: "/fleet",
  reviews: "/reviews",
  promotions: "/promotions",
  contact: "/contact",
  privacy: "/privacy",
  terms: "/terms",
  blog: "/blog",
};

type SectionInfo = { id: string; label: string; top: number; hidden?: boolean };

/** One change, for Undo and Redo. */
type Change = { path: string; before: unknown; after: unknown };
const HISTORY_LIMIT = 100;

/** The site path a link in the preview points at -> the CMS page that edits it. */
const SLUG_FOR_PATH: Record<string, string> = Object.fromEntries(
  Object.entries(SITE_V2_PATHS).map(([slug, path]) => [path, slug])
);

/**
 * Values the site may hand back for a write. Text for a typed edit; a switch,
 * a number or a short list for a handle. Anything else, or anything large, is
 * not something the overlay ever sends, so it is dropped.
 */
function acceptable(value: unknown): boolean {
  if (typeof value === "string" || typeof value === "boolean" || typeof value === "number") return true;
  if (Array.isArray(value) || (value && typeof value === "object")) {
    try {
      return JSON.stringify(value).length <= 20_000;
    } catch {
      return false;
    }
  }
  return false;
}

export function CmsVisualEditor({
  slug,
  onShowFields,
}: {
  slug: string;
  /** Only offered when the page cannot be edited in place (the old site). */
  onShowFields: () => void;
}) {
  const router = useRouter();
  const { tenant } = useTenant();
  const { toast } = useToast();
  const { data: page } = useCMSPage(slug);
  const { unpublishPage, isUnpublishing } = useCMSPages();
  const { canEdit } = useManagerPermissions();
  const readOnly = !canEdit("cms");
  const { pendingSections, writeDraft, publish, isPublishing, discard, isDiscarding } =
    useCmsDraftWrite(slug);
  // feat-021: a booking site on hold until a card is added ("Opening soon").
  const { held: siteHeld, ensureCard } = useCardForPublish();
  /**
   * The FAQ questions and the customer quotes are rows in their own tables and
   * have no draft column, so they take a different write — see
   * `use-cms-row-write.ts`. Same preview, same click, different destination.
   */
  const { writeRow, addRow, removeRow, hidePromoCode } = useCmsRowWrite();
  const { updateSettings: updateRentalSettings } = useRentalSettings();

  const frame = useRef<HTMLIFrameElement | null>(null);
  const stallTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The page's outline is drawn by the SIDEBAR, nested under the page you are
  // editing, so it lives in a store rather than in this component's state —
  // see stores/cms-outline-store.ts.
  const { setSections, setActiveId, setDirtyIds, setPick, clear } = useCmsOutline();
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(0);
  /**
   * The iframe loaded but never said hello. That is what the OLD site looks
   * like from here (it has no edit mode), so say so, and offer the field
   * editor, rather than spinning.
   */
  const [stalled, setStalled] = useState(false);
  /** Which image the operator pressed "Change image" on, or null. */
  const [imageTarget, setImageTarget] = useState<ImageTarget | null>(null);
  const [iconTarget, setIconTarget] = useState<IconTarget | null>(null);
  const [richTarget, setRichTarget] = useState<RichTarget | null>(null);
  const [linkTarget, setLinkTarget] = useState<LinkTarget | null>(null);
  /** The review or question waiting for "Remove" to be confirmed. */
  const [removing, setRemoving] = useState<string | null>(null);
  const [newPromoOpen, setNewPromoOpen] = useState(false);
  // The promo code the Edit button on its card opened; null for a new code.
  const [editPromoId, setEditPromoId] = useState<string | null>(null);
  const [fieldsTarget, setFieldsTarget] = useState<CmsFieldTarget | null>(null);
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [seoOpen, setSeoOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  /** Reviews and questions save straight to the site; say so once. */
  const toldLiveRows = useRef(false);
  /**
   * Undo and Redo. Each change remembers the value it replaced (the site sends
   * it as `prev`), so Undo writes that back and Redo writes the change again.
   * Adding or removing a review or question is not in here: those ask first.
   */
  const history = useRef<{ past: Change[]; future: Change[] }>({ past: [], future: [] });
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  const siteBase = getSiteV2BaseUrl(tenant?.slug);
  const sitePath = SITE_V2_PATHS[slug] ?? "/";
  // The Blog editor can open one post in the preview, to edit its words in place.
  const [postPath, setPostPath] = useState<string | null>(null);
  useEffect(() => setPostPath(null), [slug]);
  const src = siteBase ? `${siteBase}${postPath ?? sitePath}?cms-edit=1` : "";
  const siteOrigin = useMemo(() => (siteBase ? new URL(siteBase).origin : ""), [siteBase]);
  // The slug, tidied, until the page row arrives ("terms-and-conditions" -> "Terms and conditions").
  const pageName = page?.name ?? slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, " ");

  const post = useCallback(
    (message: unknown) => {
      if (siteOrigin) frame.current?.contentWindow?.postMessage(message, siteOrigin);
    },
    [siteOrigin]
  );

  // Re-render the iframe's server tree after a burst of edits settles — one
  // refresh per pause, not one per keystroke.
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRefresh = useCallback(
    (delay = 500) => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => post({ type: "cms:refresh" }), delay);
    },
    [post]
  );

  const hello = useCallback(() => {
    // A viewer-only manager gets the preview but never the editable nodes.
    if (!readOnly) post({ type: "cms:hello" });
  }, [post, readOnly]);

  /**
   * Start counting only once the iframe has actually LOADED: a cold dev
   * server's first compile is not a stall. What this state is for is the OLD
   * site, which loads promptly and then never answers.
   */
  const startStallTimer = useCallback(() => {
    if (stallTimer.current) clearTimeout(stallTimer.current);
    stallTimer.current = setTimeout(() => setStalled(true), 6000);
  }, []);

  /** Run one write, with the "Saving" state and a refresh of the preview after. */
  const track = useCallback(
    async (work: () => Promise<unknown>, refreshDelay = 500) => {
      setSaving((n) => n + 1);
      try {
        await work();
        scheduleRefresh(refreshDelay);
      } finally {
        setSaving((n) => n - 1);
      }
    },
    [scheduleRefresh]
  );

  const record = useCallback((change: Change) => {
    if (JSON.stringify(change.before) === JSON.stringify(change.after)) return;
    const h = history.current;
    h.past = [...h.past, change].slice(-HISTORY_LIMIT);
    h.future = [];
    rerender();
  }, []);

  const clearHistory = useCallback(() => {
    history.current = { past: [], future: [] };
    rerender();
  }, []);

  /** Put one value back, the same way the edit itself was saved. */
  const apply = useCallback(
    (path: string, value: unknown) => {
      // Text shows at once; the preview refresh confirms it a moment later.
      if (typeof value === "string") post({ type: "cms:set", path, value });
      return track(() => (path.startsWith("table:") ? writeRow({ path, value }) : writeDraft({ path, value })), 0);
    },
    [post, track, writeRow, writeDraft]
  );

  const undo = useCallback(() => {
    const h = history.current;
    const change = h.past[h.past.length - 1];
    if (!change || readOnly) return;
    h.past = h.past.slice(0, -1);
    h.future = [...h.future, change];
    rerender();
    void apply(change.path, change.before);
  }, [apply, readOnly]);

  const redo = useCallback(() => {
    const h = history.current;
    const change = h.future[h.future.length - 1];
    if (!change || readOnly) return;
    h.future = h.future.slice(0, -1);
    h.past = [...h.past, change];
    rerender();
    void apply(change.path, change.after);
  }, [apply, readOnly]);

  // Each page has its own history.
  useEffect(() => clearHistory(), [slug, clearHistory]);

  // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y in the portal (the preview forwards its own).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || seoOpen) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      const target = e.target as HTMLElement | null;
      if (target?.isContentEditable || target?.closest("input, textarea, select, [role=dialog]")) return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo, seoOpen]);

  const tellLiveRows = useCallback(() => {
    if (toldLiveRows.current) return;
    toldLiveRows.current = true;
    toast({
      title: "Saved to your website",
      description: "Reviews and questions go live as soon as you change them. Everything else waits for Publish.",
    });
  }, [toast]);

  /** A dialog's save: table rows are written live and the preview refreshed; everything else is a draft. */
  const saveFromDialog = useCallback(
    (path: string, value: unknown, prev: unknown) =>
      track(async () => {
        if (path.startsWith("table:")) {
          tellLiveRows();
          await writeRow({ path, value });
          scheduleRefresh(0);
          return;
        }
        return writeDraft({ path, value, prev });
      }, 0),
    [track, tellLiveRows, writeRow, scheduleRefresh, writeDraft]
  );


  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (!siteOrigin || event.origin !== siteOrigin) return;
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;

      switch (msg.type) {
        case "cms:embedded":
          hello();
          break;
        case "cms:ready":
          if (stallTimer.current) clearTimeout(stallTimer.current);
          setStalled(false);
          setReady(true);
          break;
        case "cms:sections":
          setSections(
            (Array.isArray(msg.items) ? msg.items : []).map((i: SectionInfo) => ({
              id: i.id,
              label: i.label,
              hidden: i.hidden === true,
            }))
          );
          break;
        case "cms:focused": {
          const path = String(msg.path ?? "");
          // A table row belongs to no section, so it must not move the rail's
          // highlight to a section named "table:faqs".
          if (path.startsWith("table:")) break;
          const [p, s] = path.split(".");
          if (p && s) setActiveId(`${p}.${s}`);
          break;
        }
        case "cms:edit": {
          if (readOnly || typeof msg.path !== "string" || !acceptable(msg.value)) return;
          const path = msg.path;
          const value = msg.value;
          const prev = "prev" in msg && acceptable(msg.prev) ? msg.prev : undefined;
          if (prev !== undefined) record({ path, before: prev, after: value });
          await track(() => {
            if (path.startsWith("table:")) {
              tellLiveRows();
              return writeRow({ path, value });
            }
            return writeDraft({ path, value, prev });
          }, typeof value === "string" ? 500 : 0);
          break;
        }
        case "cms:row-add": {
          if (readOnly || typeof msg.table !== "string") return;
          const table = msg.table;
          // A promo code is made in the same dialog as Settings, Promo codes.
          if (table === "promocodes") {
            setEditPromoId(null);
            setNewPromoOpen(true);
            return;
          }
          // A post is written in the post editor, where it stays a draft until it is published.
          if (table === "blog_posts") {
            router.push("/cms/blog/new");
            return;
          }
          await track(() => addRow({ table }), 0);
          tellLiveRows();
          break;
        }
        case "cms:row-remove": {
          if (readOnly || typeof msg.path !== "string") return;
          // Taking a promo code off the website only unticks it; the code still works at checkout.
          if (msg.path.startsWith("table:promocodes.")) {
            const id = msg.path.slice("table:promocodes.".length);
            await track(() => hidePromoCode(id), 0);
            scheduleRefresh(0);
            return;
          }
          setRemoving(msg.path);
          break;
        }
        case "cms:image-click": {
          if (readOnly || typeof msg.path !== "string") return;
          setImageTarget({
            path: msg.path,
            src: String(msg.src ?? ""),
            alt: typeof msg.alt === "string" ? msg.alt : undefined,
          });
          break;
        }
        case "cms:action": {
          if (msg.action === "blog-list") {
            router.push("/cms/blog");
            break;
          }
          if (msg.action === "blog-new") {
            router.push("/cms/blog/new");
            break;
          }
          const editPost = /^edit-post:([0-9a-f-]{36})$/i.exec(String(msg.action ?? ""));
          if (editPost) {
            router.push(`/cms/blog/${editPost[1]}`);
            break;
          }
          const open = /^open-post:([a-z0-9-]+)$/i.exec(String(msg.action ?? ""));
          if (open) {
            setPostPath(`/blog/${open[1]}`);
            break;
          }
          const draft = /^post-draft:([0-9a-f-]{36})$/i.exec(String(msg.action ?? ""));
          if (draft && !readOnly) {
            await saveFromDialog(`table:blog_posts.${draft[1]}.status`, "draft", "published");
            toast({ title: "Moved to drafts", description: "Visitors no longer see it. Publish it again from All posts." });
            break;
          }
          if (msg.action === "blog-back") {
            setPostPath(null);
            break;
          }
          if (readOnly) return;
          const promo = /^promo-edit:([0-9a-f-]{36})$/i.exec(String(msg.action ?? ""));
          if (promo) {
            setEditPromoId(promo[1]);
            setNewPromoOpen(true);
            break;
          }
          // The blog switch is the same one as Website settings, Show blog. It is live, not a draft.
          if (msg.action === "blog-on" || msg.action === "blog-off") {
            const on = msg.action === "blog-on";
            await track(() => updateRentalSettings({ blog_enabled: on } as never), 0);
            toast({ title: on ? "Blog turned on" : "Blog turned off", description: on ? "Published posts show on your website." : "Visitors no longer see your blog." });
            scheduleRefresh(0);
          }
          break;
        }
        case "cms:fields-click": {
          if (readOnly || !Array.isArray(msg.fields)) return;
          const fields = (msg.fields as any[])
            .filter((f) => f && typeof f.path === "string" && typeof f.label === "string")
            .map((f) => ({
              path: f.path as string,
              label: f.label as string,
              value: typeof f.value === "string" ? f.value : "",
              placeholder: typeof f.placeholder === "string" ? f.placeholder : undefined,
              long: f.long === true,
            }));
          if (fields.length) setFieldsTarget({ title: String(msg.title ?? "details"), fields });
          break;
        }
        case "cms:rich-click": {
          if (readOnly || typeof msg.path !== "string") return;
          setRichTarget({ path: msg.path, html: typeof msg.html === "string" ? msg.html : "" });
          break;
        }
        case "cms:link-click": {
          if (readOnly || typeof msg.path !== "string") return;
          setLinkTarget({
            path: msg.path,
            href: typeof msg.href === "string" ? msg.href : "",
            label: typeof msg.label === "string" ? msg.label : "",
            inList: msg.inList === true,
          });
          break;
        }
        case "cms:icon-click": {
          if (readOnly || typeof msg.path !== "string") return;
          setIconTarget({
            path: msg.path,
            value: typeof msg.value === "string" ? msg.value : "",
            fallback: typeof msg.fallback === "string" ? msg.fallback : "",
          });
          break;
        }
        case "cms:undo":
          undo();
          break;
        case "cms:redo":
          redo();
          break;
        case "cms:navigate": {
          const href = String(msg.href ?? "");
          if (slug === "blog" && /^\/blog(\/[a-z0-9-]+)?$/i.test(href)) {
            setPostPath(href === "/blog" ? null : href);
            break;
          }
          const target = SLUG_FOR_PATH[href];
          if (target && target !== slug) router.push(cmsEditorHref(target));
          else if (!target)
            toast({ title: "Not a page you edit here", description: "That link opens part of the booking flow." });
          break;
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [
    siteOrigin,
    hello,
    writeDraft,
    writeRow,
    addRow,
    hidePromoCode,
    updateRentalSettings,
    scheduleRefresh,
    saveFromDialog,
    readOnly,
    track,
    tellLiveRows,
    record,
    undo,
    redo,
    setSections,
    setActiveId,
    router,
    slug,
    toast,
  ]);

  /**
   * Hand the sidebar the ability to jump to a section, and take the outline
   * down when this editor goes away — a stale list under a page nobody is
   * editing would scroll an iframe that no longer exists.
   */
  useEffect(() => {
    setPick((id: string) => {
      setActiveId(id);
      post({ type: "cms:scroll", id });
    });
    return () => clear();
  }, [setPick, setActiveId, post, clear]);

  /** Which sections carry an unpublished edit, for the sidebar's dots. */
  useEffect(() => {
    setDirtyIds(pendingSections.map((p: any) => `${p.page?.slug}.${p.section_key}`));
  }, [pendingSections, setDirtyIds]);

  const live = page?.status === "published";
  const locked = slug === LOCKED_PUBLISHED_SLUG;
  const pending = pendingSections.length;
  const busy = isPublishing || isDiscarding || saving > 0;

  if (!src) {
    return <div className="p-10 text-sm text-muted-foreground md:pt-8">No website address for this tenant.</div>;
  }

  return (
    /* Fills the viewport under the 50px top bar, less main's 16px bottom padding. */
    <div className="flex h-[calc(100dvh-1rem)] min-h-[600px] flex-col md:h-[calc(100dvh-66px)] max-md:h-auto max-md:min-h-[480px] max-md:flex-1">
      {/* ── top bar ─────────────────────────────────────────────────────────
          Left: what this page is and where it stands. Right, in the order they
          are used: how to look at it (desktop / phone), SEO, the page menu,
          then the two actions on the changes, Discard and Publish, kept
          together and last. On a phone the title takes the first line. */}
      <div className="flex items-center gap-3 px-5 py-3 md:pt-[26px] max-sm:flex-wrap max-sm:gap-x-1.5 max-sm:gap-y-2.5 max-sm:px-0 max-sm:pt-1">
        <div className="min-w-0 flex-1 max-sm:basis-full">
          <h1 className="truncate font-heading text-[17px] font-medium leading-tight">{pageName}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {/* feat-021: a site on hold (no card yet) says so before anything else. */}
            {siteHeld ? (
              <span
                className="inline-flex h-6 items-center gap-1.5 rounded-full bg-warning/10 px-2.5 text-[11.5px] font-medium text-warning"
                title="Your website goes live when you add a card"
              >
                <span className="size-1.5 rounded-full bg-warning" />
                Opening soon: goes live when you add a card
              </span>
            ) : (
              <StatusChip live={live} locked={locked} />
            )}
            <ChangesChip saving={saving > 0} pending={pending} live={live} ready={ready} />
          </div>
        </div>

        {/* Desktop / phone. Pointless on a phone, which is already the phone view. */}
        <div className="flex rounded-full bg-muted p-0.5 max-md:hidden" role="radiogroup" aria-label="Preview size">
          {(
            [
              ["desktop", Monitor, "Desktop view"],
              ["phone", Smartphone, "Phone view"],
            ] as const
          ).map(([value, Icon, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={device === value}
              aria-label={label}
              title={label}
              onClick={() => setDevice(value)}
              className={cn(
                "flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors",
                device === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-3.5" />
            </button>
          ))}
        </div>

        <Button variant="outline" size="sm" onClick={() => setSeoOpen(true)}>
          <Search className="size-3.5" />
          SEO
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="Page options">
              <Ellipsis className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuItem asChild>
              <a href={src.replace("?cms-edit=1", "")} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" />
                Open on your website
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setHistoryOpen(true)}>
              <History className="size-3.5" />
              Earlier versions
            </DropdownMenuItem>
            {!readOnly && live && !locked ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  disabled={isUnpublishing}
                  onSelect={() => page?.id && unpublishPage(page.id)}
                >
                  <X className="size-3.5" />
                  Unpublish page
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>

        {!readOnly && (
          <div className="flex items-center gap-1.5 max-sm:ml-auto sm:border-l sm:border-foreground/10 sm:pl-3">
            <div className="flex items-center">
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground"
                disabled={history.current.past.length === 0}
                onClick={undo}
                aria-label="Undo"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground"
                disabled={history.current.future.length === 0}
                onClick={redo}
                aria-label="Redo"
                title="Redo (Ctrl+Shift+Z)"
              >
                <Redo2 className="size-4" />
              </Button>
            </div>
            {pending > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                disabled={busy}
                onClick={() => setDiscardOpen(true)}
              >
                <RotateCcw className="size-3.5" />
                Discard
              </Button>
            ) : null}
            {/* Always there: disabled-and-present says "nothing to publish". */}
            <Button
              size="sm"
              disabled={busy || (live && pending === 0 && !siteHeld)}
              onClick={async () => {
                // feat-021: a site on hold (no card yet) needs the card first;
                // once it is added, this same click publishes.
                if (!(await ensureCard())) return;
                if (!live || pending > 0) await publish();
                post({ type: "cms:refresh" });
              }}
            >
              {isPublishing ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : live && pending === 0 && !siteHeld ? (
                <Check className="size-3.5" />
              ) : (
                <UploadCloud className="size-3.5" />
              )}
              {siteHeld ? "Publish your site" : !live ? "Publish page" : pending > 0 ? "Publish changes" : "Published"}
            </Button>
          </div>
        )}
      </div>

      {/* ── the page ───────────────────────────────────────────────────── */}
      <div className="flex min-h-0 flex-1">
        <div
          className={cn(
            "relative min-w-0 flex-1 bg-muted/30",
            device === "phone" && "flex justify-center overflow-hidden pt-4"
          )}
        >
          {!ready && !stalled && <CmsSiteLoading pageName={pageName} phone={device === "phone"} />}
          {!ready && stalled && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 px-8 text-center">
              <p className="text-sm font-medium">This page can't be edited in place yet</p>
              <p className="max-w-md text-[13px] text-muted-foreground">
                Your website is still on the previous design, which has no in-page editing. You can
                edit every section with the field editor instead.
              </p>
              <Button size="sm" onClick={onShowFields}>
                <SlidersHorizontal className="size-3.5" />
                Edit with fields
              </Button>
            </div>
          )}
          <iframe
            ref={frame}
            src={src}
            title={`${pageName}, live preview`}
            onLoad={() => {
              hello();
              startStallTimer();
            }}
            data-keep-light
            className={cn(
              "border-0 bg-white transition-[opacity,width] duration-300",
              device === "phone"
                ? "h-full w-[390px] max-w-full rounded-t-[28px] shadow-xl ring-1 ring-foreground/10"
                : "size-full",
              !ready && "opacity-0"
            )}
          />
        </div>
      </div>

      {/*
        Outside the iframe, because it is the PORTAL that has the media library
        and the session. The site only ever said which picture was pressed.
      */}
      <CmsImagePicker
        target={imageTarget}
        onClose={() => setImageTarget(null)}
        onPick={async (url) => {
          if (!imageTarget) return;
          const path = imageTarget.path;
          record({ path, before: imageTarget.src, after: url });
          // Immediately, not on the debounce: the operator is looking at the picture.
          await saveFromDialog(path, url, imageTarget.src);
        }}
      />

      <CmsRichTextDialog
        target={richTarget}
        onClose={() => setRichTarget(null)}
        onSave={(html) => {
          if (!richTarget) return;
          const { path, html: before } = richTarget;
          record({ path, before, after: html });
          void saveFromDialog(path, html, before);
        }}
      />

      <CmsFieldsDialog
        target={fieldsTarget}
        onClose={() => setFieldsTarget(null)}
        onSave={(changes) => {
          for (const { path, before, after } of changes) {
            record({ path, before, after });
            void saveFromDialog(path, after, before);
          }
        }}
      />

      <NewPromoCodeDialog
        open={newPromoOpen}
        onOpenChange={setNewPromoOpen}
        defaultShowOnSite
        editId={editPromoId}
        onCreated={() => scheduleRefresh(0)}
      />

      <CmsLinkDialog
        target={linkTarget}
        onClose={() => setLinkTarget(null)}
        onSave={(href) => {
          if (!linkTarget) return;
          const { path, href: before } = linkTarget;
          // A menu or footer link: the site saves it with its whole list, and sends it back as an edit.
          if (linkTarget.inList) {
            post({ type: "cms:apply", path, value: href });
            return;
          }
          record({ path, before, after: href });
          void saveFromDialog(path, href, before);
        }}
      />

      <CmsIconPicker
        target={iconTarget}
        onClose={() => setIconTarget(null)}
        onPick={(name) => {
          if (!iconTarget || name === iconTarget.value) return;
          const { path, value: before } = iconTarget;
          record({ path, before, after: name });
          void saveFromDialog(path, name, before);
        }}
      />

      <CmsSeoPanel
        open={seoOpen}
        onOpenChange={setSeoOpen}
        slug={slug}
        pageName={pageName}
        pagePath={sitePath}
        readOnly={readOnly}
      />

      <VersionHistoryDialog open={historyOpen} onOpenChange={setHistoryOpen} pageSlug={slug} />

      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {removing?.startsWith("table:faqs")
                ? "Remove this question?"
                : removing?.startsWith("table:blog_posts")
                  ? "Delete this post?"
                  : "Remove this review?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              It comes off your website straight away. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const path = removing;
                setRemoving(null);
                if (path) void track(() => removeRow({ path }), 0);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard your changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Everything you changed since the last publish goes back to what is on your website now.
              Reviews and questions are not affected, they were saved as you made them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                await discard();
                // The changes Undo would step through are gone.
                clearHistory();
                post({ type: "cms:refresh" });
              }}
            >
              Discard changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** "Live" once the page is published; nothing before that. */
function StatusChip({ live, locked }: { live: boolean; locked: boolean }) {
  if (!live) return null;
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium",
        live ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"
      )}
      title={locked ? "Your home page is always published" : "Visitors see your published version"}
    >
      <span className={cn("size-1.5 rounded-full", live ? "bg-success" : "border border-muted-foreground/50")} />
      Live
    </span>
  );
}

/**
 * Where the operator's changes are. There is no Save button (typing is the
 * save), so this chip is how they know their words are safe, and whether the
 * website already has them.
 */
function ChangesChip({
  saving,
  pending,
  live,
  ready,
}: {
  saving: boolean;
  pending: number;
  live: boolean;
  ready: boolean;
}) {
  if (saving) {
    return (
      <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-muted px-2.5 text-[11.5px] text-muted-foreground">
        <Loader2 className="size-3 animate-spin" />
        Saving
      </span>
    );
  }
  if (pending > 0) {
    return (
      <span
        className="inline-flex h-6 items-center gap-1.5 rounded-full bg-warning/10 px-2.5 text-[11.5px] font-medium text-warning"
        title="Saved, but visitors will not see it until you publish"
      >
        <span className="size-1.5 rounded-full bg-warning" />
        Unpublished changes
        <span className="rounded-full bg-warning/15 px-1.5 tabular-nums">{pending}</span>
      </span>
    );
  }
  if (!ready) return null;
  return (
    <span className="inline-flex h-6 items-center px-1 text-[11.5px] text-muted-foreground">
      {live ? "Up to date. Click any text to edit it" : "Click any text to edit it"}
    </span>
  );
}
