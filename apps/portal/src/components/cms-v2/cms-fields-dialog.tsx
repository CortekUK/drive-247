"use client";

/**
 * Opened by an "Edit <something>" handle on the live preview for values that
 * cannot be typed in place: an address in parts, a map link, the hints inside
 * form boxes. One box per field; Save reports only the fields that changed.
 */

import { useEffect, useState } from "react";

import { Button } from "@/components/ui-v2/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui-v2/dialog";
import { Input } from "@/components/ui-v2/input";
import { Textarea } from "@/components/ui-v2/textarea";

export type CmsFieldTarget = {
  title: string;
  fields: { path: string; label: string; value: string; placeholder?: string; long?: boolean }[];
};

export function CmsFieldsDialog({
  target,
  onClose,
  onSave,
}: {
  target: CmsFieldTarget | null;
  onClose: () => void;
  onSave: (changes: { path: string; before: string; after: string }[]) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    if (target) setValues(Object.fromEntries(target.fields.map((f) => [f.path, f.value ?? ""])));
  }, [target]);

  const changes = (target?.fields ?? [])
    .map((f) => ({ path: f.path, before: f.value ?? "", after: values[f.path] ?? "" }))
    .filter((c) => c.after.trim() !== c.before.trim());

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit {target?.title ?? "details"}</DialogTitle>
          <DialogDescription>It shows on your website once you publish.</DialogDescription>
        </DialogHeader>
        <div className="-mx-1 min-h-0 flex-1 space-y-3 overflow-y-auto px-1 py-1">
          {target?.fields.map((field) => (
            <label key={field.path} className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{field.label}</span>
              {field.long ? (
                <Textarea
                  rows={3}
                  value={values[field.path] ?? ""}
                  placeholder={field.placeholder}
                  onChange={(e) => setValues((prev) => ({ ...prev, [field.path]: e.target.value }))}
                />
              ) : (
                <Input
                  value={values[field.path] ?? ""}
                  placeholder={field.placeholder}
                  onChange={(e) => setValues((prev) => ({ ...prev, [field.path]: e.target.value }))}
                />
              )}
            </label>
          ))}
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={changes.length === 0}
            onClick={() => {
              onSave(changes.map((c) => ({ ...c, after: c.after.trim() })));
              onClose();
            }}
          >
            Save
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
