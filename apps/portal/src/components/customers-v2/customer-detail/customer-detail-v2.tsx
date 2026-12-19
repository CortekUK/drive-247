"use client";

/**
 * The customer record — the v2 customer detail screen.
 *
 * Gated to the `northwind` canary by `useV2("customers")`; the other tenants
 * keep the 1,955-line v1 page byte for byte. See `lib/v2.ts` and V2_PLAN §2.
 *
 * ── the idea ────────────────────────────────────────────────────────────────
 *
 * A customer record ALREADY EXISTS, so there is no Save and no Submit: an edit
 * applies on the keystroke. Anything PRODUCED from the record — a verification
 * verdict, a written summary — notices when the record moves underneath it,
 * says so in amber, shows exactly what changed, and offers both ways out. Amber
 * means exactly one thing here: an output is behind its inputs. It is an
 * ordinary Tuesday, never an error. A block is red, and never amber.
 *
 * ── the three columns, and why one of them is missing from this file ────────
 *
 * The playground prototype was a full-screen page with no app chrome, so it
 * drew all three columns itself: section rail, panel, overview. The real route
 * sits inside `(dashboard)/layout.tsx`, which already renders a sidebar — so
 * drawing a third column here stacked two sidebars side by side, which is what
 * the first pass of this screen did.
 *
 * The section rail therefore REPLACES the app sidebar rather than joining it,
 * in `shared/layout/app-sidebar-v2.tsx`. That file already does exactly this
 * for Settings (`isSettingsPage`) and for the rental control centre
 * (`isRentalDetailPage`); customers is the third. This file draws the two
 * columns that are left.
 *
 * ── how the rail and this file agree ────────────────────────────────────────
 *
 * They share nothing. No context, no store, no props — they are siblings in the
 * tree and could not pass anything to each other without a provider wrapping
 * the whole dashboard. What they share instead is:
 *
 *   the URL     `?section=money` — both read it with `useSearchParams`
 *   the list    `sections.ts` — both import SECTIONS, so neither owns it
 *   the data    `useCustomerRow` — same query key, so one fetch, one cache
 *
 * ── each column states a fact exactly once ──────────────────────────────────
 *
 *   RAIL (the sidebar)  where am I, where can I go. No state at all.
 *   MIDDLE (here)       the section you are working in.
 *   RIGHT               the conclusion: can this person be handed keys, and
 *                       what is stopping it. No section can answer that alone —
 *                       Verification does not know the balance, Account does
 *                       not know the licence expired last week — so it gets a
 *                       column rather than being restated on every section.
 */

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui-v2/button";
import { useCustomerDetailV2 } from "./use-customer-detail-v2";
import { SECTIONS, readSectionFrom, sectionGroupsFor, sectionHref, type SectionId, type SectionProps } from "./sections";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { SectionIdentity } from "./section-identity";
import { SectionLicence } from "./section-licence";
import { SectionDocuments } from "./section-documents";
import { SectionVerification } from "./section-verification";
import { SectionAccount } from "./section-account";
import { SectionConsent } from "./section-consent";
import { SectionRentals } from "./section-rentals";
import { SectionMoney } from "./section-money";
import { SectionFines } from "./section-fines";
import { SectionReviews } from "./section-reviews";
import { SectionActivity } from "./section-activity";
import { OverviewRail, customerRailTabs } from "./overview-rail";
import { ContextColumn, DOCK_CLEARANCE, RecordDock, RecordDockNav, contextTabPanels, useWiderThan } from "@/components/ui-v2/record-dock";
import { EmptyHint, Panel, expiryOf, fmtDate } from "./kit";
import type { Drift } from "./kit";
import type { CustomerRecord } from "./types";
import { AutoSkeleton } from "@/components/skeleton-v2/auto-skeleton";
import { useSkeletonLoading } from "@/hooks/use-skeleton-loading";
import { skeletonFaker, skeletonRows } from "@/lib/skeleton-data";

