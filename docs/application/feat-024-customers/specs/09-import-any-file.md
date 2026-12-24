# Spec 09 · Import customers from any CSV file

**Feature:** feat-024 · Customers · **PRD stories:** import a list · **Status:** Built

## What this covers
How the portal's Import CSV reads a file whose columns are not ours: fewer columns, more columns, other names, or a file from another system such as Turo. Asked for by Ghulam on 24 Dec 2026. It stops where the existing import begins: the review window and saving.

## Behaviour
- **09.1** A file whose every column has a name we know exactly goes straight to the review window. No matching window is shown.
- **09.2** Any other readable file opens the matching window, with every column we recognise already filled in.
- **09.3** A column is matched by its exact name first, then by a name other systems use ("Cell no", "Guest", "DL #"), then, for email and phone only, by what is inside it.
- **09.4** A column is taken as email or phone by its contents only when at least 80% of its filled cells look like one, and never when its name says it belongs to someone else (emergency contact, agent, company).
- **09.5** One column can go into only one of our details. When two columns have the same known name, the first is used and the second is listed as not imported.
- **09.6** Only a name is needed (Name, or First name or Last name). Continue without one is refused with "Choose the column that has your customers' names."
- **09.7** A detail that is not in the file is saved empty. The customer is still imported.
- **09.8** A column that goes nowhere is listed as "Not imported" in the matching window and in the review window. It never stops the import. An empty column is not mentioned.
- **09.9** The operator's own choice always wins over our match.
- **09.10** A row whose imported details are all the same as an earlier row is left out and counted as a repeat, so a guest with several trips is added once. The created date is not compared, and a status we do not know counts as Active.
- **09.11** Two rows with the same name and any other detail different are two customers.
- **09.12** Every row is accounted for: ready + cannot import + repeats = rows in the file.
- **09.13** A file whose first line is a customer instead of column names is refused, and says so.
- **09.14** A date followed by a time ("1990-04-12 00:00:00") is read as the day.
- **09.15** In the matching window the matched details have a tick, an example and Change; the others have a menu. Choosing one moves it to Matched.

## Worked examples
None.

## Database
None.

## Functions
None. `apps/portal/src/lib/customers-csv.ts`: `readColumns(text)` returns the columns, our match and whether to ask; `parseCustomersCsv(text, { columnMap })` reads the rows with the operator's choice.

## Screens
Portal, Customers, Import CSV: `customer-csv-import-dialog.tsx`, with the matching step in `customer-csv-match-step.tsx`.

## Money and safety
No money. Nothing is saved before the review window's Import button. Emails already in this company and license numbers already on the platform are still refused.

## Proof
| Statement | Proved by |
|---|---|
| 09.1 to 09.5, 09.7 to 09.14 | `evals/09-import-any-file.test.ts` (Vitest) |
| 09.6 (the message), 09.15 | QA report (a person has to see it) |

## Not in this spec
Emergency contact, company name and ID number cannot be imported yet. Notes for columns we have no place for. Turo's real column names: the test file is our best guess until we have a real one.
