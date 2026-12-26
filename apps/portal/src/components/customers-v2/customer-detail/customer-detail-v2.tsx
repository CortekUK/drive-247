"use client";

/**
 * One customer, on one simple page (feat-024 spec 10; Ghulam, 24 Dec 2026: "it
 * should be very simplified").
 *
 * The top is the same on every tab: back, the name, one status you can press,
 * the ⋯ menu, and a coloured line only when something is wrong. Under it are
 * three tabs: Details, Rentals and Money. It replaced eleven sections in a side
 * menu of their own and an "At a glance" column; the portal's normal side menu
 * and top bar stay on screen here now.
 *
 * Gated by `useV2("customers")`; every other tenant keeps the v1 page.
 *
 * The tab and any open window live in the address (`customer-view.ts`), so old
 * links, a refresh and the tour all open the right place.
 */

import { useCallback, useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AutoSkeleton } from "@/components/skeleton-v2/auto-skeleton";
import { Button } from "@/components/ui-v2/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui-v2/tabs";
import { useManagerPermissions } from "@/hooks/use-manager-permissions";
import { useSkeletonLoading } from "@/hooks/use-skeleton-loading";
import { skeletonFaker, skeletonRows } from "@/lib/skeleton-data";
import { CustomerHead, CustomerProblems, problemsOf } from "./customer-head";
import { CustomerMenu } from "./customer-menu";
import {
  CUSTOMER_TABS,
  customerHref,
  readCustomerView,
  type CustomerFold,
  type CustomerTab,
  type CustomerWindow,
} from "./customer-view";
import { CustomerWindows } from "./customer-windows";
import { EmptyHint } from "./kit";
import { TabDetails } from "./tab-details";
import { TabMoney } from "./tab-money";
import { TabRentals } from "./tab-rentals";
import type { CustomerRecord } from "./types";
import { useCustomerDetailV2 } from "./use-customer-detail-v2";

/**
 * A placeholder customer for the skeleton: drawn through the real page while
 * the record loads, so the bones are the loaded screen's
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

const PAGE = "mx-auto w-full max-w-5xl space-y-5 sm:p-6";

export function CustomerDetailV2() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = (params?.id as string) ?? "";
  const view = readCustomerView(searchParams.get("section"), searchParams.get("tab"));

  const { record: loaded, isLoading: loading, notFound, set, verifyDrift, reviewDrift, canEdit, currency } =
    useCustomerDetailV2(id);
  const { canView, canEdit: canEditTab } = useManagerPermissions();
  const canSeePayments = canView("payments");

  // While it loads, a made-up customer is drawn through the real page as grey bars.
  const isLoading = useSkeletonLoading(loading);
  const skeleton = useMemo(() => ({ ...SKELETON_RECORD, id }), [id]);
  const c = isLoading ? skeleton : loaded;

  /**
   * `replaceState`, not the router: nothing is fetched for a tab, so it changes
   * at once, and Back still leaves the customer in one press.
   */
  const go = useCallback(
    (tab: CustomerTab, open?: CustomerWindow | CustomerFold) =>
      window.history.replaceState(null, "", customerHref(id, tab, open)),
    [id],
  );

  if (!c || (!isLoading && notFound)) {
    return (
      <div className={PAGE}>
        <div className="flex items-center gap-2 sm:gap-3">
          <Button variant="ghost" size="icon" asChild className="-ml-2 shrink-0">
            <Link href="/customers" aria-label="All customers">
              <ArrowLeft />
            </Link>
          </Button>
          <h1 className="text-2xl font-bold sm:text-3xl">That customer is not here</h1>
        </div>
        <EmptyHint>
          It has either been deleted, or it belongs to a different account. Nothing was changed.
        </EmptyHint>
      </div>
    );
  }

  const openWindow = (w: CustomerWindow) => go(view.tab, w);
  const tabProps = { c, set, canEdit, currency };

  return (
    <AutoSkeleton loading={isLoading} className="min-w-0">
      {/* Keyed so the real customer starts fresh, with nothing kept from the made-up one. */}
      <div key={isLoading ? "skeleton" : c.id} className={PAGE}>
        <CustomerHead
          c={c}
          canEdit={canEdit}
          openWindow={openWindow}
          menu={
            <CustomerMenu
              c={c}
              set={set}
              canEdit={canEdit}
              canBlock={canEdit || canEditTab("blocked_customers")}
              openWindow={openWindow}
            />
          }
        />
        <CustomerProblems problems={problemsOf(c, currency, canSeePayments)} />

        <Tabs value={view.tab} onValueChange={(t) => go(t as CustomerTab)} className="min-w-0 gap-5">
          <TabsList className="w-full group-data-[orientation=horizontal]/tabs:h-11 sm:max-w-md" data-tour="customer-tabs">
            {CUSTOMER_TABS.map((t) => (
              <TabsTrigger key={t.id} value={t.id} className="dark:data-[state=active]:bg-foreground/15">
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="details" className="min-w-0">
            <TabDetails {...tabProps} fold={view.fold} />
          </TabsContent>
          <TabsContent value="rentals" className="min-w-0">
            <TabRentals {...tabProps} showAmounts={canSeePayments} reviewDrift={reviewDrift} />
          </TabsContent>
          <TabsContent value="money" className="min-w-0">
            <TabMoney {...tabProps} canSeePayments={canSeePayments} canSeeFines={canView("fines")} />
          </TabsContent>
        </Tabs>

        {!isLoading && (
          <CustomerWindows
            open={view.window}
            onClose={() => go(view.tab)}
            onTextPermission={() => go("details", "more")}
            c={c}
            set={set}
            canEdit={canEdit}
            verifyDrift={verifyDrift}
          />
        )}
      </div>
    </AutoSkeleton>
  );
}

export default CustomerDetailV2;