/**
 * A placeholder customer for the skeleton: drawn through the real sections and
 * the overview while the record loads, so the bones are the loaded screen's
 * own shape. Only the lengths are ever seen. It has no blocks, rejection or
 * expired licence, so no alert strip claims space the real record may not use.
 * The id is swapped for the real one at render, so a section's own query (the
 * documents, the gig proofs) asks about the right customer from the start.
 */
const SKELETON_RECORD: CustomerRecord = (() => {
  const f = skeletonFaker(0);
  return {
    id: "skeleton",
    createdAt: f.date(120),
    identity: {
      name: f.text(2, 2),
      email: `${f.word(6, 9)}@${f.word(5, 7)}.com`,
      phone: "(555) 555-0100",
      dob: f.date(12000).slice(0, 10),
      street: f.text(3, 3),
      city: f.word(5, 9),
      state: "CA",
      zip: "90210",
      timezone: "America/Los_Angeles",
      customerType: "Individual",
      companyName: "",
      companyRegistration: "",
      profilePhotoUrl: null,
      nok: { name: f.text(2, 2), relationship: f.word(5, 7), phone: "(555) 555-0101", email: "", address: "" },
    },
    licence: {
      number: f.word(8, 10),
      state: "CA",
      idNumber: "",
      issued: f.date(900),
      expiry: f.date(-900),
      isGigDriver: false,
      gigProofs: [],
    },
    docs: skeletonRows(2, (d) => ({
      id: d.id,
      type: d.text(1, 2),
      name: `${d.word(6, 10)}.pdf`,
      vehicle: null,
      from: null,
      until: null,
      provider: null,
      policyNumber: null,
      verified: true,
      uploadedAt: d.date(),
      fileUrl: null,
      scan: { status: "passed" as const, confidence: null, reasons: [] },
    })),
    ai: {
      state: "passed",
      completedAt: f.date(100),
      faceMatchScore: 92,
      photos: { face: null, selfie: null, docFront: null, docBack: null },
      extracted: null,
      declineReason: null,
      acceptedBaseline: null,
    },
    cmd: {
      present: false,
      state: "none",
      holder: "",
      number: "",
      expires: null,
      place: "",
      lastEventAt: null,
      linkExpiresAt: null,
      channels: [],
      documents: [],
      applicantVerificationId: null,
    },
    account: { status: "Active", rejection: null, blockedHere: null, globalBlocks: [] },
    consent: { sms: true, smsAt: f.date(110), whatsapp: false },
    rentals: skeletonRows(3, (r) => ({
      id: r.id,
      ref: r.word(6, 8),
      vehicle: r.text(2, 3),
      reg: r.word(6, 8),
      start: r.date(r.int(10, 90)),
      end: r.date(r.int(0, 9)),
      total: r.money(200, 2400),
      outstanding: 0,
      status: "Completed" as const,
    })),
    ledger: skeletonRows(4, (l) => ({
      id: l.id,
      date: l.date(),
      label: l.text(2, 3),
      ref: l.word(6, 8),
      kind: l.pick(["charge", "payment"] as const),
      amount: l.money(),
    })),
    links: [],
    fines: [],
    reviews: [],
    summary: null,
    events: skeletonRows(4, (e) => ({ label: e.text(2, 4), at: e.date(), done: true })),
    billing: { stripeCustomerId: null, methodsUsed: [] },
  };
})();

/**
 * Which component draws which section.
 *
 * A section with no entry here renders its "not built yet" panel below rather
 * than a blank column — so the rail can carry all eleven from day one. Adding
 * one is a line here plus a file; nothing else in this component changes.
 *
 * The two sections that also take a `drift` prop are wrapped rather than typed
 * loosely, so the shared `SectionProps` contract stays exactly what every
 * section is handed and neither of these can be mounted without its drift.
 */
type ViewProps = SectionProps & { verifyDrift: Drift[]; reviewDrift: Drift[] };

const SECTION_VIEWS: Partial<Record<SectionId, React.ComponentType<ViewProps>>> = {
  identity: SectionIdentity,
  licence: SectionLicence,
  documents: SectionDocuments,
  verification: ({ verifyDrift, reviewDrift: _r, ...p }) => <SectionVerification {...p} drift={verifyDrift} />,
  account: SectionAccount,
  consent: SectionConsent,
  rentals: SectionRentals,
  money: SectionMoney,
  fines: SectionFines,
  reviews: ({ reviewDrift, verifyDrift: _v, ...p }) => <SectionReviews {...p} drift={reviewDrift} />,
  activity: SectionActivity,
};

