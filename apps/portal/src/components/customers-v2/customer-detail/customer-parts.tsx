"use client";

/** The few shapes the customer page is made of: a card with Edit, a text row, a folded part. */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui-v2/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui-v2/collapsible";
import { cn } from "@/lib/utils";
import { cardCls } from "./kit";

/** A card with a heading. `onEdit` puts an Edit button beside it. */
export function InfoCard({
  title,
  tour,
  right,
  onEdit,
  children,
}: {
  title: string;
  tour?: string;
  right?: ReactNode;
  onEdit?: () => void;
  children: ReactNode;
}) {
  return (
    <section className={cn(cardCls, "p-5 sm:p-6")} data-tour={tour}>
      <InfoHeading title={title} right={right} onEdit={onEdit} />
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function InfoHeading({ title, right, onEdit }: { title: string; right?: ReactNode; onEdit?: () => void }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-3">
      <h2 className="font-heading text-base font-semibold">{title}</h2>
      <div className="flex shrink-0 items-center gap-2">
        {right}
        {onEdit && (
          <Button variant="outline" size="sm" className="v2-phone-hit" aria-label={`Edit ${title.toLowerCase()}`} onClick={onEdit}>
            Edit
          </Button>
        )}
      </div>
    </div>
  );
}

/** One fact: its name on the left, plain text beside it. An empty one says "Not added". */
export function InfoRow({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div className="flex gap-4 py-2 text-sm">
      <dt className="w-20 shrink-0 text-muted-foreground sm:w-24">{label}</dt>
      <dd className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {children || <span className="text-muted-foreground">Not added</span>}
      </dd>
    </div>
  );
}

/** A part that starts closed. `openWhen` opens it for a link that asks for it. */
export function Fold({
  title,
  note,
  tour,
  openWhen = false,
  children,
}: {
  title: string;
  note?: ReactNode;
  tour?: string;
  openWhen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(openWhen);
  const card = useRef<HTMLDivElement>(null);
  // A link to this part opens it and brings it on screen: it is folded near the bottom of the page.
  useEffect(() => {
    if (!openWhen) return;
    setOpen(true);
    const timer = setTimeout(() => card.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 300);
    return () => clearTimeout(timer);
  }, [openWhen]);
  return (
    <Collapsible ref={card} open={open} onOpenChange={setOpen} className={cn(cardCls, "scroll-mt-20")} data-tour={tour}>
      <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 rounded-4xl px-5 py-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/30 sm:px-6">
        <span className="font-heading text-base font-semibold">{title}</span>
        <span className="flex shrink-0 items-center gap-3 text-sm text-muted-foreground">
          {note}
          <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="px-5 pb-5 sm:px-6 sm:pb-6">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}
