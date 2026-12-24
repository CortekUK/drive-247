"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ColumnMap, FileColumns, ImportField } from "@/lib/customers-csv";

const LABELS: Record<ImportField, string> = {
  name: "Name",
  firstName: "First name",
  lastName: "Last name",
  email: "Email",
  phone: "Phone",
  addressStreet: "Address",
  addressCity: "City",
  addressState: "State",
  addressZip: "ZIP code",
  licenseNumber: "License number",
  dateOfBirth: "Date of birth",
  status: "Status",
  createdAt: "Date created",
};
const FIELDS = Object.keys(LABELS) as ImportField[];
/** Always asked about. The others wait behind "More details", so a file with one useful column is not a wall of menus. */
const MAIN: ImportField[] = ["name", "firstName", "lastName", "email", "phone", "addressStreet", "licenseNumber", "dateOfBirth"];

const NONE = "none";

interface Props {
  file: FileColumns;
  fileName: string;
  map: ColumnMap;
  onChange: (map: ColumnMap) => void;
  /** Shown when Continue was pressed without a column for the names. */
  nameMissing: boolean;
}

/**
 * The operator's file has its own column names. The ones we recognise are
 * already filled in; only the rest have a menu. (Ghulam and Hamza, 24 Dec 2026)
 */
export function CustomerCsvMatchStep({ file, fileName, map, onChange, nameMissing }: Props) {
  const [editing, setEditing] = useState<ImportField | null>(null);
  const [skipped, setSkipped] = useState<ImportField[]>([]);
  const [showMore, setShowMore] = useState(false);
  const [focusOn, setFocusOn] = useState<ImportField | null>(null);

  // A row moves between the two lists when it is chosen, so the keyboard's place moves with it.
  useEffect(() => {
    if (!focusOn) return;
    const id = requestAnimationFrame(() => {
      document.getElementById(`csv-match-${focusOn}`)?.focus({ preventScroll: true });
      setFocusOn(null);
    });
    return () => cancelAnimationFrame(id);
  }, [focusOn]);

  const used = new Set(Object.values(map));
  const free = file.columns.filter((c) => !used.has(c.index));
  const inParts = map.name === undefined && (map.firstName !== undefined || map.lastName !== undefined);

  const matched = FIELDS.filter((f) => map[f] !== undefined);
  const rest = FIELDS.filter((f) => {
    if (map[f] !== undefined) return false;
    if (f === "name") return !inParts;
    if (f === "firstName" || f === "lastName") return inParts || (showMore && map.name === undefined);
    return true;
  });
  const restMain = rest.filter((f) => MAIN.includes(f));
  const restMore = rest.filter((f) => !MAIN.includes(f));
  const moreLabels = [
    ...(map.name === undefined && !inParts ? ["First name", "Last name"] : []),
    ...restMore.map((f) => LABELS[f]),
  ];
  const restShown = showMore ? rest : restMain;

  const choose = (field: ImportField, value: string) => {
    const next = { ...map };
    if (value === NONE) {
      delete next[field];
      setSkipped((s) => [...s.filter((f) => f !== field), field]);
    } else {
      next[field] = Number(value);
      setSkipped((s) => s.filter((f) => f !== field));
    }
    if (!MAIN.includes(field) && value === NONE) setShowMore(true);
    setEditing(null);
    setFocusOn(field);
    onChange(next);
  };

  const menu = (field: ImportField) => {
    const current = map[field];
    const options = file.columns.filter((c) => !used.has(c.index) || c.index === current);
    return (
      <Select
        value={current !== undefined ? String(current) : skipped.includes(field) ? NONE : ""}
        onValueChange={(v) => choose(field, v)}
      >
        <SelectTrigger
          id={`csv-match-${field}`}
          aria-label={`Column for ${LABELS[field]}`}
          className="w-[55%] shrink-0 text-left"
        >
          <SelectValue placeholder="Choose your column" />
        </SelectTrigger>
        <SelectContent className="max-w-[calc(100vw-3rem)]">
          {options.map((c) => (
            <SelectItem key={c.index} value={String(c.index)}>
              <span className="break-words">{c.label}</span>
              {c.example && <span className="text-muted-foreground"> · {short(c.example)}</span>}
            </SelectItem>
          ))}
          {field !== "name" && <SelectItem value={NONE}>Not in my file</SelectItem>}
        </SelectContent>
      </Select>
    );
  };

  const rowClass = "flex min-h-[3.5rem] items-center justify-between gap-3 py-2";

  return (
    <div className="space-y-5" data-csv-match>
      <div>
        <h3 className="text-sm font-medium">Check your customers&apos; details</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {file.totalDataRows.toLocaleString()} row{file.totalDataRows === 1 ? "" : "s"} in{" "}
          <span className="break-all font-medium">{fileName}</span>. We filled in the columns we recognise.
        </p>
      </div>

      {free.length > 0 && restShown.length > 0 && (
        <section aria-labelledby="csv-match-rest">
          <h4 id="csv-match-rest" className="text-xs text-muted-foreground">
            Left for you to choose. Leave any that are not in your file.
          </h4>
          <div className="mt-1 divide-y border-y">
            {restShown.map((field) => (
              <div key={field} className={rowClass}>
                <span className="min-w-0 text-sm font-medium">
                  {LABELS[field]}
                  {field === "name" && <span className="ml-1.5 text-xs font-normal text-muted-foreground">needed</span>}
                </span>
                {menu(field)}
              </div>
            ))}
          </div>
          {!showMore && moreLabels.length > 0 && (
            <button
              type="button"
              onClick={() => setShowMore(true)}
              className="mt-2 min-h-[2rem] text-left text-xs font-medium text-primary hover:underline"
            >
              More details: {moreLabels.join(", ")}
            </button>
          )}
        </section>
      )}

      {matched.length > 0 && (
        <section aria-labelledby="csv-match-done">
          <h4 id="csv-match-done" className="text-xs text-muted-foreground">
            Matched
          </h4>
          <div className="mt-1 divide-y border-y">
            {matched.map((field) => {
              const column = file.columns.find((c) => c.index === map[field]);
              return (
                <div key={field} className={rowClass}>
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{LABELS[field]}</div>
                    {editing !== field && (
                      <div className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        From &quot;{column?.label}&quot;
                        {column?.example ? `, e.g. ${short(column.example)}` : ", which is empty"}
                      </div>
                    )}
                  </div>
                  {editing === field ? (
                    menu(field)
                  ) : (
                    <div className="flex shrink-0 items-center gap-3">
                      <Check className="h-4 w-4 text-primary" aria-hidden />
                      <Button
                        id={`csv-match-${field}`}
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Change ${LABELS[field]}`}
                        onClick={() => {
                          setEditing(field);
                          setFocusOn(field);
                        }}
                      >
                        Change
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="space-y-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
        {free.length === 0 && restMain.length > 0 && (
          <p>Not in your file: {restMain.map((f) => LABELS[f]).join(", ")}. You can add these later.</p>
        )}
        {free.length > 0 && <p>Not imported: {free.map((c) => c.label).join(", ")}</p>}
      </div>

      {nameMissing && (
        <p role="alert" className="text-xs font-medium text-destructive">
          Choose the column that has your customers&apos; names.
        </p>
      )}
    </div>
  );
}

const short = (v: string) => (v.length > 32 ? `${v.slice(0, 31)}…` : v);
