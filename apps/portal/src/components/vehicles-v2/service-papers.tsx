"use client";

/** Inside "Service, papers and keys": the dates, servicing, keys, and the car's files. */

import { useRef, useState, type ReactNode } from "react";
import { Download, Loader2, Plus, Trash2 } from "lucide-react";
import { InfoHeading, InfoRow } from "@/components/customers-v2/customer-detail/customer-parts";
import { Button } from "@/components/ui-v2/button";
import type { VehicleFile } from "@/hooks/use-vehicle-files";
import type { ServiceRecord } from "@/hooks/use-vehicle-services";
import { cn } from "@/lib/utils";
import { DataRow, IconButton, List, daysUntil, fmtDate, useFmt } from "./kit";
import type { VehicleRecord } from "./use-vehicle-record";
import type { EditKind } from "./vehicle-view";
import { SPARE_KEY_HOLDERS, wordFor } from "./words";

export function ServicePapers({
  vehicle,
  canEdit,
  onEdit,
  services,
  onDeleteService,
  serviceInterval,
  nextServiceMileage,
  distToService,
  files,
  onUpload,
  onDownload,
  onDeleteFile,
  isUploading,
}: {
  vehicle: VehicleRecord;
  canEdit: boolean;
  onEdit: (kind: EditKind) => void;
  services: ServiceRecord[];
  onDeleteService: (id: string) => void;
  serviceInterval: number;
  nextServiceMileage: number | null;
  /** Distance left until the next service, below zero when it is overdue, or null when it can't be worked out. */
  distToService: number | null;
  files: VehicleFile[];
  onUpload: (file: File) => void;
  onDownload: (file: VehicleFile) => void;
  onDeleteFile: (file: VehicleFile) => void;
  isUploading: boolean;
}) {
  const fmt = useFmt();
  const fileRef = useRef<HTMLInputElement>(null);
  const edit = (kind: EditKind) => (canEdit ? () => onEdit(kind) : undefined);
  const yesNo = (on: boolean | null) => (on ? "Yes" : "No");
  const overdue = distToService != null && distToService <= 0;

  return (
    <div className="divide-y divide-foreground/5 [&>*]:py-5 [&>*:first-child]:pt-1 [&>*:last-child]:pb-0">
      <div data-tour="vehicle-dates">
        <InfoHeading title="Dates" onEdit={edit("dates")} />
        <dl className="mt-2">
          <InfoRow label="Registration"><Expiry date={vehicle.tax_due_date} word="Expires" /></InfoRow>
          <InfoRow label="Inspection"><Expiry date={vehicle.mot_due_date} word="Expires" /></InfoRow>
          <InfoRow label="Warranty"><Expiry date={vehicle.warranty_end_date} word="Ends" quiet /></InfoRow>
        </dl>
      </div>

      <div data-tour="vehicle-servicing">
        <InfoHeading title="Service" onEdit={edit("service")} />
        <dl className="mt-2">
          <InfoRow label="Odometer">{Number(vehicle.current_mileage) > 0 && fmt.dist(vehicle.current_mileage)}</InfoRow>
          <InfoRow label="Next one">
            {nextServiceMileage === null ? (
              <span className="text-muted-foreground">Log the last service to work it out</span>
            ) : distToService === null ? (
              `At ${fmt.dist(nextServiceMileage)}`
            ) : (
              <span className={cn(overdue && "text-warning")}>
                {overdue ? `${fmt.dist(-distToService)} overdue` : `In ${fmt.dist(distToService)}, at ${fmt.dist(nextServiceMileage)}`}
              </span>
            )}
          </InfoRow>
          {vehicle.has_service_plan && <InfoRow label="Plan">Already paid for</InfoRow>}
        </dl>
        {services.length > 0 && (
          <List className="mt-3">
            {services.map((s) => (
              <ConfirmRow
                key={s.id}
                label={s.service_type || s.description || "Service"}
                sub={`${fmtDate(s.service_date)}${s.mileage ? ` · ${fmt.dist(s.mileage)}` : ""}`}
                ask="Remove it and its cost?"
                onRemove={canEdit ? () => onDeleteService(s.id) : undefined}
              >
                <span className="text-sm font-medium tabular-nums">{fmt.money(s.cost)}</span>
              </ConfirmRow>
            ))}
          </List>
        )}
        {canEdit && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button variant="outline" size="sm" data-tour="vehicle-log-service" onClick={() => onEdit("log")}>
              <Plus />
              Log a service
            </Button>
            <p className="text-xs text-muted-foreground">
              Due every {fmt.dist(serviceInterval)}. The cost counts in Money.
            </p>
          </div>
        )}
      </div>

      <div data-tour="vehicle-keys">
        <InfoHeading title="Keys and security" onEdit={edit("keys")} />
        <dl className="mt-2">
          <InfoRow label="Spare key">
            {vehicle.has_spare_key
              ? [
                  vehicle.spare_key_holder ? `With ${wordFor(SPARE_KEY_HOLDERS, vehicle.spare_key_holder).toLowerCase()}` : "Yes",
                  vehicle.spare_key_notes,
                ]
                  .filter(Boolean)
                  .join(". ")
              : "No"}
          </InfoRow>
          <InfoRow label="Title on file">{yesNo(vehicle.has_logbook)}</InfoRow>
          <InfoRow label="GPS tracker">{yesNo(vehicle.has_tracker)}</InfoRow>
          <InfoRow label="Immobilizer">{yesNo(vehicle.has_remote_immobiliser)}</InfoRow>
          {vehicle.security_notes && <InfoRow label="Notes">{vehicle.security_notes}</InfoRow>}
        </dl>
      </div>

      <div data-tour="vehicle-files">
        <InfoHeading
          title={`Files (${files.length})`}
          right={
            canEdit && (
              <Button variant="outline" size="sm" className="v2-phone-hit" disabled={isUploading} onClick={() => fileRef.current?.click()}>
                {isUploading ? <Loader2 className="animate-spin" /> : <Plus />}
                {isUploading ? "Adding" : "Add file"}
              </Button>
            )
          }
        />
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUpload(file);
            e.target.value = "";
          }}
        />
        {files.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">No files yet. Keep the title, insurance and invoices here.</p>
        ) : (
          <List className="mt-3">
            {files.map((f) => (
              <ConfirmRow
                key={f.id}
                label={f.file_name}
                sub={[fmtDate(f.uploaded_at), fileSize(f.size_bytes)].filter(Boolean).join(" · ")}
                ask="Remove this file?"
                onRemove={canEdit ? () => onDeleteFile(f) : undefined}
              >
                <IconButton title="Download" onClick={() => onDownload(f)}>
                  <Download className="size-3.5" />
                </IconButton>
              </ConfirmRow>
            ))}
          </List>
        )}
      </div>
    </div>
  );
}

