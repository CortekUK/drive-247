// feat-024 · spec 09 · Import customers from any CSV file.
import { describe, expect, it } from "vitest";
import { parseCustomersCsv, readColumns, type ColumnMap } from "../../../../apps/portal/src/lib/customers-csv";

/** Our details → the heading each was matched to. */
const matched = (csv: string) => {
  const f = readColumns(csv)!;
  return Object.fromEntries(Object.entries(f.map).map(([k, i]) => [k, f.columns.find((c) => c.index === i)!.label]));
};
const accounted = (csv: string, columnMap?: ColumnMap) => {
  const r = parseCustomersCsv(csv, { columnMap });
  expect(r.rows.length + r.rejected.length + r.repeats).toBe(r.totalDataRows);
  return r;
};

const OURS = "Name,Email,Phone,Address,City,State,ZIP,Driver's License,Date of Birth,Status,Date Created\nJohn Carter,john@example.com,(312) 555-0141,12 Lake St,Chicago,IL,60601,C123,1990-04-12,Active,2024-01-02\n";
const OTHER = "Renter,Mail ID,Cell no,Home Address,DL #,Born,Fav car,Agent\nJohn Carter,john@example.com,(312) 555-0141,12 Lake St,C123-4567,04/12/1990,Tesla,Sam\nAna Diaz,ana@example.com,(312) 555-0142,9 Oak St,D999,05/01/1988,BMW,Sam\n";
const TURO = [
  "Trip ID,Guest,Vehicle,Trip start,Trip end,Status,Total earnings",
  "48210377,John Carter,Toyota Corolla,11/02/2026,11/05/2026,Completed,$182.40",
  "48210378,Ana Diaz,Toyota Corolla,11/06/2026,11/07/2026,Completed,$60.00",
  "48210379,John Carter,Honda Civic,11/08/2026,11/09/2026,Cancelled,$0.00",
].join("\n");

