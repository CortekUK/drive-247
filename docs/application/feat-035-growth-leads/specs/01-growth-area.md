# Spec 01 · The Growth area, who sees it, who can do what

**Feature:** feat-035 · Growth: Leads · **PRD stories:** 1, 23, 24 · **Status:** Built

## What this covers
The third option, **Growth**, in the v2 sidebar's top switch (`Portal | Website | Growth`), the
**Leads** group with its **Board** and **Sources** tabs, the routes, the server-side gate
(v2 only, northwind only), the new manager permission key, and the role → what-you-can-do matrix
enforced where data is written. It stops at the board's contents (spec 02 onward).

## Behaviour
- **01.1** The v2 portal sidebar top switch shows three options, in order: Portal, Website, Growth (it showed two before).
- **01.2** The switch is a sliding pill sized for three options; choosing Growth slides the pill to the third.
- **01.3** `⌥3` (Alt+3) selects Growth; `⌥1` Portal, `⌥2` Website.
- **01.4** Growth shows exactly one group, "Leads", with two tabs: **Board** (`/growth/leads`) and **Sources** (`/growth/leads/sources`).
- **01.5** Opening `/growth` with no tab redirects to `/growth/leads`.
- **01.6** Growth is available only to a tenant on portal **v2**. For a v1 tenant there is no Growth switch option and `/growth*` returns the portal's not-found page.
- **01.7** Growth is available only to the **northwind** tenant. For any other v2 tenant there is no Growth option and `/growth*` returns not-found. The gate is its own area in `lib/v2.ts`, checked on the server like `/rewards` and `/integrations`.
- **01.8** The gate is enforced on the server (the route resolves `notFound()`), not only by hiding the switch.
- **01.9** A manager permission tab key `growth` exists in `lib/permissions.ts`, grantable as `viewer` or `editor`, and mapped to the `/growth` route.
- **01.10** On the board, a head_admin, an admin, ops, and a manager with **editor** access to growth can do everything (add, drag, edit, note, delete). A viewer, and a manager with **viewer** access to growth, can open and read only.
- **01.11** For sources and stage messages, only head_admin and admin can change them; ops, manager-editor, viewer and manager-viewer can look but not change. (Sources/messages are built in later parts; the permission line is defined here.)
- **01.12** A manager with neither viewer nor editor access to growth has no Growth switch option, and `/growth*` returns not-found for them.
- **01.13** Every board write (stage add/rename/reorder/remove; card move/edit/add/note/delete) is refused at the database for a look-only user, whatever the UI shows. Enforced by the `growth_can_edit()` RLS helper.
- **01.14** A super admin accessing northwind sees Growth as that tenant would.

## Worked examples
None.

## Database
- No new table in this spec.
- New helper `growth_can_edit()` → boolean. True when the caller's `app_users` role is `head_admin`, `admin` or `ops`, **or** the caller is a `manager` with a `manager_permissions` row `tab_key='growth', access_level='editor'`; false otherwise (including viewer and manager-viewer). `SECURITY DEFINER`, `STABLE`. Used by the write (insert/update/delete) RLS policies on every `growth_*` table in specs 02–06.
- Ships in the single Part-1 migration `supabase/migrations/<ts>_growth_leads_part1.sql`.

## Functions
None. Gating is the Next.js server layout/route plus RLS; no edge function.

## Screens
- **portal** · `components/shared/layout/app-sidebar-v2.tsx` — the three-way switch, `⌥3`, and the Growth rail showing the Leads group (Board, Sources).
- **portal** · routes `app/(dashboard)/growth/page.tsx` (redirect to `/growth/leads`), `app/(dashboard)/growth/leads/page.tsx`, `app/(dashboard)/growth/leads/sources/page.tsx` — each gated server-side (`serverIsV2('growth')` + northwind), else `notFound()`.

## Money and safety
No money. A tenant's leads, stages and settings must never be visible to another tenant, and a look-only user must never be able to write. Both are enforced by RLS: select by tenant; write by tenant **and** `growth_can_edit()`.

## Proof
| Statement | Proved by |
|---|---|
| 01.1, 01.4, 01.5, 01.9 | `evals/01-growth-area.mjs` (nav config + permissions constants) |
| 01.6, 01.7, 01.8, 01.12 | QA report (the `/growth` route returns not-found as v1 / another tenant / no-access — Next middleware, not reachable from an eval). The eval proves the data gate behind them: a visitor reads no growth rows (RLS), and every growth table has RLS on. |
| 01.10, 01.11, 01.13 | `evals/01-growth-area.mjs` (an editor's write succeeds; a visitor's write is refused and writes nothing; the write policy on every growth table calls `growth_can_edit()`). The per-role matrix for a viewer / ops / manager is in the QA report — the eval kit has no login for those roles. |
| 01.2, 01.3, 01.14 | QA report (visual / interaction / impersonation) |

## Not in this spec
The board's contents (02–06), the Sources cards and connecting (Part 2), and the actual
stage-message behaviour (Part 3). The permission line for those is defined here but built later.
