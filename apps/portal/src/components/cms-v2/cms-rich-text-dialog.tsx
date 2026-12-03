"use client";

/**
 * Opened by an "Edit text" handle on the live preview: formatted text
 * (paragraphs, headings, lists) that is too rich to type into in place.
 * The dialog reports the new HTML; the editor writes it as a draft.
 */

import { useEffect, useState } from "react";

import { Button } from "@/components/ui-v2/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui-v2/dialog";
import { RichTextEditor } from "@/components/website-content/rich-text-editor";

export type RichTarget = { path: string; html: string };

/** Tiptap writes an empty document as one empty paragraph. */
const blank = (html: string) => html.replace(/<p>\s*<\/p>/g, "").trim() === "";

export function CmsRichTextDialog({
  target,
  onClose,
  onSave,
}: {
  target: RichTarget | null;
  onClose: () => void;
  onSave: (html: string) => void;
}) {
  const [html, setHtml] = useState("");

  useEffect(() => {
    if (target) setHtml(target.html);
  }, [target]);

  const changed = target !== null && html !== target.html && !(blank(html) && blank(target.html));

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Edit this text</DialogTitle>
          <DialogDescription>
            Use the toolbar for headings, bold text, lists and links. It shows on your website once you publish.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border">
          {target ? <RichTextEditor content={target.html} onChange={setHtml} placeholder="Write here..." /> : null}
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!changed}
            onClick={() => {
              onSave(blank(html) ? "" : html);
              onClose();
            }}
          >
            Save text
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
