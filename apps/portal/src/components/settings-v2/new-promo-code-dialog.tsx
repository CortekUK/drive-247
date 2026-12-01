"use client";

/**
 * The promo code dialog. Opens blank to make a code, or filled in to change
 * one (`editId`; the website editor's "Edit" button on a code card).
 *
 * The "New promo code" dialog. Settings, Promo codes opens it from its
 * "Add promo code" button, and the website editor opens the same dialog from
 * "+ Add promo code" on the Promotions page, so a code is made the same way
 * wherever the operator is.
 */

import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Calendar as CalendarIcon, Loader2 } from "lucide-react";

import { Button as ButtonV2 } from "@/components/ui-v2/button";
import { Calendar as CalendarV2 } from "@/components/ui-v2/calendar";
import { Checkbox } from "@/components/ui-v2/checkbox";
import {
  Dialog as DialogV2,
  DialogContent as DialogContentV2,
  DialogDescription as DialogDescriptionV2,
  DialogFooter as DialogFooterV2,
  DialogHeader as DialogHeaderV2,
  DialogTitle as DialogTitleV2,
} from "@/components/ui-v2/dialog";
import { Input as InputV2 } from "@/components/ui-v2/input";
import { Popover as PopoverV2, PopoverContent as PopoverContentV2, PopoverTrigger as PopoverTriggerV2 } from "@/components/ui-v2/popover";
import {
  Select as SelectV2,
  SelectContent as SelectContentV2,
  SelectItem as SelectItemV2,
  SelectTrigger as SelectTriggerV2,
  SelectValue as SelectValueV2,
} from "@/components/ui-v2/select";
import { SettingsSaveState, describeSaveError } from "@/components/settings-v2/section-states";
import { SettingsField, Unit } from "@/components/settings-v2/settings-kit";
import { useTenant } from "@/contexts/TenantContext";
import { useAuditLog } from "@/hooks/use-audit-log";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { promoSaveError, validatePromoDraft, visiblePromoIssues } from "@/lib/settings-money-states";

const digitsOnly = (value: string) => value.replace(/[^0-9]/g, "");

const blankForm = (showOnSite: boolean) => ({
  name: "",
  code: "",
  promo_id: 1,
  type: "percentage",
  value: "",
  created_at: new Date(),
  expires_at: new Date(new Date().setMonth(new Date().getMonth() + 1)),
  max_users: "",
  min_duration_days: "",
  max_duration_days: "",
  show_on_site: showOnSite,
});

/** A saved code as the form holds it. Dates are stored as plain days, so they are read as local days. */
const formFromRow = (row: any): ReturnType<typeof blankForm> => ({
  name: String(row.name ?? ""),
  code: String(row.code ?? ""),
  promo_id: Number(row.promo_id) || 1,
  type: String(row.type ?? "percentage"),
  value: row.value == null ? "" : String(row.value),
  created_at: row.created_at ? new Date(`${String(row.created_at).slice(0, 10)}T00:00:00`) : new Date(),
  expires_at: row.expires_at ? new Date(`${String(row.expires_at).slice(0, 10)}T00:00:00`) : new Date(),
  max_users: row.max_users == null ? "" : String(row.max_users),
  min_duration_days: row.min_duration_days == null ? "" : String(row.min_duration_days),
  max_duration_days: row.max_duration_days == null ? "" : String(row.max_duration_days),
  show_on_site: row.show_on_site === true,
});

