"use client";

import { useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui-v2/button";
import { Switch } from "@/components/ui-v2/switch";
import { Checkbox } from "@/components/ui-v2/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui-v2/dialog";
import { useAuth } from "@/stores/auth-store";
import { GoogleAdsMark, MetaMark } from "./brand-marks";
import {
  useGrowthSources,
  type GrowthGoogleAccount,
  type GrowthMetaPage,
  type GrowthProvider,
  type GrowthSourceRow,
} from "./use-growth-sources";

/**
 * Growth > Leads > Sources (feat-035 Part 2).
 *
 * Connect Facebook/Instagram Pages and Google Ads lead forms, set the per-source
 * Demo report-back switch, and the new-lead alert. Only a head admin or admin may
 * connect; everyone else sees the state read-only. Only leads from a lead FORM
 * reach the board — an ad that sends people to the website does not.
 */
export function GrowthSourcesPage() {
  const { hasRole } = useAuth();
  const canConnect = hasRole(["head_admin", "admin"]);
  const s = useGrowthSources();
  const [googleDetails, setGoogleDetails] = useState<{ webhook_url: string; key: string } | null>(null);

  return (
    <div className="w-full space-y-4">
      <p className="text-sm text-muted-foreground">
        Only leads from a lead form — the form someone fills in inside Facebook, Instagram or Google — arrive on the board. An
        ad that sends people to your website does not.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Meta */}
        <SourceShell mark={<MetaMark className="size-6" />} name="Facebook &amp; Instagram" source={s.meta}>
          {s.meta?.status === "connected" ? (
            <ConnectedBody label={s.meta.account_label} onDisconnect={canConnect ? () => s.disconnect.mutate("meta") : undefined} />
          ) : (
            <div className="mt-3 space-y-3">
              <p className="text-sm text-muted-foreground">
                Sign in with your Facebook account and choose the Pages Drive may use. New enquiries land on the board within seconds.
              </p>
              {canConnect && (
                <Button size="sm" className="gap-2" disabled={s.connectMeta.isPending} onClick={() => s.connectMeta.mutate()}>
                  {s.connectMeta.isPending && <Loader2 className="size-4 animate-spin" />}
                  Continue with Facebook
                </Button>
              )}
            </div>
          )}
          {s.meta?.status === "connected" && (
            <DemoSwitch disabled={!canConnect} on={s.meta.demo_report_back} onChange={(on) => s.setDemo.mutate({ provider: "meta", on })} />
          )}
        </SourceShell>

        {/* Google */}
        <SourceShell mark={<GoogleAdsMark className="size-6" />} name="Google Ads" source={s.google}>
          {s.google && s.google.status !== "disconnected" ? (
            <div className="mt-3 space-y-3">
              {s.google.account_label && <p className="text-sm">{s.google.account_label}</p>}
              {/* Webhook instructions only when a key was just minted (the fallback path). */}
              {googleDetails && (
                <GoogleInstructions details={googleDetails} waiting={s.google.status === "waiting"} connected={s.google.status === "connected"} />
              )}
              {!googleDetails && s.google.status === "waiting" && (
                <p className="text-[11px] text-amber-700">Waiting for the first enquiry — it turns Connected when one comes through.</p>
              )}
              {canConnect && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={s.rotateGoogle.isPending}
                    onClick={() => s.rotateGoogle.mutate(undefined, { onSuccess: (d) => setGoogleDetails(d as { webhook_url: string; key: string }) })}>
                    {googleDetails ? "New key" : "Use a webhook instead"}
                  </Button>
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => { setGoogleDetails(null); s.disconnect.mutate("google"); }}>
                    Disconnect
                  </Button>
                </div>
              )}
              <DemoSwitch disabled={!canConnect} on={s.google.demo_report_back} onChange={(on) => s.setDemo.mutate({ provider: "google", on })} />
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              <p className="text-sm text-muted-foreground">
                Sign in with Google and choose your Ads account — enquiries from your lead forms land on the board. No key to paste.
              </p>
              {canConnect && (
                <div className="space-y-2">
                  <Button size="sm" className="gap-2" disabled={s.connectGoogle.isPending}
                    onClick={() => s.connectGoogle.mutate()}>
                    {s.connectGoogle.isPending && <Loader2 className="size-4 animate-spin" />}
                    Connect Google Ads
                  </Button>
                  <button type="button" className="block text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                    disabled={s.connectGoogleWebhook.isPending}
                    onClick={() => s.connectGoogleWebhook.mutate(undefined, { onSuccess: (d) => setGoogleDetails(d as { webhook_url: string; key: string }) })}>
                    Prefer to paste a webhook? Get a key instead
                  </button>
                </div>
              )}
            </div>
          )}
        </SourceShell>
      </div>

      {/* New-lead alert + test */}
      <div className="rounded-2xl bg-background p-5 ring-1 ring-foreground/[0.07]">
        <h3 className="text-sm font-semibold">New-lead alert</h3>
        <p className="mt-1 text-sm text-muted-foreground">We tell you the moment a lead arrives, with a button to call them and a button to open their card.</p>
        <div className="mt-4 space-y-3">
          <ToggleRow label="Email the company" disabled={!canConnect} on={s.alerts.email_enabled}
            onChange={(on) => s.setAlert.mutate({ ...s.alerts, email_enabled: on })} />
          <ToggleRow label="Text the company" hint="Needs a Telnyx connection (set up in Automatic messages)" disabled
            on={s.alerts.sms_enabled} onChange={() => {}} />
        </div>
        {canConnect && (
          <div className="mt-4 flex gap-2">
            <Button size="sm" variant="outline" disabled={s.sendTestLead.isPending} onClick={() => s.sendTestLead.mutate("meta")}>
              Send a test lead
            </Button>
          </div>
        )}
      </div>

      <MetaPagePicker
        pages={s.pendingMetaPages}
        pending={s.attachMeta.isPending}
        onCancel={s.cancelMetaPicker}
        onAttach={(ids) => s.attachMeta.mutate(ids)}
      />

      <GoogleAccountPicker
        accounts={s.pendingGoogleAccounts}
        pending={s.attachGoogle.isPending}
        onCancel={s.cancelGooglePicker}
        onAttach={(ids) => s.attachGoogle.mutate(ids)}
      />
    </div>
  );
}

