"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload, XCircle } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PHONE_FORM_DIALOG } from "@/components/ui-v2/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useCustomerImport, useCustomerFillExisting, type ImportFailure } from "@/hooks/use-customer-import";
import { supabase } from "@/integrations/supabase/client";
import { confirmAccountFirst } from "@/lib/verify-account-gate";
import { useAuthStore } from "@/stores/auth-store";
import { useTenant } from "@/contexts/TenantContext";
import { CustomerCsvMatchStep } from "@/components/customers/customer-csv-match-step";
import {
  MAX_BYTES,
  MAX_ROWS,
  collectWarnings,
  parseCustomersCsv,
  readColumns,
  type ColumnMap,
  type CustomerCsvResult,
  type FileColumns,
  type ImportWarning,
} from "@/lib/customers-csv";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Stage = "choose" | "match" | "review" | "done";

export function CustomerCsvImportDialog({ open, onOpenChange }: Props) {
  const { tenant } = useTenant();
  const { toast } = useToast();
  const importer = useCustomerImport();
  const filler = useCustomerFillExisting();
  const fileRef = useRef<HTMLInputElement>(null);

  const [stage, setStage] = useState<Stage>("choose");
  const [fileName, setFileName] = useState("");
  const [parsing, setParsing] = useState(false);
  const [result, setResult] = useState<CustomerCsvResult | null>(null);
  const [warnings, setWarnings] = useState<ImportWarning[]>([]);
  const [outcome, setOutcome] = useState<{
    inserted: number;
    updated: number;
    unchanged: number;
    failed: ImportFailure[];
  } | null>(null);
  const [precheckFailed, setPrecheckFailed] = useState(false);
  const [text, setText] = useState("");
  const [columns, setColumns] = useState<FileColumns | null>(null);
  const [columnMap, setColumnMap] = useState<ColumnMap>({});
  const [nameMissing, setNameMissing] = useState(false);
  // When on, a row whose email the tenant already has fills in that person's
  // blank fields instead of being skipped as a duplicate. Off = add-only.
  const [updateExisting, setUpdateExisting] = useState(false);

  const reset = () => {
    setStage("choose");
    setFileName("");
    setResult(null);
    setWarnings([]);
    setOutcome(null);
    setPrecheckFailed(false);
    setText("");
    setColumns(null);
    setColumnMap({});
    setNameMissing(false);
    setUpdateExisting(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const close = (next: boolean) => {
    // Closing mid-run would orphan the insert/fill with no feedback.
    if (!next && (importer.isPending || filler.isPending)) return;
    if (!next) reset();
    onOpenChange(next);
  };

  const handleFile = async (file: File) => {
    if (file.size > MAX_BYTES) {
      toast({
        title: "File too large",
        description: `That file is ${(file.size / 1024 / 1024).toFixed(1)}MB. The limit is ${MAX_BYTES / 1024 / 1024}MB.`,
        variant: "destructive",
      });
      return;
    }

    setParsing(true);
    setFileName(file.name);
    try {
      const content = await file.text();
      const found = readColumns(content);
      if (found?.needsMatching) {
        // Their column names are not ours: they check the match before anything is read further.
        setText(content);
        setColumns(found);
        setColumnMap(found.map);
        setStage("match");
        return;
      }
      await check(content);
    } catch (err: any) {
      toast({
        title: "Could not read that file",
        description: err?.message ?? "Make sure it is a .csv file saved as UTF-8.",
        variant: "destructive",
      });
      reset();
    } finally {
      setParsing(false);
    }
  };

  /** Compare the file with the customers already here, then show what will be imported. */
  const check = async (content: string, map?: ColumnMap) => {
    // First pass discovers which emails and licences the file actually uses, so
    // we ask the database only about those instead of pulling the whole book —
    // which PostgREST silently caps, quietly missing duplicates.
    const firstPass = parseCustomersCsv(content, { columnMap: map });
    const emails = firstPass.rows.map((r) => r.email).filter(Boolean) as string[];
    const licences = firstPass.rows.map((r) => r.licenseNumber).filter(Boolean) as string[];

    // A single .in() list becomes a GET URL and the gateway rejects it well
    // before MAX_ROWS — measured around 1,200 real licence numbers. Chunk it.
    const CHUNK = 300;
    const lookup = async (column: string, values: string[]): Promise<string[] | null> => {
      const found: string[] = [];
      for (let i = 0; i < values.length; i += CHUNK) {
        const { data, error } = await supabase
          .from("customers")
          .select(column)
          .in(column, values.slice(i, i + CHUNK));
        // A failed pre-check must NOT look like "no conflicts found".
        if (error) return null;
        for (const r of data ?? []) {
          const v = (r as Record<string, unknown>)[column];
          if (v) found.push(String(v));
        }
      }
      return found;
    };

    const existingEmails = new Set<string>();
    let precheckOk = true;

    if (emails.length > 0 && tenant?.id) {
      // Email uniqueness is per tenant, so scope it.
      const found: string[] = [];
      for (let i = 0; i < emails.length; i += CHUNK) {
        const { data, error } = await supabase
          .from("customers")
          .select("email")
          .eq("tenant_id", tenant.id)
          .in("email", emails.slice(i, i + CHUNK));
        if (error) { precheckOk = false; break; }
        for (const r of data ?? []) if (r.email) found.push(String(r.email));
      }
      for (const e of found) existingEmails.add(e.toLowerCase());
    }

    // Licence uniqueness is GLOBAL — this index carries no tenant predicate.
    const existingLicenses = new Set<string>();
    if (precheckOk && licences.length > 0) {
      const found = await lookup("license_number", licences);
      if (found === null) precheckOk = false;
      else for (const l of found) existingLicenses.add(l);
    }

    setPrecheckFailed(!precheckOk);
    const parsed = parseCustomersCsv(content, { existingEmails, existingLicenses, columnMap: map, updateExisting });

    setResult(parsed);
    setWarnings(collectWarnings(parsed.rows));
    setStage("review");
  };

  const continueFromMatch = async () => {
    if (columnMap.name === undefined && columnMap.firstName === undefined && columnMap.lastName === undefined) {
      setNameMissing(true);
      return;
    }
    setParsing(true);
    try {
      await check(text, columnMap);
    } catch (err: any) {
      toast({
        title: "Could not check that file",
        description: err?.message ?? "Please try again.",
        variant: "destructive",
      });
    } finally {
      setParsing(false);
    }
  };

  const runImport = async () => {
    if (!result) return;
    // A new owner confirms their email and picks a password before the first save.
    if (!(await confirmAccountFirst(useAuthStore.getState().user, "customers"))) return;
    // New people are inserted; people the tenant already has (flagged `existing`
    // when the fill toggle is on) have only their blank fields filled in.
    const inserts = result.rows.filter((r) => !r.existing);
    const updates = result.rows.filter((r) => r.existing);
    try {
      const ins = inserts.length
        ? await importer.mutateAsync(inserts)
        : { inserted: 0, failed: [] as ImportFailure[] };
      const fill = updates.length
        ? await filler.mutateAsync(updates)
        : { updated: 0, unchanged: 0, failed: [] as ImportFailure[] };

      const res = {
        inserted: ins.inserted,
        updated: fill.updated,
        unchanged: fill.unchanged,
        failed: [...ins.failed, ...fill.failed],
      };
      setOutcome(res);
      setStage("done");

      const parts: string[] = [];
      if (res.inserted > 0) parts.push(`${res.inserted} added`);
      if (res.updated > 0) parts.push(`${res.updated} updated`);
      if (res.failed.length > 0) parts.push(`${res.failed.length} could not be saved`);
      toast({
        title: res.failed.length === 0 ? "Customers imported" : "Imported with some failures",
        description: `${parts.join(", ") || "Nothing to do"}.`,
        variant: res.failed.length === 0 ? undefined : "destructive",
      });
    } catch (err: any) {
      toast({
        title: "Import failed",
        description: err?.message ?? "Nothing was saved.",
        variant: "destructive",
      });
    }
  };

  const rows = result?.rows ?? [];
  const rejected = result?.rejected ?? [];
  const accounted = rows.length + rejected.length + (result?.repeats ?? 0);
  const toUpdate = rows.filter((r) => r.existing).length;
  const toAdd = rows.length - toUpdate;
  const busy = importer.isPending || filler.isPending;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className={`max-w-2xl max-h-[85vh] overflow-y-auto ${PHONE_FORM_DIALOG}`}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" />
            Import customers from CSV
          </DialogTitle>
          <DialogDescription>
            Bring your customers across from another system. Nothing is saved until you confirm.
          </DialogDescription>
        </DialogHeader>

        {stage === "choose" && (
          <div className="space-y-4">
            <div className="rounded-lg border border-dashed p-6 text-center space-y-3">
              <Upload className="h-8 w-8 mx-auto text-muted-foreground" />
              <div className="text-sm text-muted-foreground">
                Choose a .csv file exported from your previous system
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                }}
              />
              <Button onClick={() => fileRef.current?.click()} disabled={parsing}>
                {parsing ? "Reading..." : "Choose file"}
              </Button>
            </div>

            <label className="flex items-start gap-3 rounded-lg border p-3 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                checked={updateExisting}
                onChange={(e) => setUpdateExisting(e.target.checked)}
              />
              <span className="text-sm">
                <span className="font-medium">Also fill in missing details on customers I already have</span>
                <span className="block text-xs text-muted-foreground">
                  Matched by email. Only empty fields (phone, address, date of birth) are filled —
                  nothing already filled is changed, and no customer is notified. Leave this off to
                  only add new customers.
                </span>
              </span>
            </label>

            <div className="text-xs text-muted-foreground space-y-1">
              <p>
                <strong>Name</strong> is required — either a single Name column, or First Name and Last
                Name. Everything else is optional.
              </p>
              <p>
                We also take Email, Phone, Address, City, State, ZIP, Driver&apos;s License, Date of Birth,
                Status and Date Created. If your columns have other names, you match them in the next step.
              </p>
              <p>Up to {MAX_ROWS.toLocaleString()} rows per file.</p>
            </div>
          </div>
        )}

        {stage === "match" && columns && (
          <CustomerCsvMatchStep
            file={columns}
            fileName={fileName}
            map={columnMap}
            onChange={(next) => {
              setColumnMap(next);
              setNameMissing(false);
            }}
            nameMissing={nameMissing}
          />
        )}

        {stage === "review" && result?.fileProblem && (
          <div className="rounded-md border border-rose-200 bg-rose-50 p-3 dark:bg-rose-950/20">
            <div className="mb-1 flex items-center gap-2 text-sm font-medium text-rose-700">
              <XCircle className="h-4 w-4 shrink-0" />
              This file can&apos;t be imported yet
            </div>
            <div className="space-y-1 text-xs text-rose-700/90">
              <p>{result.fileProblem}</p>
              <p>Nothing was saved.</p>
            </div>
          </div>
        )}

        {stage === "review" && result && !result.fileProblem && (
          <div className="space-y-4">
            {/* Three plain counts: no boxes and no traffic-light colours (Ghulam, 24 Dec 2026). */}
            <dl className="grid grid-cols-3 gap-3">
              {(
                [
                  ["Ready to import", rows.length, "text-primary"],
                  ["Cannot import", rejected.length, "text-foreground"],
                  ["Worth checking", warnings.length, "text-foreground"],
                ] as const
              ).map(([label, count, tone]) => (
                <div key={label} className="flex flex-col-reverse justify-end">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className={`text-2xl font-semibold tabular-nums ${count > 0 ? tone : "text-muted-foreground/60"}`}>{count}</dd>
                </div>
              ))}
            </dl>

            {updateExisting && toUpdate > 0 && (
              <div className="rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
                {toAdd} new customer{toAdd === 1 ? "" : "s"} will be added, and{" "}
                {toUpdate} already in your list will have only their empty details filled in. Nothing
                already filled is changed.
              </div>
            )}

            {precheckFailed && (
              <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs text-amber-800">
                We could not check this file against your existing customers, so duplicates may not be
                listed below. Any that slip through will be reported after the import.
              </div>
            )}

            {result.totalDataRows !== accounted && (
              <div className="rounded-md border border-rose-300 bg-rose-50 dark:bg-rose-950/20 p-3 text-xs text-rose-800">
                The file contains {result.totalDataRows} rows but only{" "}
                {accounted} were accounted for. Do not import — please send us the
                file so we can look at it.
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              {result.totalDataRows} row{result.totalDataRows === 1 ? "" : "s"} read from{" "}
              <span className="font-medium">{fileName}</span>
              {result.ignoredColumns.length > 0 && (
                <> · Not imported: {result.ignoredColumns.join(", ")}</>
              )}
            </p>

            {result.repeats > 0 && (
              <p className="text-xs text-muted-foreground">
                {result.repeats} row{result.repeats === 1 ? " repeats" : "s repeat"} a customer already in this file, so{" "}
                {result.repeats === 1 ? "it is" : "they are"} left out. Each person is added once.
              </p>
            )}

            {rejected.length > 0 && (
              <div className="rounded-md border bg-muted/40 p-3">
                <div className="flex items-center gap-2 text-sm font-medium mb-2">
                  <XCircle className="h-4 w-4" />
                  These rows will be skipped
                </div>
                <div className="max-h-40 overflow-y-auto text-xs space-y-1">
                  {rejected.map((r, i) => (
                    <div key={i} className="text-muted-foreground">
                      Line {r.line}
                      {r.label ? ` · ${r.label}` : ""} — {r.reason}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {warnings.length > 0 && (
              <div className="rounded-md border bg-muted/40 p-3">
                <div className="flex items-center gap-2 text-sm font-medium mb-2">
                  <AlertTriangle className="h-4 w-4" />
                  Imported, but worth a look
                </div>
                <div className="max-h-40 overflow-y-auto text-xs space-y-1">
                  {warnings.map((w, i) => (
                    <div key={i} className="text-muted-foreground">
                      Line {w.line} · {w.label} — {w.message}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {rows.length > 0 && (
              <div className="rounded-md border">
                <div className="px-3 py-2 text-xs font-medium border-b bg-muted/40">
                  First {Math.min(5, rows.length)} of {rows.length}
                </div>
                <div className="divide-y">
                  {rows.slice(0, 5).map((r) => (
                    <div key={r.line} className="px-3 py-2 text-xs flex justify-between gap-3">
                      <span className="font-medium truncate">{r.name}</span>
                      <span className="text-muted-foreground truncate">{r.email ?? "no email"}</span>
                      <span className="text-muted-foreground truncate">{r.phone ?? "no phone"}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {stage === "done" && outcome && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <CheckCircle2 className="h-5 w-5" />
              {outcome.inserted} customer{outcome.inserted === 1 ? "" : "s"} added
              {outcome.updated > 0 && `, ${outcome.updated} updated`}
            </div>
            {outcome.updated > 0 && outcome.unchanged > 0 && (
              <div className="text-xs text-muted-foreground">
                {outcome.unchanged} already had every detail, so nothing changed for{" "}
                {outcome.unchanged === 1 ? "that one" : "those"}.
              </div>
            )}
            {outcome.failed.length > 0 && (
              <div className="rounded-md border bg-muted/40 p-3">
                <div className="text-sm font-medium mb-2">
                  {outcome.failed.length} could not be saved
                </div>
                <div className="max-h-40 overflow-y-auto text-xs space-y-1">
                  {outcome.failed.map((f, i) => (
                    <div key={i} className="text-muted-foreground">
                      Line {f.line} · {f.name} — {f.reason}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* The shared footer has no gap between its stacked buttons on a phone. */}
        <DialogFooter className="gap-2 sm:gap-0">
          {stage === "match" && (
            <>
              <Button variant="outline" onClick={reset} disabled={parsing}>
                Choose another file
              </Button>
              <Button onClick={continueFromMatch} disabled={parsing}>
                {parsing ? "Checking..." : "Continue"}
              </Button>
            </>
          )}
          {stage === "review" && (
            <>
              {columns ? (
                <Button variant="outline" onClick={() => setStage("match")} disabled={busy}>
                  Back to columns
                </Button>
              ) : (
                <Button variant="outline" onClick={reset} disabled={busy}>
                  Choose another file
                </Button>
              )}
              {!result?.fileProblem && (
                <Button
                  onClick={runImport}
                  disabled={
                    rows.length === 0 ||
                    busy ||
                    result?.totalDataRows !== accounted
                  }
                >
                  {busy
                    ? "Saving..."
                    : toUpdate > 0
                      ? `Add ${toAdd} · update ${toUpdate}`
                      : `Import ${rows.length} customer${rows.length === 1 ? "" : "s"}`}
                </Button>
              )}
            </>
          )}
          {stage === "done" && <Button onClick={() => close(false)}>Done</Button>}
          {stage === "choose" && (
            <Button variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
