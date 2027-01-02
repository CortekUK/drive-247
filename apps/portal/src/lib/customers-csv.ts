/**
 * Customer CSV import — parsing and validation.
 *
 * Written against a real export from Fleet Finesse (106 rows) which carried, in
 * one file: a UTF-8 BOM, commas inside quoted address fields, three misspelt
 * TLDs, a pair of rows differing only in the capitalisation of the email, and an
 * email address sitting in the Address column. Everything here earns its place
 * from that file or from a constraint in the database.
 *
 * Two rules shape the whole module:
 *
 *  1. A blank cell becomes NULL, never "". The operator asked for this
 *     explicitly, and it matters: "" would satisfy a NOT NULL check, defeat
 *     `COALESCE`, and — for email — collide with every other blank row under
 *     `idx_customers_email_tenant_unique`.
 *  2. Nothing is silently corrected. A misspelt address is imported as typed; a
 *     row that cannot be imported is rejected with its line number so the
 *     operator can fix the spreadsheet. We never invent data on their behalf.
 */

/** Hard ceiling on rows per file. Well past any real fleet, stops a runaway paste. */
export const MAX_ROWS = 5000;

import { cleanName, validBirthDate, validName } from "./customer-rules";
/** Bytes. A 5000-row customer export is ~600KB; 5MB is generous. */
export const MAX_BYTES = 5 * 1024 * 1024;

/** Longest value we will accept in any single free-text cell. */
const MAX_CELL = 500;

export interface ParsedCustomer {
  /** 1-based line in the file as the operator sees it, header included. */
  line: number;
  name: string;
  email: string | null;
  phone: string | null;
  addressStreet: string | null;
  addressCity: string | null;
  addressState: string | null;
  addressZip: string | null;
  licenseNumber: string | null;
  dateOfBirth: string | null;
  status: string;
  /** The original value when we could not recognise it and defaulted to Active. */
  statusCoerced: string | null;
  createdAt: string | null;
  /**
   * True when this row's email already belongs to one of the tenant's customers
   * AND `updateExisting` was on, so the caller fills in only this person's BLANK
   * fields instead of inserting a second copy. False for everyone new. When
   * `updateExisting` is off the parser rejects these rows instead, so this is
   * always false there.
   */
  existing: boolean;
}

export interface RejectedCustomer {
  line: number;
  /** Whatever we could identify the row by — name, else email, else "". */
  label: string;
  reason: string;
}

export interface CustomerCsvResult {
  rows: ParsedCustomer[];
  rejected: RejectedCustomer[];
  /**
   * Why the file as a whole cannot be read (no name column, too many rows…).
   * No row was looked at, so `rows` and `rejected` are both empty.
   */
  fileProblem: string | null;
  /** Columns that are not imported, echoed back so the operator can see what was left out. */
  ignoredColumns: string[];
  /** True when the file had a header but no data rows at all. */
  empty: boolean;
  /**
   * Rows that say exactly what an earlier row said. A Turo file has one line per
   * trip, so the same guest comes back many times; each person is added once.
   */
  repeats: number;
  /**
   * Data rows found in the file. rows.length + rejected.length + repeats must equal this;
   * the dialog shows it so silent loss is impossible to miss.
   */
  totalDataRows: number;
}

/**
 * Header aliases. Lower-cased, punctuation and whitespace stripped, so
 * "ZIP Code", "zip_code" and "Zip-Code" all collapse to "zipcode".
 */
const COLUMN_ALIASES = {
  name: ["name", "fullname", "customername", "customer", "client", "clientname"],
  firstName: ["firstname", "first", "forename", "givenname"],
  lastName: ["lastname", "last", "surname", "familyname"],
  email: ["email", "emailaddress", "mail"],
  phone: ["phone", "phonenumber", "mobile", "mobilenumber", "telephone", "tel", "contactnumber"],
  addressStreet: ["address", "street", "streetaddress", "addressline1", "address1", "addr"],
  addressCity: ["city", "town"],
  addressState: ["state", "province", "county", "region"],
  addressZip: ["zipcode", "zip", "postcode", "postalcode", "postal"],
  licenseNumber: ["licensenumber", "license", "licence", "licencenumber", "driverslicense", "driverslicence", "dl", "dlnumber"],
  dateOfBirth: ["dateofbirth", "dob", "birthdate", "birthday"],
  status: ["status", "state2", "customerstatus"],
  createdAt: ["datecreated", "created", "createdat", "createddate", "signupdate", "joined", "datejoined"],
} as const;