export function CustomerDetailV2() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  const id = (params?.id as string) ?? "";
  const { canSeePayments } = useManagerPermissions();
  const section = readSectionFrom(searchParams.get("section"), searchParams.get("tab"));

  const {
    record: loadedRecord,
    isLoading: recordLoading,
    notFound,
    set,
    saving,
    verifyDrift,
    reviewDrift,
    canEdit,
    currency,
  } = useCustomerDetailV2(id);
  // While the record loads, the placeholder is drawn through the real layout
  // under <AutoSkeleton> instead of a spinner in an empty frame.
  const isLoading = useSkeletonLoading(recordLoading);
  const skeletonRecord = useMemo(() => ({ ...SKELETON_RECORD, id }), [id]);
  const record = isLoading ? skeletonRecord : loadedRecord;

  /**
   * Move to another section.
   *
   * `replace`, not `push`: eleven sections behind one customer would mean an
   * operator who looked at all of them has to press Back eleven times to get
   * out of the record. `scroll: false` because the frame does not scroll —
   * there is no scroll position to restore, and Next's default would fight the
   * panel's own scroll container.
   */
  const onJump = useCallback(
    (next: SectionId) => {
      if (!id) return;
      router.replace(sectionHref(id, next), { scroll: false });
    },
    [id, router]
  );

  /* Which columns fit: the section rail is the app sidebar (a closed sheet
     below `md`), the overview needs 1400 (see the note on the rail below).
     Whatever does not fit is a button on the dock. Above the early returns:
     a hook cannot be called conditionally. */
  const railFits = useWiderThan(768);
  const overviewFits = useWiderThan(1400);
  const docked = !railFits || !overviewFits;

  /* Phones scroll the page (`<main>`), not the panel, and `<main>` outlives a
     section change: without this a jump from the dock lands as far down the
     new section as the reader had scrolled the old one. */
  const sectionRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (railFits) return;
    let el = sectionRef.current?.parentElement ?? null;
    while (el && el !== document.body) {
      if (/(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight) {
        el.scrollTop = 0;
        return;
      }
      el = el.parentElement;
    }
  }, [section, railFits]);

  /* ── the states before a section can mount ──────────────────────────── */

  if (!record || (!isLoading && notFound)) {
    return (
      <Frame>
        <div className="flex h-full min-h-0 w-full max-w-3xl flex-col">
          <div className="shrink-0">
            <Button variant="ghost" size="sm" asChild className="-ml-2 mb-4">
              <Link href="/customers">
                <ArrowLeft />
                All customers
              </Link>
            </Button>
            <h2 className="font-heading text-2xl font-medium tracking-tight">That customer is not here</h2>
          </div>
          <div className="mt-7 min-h-0 flex-1 overflow-y-auto no-scrollbar">
            <EmptyHint>
              It has either been deleted, or it belongs to a different account. Nothing was changed.
            </EmptyHint>
          </div>
        </div>
      </Frame>
    );
  }

  const View = SECTION_VIEWS[section];
  const meta = SECTIONS.find((s) => s.id === section)!;
  const props: ViewProps = { c: record, set, onJump, canEdit, currency, verifyDrift, reviewDrift };
  const alert = blockingAlert(record);
  // Remount the placeholder's views when the real record lands, so nothing
  // treats placeholder-to-real as an edit (the overview's Live highlights).
  const phase = isLoading ? "skeleton" : "record";

  return (
    <Frame>
      {/* Keyed on the section so the scroll container is a NEW node each time.
          Without it the panel keeps the previous section's scroll offset and
          you land halfway down a screen you have never seen. */}
      <div
        key={`${section}-${phase}`}
        ref={sectionRef}
        className={`flex min-w-0 flex-1 flex-col overflow-hidden max-md:overflow-visible md:pr-6${docked ? " " + DOCK_CLEARANCE : ""}`}
      >
        {/* The one fact that changes what every other section means, so it
            follows the reader to all of them. Deliberately short: the right
            rail carries the full picture, and this strip exists only so a
            blocked customer cannot be edited for ten minutes by someone who
            never looked right. */}
        {alert && (
          <div className="mb-5 max-w-3xl shrink-0 rounded-4xl bg-destructive/[0.07] px-6 py-5 ring-1 ring-destructive/20">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
              <div className="min-w-0 flex-1">
                <p className="font-heading text-sm font-semibold text-destructive">{alert.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-destructive/80">{alert.body}</p>
              </div>
              <Button
                variant="link"
                size="sm"
                onClick={() => onJump(alert.section)}
                className="-mt-1 ml-auto shrink-0 text-destructive"
              >
                Review
              </Button>
            </div>
          </div>
        )}

        {/* One stretched grid cell, so the AutoSkeleton wrapper hands the
            panel the full height its own scroll container needs. */}
        {/* `grid-cols-[minmax(0,1fr)]`: an implicit `auto` column grows to the
            panel's min-content, which ran the section off a phone screen. */}
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] max-md:grid-rows-[auto]">
          <AutoSkeleton loading={isLoading} className="h-full min-h-0 min-w-0">
          {section === "money" && !canSeePayments ? (
            <Panel title={meta.label} description="">
              <EmptyHint>You do not have access to payments. Ask an admin if you need it.</EmptyHint>
            </Panel>
          ) : View ? (
            <View {...props} />
          ) : (
            <Panel title={meta.label} description="">
              <EmptyHint>
                This section has not been built yet. Everything it will show is already on the record —
                nothing is hidden, it just has no screen of its own here so far.
              </EmptyHint>
            </Panel>
          )}
          </AutoSkeleton>
        </div>
      </div>

      {/* ── the overview ─────────────────────────────────────────────────
          Holds no state of its own — everything on it is derived from the same
          record the middle column edits, so it cannot fall out of step with it.

          `min-[1400px]` rather than `xl`, and the width carries a right gutter
          inside itself. The v2 chrome parks a fixed dock against the right edge
          of the viewport — Ask AI, messages, enquiries, notifications,
          vertically centred — so a rail flush to that edge has its values
          printed underneath four icons. The gutter lives inside the rail so the
          border still lands where the column ends.

          The breakpoint is 1400 because at 1280 the middle column would be
          about 450px wide, and its field grids are viewport-keyed: they would
          stay two-up in a column too narrow to hold them. Below 1400 the rail
          drops out and the middle takes the space instead. */}
      {overviewFits ? (
        <ContextColumn label="At a glance" width={344} bordered={false}>
          {/* Oct 8 2026: one fixed overview, no tabs, dressed like the rental
              screen's right column — the same flat 9% violet tint reaching the
              window edge, its left edge faded in rather than ruled. */}
          <div className="relative flex min-h-0 flex-1 flex-col md:-mr-4">
            <div
              aria-hidden
              className="pointer-events-none absolute -bottom-4 -left-6 -top-4 right-0 [mask-image:linear-gradient(to_right,transparent,black_3.5rem)] [background:linear-gradient(hsl(var(--chart-3)/0.09),hsl(var(--chart-3)/0.09)),hsl(var(--card))] dark:hidden"
            />
          {/* Same stretched-cell trick as the middle column. */}
          <div className="relative grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)]">
            <AutoSkeleton loading={isLoading} className="flex h-full min-h-0 flex-col">
              <OverviewRail
                key={phase}
                c={record}
                verifyDrift={verifyDrift}
                reviewDrift={reviewDrift}
                onJump={onJump}
                currency={currency}
                saving={saving}
              />
            </AutoSkeleton>
          </div>
          </div>
        </ContextColumn>
      ) : null}

      {/* Same shape as the rental screen: the circle is this record's own
          sections, wearing the icon of the one you are on, with the way back
          to the list on its left and the overview panel on its right. */}
      <RecordDock
        back={{ href: "/customers", label: "All customers", icon: ArrowLeft }}
        primary={
          railFits
            ? undefined
            : {
                id: "sections",
                label: meta.label,
                icon: meta.icon,
                description: "Every part of this customer's record. You are on " + meta.label + ".",
                content: (close: () => void) => (
                  <RecordDockNav
                    groups={sectionGroupsFor(canSeePayments)}
                    current={section}
                    hrefFor={(next: SectionId) => sectionHref(id, next)}
                    close={close}
                  />
                ),
              }
        }
        secondary={
          overviewFits
            ? []
            : /* One icon per context view — "At a glance" and "Timeline" as
                 two separate taps on the bar, not one button that opens a
                 sheet with a tab strip inside it. The list is the rail's own,
                 so the dock and the desktop column cannot drift. */
              contextTabPanels(
                customerRailTabs({
                  c: record,
                  verifyDrift,
                  reviewDrift,
                  onJump,
                  currency,
                  saving,
                }),
              )
        }
      />
    </Frame>
  );
}

