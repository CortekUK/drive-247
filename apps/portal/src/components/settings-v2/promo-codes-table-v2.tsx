"use client";

/**
 * v2 (northwind): the "All Promo Codes" table on Settings → Promo Codes, built
 * from the rentals list's kit (`components/shared/list-table-v2`) on its flat
 * settings surface (`surface="settings"`). No pager: rows arrive 25 at a time
 * as the table scrolls, with one line under the table saying how much is shown
 * while more are to come (none once every code is on screen).
 *
 * Rows open nothing. There is no promo code record route, and the v1 row opens
 * nothing either. Its three controls are kept with the Settings page's own
 * handlers: Copy becomes the code itself, as a button, and Edit and Delete sit
 * IN the row as labelled icon buttons (team lead, Sep 20 2026 — the same review
 * that brought the Extras controls out of their menu), still opening the page's
 * Edit dialog and its delete confirmation, both shared with v1. The ⋯ menu
 * stays for the phone rows, where a stacked row has no room beside its facts.
 *
 * Those two buttons are the EXTRAS table's, down to the glyph (team lead,
 * Sep 21 2026): a plain `Pencil` and `Trash2` at `size-4` inside a ghost
 * `LIST_ROW_ACTION` button, `gap-0.5` apart in a right-aligned row, each with a
 * one-word tooltip and a `${verb} promo code ${code}` label, and only Delete
 * taking the destructive hover. `settings-v2-extras-promos-states.test.tsx`
 * compares the two tables' buttons directly, so the pair cannot drift again.
 *
 * The progressive-rows hook lives HERE, not on the Settings page: the table sits
 * inside a Radix `TabsContent` that unmounts while another settings tab is open,
 * below the page's early returns. Mounting the hook with its table mounts it with
 * its sentinel.
 *
 * The page's query neither pages nor counts, so every code is already in memory
 * and a growing slice is the whole mechanism. There is no `serverTotal`.
 *
 * v1's Type column is folded into Value. `type` is only ever 'percentage' or
 * 'value' (the create and edit selects offer nothing else), and Value already
 * prints the one as "12.5%" and the other as money, so the column repeated what
 * its neighbour says.
 *
 * EXTREME DATA. A long code truncates with the full code in its title (the copy
 * button still copies all of it). Money and percentages are never cut: a
 * too-wide amount wraps inside its cell instead of running into the next one.
 * An expired code says so. Below `sm` the 880px table would hide Value, Expires
 * and the ⋯ menu off the right edge with no scroll cue, so phones get one
 * stacked row per code instead, with the same menu and the same footer.
 */

import { format } from "date-fns";
import { Copy, MoreHorizontal, Pencil, Power, Trash2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui-v2/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui-v2/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui-v2/tooltip";
import {
  LIST_CLASSES,
  LIST_ROW_ACTION,
  ListBody,
  ListCell,
  ListFooter,
  ListHead,
  ListRow,
  ListStatusText,
  ListTable,
  ListTableHeader,
  useProgressiveRows,
} from "@/components/shared/list-table-v2";
import {
  formatSettingsMoney,
  formatSettingsNumber,
  SETTINGS_PHONE_FACTS,
  TruncatedText,
} from "@/components/settings-v2/section-states";
import { parseLocalDate } from "@/lib/date-utils";
import { isPromoExpired } from "@/lib/settings-money-states";
import { cn } from "@/lib/utils";

/** The fields this table reads. A `promocodes` row satisfies it. */
export interface PromoCodeRowV2 {
  id: string;
  name: string;
  code: string;
  type: string;
  value: number;
  created_at: string;
  expires_at: string;
  max_users: number;
  min_duration_days: number | null;
  /** Upper bound; null = no ceiling, i.e. "min or more". */
  max_duration_days?: number | null;
  /** false = turned off: the booking site refuses it and never auto-applies it. */
  is_active?: boolean | null;
  /** Listed on the booking site's Promotions page. */
  show_on_site?: boolean | null;
}

/** A code is off only when it was turned off explicitly; older rows have no flag. */
export function isPromoOff(promo: Pick<PromoCodeRowV2, "is_active">): boolean {
  return promo.is_active === false;
}

const Blank = () => <span className="text-muted-foreground">—</span>;

/**
 * How a duration tier reads, in one phrase.
 *
 * A tier with no ceiling is still "N+ days", which is what every tier meant
 * before `max_duration_days` existed. With a ceiling it becomes a range, and
 * when the two ends meet it is a fixed-length package — the case Moore Luxe
 * needed, where "4 days" must NOT catch a five-day rental.
 */
function durationRuleLabel(
  min: number | null | undefined,
  max: number | null | undefined,
): string | null {
  if (!min || min <= 0) return null;
  if (max == null) return `${formatSettingsNumber(min)}+ days`;
  if (max === min) return `${formatSettingsNumber(min)} days exactly`;
  return `${formatSettingsNumber(min)}–${formatSettingsNumber(max)} days`;
}

/**
 * `created_at` and `expires_at` are written as `yyyy-MM-dd`. `new Date()` reads
 * that as UTC midnight and prints the previous day west of Greenwich, so the
 * value is parsed as the local calendar day it names. A value that does not
 * parse prints as a dash with the raw text in its title.
 */
function promoDateLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = parseLocalDate(value);
  return Number.isNaN(date.getTime()) ? null : format(date, "PP");
}