/** One of our customer details that a column in the file can go into. */
export type ImportField = keyof typeof COLUMN_ALIASES;

/** Which column of the file (by position) each of our details comes from. */
export type ColumnMap = Partial<Record<ImportField, number>>;

/**
 * Names other systems use. Less certain than COLUMN_ALIASES, so they are tried
 * only after every column has had its chance at an exact name, and the operator
 * is always shown the result before anything is imported.
 */
const OTHER_NAMES: Partial<Record<ImportField, readonly string[]>> = {
  name: ["renter", "rentername", "renterfullname", "guest", "guestname", "driver", "drivername", "primarydriver", "primarydrivername", "customerfullname", "contactname"],
  firstName: ["fname", "given", "firstnames", "customerfirstname", "guestfirstname", "renterfirstname", "driverfirstname"],
  lastName: ["lname", "family", "lastnames", "customerlastname", "guestlastname", "renterlastname", "driverlastname"],
  email: ["emailid", "mailid", "email1", "emailaddr", "primaryemail", "customeremail", "guestemail", "renteremail", "driveremail"],
  phone: ["cell", "cellno", "cellnumber", "cellphone", "mobileno", "mobilephone", "phoneno", "phone1", "contactno", "primaryphone", "customerphone", "guestphone", "renterphone", "driverphone"],
  addressStreet: ["homeaddress", "fulladdress", "mailingaddress", "customeraddress", "streetaddress1"],
  addressZip: ["zippostalcode", "zippostcode", "postalzipcode"],
  licenseNumber: ["licenseno", "licenceno", "licensenum", "dlno", "driverlicense", "driverlicence", "driverlicensenumber", "driverlicencenumber", "driverslicensenumber", "driverslicencenumber", "driverslicenseno"],
  dateOfBirth: ["birth", "born", "customerdob", "driverdob"],
  createdAt: ["createdon", "dateadded", "registeredon", "registrationdate", "customersince", "membersince"],
};

/** A column that belongs to someone else on the same line: never guessed from what is inside it. */
const SOMEONE_ELSE = /emergency|kin|agent|host|owner|staff|employee|refer|spouse|second|additional|company|business|insur/;

/** A column in the operator's file. */
export interface FileColumn {
  index: number;
  /** The heading as they wrote it. */
  label: string;
  /** The first value in it, so they can tell what it holds. Null when the column is empty. */
  example: string | null;
}

export interface FileColumns {
  columns: FileColumn[];
  /** Our best match. The operator can change it. */
  map: ColumnMap;
  /** False when every column was recognised by its exact name, so there is nothing to ask. */
  needsMatching: boolean;
  totalDataRows: number;
}

function normaliseHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Collapse internal runs of whitespace and trim. Empty becomes null. */
function clean(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const s = raw.replace(/\s+/g, " ").trim();
  return s === "" ? null : s;
}

/**
 * RFC4180-style parser operating on the whole document, not line by line, so a
 * quoted field may legally contain the delimiter, a newline, or an escaped
 * quote. The Fleet Health importer splits on lines first and therefore cannot
 * read a multi-line address; this one can.
 *
 * Returns rows of raw cells plus the 1-based line each row started on, so a
 * rejection can point at the right row even after multi-line fields shift the
 * count.
 */
