"use client";

/** The Details tab: Contact and License as plain text, then Files and More details, both closed. */

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import GigDriverUploadDialog from "@/components/customers/gig-driver-upload-dialog";
import { Button } from "@/components/ui-v2/button";
import { useDeleteGigDriverImage, useGigDriverImages } from "@/hooks/use-gig-driver-images";
import { supabase } from "@/integrations/supabase/client";
import { openDocument } from "@/lib/document-url";
import { cn } from "@/lib/utils";
import { CustomerFiles } from "./customer-files";
import { Fold, InfoCard, InfoHeading, InfoRow } from "./customer-parts";
import type { CustomerFold, TabProps } from "./customer-view";
import { EditWindow, type EditKind } from "./edit-window";
import { Thumb, Toggle, addressOf, expiryOf, fmtDate } from "./kit";

export function TabDetails({ c, set, canEdit, fold }: TabProps & { fold: CustomerFold | null }) {
  const [editing, setEditing] = useState<EditKind | null>(null);
  const edit = (kind: EditKind) => (canEdit ? () => setEditing(kind) : undefined);
  const { identity, licence } = c;
  const expiry = expiryOf(licence.expiry);
  const flagged = c.docs.filter((d) => d.scan.status === "flagged" && !d.verified).length;

  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 md:grid-cols-2">
        <InfoCard title="Contact" tour="customer-contact" onEdit={edit("contact")}>
          <dl>
            <InfoRow label="Email">{identity.email}</InfoRow>
            <InfoRow label="Phone">{identity.phone}</InfoRow>
            <InfoRow label="Born">{identity.dob && fmtDate(identity.dob)}</InfoRow>
            <InfoRow label="Address">{addressOf(identity)}</InfoRow>
          </dl>
        </InfoCard>
        <InfoCard title="License" tour="customer-license" onEdit={edit("license")}>
          <dl>
            <InfoRow label="Number">{licence.number}</InfoRow>
            <InfoRow label="State">{licence.state}</InfoRow>
            <InfoRow label="Expires">
              {licence.expiry && (
                <span className={cn(expiry.state === "expired" && "text-destructive", expiry.state === "soon" && "text-warning")}>
                  {fmtDate(licence.expiry)}
                  {expiry.state === "expired" && " · expired"}
                  {expiry.state === "soon" && ` · in ${expiry.days} day${expiry.days === 1 ? "" : "s"}`}
                </span>
              )}
            </InfoRow>
            {/* What a check read off the license itself, when there was one. */}
            {licence.name && <InfoRow label="Name on it">{licence.name}</InfoRow>}
          </dl>
          {licence.source && (
            <p className="mt-1 text-xs text-muted-foreground">
              {licence.source === "verified" ? "Read from their license by the check." : "Typed by your team, not verified."}
            </p>
          )}
        </InfoCard>
      </div>

      <Fold
        title={`Files (${c.docs.length})`}
        tour="customer-files"
        openWhen={fold === "files"}
        note={flagged > 0 && <span className="text-warning">{flagged} to check</span>}
      >
        <CustomerFiles c={c} canEdit={canEdit} />
      </Fold>

      <Fold title="More details" tour="customer-more" openWhen={fold === "more"}>
        <MoreDetails c={c} set={set} canEdit={canEdit} edit={edit} />
      </Fold>

      <EditWindow kind={editing} c={c} set={set} onClose={() => setEditing(null)} />
    </div>
  );
}

function MoreDetails({
  c,
  set,
  canEdit,
  edit,
}: Pick<TabProps, "c" | "set" | "canEdit"> & { edit: (kind: EditKind) => (() => void) | undefined }) {
  const { nok } = c.identity;
  const isCompany = c.identity.customerType === "Company";
  return (
    <div className="divide-y divide-foreground/5 [&>*]:py-5 [&>*:first-child]:pt-1 [&>*:last-child]:pb-0">
      <div data-tour="customer-emergency">
        <InfoHeading title="Emergency contact" onEdit={edit("emergency")} />
        <dl className="mt-2">
          <InfoRow label="Name">{[nok.name, nok.relationship && `(${nok.relationship})`].filter(Boolean).join(" ")}</InfoRow>
          <InfoRow label="Phone">{nok.phone}</InfoRow>
          <InfoRow label="Email">{nok.email}</InfoRow>
          <InfoRow label="Address">{nok.address}</InfoRow>
        </dl>
      </div>

      <div data-tour="customer-company">
        <InfoHeading title="Company" onEdit={edit("company")} />
        <dl className="mt-2">
          {isCompany ? (
            <>
              <InfoRow label="Name">{c.identity.companyName}</InfoRow>
              <InfoRow label="Number">{c.identity.companyRegistration}</InfoRow>
            </>
          ) : (
            <p className="py-2 text-sm text-muted-foreground">They rent as a person, not a company.</p>
          )}
        </dl>
      </div>

      <div className="space-y-4">
        <Toggle
          checked={c.licence.isGigDriver}
          disabled={!canEdit}
          onChange={(v) => set({ is_gig_driver: v })}
          label="Gig driver"
          hint="They drive for Uber, Lyft, DoorDash or similar."
        />
        <GigProof c={c} canEdit={canEdit} />
      </div>

      <div data-tour="customer-texts">
        <Toggle
          checked={c.consent.sms}
          disabled={!canEdit}
          // The date is the proof of permission: stamped when it is given, cleared when it is taken back.
          onChange={(v) => set({ sms_consent: v, sms_consent_at: v ? (c.consent.smsAt ?? new Date().toISOString()) : null })}
          label="Text messages"
          hint={
            c.consent.sms
              ? `They agreed to get texts${c.consent.smsAt ? ` on ${fmtDate(c.consent.smsAt)}` : ""}.`
              : "They have not agreed to get texts, so we only email them."
          }
        />
      </div>
    </div>
  );
}

/** Proof shows even with the switch off: the customer can send it from their own account first. */
function GigProof({ c, canEdit }: Pick<TabProps, "c" | "canEdit">) {
  const [uploading, setUploading] = useState(false);
  const { data } = useGigDriverImages(c.id);
  const remove = useDeleteGigDriverImage();
  const images = data ?? [];
  if (!c.licence.isGigDriver && images.length === 0) return null;

  // A reference only: the bucket is private, so it is signed where it is shown or opened.
  const urlOf = (path: string | null) =>
    path ? supabase.storage.from("gig-driver-images").getPublicUrl(path).data.publicUrl : null;

  return (
    <div className="space-y-3">
      {!c.licence.isGigDriver && (
        <p className="text-sm text-muted-foreground">The customer sent this proof from their account. Turn the switch on if it checks out.</p>
      )}
      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {images.map((g) => {
            const url = urlOf(g.image_url);
            return (
              <div key={g.id} className="relative">
                <Thumb className="aspect-[4/3] w-full" src={url} caption={g.file_name} onClick={() => void openDocument(url)} />
                {canEdit && (
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={`Remove ${g.file_name}`}
                    onClick={() => remove.mutate(g)}
                    className="absolute right-2 top-2"
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {canEdit && (
        <Button variant="outline" size="sm" onClick={() => setUploading(true)}>
          <Plus />
          Add proof
        </Button>
      )}
      <GigDriverUploadDialog open={uploading} onOpenChange={setUploading} customerId={c.id} />
    </div>
  );
}