function PromoDate({ value, expiry, off }: { value: string | null | undefined; expiry?: boolean; off?: boolean }) {
  const label = promoDateLabel(value);
  if (expiry && off && label) {
    // Turned off wins over the date: the code does nothing whatever its expiry.
    return (
      <span className="block">
        <span className="whitespace-nowrap text-muted-foreground">{label}</span>{" "}
        <span className="whitespace-nowrap">
          <ListStatusText tone="muted">Off</ListStatusText>
        </span>
      </span>
    );
  }
  if (!label) {
    return value ? (
      <span className="text-muted-foreground" title={value}>
        —
      </span>
    ) : (
      <Blank />
    );
  }
  if (expiry && isPromoExpired(value)) {
    // Each part keeps to one line; the pair wraps between them when the column
    // is too narrow (the cell allows it), instead of running into Max users.
    return (
      <span className="block">
        <span className="whitespace-nowrap text-muted-foreground">{label}</span>{" "}
        <span className="whitespace-nowrap">
          <ListStatusText tone="danger">Expired</ListStatusText>
        </span>
      </span>
    );
  }
  return <span className={LIST_CLASSES.text}>{label}</span>;
}

/** "12.5%" or the tenant's money, never truncated. */
export function promoValueLabel(promo: Pick<PromoCodeRowV2, "type" | "value">, currencyCode: string): string {
  return promo.type === "percentage"
    ? formatSettingsNumber(promo.value, { suffix: "%" })
    : formatSettingsMoney(promo.value, currencyCode);
}

interface PromoMenuProps<T> {
  promo: T;
  onEdit: (promo: T) => void;
  onDelete: (promo: T) => void;
  /** Turns the code off (or back on) without deleting it. */
  onToggleActive?: (promo: T) => void;
}

