"use client";

/*
 * Book a call with Bryan, for leads (Ghulam, 21 Dec 2026).
 *
 * Reads Bryan's free times from lead_call_calendar() (public, nothing private)
 * and books through the lead-call-book edge function, which uses the same rules
 * as the portal's own call booking, so the two never overlap. `?lead=<id>` in
 * the address (from the drop-off email/SMS) ties the call to that lead. When
 * this browser holds the person's saved signup, their name, email and phone are
 * filled in for them.
 */

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarCheck, Clock, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readLead } from "@/lib/signup-lead";

interface Calendar {
  accepting: boolean;
  host_name?: string;
  host_title?: string;
  host_photo_url?: string;
  duration_minutes?: number;
  timezone?: string;
  slots: string[];
}

interface Booked {
  starts_at: string;
  moved: boolean;
  host_name: string;
  meeting_url: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function supabaseBase(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
}

function anonHeaders(): Record<string, string> {
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  return { apikey: anon, Authorization: `Bearer ${anon}`, "Content-Type": "application/json" };
}

function visitorTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  } catch {
    return "America/New_York";
  }
}

function dayKey(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

function dayLabel(iso: string, tz: string): { weekday: string; date: string } {
  const d = new Date(iso);
  return {
    weekday: new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(d),
    date: new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(d),
  };
}

function timeLabel(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

function fullLabel(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));
}

export function BookACall() {
  const params = useSearchParams();
  const leadParam = params.get("lead");
  const leadId = leadParam && UUID_RE.test(leadParam) ? leadParam : null;
  const tz = useMemo(visitorTz, []);

  const [cal, setCal] = useState<Calendar | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [honey, setHoney] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booked, setBooked] = useState<Booked | null>(null);

  async function loadCalendar() {
    try {
      const res = await fetch(`${supabaseBase()}/rest/v1/rpc/lead_call_calendar`, {
        method: "POST",
        headers: anonHeaders(),
        body: "{}",
      });
      if (!res.ok) throw new Error(String(res.status));
      setCal((await res.json()) as Calendar);
    } catch {
      setLoadError(true);
    }
  }

  useEffect(() => {
    void loadCalendar();
    // The person's own saved signup, from this browser only.
    void readLead().then((lead) => {
      if (!lead) return;
      setName((v) => v || lead.fullName || "");
      setEmail((v) => v || lead.email || "");
      setPhone((v) => v || lead.phone || "");
    });
  }, []);

  const days = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const s of cal?.slots ?? []) {
      const k = dayKey(s, tz);
      map.set(k, [...(map.get(k) ?? []), s]);
    }
    return [...map.entries()];
  }, [cal, tz]);

  useEffect(() => {
    if (!day && days.length) setDay(days[0][0]);
  }, [days, day]);

  const hostFirst = (cal?.host_name ?? "Bryan").split(/\s+/)[0];
  const times = days.find(([k]) => k === day)?.[1] ?? [];

  async function book(e: React.FormEvent) {
    e.preventDefault();
    if (!slot) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${supabaseBase()}/functions/v1/lead-call-book`, {
        method: "POST",
        headers: anonHeaders(),
        body: JSON.stringify({ leadId, startsAt: slot, name, email, phone, notes, timezone: tz, companyWebsite: honey }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.booking) {
        setError(typeof data?.error === "string" ? data.error : "Could not book that time. Please try again.");
        if (res.status === 409) {
          setSlot(null);
          void loadCalendar();
        }
        return;
      }
      setBooked(data.booking as Booked);
    } catch {
      setError("Could not book that time. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (booked) {
    return (
      <section className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
        <CalendarCheck className="mx-auto size-12 text-primary" />
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">You&rsquo;re booked</h1>
        <p className="mt-3 text-muted-foreground">
          Your call with {booked.host_name} is {booked.moved ? "moved to" : "on"}{" "}
          <span className="font-medium text-foreground">{fullLabel(booked.starts_at, tz)}</span>.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">We&rsquo;ve emailed you the details. Need another time? Just reply to that email.</p>
        {booked.meeting_url && (
          <Button asChild className="mt-6">
            <a href={booked.meeting_url}>Join link</a>
          </Button>
        )}
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex items-center gap-4">
        {cal?.host_photo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cal.host_photo_url} alt="" className="size-16 rounded-full object-cover" />
        )}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Book a call with {hostFirst}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {cal?.host_title ? `${cal.host_title} · ` : ""}
            <Clock className="mb-0.5 inline size-3.5" /> {cal?.duration_minutes ?? 30} min, free
          </p>
        </div>
      </div>
      <p className="mt-4 max-w-2xl text-muted-foreground">
        Pick a time that suits you. {hostFirst} will set up your Drive247 account with you, step by step, and answer any questions.
      </p>

      {loadError && <p className="mt-8 text-sm text-destructive">We couldn&rsquo;t load the calendar. Please refresh the page.</p>}
      {!cal && !loadError && (
        <div className="mt-10 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading times…
        </div>
      )}
      {cal && (!cal.accepting || days.length === 0) && (
        <p className="mt-8 rounded-lg border p-4 text-sm text-muted-foreground">
          There are no free times right now. Email{" "}
          <a className="underline" href="mailto:support@drive-247.com">support@drive-247.com</a> and we&rsquo;ll find one with you.
        </p>
      )}

      {cal && cal.accepting && days.length > 0 && (
        <div className="mt-8 grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <h2 className="text-sm font-medium">1. Pick a day</h2>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
              {days.map(([k, list]) => {
                const l = dayLabel(list[0], tz);
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setDay(k);
                      setSlot(null);
                    }}
                    className={`flex min-w-16 flex-col items-center rounded-lg border px-3 py-2 text-sm transition-colors ${
                      day === k ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"
                    }`}
                  >
                    <span className="text-xs">{l.weekday}</span>
                    <span className="font-medium">{l.date}</span>
                  </button>
                );
              })}
            </div>
            <h2 className="mt-6 text-sm font-medium">2. Pick a time</h2>
            <p className="text-xs text-muted-foreground">Times are in your time zone ({tz}).</p>
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {times.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSlot(s)}
                  className={`rounded-md border px-2 py-2 text-sm transition-colors ${
                    slot === s ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"
                  }`}
                >
                  {timeLabel(s, tz)}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={book} className="min-w-0 space-y-4">
            <h2 className="text-sm font-medium">3. Your details</h2>
            <div className="space-y-1.5">
              <Label htmlFor="bc-name">Name</Label>
              <Input id="bc-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bc-email">Email</Label>
              <Input id="bc-email" type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bc-phone">Phone (optional)</Label>
              <Input id="bc-phone" type="tel" maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bc-notes">Anything we should know? (optional)</Label>
              <textarea
                id="bc-notes"
                maxLength={1000}
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              />
            </div>
            {/* Honeypot: people never see it. */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="hidden"
              value={honey}
              onChange={(e) => setHoney(e.target.value)}
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={!slot || busy}>
              {busy ? <Loader2 className="animate-spin" /> : null}
              {slot ? `Book ${fullLabel(slot, tz)}` : "Pick a time first"}
            </Button>
          </form>
        </div>
      )}
    </section>
  );
}