export function NewPromoCodeDialog({
  open,
  onOpenChange,
  defaultShowOnSite = false,
  onCreated,
  editId = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Ticked already when the dialog is opened from the website's Promotions page. */
  defaultShowOnSite?: boolean;
  onCreated?: (id: string) => void;
  /** Change this saved code instead of making a new one. */
  editId?: string | null;
}) {
  const { tenant } = useTenant();
  const { logAction } = useAuditLog();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(() => blankForm(defaultShowOnSite));
  const [submitted, setSubmitted] = useState(false);

  // The same list (and cache key) the Settings page reads, so codes are checked for duplicates.
  const { data: promoCodes, error: listError } = useQuery({
    queryKey: ["promocodes", tenant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("promocodes")
        .select("*")
        .eq("tenant_id", tenant!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!tenant?.id && open,
  });

  const create = useMutation({
    mutationFn: async (draft: ReturnType<typeof blankForm>) => {
      if (!tenant?.id) throw new Error("Tenant ID not found");
      if (editId) {
        const { error } = await (supabase as any)
          .from("promocodes")
          .update({
            name: draft.name,
            code: draft.code,
            type: draft.type,
            value: parseFloat(draft.value),
            created_at: format(draft.created_at, "yyyy-MM-dd"),
            expires_at: format(draft.expires_at, "yyyy-MM-dd"),
            max_users: parseInt(draft.max_users) || 1,
            min_duration_days: parseInt(draft.min_duration_days) || null,
            max_duration_days: parseInt(draft.max_duration_days) || null,
            show_on_site: draft.show_on_site,
          })
          .eq("id", editId)
          .eq("tenant_id", tenant.id);
        if (error) throw error;
        return { id: editId };
      }
      const { data, error } = await (supabase as any)
        .from("promocodes")
        .insert({
          name: draft.name,
          code: draft.code,
          promo_id: draft.promo_id,
          type: draft.type,
          value: parseFloat(draft.value),
          created_at: format(draft.created_at, "yyyy-MM-dd"),
          expires_at: format(draft.expires_at, "yyyy-MM-dd"),
          max_users: parseInt(draft.max_users) || 1,
          min_duration_days: parseInt(draft.min_duration_days) || null,
          // NULL = no ceiling, i.e. "min or more".
          max_duration_days: parseInt(draft.max_duration_days) || null,
          show_on_site: draft.show_on_site,
          tenant_id: tenant.id,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data as { id: string };
    },
    onSuccess: (row) => {
      toast({ title: "Success", description: editId ? "Promo code updated" : "Promo code created successfully" });
      logAction({ action: editId ? "promotion_updated" : "promotion_created", entityType: "promotion", entityId: row?.id || "unknown", details: { section: "promo_codes" } });
      queryClient.invalidateQueries({ queryKey: ["promocodes"] });
      setForm(blankForm(defaultShowOnSite));
      onOpenChange(false);
      onCreated?.(row.id);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: describeSaveError(promoSaveError(error)), variant: "destructive" });
    },
  });

  // A fresh form each time it opens.
  useEffect(() => {
    if (!open) return;
    create.reset();
    setSubmitted(false);
    if (!editId) setForm(blankForm(defaultShowOnSite));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultShowOnSite, editId]);

  // Editing: fill the form once the saved code is in the list.
  const editRow = editId ? (promoCodes ?? []).find((p: any) => p.id === editId) : null;
  const [filledFor, setFilledFor] = useState<string | null>(null);
  useEffect(() => {
    if (!open) {
      setFilledFor(null);
      return;
    }
    if (editRow && filledFor !== editRow.id) {
      setForm(formFromRow(editRow));
      setFilledFor(editRow.id);
    }
  }, [open, editRow, filledFor]);

  // {number}{first 3 letters of the name}{value}, the first number not taken.
  const generate = useCallback(() => {
    if (!form.name || !form.value) return;
    const namePart = form.name.substring(0, 3).toUpperCase().replace(/[^A-Z0-9]/g, "");
    const taken = new Set((promoCodes ?? []).map((p: any) => p.code));
    let id = 1;
    while (taken.has(`${id}${namePart}${form.value}`) && id <= 10000) id++;
    setForm((prev) => ({ ...prev, code: `${id}${namePart}${form.value}`, promo_id: id }));
  }, [form.name, form.value, promoCodes]);

  // A new code is made up from the name and value; an existing code keeps its own.
  useEffect(() => {
    if (!editId) generate();
  }, [form.name, form.value, promoCodes, generate, editId]);

  const codeTaken =
    !!form.code &&
    (promoCodes ?? []).some((p: any) => p.id !== editId && String(p.code).toUpperCase() === form.code.toUpperCase());
  const codeError = codeTaken ? "This code already exists. Please use a unique code." : "";
  const issues = visiblePromoIssues(validatePromoDraft(form), submitted);
  const checkUnavailable = !promoCodes;

  const submit = () => {
    if (Object.keys(validatePromoDraft(form)).length > 0) {
      setSubmitted(true);
      return;
    }
    if (codeError) return;
    create.mutate(form);
  };

  const fieldError = (message?: string) => (message ? <span role="alert" className="text-destructive">{message}</span> : undefined);

  const dateField = (value: Date | undefined, onPick: (date: Date) => void, label: string) => (
    <PopoverV2>
      <PopoverTriggerV2 asChild>
        <ButtonV2
          variant="outline"
          className="w-full justify-start font-normal"
          aria-label={`${label}: ${value ? format(value, "PPP") : "pick a date"}`}
        >
          <CalendarIcon data-icon="inline-start" className="text-muted-foreground" />
          {value ? format(value, "PPP") : <span className="text-muted-foreground">Pick a date</span>}
        </ButtonV2>
      </PopoverTriggerV2>
      <PopoverContentV2 className="w-auto p-0" align="start">
        <CalendarV2 mode="single" selected={value} onSelect={(date) => date && onPick(date)} initialFocus />
      </PopoverContentV2>
    </PopoverV2>
  );

  return (
    // Closing mid-save would leave the operator unsure whether the code was made.
    <DialogV2 open={open} onOpenChange={(next) => !create.isPending && onOpenChange(next)}>
      <DialogContentV2 className="sm:max-w-2xl">
        <DialogHeaderV2>
          <DialogTitleV2>{editId ? "Edit promo code" : "New promo code"}</DialogTitleV2>
          <DialogDescriptionV2>
            A code customers type at checkout, or a discount that applies by itself on longer rentals.
          </DialogDescriptionV2>
        </DialogHeaderV2>
        <div className="-mx-1 max-h-[70vh] overflow-y-auto px-1 py-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <SettingsField label="Name" htmlFor="v2_promo_name" hint={fieldError(issues.name)}>
              <InputV2
                id="v2_promo_name"
                placeholder="Winter sale"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                aria-invalid={issues.name ? true : undefined}
              />
            </SettingsField>
            <SettingsField label="Discount" htmlFor="v2_promo_value" hint={fieldError(issues.value)}>
              <div className="flex gap-2">
                <SelectV2 value={form.type} onValueChange={(val) => setForm((prev) => ({ ...prev, type: val }))}>
                  <SelectTriggerV2 className="w-32 shrink-0" aria-label="Discount type">
                    <SelectValueV2 />
                  </SelectTriggerV2>
                  <SelectContentV2 tone="surface">
                    <SelectItemV2 value="percentage">Percent</SelectItemV2>
                    <SelectItemV2 value="value">Amount</SelectItemV2>
                  </SelectContentV2>
                </SelectV2>
                <InputV2
                  id="v2_promo_value"
                  type="text"
                  inputMode="decimal"
                  placeholder={form.type === "percentage" ? "10" : "20.00"}
                  value={form.value}
                  onChange={(e) => setForm((prev) => ({ ...prev, value: e.target.value.replace(/[^0-9.]/g, "") }))}
                  aria-invalid={issues.value ? true : undefined}
                />
              </div>
            </SettingsField>
            <SettingsField
              label="Code"
              htmlFor="v2_promo_code"
              hint={
                checkUnavailable ? (
                  listError ? (
                    <span className="text-destructive">Couldn&apos;t check existing codes. Close this and try again.</span>
                  ) : (
                    "Checking existing codes…"
                  )
                ) : codeError ? (
                  <span className="text-destructive">{codeError}</span>
                ) : (
                  "Made from the name and discount. You can change it."
                )
              }
            >
              <div className="flex gap-2">
                <InputV2
                  id="v2_promo_code"
                  value={form.code}
                  onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value.toUpperCase().replace(/\s/g, "") }))}
                  placeholder="SUMMER20"
                  aria-invalid={codeError ? true : undefined}
                />
                <ButtonV2 variant="outline" onClick={generate}>
                  Generate
                </ButtonV2>
              </div>
            </SettingsField>
            <SettingsField label="Starts">
              {dateField(form.created_at, (date) => setForm((prev) => ({ ...prev, created_at: date })), "Starts")}
            </SettingsField>
            <SettingsField label="Expires" hint={fieldError(issues.expires_at)}>
              {dateField(form.expires_at, (date) => setForm((prev) => ({ ...prev, expires_at: date })), "Expires")}
            </SettingsField>
            <SettingsField label="Max uses" htmlFor="v2_promo_max_users" hint={fieldError(issues.max_users)}>
              <InputV2
                id="v2_promo_max_users"
                type="text"
                inputMode="numeric"
                placeholder="100"
                value={form.max_users}
                onChange={(e) => setForm((prev) => ({ ...prev, max_users: digitsOnly(e.target.value) }))}
                aria-invalid={issues.max_users ? true : undefined}
              />
            </SettingsField>
            <SettingsField
              label="Apply by itself on rentals of"
              htmlFor="v2_promo_min_duration"
              hint="Optional. Leave empty for a code customers type. Only for rentals paid in full."
              className="sm:col-span-2"
            >
              <div className="flex items-center gap-2">
                <InputV2
                  id="v2_promo_min_duration"
                  type="text"
                  inputMode="numeric"
                  placeholder="14"
                  value={form.min_duration_days}
                  onChange={(e) => setForm((prev) => ({ ...prev, min_duration_days: digitsOnly(e.target.value) }))}
                  className="w-24"
                />
                <Unit>days</Unit>
                <Unit>up to</Unit>
                <InputV2
                  id="v2_promo_max_duration"
                  type="text"
                  inputMode="numeric"
                  placeholder="any"
                  value={form.max_duration_days}
                  onChange={(e) => setForm((prev) => ({ ...prev, max_duration_days: digitsOnly(e.target.value) }))}
                  className="w-24"
                />
                <Unit>days</Unit>
              </div>
            </SettingsField>
            <label htmlFor="v2_promo_show_on_site" className="flex cursor-pointer items-start gap-3 sm:col-span-2">
              <Checkbox
                id="v2_promo_show_on_site"
                checked={form.show_on_site}
                onCheckedChange={(checked) => setForm((prev) => ({ ...prev, show_on_site: checked === true }))}
                className="mt-0.5"
              />
              <span>
                <span className="block text-sm font-medium">Show on my website</span>
                <span className="block text-sm text-muted-foreground">
                  Lists this code on your booking site&apos;s Promotions page until it expires.
                </span>
              </span>
            </label>
          </div>
        </div>
        {create.isError && !create.isPending ? <SettingsSaveState status="error" error={promoSaveError(create.error)} /> : null}
        <DialogFooterV2>
          <ButtonV2 variant="outline" onClick={() => onOpenChange(false)} disabled={create.isPending}>
            Cancel
          </ButtonV2>
          <ButtonV2 onClick={submit} disabled={create.isPending || !!codeError || checkUnavailable || (!!editId && !editRow)}>
            {create.isPending && <Loader2 className="animate-spin" data-icon="inline-start" />}
            {editId ? "Save changes" : "Add promo code"}
          </ButtonV2>
        </DialogFooterV2>
      </DialogContentV2>
    </DialogV2>
  );
}