/**
 * The single hardest stop on this record, or nothing.
 *
 * Ordered hardest-first and returns ONE, because a stack of red boxes above the
 * panel is read as decoration rather than as a stop.
 */
function blockingAlert(c: CustomerRecord): { title: string; body: string; section: SectionId } | null {
  if (c.account.globalBlocks.length) {
    return {
      title: "This identity is on the blocklist",
      body:
        c.account.globalBlocks[0].reason ||
        "No reason recorded. The entry is keyed on the identity, not on this record.",
      section: "account",
    };
  }
  if (c.account.blockedHere) {
    return {
      title: "Blocked with you — new bookings are refused",
      body:
        c.account.blockedHere.reason ||
        `No reason recorded yet. Blocked ${fmtDate(c.account.blockedHere.at)}.`,
      section: "account",
    };
  }
  if (c.account.status === "Rejected") {
    return {
      title: "This customer was rejected",
      body: c.account.rejection?.reason || "No reason recorded yet. Add one on Account.",
      section: "account",
    };
  }
  if (expiryOf(c.licence.expiry).state === "expired") {
    return {
      title: "Their license has expired",
      body: `It ran out on ${fmtDate(c.licence.expiry)}. A car cannot legally go out against it.`,
      section: "licence",
    };
  }
  return null;
}