export function parseDelimited(
  text: string,
  delimiter: string,
): { records: { cells: string[]; line: number }[]; unterminated: boolean } {
  const out: { cells: string[]; line: number }[] = [];
  let cells: string[] = [];
  let field = "";
  let inQuotes = false;
  let line = 1;
  let rowStartLine = 1;
  let rowHasContent = false;

  const pushField = () => {
    cells.push(field);
    field = "";
  };
  const pushRow = () => {
    pushField();
    // Drop rows that are entirely empty — trailing newlines are normal.
    if (rowHasContent) out.push({ cells, line: rowStartLine });
    cells = [];
    rowHasContent = false;
    rowStartLine = line;
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === "\n") line++;
        field += ch;
        rowHasContent = true;
      }
      continue;
    }

    if (ch === '"' && field === "") {
      // Only a quote in first position opens a quoted field. A bare quote
      // mid-field is an inch mark (6" hitch bay) and must stay literal — before
      // this check it flipped the parser into quote mode and absorbed every
      // remaining delimiter and newline, silently discarding the rest of the file.
      inQuotes = true;
    } else if (ch === delimiter) {
      pushField();
    } else if (ch === "\r") {
      // Swallow; the \n (or its absence, for classic Mac CR) ends the row.
      if (text[i + 1] !== "\n") {
        line++;
        pushRow();
      }
    } else if (ch === "\n") {
      line++;
      pushRow();
    } else {
      field += ch;
      if (ch.trim() !== "") rowHasContent = true;
    }
  }
  // Final row, if the file does not end in a newline.
  if (field !== "" || cells.length > 0 || rowHasContent) pushRow();

  return { records: out, unterminated: inQuotes };
}

/**
 * Pick the delimiter by counting candidates in the header line. Excel writes
 * semicolons in most of continental Europe, and a tab-separated export is
 * common enough to be worth catching rather than reading as one giant column.
 */
export function detectDelimiter(headerLine: string): string {
  const counts = [
    { d: ",", n: (headerLine.match(/,/g) || []).length },
    { d: ";", n: (headerLine.match(/;/g) || []).length },
    { d: "\t", n: (headerLine.match(/\t/g) || []).length },
  ];
  counts.sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].d : ",";
}

/**
 * Deliberately permissive: this rejects only what is certainly unusable, so a
 * valid-but-unusual address is never thrown away. It does NOT try to catch
 * typos like ".con" — guessing at intent would silently change a customer's
 * contact details. Those are surfaced as warnings instead.
 */
function isPlausibleEmail(s: string): boolean {
  if (/\s/.test(s)) return false;
  const at = s.indexOf("@");
  if (at < 1 || at !== s.lastIndexOf("@")) return false;
  const domain = s.slice(at + 1);
  return domain.includes(".") && !domain.startsWith(".") && !domain.endsWith(".") && domain.length >= 3;
}

/** TLDs that are almost always a slip for a common one. Warned about, never altered. */
const SUSPECT_TLDS: Record<string, string> = {
  con: "com",
  cpm: "com",
  vom: "com",
  comm: "com",
  co: "com",
  fom: "com",
  xom: "com",
  ocm: "com",
  nte: "net",
};

export function suspectTld(email: string): string | null {
  const tld = email.split(".").pop()?.toLowerCase() ?? "";
  return SUSPECT_TLDS[tld] ? `${tld} (did you mean ${SUSPECT_TLDS[tld]}?)` : null;
}

/**
 * Dates arrive as M/D/YYYY from US exports and YYYY-MM-DD from most others.
 * D/M/YYYY is indistinguishable from M/D/YYYY when both parts are <= 12, so
 * rather than silently picking one we accept the US reading — which is what
 * every export we have seen uses — and reject only genuinely impossible dates.
 */
export function parseDate(raw: string): { value?: string; error?: string } {
  // Other systems export "1990-04-12 00:00:00" or "1990-04-12T00:00:00Z". Only the day matters.
  const s = raw.trim().replace(/[T ]\d{1,2}:\d{2}.*$/, "");
  if (s === "") return {};

  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (iso) {
    const [, y, m, d] = iso;
    return buildDate(Number(y), Number(m), Number(d), raw);
  }

  const slash = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(s);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    const y = Number(slash[3]);
    // If the first part cannot be a month, it must be the day (D/M/YYYY).
    if (a > 12 && b <= 12) return buildDate(y, b, a, raw);
    return buildDate(y, a, b, raw);
  }

  return { error: `"${raw}" is not a recognised date — use YYYY-MM-DD` };
}

