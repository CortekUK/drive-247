"use client";

/**
 * The Edit windows of the customer page: Contact, License, Emergency contact and
 * Company. One window, told which fields it holds.
 *
 * What is typed stays in the window until Save. Save checks the same rules the
 * record always had (`patchProblems`) and keeps the window open with the reason
 * when one is broken, so nothing half-right is ever saved.
 */

import { useId, useState } from "react";
import { Calendar } from "lucide-react";
import { Button } from "@/components/ui-v2/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  PHONE_FORM_DIALOG,
} from "@/components/ui-v2/dialog";
import { Input } from "@/components/ui-v2/input";
import { Label } from "@/components/ui-v2/label";
import { cn } from "@/lib/utils";
import { patchProblems } from "./customer-patch-rules";
import { Segmented } from "./kit";
import type { SetCustomer } from "./customer-view";
import type { CustomerRecord, EditableColumn } from "./types";
import { useCustomerRow } from "./use-customer-record";

export type EditKind = "contact" | "license" | "emergency" | "company";

interface FieldDef {
  key: EditableColumn;
  label: string;
  value: string;
  type?: "email" | "tel" | "date";
  placeholder?: string;
  /** Takes the whole width; the others sit two to a row on a computer. */
  wide?: boolean;
  /** Short enough to sit two to a row on a phone as well. */
  short?: boolean;
  /** A US state: two capitals. */
  state?: boolean;
  options?: readonly string[];
}

const TITLES: Record<EditKind, string> = {
  contact: "Edit contact details",
  license: "Edit license",
  emergency: "Edit emergency contact",
  company: "Edit company",
};

function fieldsOf(kind: EditKind, c: CustomerRecord): FieldDef[] {
  const { identity: i, licence: l } = c;
  if (kind === "contact") {
    return [
      { key: "name", label: "Full name", value: i.name, wide: true },
      { key: "email", label: "Email", value: i.email, type: "email", placeholder: "name@example.com", wide: true },
      { key: "phone", label: "Phone", value: i.phone, type: "tel" },
      { key: "date_of_birth", label: "Date of birth", value: (i.dob || "").slice(0, 10), type: "date" },
      { key: "address_street", label: "Street", value: i.street, wide: true },
      { key: "address_city", label: "City", value: i.city, wide: true },
      { key: "address_state", label: "State", value: i.state, placeholder: "FL", state: true, short: true },
      { key: "address_zip", label: "ZIP", value: i.zip, short: true },
    ];
  }
  if (kind === "license") {
    return [
      { key: "license_number", label: "License number", value: l.number, wide: true },
      { key: "license_state", label: "Issuing state", value: l.state, placeholder: "FL", state: true },
      { key: "licence_expiry_date", label: "Expires", value: (l.expiry || "").slice(0, 10), type: "date" },
    ];
  }
  if (kind === "emergency") {
    return [
      { key: "nok_full_name", label: "Full name", value: i.nok.name, wide: true },
      { key: "nok_relationship", label: "Relationship", value: i.nok.relationship, placeholder: "Brother" },
      { key: "nok_phone", label: "Phone", value: i.nok.phone, type: "tel" },
      { key: "nok_email", label: "Email", value: i.nok.email, type: "email", wide: true },
      { key: "nok_address", label: "Address", value: i.nok.address, wide: true },
    ];
  }
  return [
    { key: "customer_type", label: "This customer is", value: i.customerType, options: ["Individual", "Company"], wide: true },
    { key: "company_name", label: "Company name", value: i.companyName, wide: true },
    { key: "company_registration", label: "Registration number", value: i.companyRegistration, wide: true },
  ];
}

export function EditWindow({
  kind,
  c,
  set,
  onClose,
}: {
  kind: EditKind | null;
  c: CustomerRecord;
  set: SetCustomer;
  onClose: () => void;
}) {
  return (
    <Dialog open={kind !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn("sm:max-w-lg", PHONE_FORM_DIALOG)}
        data-testid="customer-edit-window"
        onOpenAutoFocus={(e) => {
          // On a phone the first box would open the keyboard over the form.
          if (!window.matchMedia("(pointer: coarse)").matches) return;
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        {kind && <EditForm key={kind} kind={kind} c={c} set={set} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({ kind, c, set, onClose }: { kind: EditKind; c: CustomerRecord; set: SetCustomer; onClose: () => void }) {
  const uid = useId();
  const { data: row } = useCustomerRow(c.id);
  // Read once: the record refreshes behind the window, and what is being typed must not move.
  const [fields] = useState(() => fieldsOf(kind, c));
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.key, f.value ?? ""])),
  );
  const [problem, setProblem] = useState<string | null>(null);

  const change = (f: FieldDef, value: string) => {
    setProblem(null);
    setValues((v) => ({ ...v, [f.key]: f.state ? value.toUpperCase() : value }));
  };

  const save = () => {
    const patch: Partial<Record<EditableColumn, string | null>> = {};
    for (const f of fields) {
      const next = (values[f.key] ?? "").trim();
      if (next === (f.value ?? "").trim()) continue;
      patch[f.key] = f.type === "date" && !next ? null : next;
    }
    if (Object.keys(patch).length) {
      const problems = patchProblems(patch, row);
      if (problems.length) {
        setProblem(problems.map((p) => p.message).join(" "));
        return;
      }
      set(patch);
    }
    onClose();
  };

  // The company's own fields only matter for a company.
  const shown = fields.filter((f) => kind !== "company" || f.options || values.customer_type === "Company");

  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <DialogHeader>
        <DialogTitle>{TITLES[kind]}</DialogTitle>
        <DialogDescription className="sr-only">Change the details, then press Save.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-4">
        {shown.map((f) => (
          <div key={f.key} className={cn("grid min-w-0 content-start gap-2", f.wide ? "col-span-2" : !f.short && "max-sm:col-span-2")}>
            <Label htmlFor={f.options ? undefined : `${uid}-${f.key}`}>{f.label}</Label>
            {f.options ? (
              <div>
                <Segmented
                  value={values[f.key]}
                  onChange={(v) => change(f, v)}
                  options={f.options.map((o) => ({ value: o, label: o }))}
                />
              </div>
            ) : (
              <div className="relative">
                <Input
                  id={`${uid}-${f.key}`}
                  type={f.type ?? "text"}
                  autoComplete="off"
                  placeholder={f.placeholder}
                  maxLength={f.state ? 2 : undefined}
                  value={values[f.key]}
                  onChange={(e) => change(f, e.target.value)}
                  // An iPhone draws no calendar icon, so phones get ours; the browser's own is hidden under it.
                  className={cn(f.type === "date" && "max-sm:[&::-webkit-calendar-picker-indicator]:opacity-0")}
                />
                {f.type === "date" && (
                  <Calendar
                    className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground sm:hidden"
                    aria-hidden
                  />
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save</Button>
      </DialogFooter>
    </form>
  );
}
