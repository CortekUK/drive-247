"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNowStrict } from "date-fns";

import { Button } from "@/components/ui-v2/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui-v2/dialog";
import { cn } from "@/lib/utils";
import { FacebookMark, GoogleAdsMark, MetaMark } from "./brand-marks";
import type { GoogleConnection, MetaConnection } from "./growth-store";

/* ──────────────────────────────────────────────────────────────────────────
 * PREVIEW: neither dialog talks to Meta or Google yet. "Continue with
 * Facebook" stands in for Meta's login window and returns sample Pages; the
 * Google URL and key are shown exactly as the real ones will be, but nothing
 * listens on the URL yet. The connected state and "Send a test lead" behave
 * as the real thing will, so the board can be tried end to end.
 * ────────────────────────────────────────────────────────────────────────── */

function BrandTile({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex size-11 items-center justify-center rounded-2xl bg-background ring-1 ring-foreground/10">
      {children}
    </span>
  );
}

function ConnectedLine({ text, since }: { text: string; since: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-emerald-500/[0.07] px-4 py-3 ring-1 ring-emerald-500/15">
      <span className="flex size-6 items-center justify-center rounded-full bg-emerald-500 text-white">
        <Check className="size-3.5" strokeWidth={3} />
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">{text}</p>
        <p className="text-xs text-muted-foreground">Connected {formatDistanceToNowStrict(new Date(since), { addSuffix: true })}</p>
      </div>
    </div>
  );
}

/* ── Meta ─────────────────────────────────────────────────────────────── */