function buildDate(y: number, m: number, d: number, raw: string): { value?: string; error?: string } {
  if (m < 1 || m > 12 || d < 1 || d > 31) return { error: `"${raw}" is not a valid date` };
  const dt = new Date(Date.UTC(y, m - 1, d));
  // Catches 31 February and friends, which Date would roll forward silently.
  if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return { error: `"${raw}" is not a real date` };
  }
  if (y < 1900 || y > 2200) return { error: `"${raw}" has an implausible year` };
  return { value: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` };
}

/**
 * Falling back to Active is safe, but doing it silently is not: an operator
 * migrating a blocklist would import barred customers as bookable.
 */
function readStatus(raw: string | null): { status: string; statusCoerced: string | null } {
  if (raw !== null && /^(active|inactive|blocked|pending)$/i.test(raw)) {
    return { status: raw[0].toUpperCase() + raw.slice(1).toLowerCase(), statusCoerced: null };
  }
  return { status: "Active", statusCoerced: raw };
}

export interface ParseOptions {
  /** Emails already held by this tenant, lower-cased. Used to reject in-file collisions early. */
  existingEmails?: Set<string>;
  /** Licence numbers already held ANYWHERE — that index is global, not per-tenant. */
  existingLicenses?: Set<string>;
  /** The operator's own choice of columns. Without it, our best match is used. */
  columnMap?: ColumnMap;
  /**
   * When true, a row whose email the tenant already has is KEPT and flagged
   * `existing: true` (for filling in only its blank fields) instead of being
   * rejected as a duplicate. Off by default, so the plain add-only import is
   * unchanged. A licence number on an existing row is not checked for collisions,
   * because the fill path never writes the licence.
   */
  updateExisting?: boolean;
}

type Records = { cells: string[]; line: number }[];

const NO_CUSTOMERS = "There are no customers in this file.";

/** Read the file into cells, or say why it cannot be read at all. */
function readRecords(text: string): { records: Records } | { problem: string; empty: boolean; totalDataRows: number } {
  const unreadable = (problem: string, empty = false, totalDataRows = 0) => ({ problem, empty, totalDataRows });

  // Excel prefixes a UTF-8 BOM, which otherwise corrupts the first header name.
  const body = text.replace(/^\uFEFF/, "");
  if (body.trim() === "") return unreadable(NO_CUSTOMERS, true);

  const firstLine = body.split(/\r\n|\n|\r/, 1)[0] ?? "";
  const { records, unterminated } = parseDelimited(body, detectDelimiter(firstLine));

  if (unterminated) {
    // Everything after the stray quote was read as one cell. Refusing the file
    // is the only honest option: silently importing the fragment looks like
    // success while most of the file is gone.
    return unreadable(
      'A quotation mark is never closed, so the rest of the file was read as one cell. ' +
        'Look for a stray " (often an inch mark, like 6" bay) and re-save the file.',
    );
  }
  if (records.length === 0) return unreadable(NO_CUSTOMERS, true);
  if (records[0].cells.some((c) => isPlausibleEmail(c.trim()))) {
    // Reading a customer as the headings would lose them without a word.
    return unreadable(
      "The first line of this file is a customer, not the column names. Add a line at the top with a name for each column (Name, Email, Phone…), save it, and choose it again.",
      false,
      records.length,
    );
  }

  const count = records.length - 1;
  if (count === 0) return unreadable(NO_CUSTOMERS, true);
  if (count > MAX_ROWS) {
    return unreadable(
      `This file has ${count.toLocaleString()} rows and the limit is ${MAX_ROWS.toLocaleString()}. Split it and import it in parts.`,
      false,
      count,
    );
  }
  return { records };
}

/** Rows looked at when deciding what a column holds. */
const SAMPLE = 200;

function looksLikePhone(v: string): boolean {
  // Digits alone could be any reference number, so a phone must be written like one.
  const digits = v.replace(/\D/g, "").length;
  return /^\+?[\d\s().-]+$/.test(v) && /[+() -]/.test(v) && digits >= 10 && digits <= 13 && !/^\d{4}-\d{1,2}-\d{1,2}/.test(v);
}

/** Name every column and work out which of our details each one is. */
function matchColumns(records: Records): FileColumns {
  const header = records[0].cells;
  const data = records.slice(1);
  const heads = header.map((raw) => raw.trim());

  const columns: FileColumn[] = heads.map((head, index) => {
    let example: string | null = null;
    for (const { cells } of data) {
      example = clean(cells[index]);
      if (example) break;
    }
    const twice = head !== "" && heads.indexOf(head) !== heads.lastIndexOf(head);
    return { index, label: head === "" ? `Column ${index + 1}` : twice ? `${head} (column ${index + 1})` : head, example };
  });

  const map: ColumnMap = {};
  const used = new Set<number>();
  const take = (field: ImportField, index: number) => {
    map[field] = index;
    used.add(index);
  };

  // 1. The exact names we know. First match wins: a repeated column must not
  //    silently override the first.
  const byName = (names: Partial<Record<ImportField, readonly string[]>>) => {
    let found = 0;
    for (const { index } of columns) {
      const h = normaliseHeader(heads[index]);
      if (h === "" || used.has(index)) continue;
      const field = (Object.keys(names) as ImportField[]).find((key) => names[key]!.includes(h));
      if (field && map[field] === undefined) {
        // "Guest" beside a First Name column is something else.
        if (field === "name" && names === OTHER_NAMES && (map.firstName !== undefined || map.lastName !== undefined)) continue;
        take(field, index);
        found++;
      }
    }
    return found;
  };
  byName(COLUMN_ALIASES);

  // 2. Names other systems use, then 3. what is inside the column.
  let guessed = byName(OTHER_NAMES);
  const byContent = (field: "email" | "phone", test: (v: string) => boolean) => {
    if (map[field] !== undefined) return;
    const hit = columns.find(({ index, example }) => {
      if (example === null || used.has(index) || SOMEONE_ELSE.test(normaliseHeader(heads[index]))) return false;
      const values = data.slice(0, SAMPLE).map((r) => clean(r.cells[index])).filter((v): v is string => v !== null);
      return values.length > 0 && values.filter(test).length >= values.length * 0.8;
    });
    if (hit) {
      take(field, hit.index);
      guessed++;
    }
  };
  byContent("email", isPlausibleEmail);
  byContent("phone", looksLikePhone);

  // An empty column that matched nothing holds nothing to lose, so it is not mentioned.
  const shown = columns.filter((c) => c.example !== null || used.has(c.index));
  const nameFound = map.name !== undefined || map.firstName !== undefined || map.lastName !== undefined;
  return {
    columns: shown,
    map,
    needsMatching: guessed > 0 || !nameFound || shown.some((c) => !used.has(c.index)),
    totalDataRows: data.length,
  };
}

/** The file's columns and our best match for them, or null when the file cannot be read (parse it to learn why). */
export function readColumns(text: string): FileColumns | null {
  const read = readRecords(text);
  return "problem" in read ? null : matchColumns(read.records);
}

export function parseCustomersCsv(text: string, opts: ParseOptions = {}): CustomerCsvResult {
  const rows: ParsedCustomer[] = [];
  const rejected: RejectedCustomer[] = [];
  const unreadable = (fileProblem: string, empty = false, totalDataRows = 0): CustomerCsvResult => ({
    rows,
    rejected,
    fileProblem,
    ignoredColumns: [],
    empty,
    repeats: 0,
    totalDataRows,
  });

  const read = readRecords(text);
  if ("problem" in read) return unreadable(read.problem, read.empty, read.totalDataRows);

  const dataRecords = read.records.slice(1);
  const matched = matchColumns(read.records);
  const columnFor = opts.columnMap ?? matched.map;
  const usedColumns = new Set(Object.values(columnFor));
  const ignoredColumns = matched.columns.filter((c) => !usedColumns.has(c.index)).map((c) => c.label);

  if (columnFor.name === undefined && columnFor.firstName === undefined && columnFor.lastName === undefined) {
    return unreadable("Choose the column that has your customers' names.", false, dataRecords.length);
  }

  const at = (cells: string[], key: ImportField): string | null => {
    const idx = columnFor[key];
    if (idx === undefined) return null;
    return clean(cells[idx]);
  };

  // Collision tracking is case-insensitive because the DB index is NOT: two rows
  // differing only in capitalisation would both insert and produce a duplicate
  // person. That is exactly what the Fleet Finesse export contained.
  //
  // Two separate sets, where the old code used one: `existingEmailSet` is who the
  // tenant ALREADY holds (from the DB), and `seenEmailsInFile` is who this file
  // has already named. A row whose email the tenant holds is a duplicate and is
  // rejected — UNLESS `updateExisting` is on, when it is kept and flagged
  // `existing` so the caller fills in only its blank fields. An email repeated
  // within the file is always a duplicate, in either mode.
  const existingEmailSet = new Set(opts.existingEmails ?? []);
  const seenEmailsInFile = new Set<string>();
  const seenLicenses = new Set(opts.existingLicenses ?? []);
  const seenRows = new Set<string>();
  let repeats = 0;

  for (const rec of dataRecords) {
    const { cells, line } = rec;

    let name = at(cells, "name");
    if (!name) {
      const first = at(cells, "firstName");
      const last = at(cells, "lastName");
      name = [first, last].filter(Boolean).join(" ") || null;
    }

    const emailRaw = at(cells, "email");
    const email = emailRaw ? emailRaw.toLowerCase() : null;
    const label = name ?? emailRaw ?? "";

    if (!name || !validName(name)) {
      rejected.push({ line, label, reason: "No name — a customer must have a name with at least one letter" });
      continue;
    }
    name = cleanName(name);

    // Every imported detail the same as an earlier line: the same person again.
    // The created date is left out, because it differs on each trip of one guest.
    const same = JSON.stringify([
      name.toLowerCase(),
      email,
      (at(cells, "phone") ?? "").replace(/\D/g, ""),
      ...(["addressStreet", "addressCity", "addressState", "addressZip", "licenseNumber", "dateOfBirth"] as const).map(
        (key) => (at(cells, key) ?? "").toLowerCase(),
      ),
      // As it will be saved: a trip marked Completed and one marked Cancelled are still one guest.
      readStatus(at(cells, "status")).status,
    ]);
    if (seenRows.has(same)) {
      repeats++;
      continue;
    }
    seenRows.add(same);

    if (name.length > MAX_CELL) {
      rejected.push({ line, label: name.slice(0, 40), reason: `Name is longer than ${MAX_CELL} characters` });
      continue;
    }

    // `existing` means this person is already one of the tenant's customers and,
    // with updateExisting on, the caller fills in only their blank fields rather
    // than inserting a second copy.
    let existing = false;
    if (email !== null) {
      if (!isPlausibleEmail(email)) {
        rejected.push({ line, label, reason: `"${emailRaw}" is not a valid email address` });
        continue;
      }
      if (seenEmailsInFile.has(email)) {
        rejected.push({ line, label, reason: `Duplicate email — ${email} appears more than once in this file` });
        continue;
      }
      if (existingEmailSet.has(email)) {
        if (opts.updateExisting) {
          existing = true;
        } else {
          rejected.push({ line, label, reason: `Duplicate email — ${email} already exists` });
          continue;
        }
      }
      seenEmailsInFile.add(email);
    }

    const over = ([
      ["email", emailRaw], ["phone", at(cells, "phone")],
      ["address", at(cells, "addressStreet")], ["city", at(cells, "addressCity")],
      ["state", at(cells, "addressState")], ["zip", at(cells, "addressZip")],
    ] as [string, string | null][]).find(([, v]) => v !== null && v.length > MAX_CELL);
    if (over) {
      rejected.push({ line, label, reason: `The ${over[0]} value is longer than ${MAX_CELL} characters` });
      continue;
    }

    const licenseNumber = at(cells, "licenseNumber");
    // An existing customer is updated by filling blanks only, and the fill path
    // never writes the licence — so skip the global-uniqueness check for them,
    // or a customer's own licence already on file would falsely reject the row.
    if (licenseNumber && !existing) {
      // idx_customers_license_number_unique has NO tenant predicate, so a clash
      // with another operator's customer would fail the whole insert.
      if (seenLicenses.has(licenseNumber)) {
        rejected.push({
          line,
          label,
          reason: `Licence ${licenseNumber} is already recorded — licence numbers must be unique across the platform`,
        });
        continue;
      }
      seenLicenses.add(licenseNumber);
    }

    const dobRaw = at(cells, "dateOfBirth");
    const dob = dobRaw ? parseDate(dobRaw) : {};
    if (dob.error) {
      rejected.push({ line, label, reason: `Date of birth: ${dob.error}` });
      continue;
    }
    // Spec 02.4 / 02.5: from 1 Jan 1900 up to today, never in the future.
    if (dob.value && !validBirthDate(dob.value)) {
      rejected.push({ line, label, reason: `Date of birth: "${dobRaw}" must be between 1900 and today` });
      continue;
    }

    const createdRaw = at(cells, "createdAt");
    const created = createdRaw ? parseDate(createdRaw) : {};
    // A bad created-date is not worth losing a customer over — drop the date,
    // keep the person, and let the row default to now().
    const createdAt = created.error ? null : created.value ?? null;

    const { status, statusCoerced } = readStatus(at(cells, "status"));

    rows.push({
      line,
      name,
      email,
      phone: at(cells, "phone"),
      addressStreet: at(cells, "addressStreet"),
      addressCity: at(cells, "addressCity"),
      addressState: at(cells, "addressState"),
      addressZip: at(cells, "addressZip"),
      licenseNumber,
      dateOfBirth: dob.value ?? null,
      status,
      statusCoerced,
      createdAt,
      existing,
    });
  }

  return { rows, rejected, fileProblem: null, ignoredColumns, empty: false, repeats, totalDataRows: dataRecords.length };
}

/** Non-fatal observations shown to the operator before they commit the import. */
export interface ImportWarning {
  line: number;
  label: string;
  message: string;
}

export function collectWarnings(rows: ParsedCustomer[]): ImportWarning[] {
  const warnings: ImportWarning[] = [];
  const byPhone = new Map<string, ParsedCustomer[]>();

  for (const r of rows) {
    if (r.email) {
      const bad = suspectTld(r.email);
      if (bad) {
        warnings.push({ line: r.line, label: r.name, message: `Email ends in .${bad}` });
      }
    }
    if (!r.email) {
      warnings.push({ line: r.line, label: r.name, message: "No email address" });
    }
    if (r.statusCoerced) {
      warnings.push({
        line: r.line,
        label: r.name,
        message: `Status "${r.statusCoerced}" was not recognised — imported as Active`,
      });
    }
    if (r.addressStreet && r.addressStreet.includes("@")) {
      warnings.push({ line: r.line, label: r.name, message: "Address column looks like an email address" });
    }
    const digits = (r.phone ?? "").replace(/\D/g, "");
    if (digits) {
      const list = byPhone.get(digits) ?? [];
      list.push(r);
      byPhone.set(digits, list);
    }
  }

  for (const [digits, list] of byPhone) {
    if (list.length > 1) {
      const names = list.map((r) => `${r.name} (line ${r.line})`).join(", ");
      warnings.push({
        line: list[0].line,
        label: list[0].name,
        message: `Same phone +${digits} on ${list.length} rows: ${names} — possible duplicate person`,
      });
    }
  }

  return warnings;
}
