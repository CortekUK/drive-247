"use client";

/** The top of the customer page, the same on every tab: back, name, one status, the ⋯ menu, and what is wrong. */

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui-v2/button";
import { VerifyDialogV2 } from "@/components/verification-v2/verify-dialog-v2";
import { shownStatus } from "@/components/verification-v2/verification-cell";
import { REMIND_ON, STATUS_LABEL, STATUS_TONE } from "@/lib/verification-v2/api";
import { useV2 } from "@/lib/v2-context";
import { cn } from "@/lib/utils";
import type { CustomerWindow } from "./customer-view";
import { ledgerTotals, moneyIn } from "./derive";
import { Thumb, expiryOf, fmtDate } from "./kit";
import type { CustomerRecord } from "./types";

export function CustomerHead({
  c,
  canEdit,
  openWindow,
  menu,
}: {
  c: CustomerRecord;
  canEdit: boolean;
  openWindow: (w: CustomerWindow) => void;
  menu: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2 sm:gap-3" data-tour="customer-head">
      <Button variant="ghost" size="icon" asChild className="-ml-2 shrink-0" data-tour="customer-back">
        <Link href="/customers" aria-label="All customers">
          <ArrowLeft />
        </Link>
      </Button>
      {c.identity.profilePhotoUrl && (
        <Thumb className="size-9 rounded-full" src={c.identity.profilePhotoUrl} />
      )}
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="min-w-0 text-2xl font-bold [overflow-wrap:anywhere] sm:text-3xl">{c.identity.name || "No name"}</h1>
        <CustomerStatus c={c} canEdit={canEdit} openDetails={() => openWindow("verification")} />
      </div>
      {menu}
    </div>
  );
}

/**
 * One status, and it is the button (as in the Customers list). Someone who was
 * never checked, or whose link is out, gets the Verify window straight away.
 * Anyone with a check to look at gets the Verification window.
 */
function CustomerStatus({ c, canEdit, openDetails }: { c: CustomerRecord; canEdit: boolean; openDetails: () => void }) {
  const [verifying, setVerifying] = useState(false);
  const newCheck = useV2("verification");
  const hasOldCheck = c.ai.state !== "none" || c.cmd.present;

  const s = shownStatus(c.verificationV2?.status);
  const straight = newCheck && canEdit && (REMIND_ON.includes(s) || (s === "not_verified" && !hasOldCheck));
  const old = { none: "Not verified", pending: "In progress", passed: "Verified", declined: "Failed" }[c.ai.state];
  const oldTone = {
    none: "text-[#dc2626]",
    pending: "text-[#d97706]",
    passed: "text-[#16a34a]",
    declined: "text-[#dc2626]",
  }[c.ai.state];

  return (
    <>
      <button
        type="button"
        data-tour="customer-status"
        onClick={() => (straight ? setVerifying(true) : openDetails())}
        className={cn(
          "v2-phone-hit inline-flex items-center gap-0.5 whitespace-nowrap text-sm font-medium underline-offset-4 hover:underline",
          newCheck ? STATUS_TONE[s] : oldTone,
        )}
      >
        {newCheck ? STATUS_LABEL[s] : old}
        <ChevronRight className="size-3.5" aria-hidden />
      </button>
      {verifying && (
        <VerifyDialogV2 open={verifying} onOpenChange={setVerifying} customerId={c.id} customerName={c.identity.name} />
      )}
    </>
  );
}

type Problem = { id: string; tone: "red" | "yellow"; text: string };

/** What is wrong with this customer, worst first. Nothing at all for most of them. */
export function problemsOf(c: CustomerRecord, currency: string, canSeePayments: boolean): Problem[] {
  const out: Problem[] = [];
  const because = (reason?: string) => (reason?.trim() ? `: ${reason.trim()}` : "");
  if (c.account.blockedHere) {
    out.push({ id: "blocked", tone: "red", text: `Blocked${because(c.account.blockedHere.reason)}` });
  } else if (c.account.globalBlocks.length) {
    // Not blocked themselves, but their license, ID or email is on Blocked IDs.
    const b = c.account.globalBlocks[0];
    out.push({ id: "blocked-id", tone: "red", text: `${b.value} is on your Blocked IDs${because(b.reason)}` });
  }
  if (c.account.status === "Rejected") {
    out.push({ id: "rejected", tone: "red", text: `Rejected${because(c.account.rejection?.reason)}` });
  }
  if (expiryOf(c.licence.expiry).state === "expired") {
    out.push({ id: "license", tone: "red", text: `License expired on ${fmtDate(c.licence.expiry)}` });
  }
  if (c.verificationV2?.status === "verified" && c.verificationV2.warning) {
    out.push({ id: "check", tone: "yellow", text: c.verificationV2.warning });
  }
  if (c.account.status === "Inactive") out.push({ id: "inactive", tone: "yellow", text: "Inactive: this account is not in use" });
  const owed = canSeePayments ? ledgerTotals(c).net : 0;
  if (owed > 0) out.push({ id: "owed", tone: "yellow", text: `${moneyIn(currency)(owed)} owed` });
  return out;
}

export function CustomerProblems({ problems }: { problems: Problem[] }) {
  if (!problems.length) return null;
  return (
    <ul className="space-y-2" data-tour="customer-problems">
      {problems.map((p) => (
        <li
          key={p.id}
          className={cn(
            "flex items-start gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-medium",
            p.tone === "red" ? "bg-destructive/10 text-destructive" : "bg-warning-light text-warning",
          )}
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">{p.text}</span>
        </li>
      ))}
    </ul>
  );
}