export function ConnectMetaDialog({
  open,
  onOpenChange,
  companyName,
  connection,
  onConnect,
  onTestLead,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyName: string;
  connection: MetaConnection | null;
  onConnect: (c: MetaConnection | null) => void;
  onTestLead: () => void;
}) {
  const [step, setStep] = useState<"start" | "signing" | "pages">("start");
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setStep("start");
      setPicked(null);
    }
  }, [open]);

  const pages = [
    { id: "pg_main", name: companyName || "Your business", followers: "2.4K followers" },
    { id: "pg_ig", name: `${companyName || "Your business"} Instagram`, followers: "Instagram account" },
  ];

  const signIn = () => {
    setStep("signing");
    window.setTimeout(() => {
      setStep("pages");
      setPicked(pages[0].id);
    }, 900);
  };

  const finish = () => {
    const page = pages.find((p) => p.id === picked);
    if (!page) return;
    onConnect({ pageId: page.id, pageName: page.name, connectedAt: new Date().toISOString() });
    toast.success("Meta connected", { description: `New leads from ${page.name} will land in your first stage.` });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid-cols-1 sm:max-w-[440px]">
        <DialogHeader className="gap-3">
          <BrandTile>
            <MetaMark className="size-6" />
          </BrandTile>
          <div className="space-y-1">
            <DialogTitle>{connection ? "Meta" : step === "pages" ? "Pick your Page" : "Connect Meta"}</DialogTitle>
            <DialogDescription>
              {connection
                ? "Leads from your Facebook and Instagram lead forms arrive on the board within seconds."
                : step === "pages"
                  ? "Choose the Page your lead ads run from."
                  : "Bring in every lead from your Facebook and Instagram lead ads. Drive247 only reads leads; it never posts."}
            </DialogDescription>
          </div>
        </DialogHeader>

        {connection ? (
          <div className="space-y-3">
            <ConnectedLine text={connection.pageName} since={connection.connectedAt} />
            <button
              type="button"
              onClick={() => {
                onTestLead();
                toast.success("Test lead sent", { description: "It's at the top of your first stage." });
              }}
              className="text-sm font-medium text-[hsl(var(--v2-link,var(--primary)))] hover:underline"
            >
              Send a test lead
            </button>
          </div>
        ) : step === "pages" ? (
          <div role="radiogroup" aria-label="Facebook Page" className="space-y-2">
            {pages.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={picked === p.id}
                onClick={() => setPicked(p.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left ring-1 transition-colors",
                  picked === p.id ? "bg-primary/[0.06] ring-primary/40" : "ring-foreground/10 hover:bg-muted/60"
                )}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-foreground">
                  {p.name.charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.name}</span>
                  <span className="block text-xs text-muted-foreground">{p.followers}</span>
                </span>
                <span
                  className={cn(
                    "flex size-4 shrink-0 items-center justify-center rounded-full ring-1",
                    picked === p.id ? "bg-primary ring-primary" : "ring-foreground/25"
                  )}
                >
                  {picked === p.id && <span className="size-1.5 rounded-full bg-white" />}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={signIn}
            disabled={step === "signing"}
            className="flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-[#0866FF] text-[15px] font-medium text-white transition-colors hover:bg-[#0759e0] disabled:opacity-80"
          >
            {step === "signing" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <span className="flex size-5 items-center justify-center rounded-full bg-white">
                <FacebookMark className="size-5" />
              </span>
            )}
            Continue with Facebook
          </button>
        )}

        {(connection || step === "pages") && (
          <DialogFooter>
            {connection ? (
              <>
                <Button
                  variant="ghost"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    onConnect(null);
                    toast("Meta disconnected");
                  }}
                >
                  Disconnect
                </Button>
                <Button onClick={() => onOpenChange(false)}>Done</Button>
              </>
            ) : (
              <>
                <Button variant="ghost" onClick={() => setStep("start")}>
                  Back
                </Button>
                <Button onClick={finish} disabled={!picked}>
                  Connect
                </Button>
              </>
            )}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ── Google ───────────────────────────────────────────────────────────── */

function CopyField({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy", { description: "Select the text and copy it by hand." });
    }
  };
  return (
    <div className="min-w-0 space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2 rounded-xl bg-muted/60 py-1 pl-3 pr-1 ring-1 ring-foreground/5">
        <span className={cn("min-w-0 flex-1 truncate text-[13px] text-foreground", mono && "font-mono text-[12px]")} title={value}>
          {value}
        </span>
        <Button variant="ghost" size="icon-sm" onClick={copy} aria-label={`Copy ${label.toLowerCase()}`}>
          {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
        </Button>
      </div>
    </div>
  );
}

export function ConnectGoogleDialog({
  open,
  onOpenChange,
  tenantId,
  googleKey,
  connection,
  onConnect,
  onTestLead,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantId: string;
  googleKey: string;
  connection: GoogleConnection | null;
  onConnect: (c: GoogleConnection | null) => void;
  onTestLead: () => void;
}) {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || "https://api.drive-247.com").replace(/\/$/, "");
  const webhookUrl = `${base}/functions/v1/growth-google-lead?c=${tenantId}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid-cols-1 sm:max-w-[480px]">
        <DialogHeader className="gap-3">
          <BrandTile>
            <GoogleAdsMark className="size-6" />
          </BrandTile>
          <div className="space-y-1">
            <DialogTitle>{connection ? "Google Ads" : "Connect Google Ads"}</DialogTitle>
            <DialogDescription>
              {connection
                ? "Leads from your Google Ads lead forms arrive on the board within seconds."
                : "Paste these two into your Google Ads lead form, and every new lead lands on your board."}
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="min-w-0 space-y-4">
          {connection && <ConnectedLine text="Lead form webhook" since={connection.connectedAt} />}

          <CopyField label="Webhook URL" value={webhookUrl} />
          <CopyField label="Key" value={googleKey} />

          {!connection && (
            <ol className="space-y-2 text-[13px] text-muted-foreground">
              {[
                <>In Google Ads, open your campaign, then <span className="text-foreground">Assets → Lead form</span>.</>,
                <>Under <span className="text-foreground">Lead delivery</span>, choose <span className="text-foreground">Webhook integration</span>.</>,
                <>Paste the URL and key, then click <span className="text-foreground">Send test data</span>.</>,
              ].map((line, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground">
                    {i + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          )}

          {connection && (
            <button
              type="button"
              onClick={() => {
                onTestLead();
                toast.success("Test lead sent", { description: "It's at the top of your first stage." });
              }}
              className="text-sm font-medium text-[hsl(var(--v2-link,var(--primary)))] hover:underline"
            >
              Send a test lead
            </button>
          )}
        </div>

        <DialogFooter>
          {connection ? (
            <>
              <Button
                variant="ghost"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => {
                  onConnect(null);
                  toast("Google Ads disconnected");
                }}
              >
                Disconnect
              </Button>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Later
              </Button>
              <Button
                onClick={() => {
                  onConnect({ connectedAt: new Date().toISOString() });
                  toast.success("Google Ads connected", { description: "New leads will land in your first stage." });
                }}
              >
                I&apos;ve added it
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