/** A date that runs out: red once passed, yellow in its last 30 days. `quiet` never colors it. */
function Expiry({ date, word, quiet = false }: { date: string | null; word: string; quiet?: boolean }) {
  if (!date) return <span className="text-muted-foreground">Not added</span>;
  const days = daysUntil(date);
  if (days < 0) return <span className={cn(!quiet && "text-destructive")}>{word === "Ends" ? "Ended" : "Expired"} {fmtDate(date)}</span>;
  return <span className={cn(!quiet && days <= 30 && "text-warning")}>{word} {fmtDate(date)}</span>;
}

const fileSize = (bytes: number | null | undefined) => {
  const n = Number(bytes) || 0;
  if (!n) return "";
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
};

/** A row with a Remove that asks once before it does it. */
export function ConfirmRow({
  label,
  sub,
  ask,
  onRemove,
  children,
}: {
  label: string;
  sub: string;
  ask: string;
  onRemove?: () => void;
  children?: ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  return (
    <DataRow
      label={label}
      sub={asking ? ask : sub}
      right={
        asking && onRemove ? (
          <span className="flex shrink-0 items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setAsking(false)}>
              Keep
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setAsking(false);
                onRemove();
              }}
            >
              Remove
            </Button>
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-2">
            {children}
            {onRemove && (
              <IconButton title="Remove" onClick={() => setAsking(true)}>
                <Trash2 className="size-3.5" />
              </IconButton>
            )}
          </span>
        )
      }
    />
  );
}