/**
 * After the Google popup returns, the operator picks which Ads account(s) belong
 * to THIS tenant. Only the ticked accounts are polled for leads — a Google login
 * can reach many accounts, and each tenant must only receive its own.
 */
function GoogleAccountPicker({
  accounts, pending, onCancel, onAttach,
}: {
  accounts: GrowthGoogleAccount[] | null;
  pending: boolean;
  onCancel: () => void;
  onAttach: (ids: string[]) => void;
}) {
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const ids = Object.keys(selected).filter((id) => selected[id]);

  return (
    <Dialog open={!!accounts} onOpenChange={(open) => { if (!open) { onCancel(); setSelected({}); } }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Which account is this?</DialogTitle>
          <DialogDescription>
            Choose the Google Ads account whose lead-form enquiries should arrive on this board. Only the accounts you tick are connected.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {(accounts ?? []).map((a) => (
            <label key={a.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/50">
              <Checkbox
                checked={!!selected[a.id]}
                onCheckedChange={(v) => setSelected((s) => ({ ...s, [a.id]: !!v }))}
              />
              <span className="text-sm">{a.name}{a.name !== a.id && <span className="ml-1 text-xs text-muted-foreground">({a.id})</span>}</span>
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => { onCancel(); setSelected({}); }}>Cancel</Button>
          <Button
            className="gap-2"
            disabled={!ids.length || pending}
            onClick={() => onAttach(ids)}
          >
            {pending && <Loader2 className="size-4 animate-spin" />}
            Connect {ids.length ? `${ids.length} account${ids.length === 1 ? "" : "s"}` : "account"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * After the Facebook popup returns, the operator picks which Page(s) belong to
 * THIS tenant. Only the ticked Pages are subscribed to leads — an account can
 * manage many Pages, and each tenant must only receive its own.
 */
function MetaPagePicker({
  pages, pending, onCancel, onAttach,
}: {
  pages: GrowthMetaPage[] | null;
  pending: boolean;
  onCancel: () => void;
  onAttach: (ids: string[]) => void;
}) {
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const ids = Object.keys(selected).filter((id) => selected[id]);

  return (
    <Dialog open={!!pages} onOpenChange={(open) => { if (!open) { onCancel(); setSelected({}); } }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Which Page is this?</DialogTitle>
          <DialogDescription>
            Choose the Facebook or Instagram Page whose leads should arrive on this board. Only the Pages you tick are connected.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {(pages ?? []).map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/50">
              <Checkbox
                checked={!!selected[p.id]}
                onCheckedChange={(v) => setSelected((s) => ({ ...s, [p.id]: !!v }))}
              />
              <span className="text-sm">{p.name}</span>
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => { onCancel(); setSelected({}); }}>Cancel</Button>
          <Button
            className="gap-2"
            disabled={!ids.length || pending}
            onClick={() => onAttach(ids)}
          >
            {pending && <Loader2 className="size-4 animate-spin" />}
            Connect {ids.length ? `${ids.length} Page${ids.length === 1 ? "" : "s"}` : "Page"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SourceShell({ mark, name, source, children }: { mark: React.ReactNode; name: string; source: GrowthSourceRow | null; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-background p-5 ring-1 ring-foreground/[0.07]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {mark}
          <h3 className="text-sm font-semibold" dangerouslySetInnerHTML={{ __html: name }} />
        </div>
        <StatusPill status={source?.status ?? "disconnected"} />
      </div>
      {source?.last_error && <p className="mt-2 text-xs text-destructive">{source.last_error}</p>}
      {children}
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, { text: string; cls: string }> = {
    connected: { text: "Connected", cls: "bg-emerald-50 text-emerald-700" },
    waiting: { text: "Waiting for a test enquiry", cls: "bg-amber-50 text-amber-700" },
    error: { text: "Error", cls: "bg-red-50 text-red-700" },
    disconnected: { text: "Not connected", cls: "bg-muted text-muted-foreground" },
  };
  const m = map[status] ?? map.disconnected;
  return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${m.cls}`}>{m.text}</span>;
}

function ConnectedBody({ label, onDisconnect }: { label: string | null; onDisconnect?: () => void }) {
  return (
    <div className="mt-3 space-y-3">
      {label && <p className="text-sm">{label}</p>}
      {onDisconnect && <Button size="sm" variant="ghost" className="text-destructive" onClick={onDisconnect}>Disconnect</Button>}
    </div>
  );
}

function DemoSwitch({ on, onChange, disabled }: { on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <div className="mt-4 flex items-start justify-between gap-3 border-t border-foreground/[0.06] pt-4">
      <div>
        <p className="text-sm font-medium">Report booked leads back <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">Demo</span></p>
        <p className="text-xs text-muted-foreground">Records that a booked lead would be reported to the ad platform. Not sent yet.</p>
      </div>
      <Switch checked={on} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

function ToggleRow({ label, hint, on, onChange, disabled }: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <Switch checked={on} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

function GoogleInstructions({ details, waiting, connected }: { details: { webhook_url: string; key: string } | null; waiting: boolean; connected: boolean }) {
  return (
    <div className="space-y-3 rounded-xl bg-muted/40 p-3">
      <p className="text-xs text-muted-foreground">
        In Google Ads, open your lead form → <span className="font-medium">Lead delivery options</span> → <span className="font-medium">Webhook integration</span>, then paste:
      </p>
      {details ? (
        <>
          <CopyField label="Webhook URL" value={details.webhook_url} />
          <CopyField label="Key" value={details.key} />
          <p className="text-[11px] text-muted-foreground">Save the key now — rotate to see a new one.</p>
        </>
      ) : (
        <p className="text-[11px] text-muted-foreground">Press “New key” to see the link and key again.</p>
      )}
      <ol className="list-decimal space-y-0.5 pl-4 text-[11px] text-muted-foreground">
        <li>Paste the URL into Webhook URL.</li>
        <li>Paste the Key into Key.</li>
        <li>Press “Send test data” — a test enquiry appears on the board.</li>
      </ol>
      {waiting && !connected && <p className="text-[11px] text-amber-700">Waiting for the first enquiry — it turns Connected when one comes through.</p>}
    </div>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <div className="mt-0.5 flex items-center gap-2">
        <code className="flex-1 truncate rounded-md bg-background px-2 py-1 text-[11px] ring-1 ring-foreground/[0.07]">{value}</code>
        <Button size="icon" variant="ghost" className="size-7 shrink-0"
          onClick={() => { navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
          {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
        </Button>
      </div>
    </div>
  );
}