function PromoRowMenu<T extends PromoCodeRowV2>({ promo, onEdit, onDelete, onToggleActive }: PromoMenuProps<T>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={LIST_ROW_ACTION}
          aria-label={`Actions for promo code ${promo.code}`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      {/* Surface tone: this row menu sits on a light Settings table, where the
          default translucent near-black panel reads as an OS menu. */}
      <DropdownMenuContent tone="surface" align="end" className="w-auto">
        {/* The same glyphs and the same 14px size the Extras row menu uses, so
            the phone rows do not disagree with the table above them either. */}
        <DropdownMenuItem onClick={() => onEdit(promo)}>
          <Pencil className="h-3.5 w-3.5" />
          Edit
        </DropdownMenuItem>
        {onToggleActive && (
          <DropdownMenuItem onClick={() => onToggleActive(promo)}>
            <Power className="h-3.5 w-3.5" />
            {isPromoOff(promo) ? "Turn on" : "Turn off"}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onDelete(promo)}>
          <Trash2 className="h-3.5 w-3.5" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * One row control: an icon button that says what it does on hover and to a
 * screen reader. The same shape Extras and Custom pricing use, so the three
 * Pricing tables read alike.
 */
function IconAction({
  icon: Icon,
  label,
  tooltip,
  onClick,
  destructive,
}: {
  icon: LucideIcon;
  label: string;
  tooltip: string;
  onClick: () => void;
  destructive?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn(LIST_ROW_ACTION, destructive && "hover:text-destructive")}
          onClick={onClick}
          aria-label={label}
        >
          <Icon className="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

/**
 * v1's Edit and Delete, in the row rather than behind the ⋯ menu.
 *
 * `Pencil`, not `FilePenLine` (team lead, Sep 21 2026: "for edit and delete use
 * the same icons and things as used in extras"). Every other v2 row Edit —
 * Extras' `ExtraRowActions`, Custom pricing's holiday rows — is a plain pencil;
 * this table was the only one drawing a page-with-a-pencil, which read as
 * "open a document" rather than "edit this row". Everything else about the two
 * buttons is already the same `IconAction` shape, so the icon was the drift.
 */
function PromoRowActions<T extends PromoCodeRowV2>({ promo, onEdit, onDelete, onToggleActive }: PromoMenuProps<T>) {
  const off = isPromoOff(promo);
  return (
    <div className="flex justify-end gap-0.5">
      <IconAction icon={Pencil} tooltip="Edit" label={`Edit promo code ${promo.code}`} onClick={() => onEdit(promo)} />
      {onToggleActive && (
        <IconAction
          icon={Power}
          tooltip={off ? "Turn on" : "Turn off"}
          label={`${off ? "Turn on" : "Turn off"} promo code ${promo.code}`}
          onClick={() => onToggleActive(promo)}
        />
      )}
      <IconAction
        icon={Trash2}
        tooltip="Delete"
        label={`Delete promo code ${promo.code}`}
        onClick={() => onDelete(promo)}
        destructive
      />
    </div>
  );
}

function CopyCode({ code, onCopy, className }: { code: string; onCopy: (code: string) => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => onCopy(code)}
      title={code}
      aria-label={`Copy promo code ${code}`}
      className={cn("group flex min-w-0 max-w-full items-center gap-1.5 text-left", className)}
    >
      <span className={`min-w-0 truncate font-mono text-[13px] ${LIST_CLASSES.text}`}>{code}</span>
      <Copy className="size-3 shrink-0 text-muted-foreground group-hover:text-foreground" aria-hidden="true" />
    </button>
  );
}

export function PromoCodesTableV2<T extends PromoCodeRowV2>({
  promos,
  resetKey,
  currencyCode,
  canEdit,
  onCopy,
  onEdit,
  onDelete,
  onToggleActive,
}: {
  /** Every promo code the page's query returned, in its order. */
  promos: T[];
  /** Changes with the result set only (the tenant): see `useProgressiveRows`. */
  resetKey: string;
  currencyCode: string;
  /** `canEditSettings('promos')`: without it the row shows no Edit or Delete. */
  canEdit: boolean;
  /** The v1 Copy button's handler. */
  onCopy: (code: string) => void;
  /** The v1 Edit button's handler. */
  onEdit: (promo: T) => void;
  /** The v1 Delete button's handler. */
  onDelete: (promo: T) => void;
  /** Turn a code off or back on (v2 only; v1 has no such control). */
  onToggleActive?: (promo: T) => void;
}) {
  const promoRows = useProgressiveRows(promos, resetKey);

  return (
    <>
      {/* Phones: one stacked row per code. The table below is hidden here. */}
      <ul className="space-y-2 sm:hidden" aria-label="Promo codes">
        {promoRows.visible.map((promo) => (
          <li key={promo.id} className="flex items-start gap-3 rounded-2xl bg-muted/40 px-4 py-3">
            <div className="min-w-0 flex-1 space-y-1">
              <TruncatedText text={promo.name} className={LIST_CLASSES.identifier} />
              {promo.show_on_site ? <p className="text-xs text-primary">On your website</p> : null}
              <CopyCode code={promo.code} onCopy={onCopy} />
              <p className={cn(SETTINGS_PHONE_FACTS.line, "text-sm")}>
                <span
                  className={cn(
                    "tabular-nums [overflow-wrap:anywhere]",
                    LIST_CLASSES.text,
                    Number(promo.value) < 0 && "text-red-500 dark:text-red-400",
                  )}
                >
                  {promoValueLabel(promo, currencyCode)}
                </span>
                <span className={cn("tabular-nums", SETTINGS_PHONE_FACTS.afterDot)}>
                  <PromoDate value={promo.expires_at} expiry off={isPromoOff(promo)} />
                </span>
              </p>
              <p className={cn(SETTINGS_PHONE_FACTS.line, "text-xs text-muted-foreground tabular-nums")}>
                <span>{formatSettingsNumber(promo.max_users)} max uses</span>
                <span className={SETTINGS_PHONE_FACTS.afterDot}>
                  {durationRuleLabel(promo.min_duration_days, promo.max_duration_days)
                    ? `Applies by itself on ${durationRuleLabel(promo.min_duration_days, promo.max_duration_days)}`
                    : "Typed at checkout"}
                </span>
              </p>
            </div>
            {canEdit && <PromoRowMenu promo={promo} onEdit={onEdit} onDelete={onDelete} onToggleActive={onToggleActive} />}
          </li>
        ))}
      </ul>

      <div className="hidden sm:block">
        {/* One provider for the whole table: a tooltip per row would mount a
            provider per row. `delayDuration` matches Custom pricing's. */}
        <TooltipProvider delayDuration={300}>
          <ListTable rows={promoRows} minWidth="min-w-[880px]" surface="settings">
            <ListTableHeader>
              {/* Widths measured at the 944px card with Manrope. Code holds a
                  16-character code and its copy mark; Value "AED 12,500.00"; each
                  date "May 28, 2026"; Max users and Auto-apply their own headings,
                  which are wider than any value under them; the last column holds
                  Edit and Delete. Name takes the rest and truncates with its full
                  text in a tooltip. */}
              <ListHead className="w-[16%]">Name</ListHead>
              <ListHead className="w-[17%]">Code</ListHead>
              {/* The one money column: right, so the figures stack. */}
              <ListHead className="w-[12.5%] text-right">Value</ListHead>
              <ListHead className="w-[11%]">Created</ListHead>
              <ListHead className="w-[12.5%]">Expires</ListHead>
              <ListHead className="w-[10%]">Max users</ListHead>
              <ListHead className="w-[10.5%]">Auto-apply</ListHead>
              {/* The actions column only for someone who can use it: for a
                  viewer it was a blank column with nothing under its blank
                  heading. */}
              {canEdit && (
                <ListHead className="w-[10.5%] text-right">
                  <span className="sr-only">Actions</span>
                </ListHead>
              )}
            </ListTableHeader>
            <ListBody>
              {promoRows.visible.map((promo) => (
                <ListRow key={promo.id}>
                  <ListCell>
                    <span className={`block truncate ${LIST_CLASSES.identifier}`} title={promo.name}>
                      {promo.name}
                    </span>
                    {promo.show_on_site ? <span className="block text-xs text-primary">On your website</span> : null}
                  </ListCell>
                  {/* v1's Copy button, now the code itself: one click copies it. */}
                  <ListCell onClick={(e) => e.stopPropagation()}>
                    <CopyCode code={promo.code} onCopy={onCopy} />
                  </ListCell>
                  {/* Never truncated: an ellipsis here hides money. A value too wide
                      for the column wraps inside it instead of overlapping. */}
                  <ListCell className="text-right tabular-nums">
                    <span
                      className={cn(
                        "block [overflow-wrap:anywhere]",
                        LIST_CLASSES.text,
                        Number(promo.value) < 0 && "text-red-500 dark:text-red-400",
                      )}
                    >
                      {promoValueLabel(promo, currencyCode)}
                    </span>
                  </ListCell>
                  <ListCell className="tabular-nums">
                    <PromoDate value={promo.created_at} />
                  </ListCell>
                  <ListCell className="tabular-nums whitespace-normal">
                    <PromoDate value={promo.expires_at} expiry off={isPromoOff(promo)} />
                  </ListCell>
                  <ListCell className="tabular-nums">
                    <span className={`block [overflow-wrap:anywhere] ${LIST_CLASSES.text}`}>
                      {formatSettingsNumber(promo.max_users)}
                    </span>
                  </ListCell>
                  {/* v1's amber badge for an auto-applied code, as coloured text. */}
                  <ListCell>
                    {durationRuleLabel(promo.min_duration_days, promo.max_duration_days) ? (
                      <ListStatusText tone="info">{durationRuleLabel(promo.min_duration_days, promo.max_duration_days)}</ListStatusText>
                    ) : (
                      <ListStatusText tone="muted">Manual</ListStatusText>
                    )}
                  </ListCell>
                  {/* Edit and Delete, v1's two buttons, in the row. Clicks stop here. */}
                  {canEdit && (
                    <ListCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <PromoRowActions promo={promo} onEdit={onEdit} onDelete={onDelete} onToggleActive={onToggleActive} />
                    </ListCell>
                  )}
                </ListRow>
              ))}
            </ListBody>
          </ListTable>
        </TooltipProvider>
      </div>
      <ListFooter rows={promoRows} one="promo code" many="promo codes" hideWhenAllShown />
    </>
  );
}