describe("09 import any file", () => {
  it("09.1 our own column names skip the matching window", () => {
    expect(readColumns(OURS)!.needsMatching).toBe(false);
    const r = accounted(OURS);
    expect(r.rows[0]).toMatchObject({ name: "John Carter", licenseNumber: "C123", dateOfBirth: "1990-04-12", addressZip: "60601" });
    expect(r.ignoredColumns).toEqual([]);
  });
  it("09.2 other names, or an extra column, open the matching window", () => {
    expect(readColumns(OTHER)!.needsMatching).toBe(true);
    expect(readColumns("Name,Email,Fav car\nJohn,j@example.com,Tesla\n")!.needsMatching).toBe(true);
    expect(readColumns("Who,Email\nJohn,j@example.com\n")!.needsMatching).toBe(true);
  });
  it("09.3 names other systems use, then what is inside", () => {
    expect(matched(OTHER)).toEqual({ name: "Renter", email: "Mail ID", phone: "Cell no", addressStreet: "Home Address", licenseNumber: "DL #", dateOfBirth: "Born" });
    expect(matched("Client,Col A,Contact\nJohn,j@example.com,(312) 555-0141\n")).toEqual({ name: "Client", email: "Col A", phone: "Contact" });
  });
  it("09.3 an exact name beats a looser one, whichever comes first", () => {
    expect(matched("Driver,Customer Name\nSam,John\n").name).toBe("Customer Name");
    expect(matched("Guest,First Name,Last Name\n2,John,Carter\n")).toEqual({ firstName: "First Name", lastName: "Last Name" });
  });
  it("09.4 someone else's contact, a reference number and a date are not guessed", () => {
    const m = matched("Name,Emergency contact email,Agent phone,Ref,Card,When\nJohn,mum@example.com,(312) 555-0199,3125550141,4242 4242 4242 4242,2026-11-02 10:30\n");
    expect(m).toEqual({ name: "Name" });
    // Half the cells are emails: not enough.
    expect(matched("Name,Info\nA B,a@example.com\nC D,hello\n")).toEqual({ name: "Name" });
  });
  it("09.5 a repeated column name uses the first and lists the second", () => {
    const csv = "Name,Phone,Phone\nJohn,111,222\n";
    const r = accounted(csv);
    expect(r.rows[0].phone).toBe("111");
    expect(r.ignoredColumns).toEqual(["Phone (column 3)"]);
  });
  it("09.7 fewer columns: the rest is empty", () => {
    const r = accounted("Customer,Mobile\nJohn Carter,(312) 555-0141\n");
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ name: "John Carter", phone: "(312) 555-0141", email: null, licenseNumber: null, dateOfBirth: null });
  });
  it("09.8 extra columns are listed and stop nothing; empty ones are not mentioned; one with no heading is", () => {
    const r = accounted("Name,Fav car,Blank,\nJohn,Tesla,,VIP\n");
    expect(r.rows).toHaveLength(1);
    expect(r.ignoredColumns).toEqual(["Fav car", "Column 4"]);
  });
  it("09.9 the operator's choice wins", () => {
    const csv = "Client,Contact,Ref 1\nJohn,Mary,C123\n";
    const r = accounted(csv, { name: 1, licenseNumber: 2 });
    expect(r.rows[0]).toMatchObject({ name: "Mary", licenseNumber: "C123" });
    expect(r.ignoredColumns).toEqual(["Client"]);
    expect(parseCustomersCsv(csv, { columnMap: {} }).fileProblem).toContain("names");
  });
  it("09.10 a Turo file adds each guest once", () => {
    const r = accounted(TURO);
    expect(r.rows.map((x) => x.name)).toEqual(["John Carter", "Ana Diaz"]);
    expect(r.repeats).toBe(1);
    expect(r.ignoredColumns).toEqual(["Trip ID", "Vehicle", "Trip start", "Trip end", "Total earnings"]);
  });
  it("09.10 the same guest with an email is a repeat, not an error", () => {
    const r = accounted("Name,Email,Created\nJohn,j@example.com,2024-01-01\njohn,J@example.com,2024-02-01\n");
    expect([r.rows.length, r.repeats, r.rejected.length]).toEqual([1, 1, 0]);
  });
  it("09.11 the same name with anything different is two customers", () => {
    expect(accounted("Name,Phone\nJohn,111\nJohn,222\n").rows).toHaveLength(2);
    expect(accounted("Name,Status\nJohn,Active\nJohn,Blocked\n").rows).toHaveLength(2);
    // Same email, different phone: still refused as before.
    const r = accounted("Name,Email,Phone\nJohn,j@example.com,1\nJohn,j@example.com,2\n");
    expect([r.rows.length, r.rejected.length]).toEqual([1, 1]);
  });
  it("09.12 every row is counted, bad ones included", () => {
    const r = accounted("Guest,Email\nJohn,j@example.com\nJohn,j@example.com\n,x@example.com\nAna,not-an-email\n");
    expect([r.rows.length, r.repeats, r.rejected.length, r.totalDataRows]).toEqual([1, 1, 2, 4]);
  });
  it("09.13 a file with no column names is refused", () => {
    const csv = "John Carter,john@example.com\nAna,ana@example.com\n";
    expect(readColumns(csv)).toBeNull();
    expect(parseCustomersCsv(csv).fileProblem).toContain("first line");
  });
  it("09.14 a date with a time is read as the day", () => {
    expect(accounted("Name,DOB\nA B,1990-04-12 00:00:00\nC D,1990-04-12T00:00:00Z\nE F,04/12/1990 12:00 AM\n").rows.map((r) => r.dateOfBirth)).toEqual(["1990-04-12", "1990-04-12", "1990-04-12"]);
  });
  it("09.2 semicolons, a BOM, quotes and Windows line ends still read", () => {
    const r = accounted('\uFEFFRenter;Cell no;Home Address\r\n"Carter, John";(312) 555-0141;"12 Lake St\r\nChicago"\r\n');
    expect(r.rows[0]).toMatchObject({ name: "Carter, John", addressStreet: "12 Lake St Chicago" });
  });
  it("09.2 empty files, headings only and too many rows are refused as before", () => {
    for (const csv of ["", "Name,Email\n", "Name\n" + "John\n".repeat(5001)]) {
      expect(readColumns(csv)).toBeNull();
      expect(parseCustomersCsv(csv).fileProblem).toBeTruthy();
    }
  });
});
