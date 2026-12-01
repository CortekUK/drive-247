"use client";

/**
 * Opened by a "Change link" handle on the live preview: where a button or a
 * menu link takes the visitor. Pick one of the website's pages, or type any
 * web address, email or phone number. The editor writes it as a draft.
 */

import { useEffect, useState } from "react";

import { Button } from "@/components/ui-v2/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui-v2/dialog";
import { Input } from "@/components/ui-v2/input";
import { cn } from "@/lib/utils";

export type LinkTarget = { path: string; href: string; label: string; inList?: boolean };

/** The site's own pages, in menu order. */
export const SITE_LINKS: { href: string; label: string }[] = [
  { href: "/", label: "Home" },
  { href: "/fleet", label: "Fleet and Pricing" },
  { href: "/booking", label: "Book a car" },
  { href: "/promotions", label: "Promotions" },
  { href: "/reviews", label: "Reviews" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/blog", label: "Blog" },
  { href: "/privacy", label: "Privacy policy" },
  { href: "/terms", label: "Terms and conditions" },
];

/** Accepts a site path, a web address, an email or a phone number. Returns the stored form, or null. */
export function normaliseHref(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  if (/^(mailto|tel):/i.test(value)) return value;
  if (/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(value)) return value;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return `mailto:${value}`;
  if (/^\+?[\d\s()-]{6,}$/.test(value)) return `tel:${value.replace(/[^\d+]/g, "")}`;
  if (/^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(value)) return `https://${value}`;
  return null;
}

export function CmsLinkDialog({
  target,
  onClose,
  onSave,
}: {
  target: LinkTarget | null;
  onClose: () => void;
  onSave: (href: string) => void;
}) {
  const [custom, setCustom] = useState("");
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    const own = SITE_LINKS.some((link) => link.href === target.href);
    setPicked(own ? target.href : null);
    setCustom(own ? "" : target.href);
  }, [target]);

  const href = picked ?? normaliseHref(custom);
  const invalid = picked === null && custom.trim() !== "" && href === null;

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Change where this goes</DialogTitle>
          <DialogDescription>
            {target?.label ? `“${target.label}” ` : "This link "}opens the page you choose.
          </DialogDescription>
        </DialogHeader>

        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">A page on your website</p>
          <div className="grid grid-cols-2 gap-1.5">
            {SITE_LINKS.map((link) => (
              <button
                key={link.href}
                type="button"
                onClick={() => {
                  setPicked(link.href);
                  setCustom("");
                }}
                className={cn(
                  "rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                  picked === link.href ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"
                )}
              >
                {link.label}
                <span className="block text-xs text-muted-foreground">{link.href}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">Or another address</p>
          <Input
            value={custom}
            onChange={(e) => {
              setCustom(e.target.value);
              setPicked(null);
            }}
            placeholder="https://..., an email or a phone number"
            aria-invalid={invalid}
          />
          {invalid ? (
            <p className="mt-1.5 text-xs text-destructive">
              Type a full web address (https://...), an email or a phone number.
            </p>
          ) : null}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!href || href === target?.href}
            onClick={() => {
              if (!href) return;
              onSave(href);
              onClose();
            }}
          >
            Save link
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