/**
 * The fixed frame.
 *
 * The page itself never scrolls; each column scrolls its own content, so the
 * section title and the primary actions stay in view however long the list
 * under them runs. That takes a bounded height, and the dashboard layout does
 * not supply one — its wrapper is `min-h-svh`, which grows.
 *
 * So the height is stated here: the viewport, less the `p-4` that
 * `(dashboard)/layout.tsx` puts around `<main>`. `100svh` rather than `100vh`
 * because mobile browsers count `vh` against the address bar's collapsed
 * height, which leaves a strip of the frame permanently under the chrome.
 *
 * `min-h-0` on the flex children is the other half and is load-bearing:
 * without it a flex child refuses to shrink below its content, and the column
 * grows the page instead of scrolling inside itself.
 *
 * Desktop (md and up): no top bar. Like the rental screen, the layout drops
 * TopBarV2 here at md and up (Oct 8 2026, `isCustomerDetailV2` in
 * `(dashboard)/layout.tsx`), so <main> starts at its own 16px padding and the
 * frame fills the viewport less main's 16px top and bottom — `100svh - 2rem`,
 * the same as a phone.
 */
function Frame({ children }: { children: React.ReactNode }) {
  return (
    // Phones: the top bar stays, so the frame is the space under it (`<main>`
    // is a flex column, `flex-1` fills it) rather than 100svh, which ran past
    // the bar and scrolled the page a little before the panel did.
    // Below `md` the frame grows with the record (`shrink-0`, overflow visible)
    // so `<main>` scrolls the whole section, title included.
    <div className="flex h-[calc(100svh-2rem)] min-h-0 w-full overflow-hidden max-md:h-auto max-md:flex-1 max-md:shrink-0 max-md:overflow-visible">
      {children}
    </div>
  );
}

export default CustomerDetailV2;
