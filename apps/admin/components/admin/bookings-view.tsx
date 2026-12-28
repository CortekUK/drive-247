'use client';

/**
 * Rental Companies → Bookings (Ghulam, 23 Dec 2026).
 *
 * Every meeting anyone booked with us, in one calendar laid out like Google
 * Calendar, so Bryan sees them all in one place: a company's onboarding call,
 * a lead's call and a strategy call from the website. Month, Week and a plain
 * list (Schedule). Click a meeting for who, when, how to reach them and the
 * meeting link.
 *
 * The rows come from public.admin_meeting_bookings()
 * (supabase/migrations/20261223120000_admin_meeting_bookings.sql), which
 * merges the four tables meetings are kept in. Times are shown in this
 * computer's time zone.
 *
 * Meeting link (Ghulam, 23 Dec): every meeting shows its link. Company and
 * lead calls use Bryan's one link (onboarding_call_settings.meeting_url, the
 * same one the booking emails and calendar invites send); it can be set or
 * changed from the top of this page. A website strategy call has its own.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight, Copy, Loader2, Mail, Pencil, Phone, Video } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PAGE_DESCRIPTION, PAGE_HEADER, PAGE_HEADER_TEXT, PAGE_TITLE } from '@/components/admin/header-buttons';
import { toast } from '@/components/ui/sonner';

interface Meeting {
  source: 'company' | 'lead' | 'website';
  id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  name: string | null;
  company: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  meeting_url: string | null;
  timezone: string | null;
  tenant_id: string | null;
  lead_id: string | null;
  booked_at: string | null;
}

type View = 'month' | 'week' | 'schedule';
const VIEWS: { id: View; label: string }[] = [
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
  { id: 'schedule', label: 'Schedule' },
];

/** One colour per kind of meeting, as Google Calendar colours its calendars. */
const KIND: Record<Meeting['source'], { label: string; dot: string; chip: string; block: string }> = {
  company: {
    label: 'Company onboarding call',
    dot: 'bg-primary',
    chip: 'text-foreground hover:bg-primary/10',
    block: 'border-primary bg-primary/10 text-primary dark:text-foreground',
  },
  lead: {
    label: 'Lead call',
    dot: 'bg-emerald-500',
    chip: 'text-foreground hover:bg-emerald-500/10',
    block: 'border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
  },
  website: {
    label: 'Website strategy call',
    dot: 'bg-sky-500',
    chip: 'text-foreground hover:bg-sky-500/10',
    block: 'border-sky-500 bg-sky-500/10 text-sky-800 dark:text-sky-300',
  },
};

const DAY_MS = 86_400_000;
const HOUR_PX = 48;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const startOfWeek = (d: Date) => addDays(startOfDay(d), -d.getDay());
const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
/** "10am", "2:30pm": the short form Google uses inside a month cell. */
const shortTime = (iso: string) => {
  const d = new Date(iso);
  const h = d.getHours() % 12 || 12;
  const m = d.getMinutes();
  return `${h}${m ? `:${String(m).padStart(2, '0')}` : ''}${d.getHours() < 12 ? 'am' : 'pm'}`;
};
const longDay = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

const who = (m: Meeting) => m.name || m.company || m.email || 'Someone';
const isOff = (m: Meeting) => m.status === 'cancelled';

/** What happened to the meeting, in a word. */
function outcome(m: Meeting): { label: string; className: string } {
  if (m.status === 'cancelled') return { label: 'Cancelled', className: 'text-muted-foreground' };
  if (m.status === 'completed') return { label: 'Done', className: 'text-success' };
  if (m.status === 'missed') return { label: 'Missed', className: 'text-destructive' };
  if (new Date(m.ends_at).getTime() < Date.now()) return { label: 'Past', className: 'text-muted-foreground' };
  return { label: 'Upcoming', className: 'text-primary' };
}

export function BookingsView() {
  const [meetings, setMeetings] = useState<Meeting[] | null>(null);
  const [view, setView] = useState<View>('month');
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const [open, setOpen] = useState<Meeting | null>(null);
  const [now, setNow] = useState(() => new Date());
  /** Bryan's meeting link; undefined while loading. */
  const [link, setLink] = useState<string | null | undefined>(undefined);
  const [editingLink, setEditingLink] = useState(false);

  const load = useCallback(async () => {
    const [{ data, error }, settings] = await Promise.all([
      (supabase as any).rpc('admin_meeting_bookings', {
        p_from: new Date(Date.now() - 365 * DAY_MS).toISOString(),
        p_to: new Date(Date.now() + 365 * DAY_MS).toISOString(),
      }),
      (supabase as any).from('onboarding_call_settings').select('meeting_url').eq('id', true).maybeSingle(),
    ]);
    if (!settings.error) setLink(settings.data?.meeting_url ?? null);
    if (error) {
      console.error('Bookings failed to load:', error);
      toast.error('Could not load bookings');
      setMeetings((m) => m ?? []);
      return;
    }
    setMeetings((data ?? []) as Meeting[]);
  }, []);

  // A new booking shows within a minute, and at once when the tab is opened again.
  useEffect(() => {
    void load();
    const t = setInterval(() => { void load(); setNow(new Date()); }, 60_000);
    const onFocus = () => { void load(); setNow(new Date()); };
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, [load]);

  const byDay = useMemo(() => {
    const map = new Map<string, Meeting[]>();
    for (const m of meetings ?? []) {
      const k = dayKey(new Date(m.starts_at));
      map.set(k, [...(map.get(k) ?? []), m]);
    }
    return map;
  }, [meetings]);

  const upcoming = (meetings ?? []).filter((m) => !isOff(m) && new Date(m.ends_at) >= now && m.status === 'booked');
  const next = upcoming[0];

  const move = (dir: -1 | 1) => {
    if (view === 'week') setCursor((c) => addDays(c, 7 * dir));
    else setCursor((c) => new Date(c.getFullYear(), c.getMonth() + dir, 1));
  };
  const title = view === 'month' || view === 'schedule'
    ? cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : weekTitle(startOfWeek(cursor));
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <div className="space-y-6">
      <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', PAGE_HEADER)}>
        <div className={PAGE_HEADER_TEXT}>
          <h1 className={cn('text-2xl sm:text-3xl font-bold tracking-tight', PAGE_TITLE)}>Bookings</h1>
          <p className={cn('text-sm text-muted-foreground', PAGE_DESCRIPTION)}>
            {!meetings
              ? 'Loading…'
              : upcoming.length === 0
                ? 'No meeting coming up'
                : <>
                    {upcoming.length} coming up · next{' '}
                    <button type="button" className="text-primary hover:underline" onClick={() => setOpen(next)}>
                      {who(next)}, {new Date(next.starts_at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} at {time(next.starts_at)}
                    </button>
                  </>}
          </p>
        </div>
        <MeetingLinkControl link={link} onEdit={() => setEditingLink(true)} />
      </div>

      {/* Toolbar, as Google Calendar's: Today, arrows, the period, then the view. */}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" className="h-8 rounded-full px-4" onClick={() => setCursor(startOfDay(new Date()))}>Today</Button>
        <div className="flex items-center">
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" aria-label="Previous" onClick={() => move(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" aria-label="Next" onClick={() => move(1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <h2 className="text-lg font-medium">{title}</h2>
        <div className="ml-auto flex items-center gap-4">
          <div className="hidden items-center gap-3 text-xs text-muted-foreground md:flex">
            {(Object.keys(KIND) as Meeting['source'][]).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className={cn('h-2 w-2 rounded-full', KIND[k].dot)} />
                {KIND[k].label}
              </span>
            ))}
          </div>
          <div className="inline-flex rounded-full border bg-background p-0.5">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setView(v.id)}
                className={cn(
                  'rounded-full px-3 py-1 text-sm transition-colors',
                  view === v.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <Card className="overflow-hidden">
        {!meetings ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
          </div>
        ) : view === 'month' ? (
          <MonthGrid
            cursor={cursor}
            now={now}
            byDay={byDay}
            onOpen={setOpen}
            onDay={(d) => { setCursor(d); setView('week'); }}
          />
        ) : view === 'week' ? (
          <WeekGrid weekStart={startOfWeek(cursor)} now={now} byDay={byDay} onOpen={setOpen} />
        ) : (
          <Schedule from={sameMonth(cursor, now) ? startOfDay(now) : new Date(cursor.getFullYear(), cursor.getMonth(), 1)} meetings={meetings} now={now} onOpen={setOpen} />
        )}
      </Card>
      <p className="text-xs text-muted-foreground">Times are in your time zone ({zone.replace(/_/g, ' ')}).</p>

      <MeetingDialog meeting={open} onClose={() => setOpen(null)} onAddLink={() => { setOpen(null); setEditingLink(true); }} />
      <MeetingLinkDialog
        open={editingLink}
        current={link ?? null}
        onClose={() => setEditingLink(false)}
        onSaved={() => { setEditingLink(false); void load(); }}
      />
    </div>
  );
}

const copy = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Meeting link copied');
  } catch {
    toast.error('Could not copy the link');
  }
};

/** Top right: Bryan's meeting link, to open, copy or change. */
function MeetingLinkControl({ link, onEdit }: { link: string | null | undefined; onEdit: () => void }) {
  if (link === undefined) return null;
  if (!link) {
    return (
      <Button className="h-8 rounded-full" onClick={onEdit}>
        <Video className="mr-1.5 h-4 w-4" />Add meeting link
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-1 rounded-full border bg-background py-1 pl-3 pr-1 text-sm">
      <Video className="h-4 w-4 shrink-0 text-primary" />
      <a href={link} target="_blank" rel="noopener noreferrer" className="max-w-[220px] truncate text-primary hover:underline" title={link}>
        {link.replace(/^https?:\/\//, '')}
      </a>
      <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full" aria-label="Copy meeting link" title="Copy" onClick={() => void copy(link)}>
        <Copy className="h-3.5 w-3.5" />
      </Button>
      <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full" aria-label="Change meeting link" title="Change" onClick={onEdit}>
        <Pencil className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

/** Set or change Bryan's meeting link (admin_save_onboarding_call_settings, this one field only). */
function MeetingLinkDialog({ open, current, onClose, onSaved }: {
  open: boolean;
  current: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setValue(current ?? ''); }, [open, current]);

  const v = value.trim();
  const valid = !v || /^https:\/\/\S+$/i.test(v);

  const save = async () => {
    if (!valid) return;
    setBusy(true);
    const { data, error } = await (supabase as any).rpc('admin_save_onboarding_call_settings', {
      p_settings: { meeting_url: v || null },
      p_blocks: null,
      p_decisions: {},
    });
    setBusy(false);
    if (error || data?.saved === false) {
      toast.error(error?.message ?? 'Could not save the meeting link');
      return;
    }
    toast.success(v ? 'Meeting link saved. Every booking now shows it.' : 'Meeting link removed');
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Meeting link</DialogTitle>
          <DialogDescription>
            Bryan&rsquo;s Zoom or Google Meet link. It shows on every company and lead call here, and goes out in the booking emails and calendar invites.
          </DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          placeholder="https://meet.google.com/abc-defg-hij"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void save(); }}
        />
        {!valid && <p className="text-xs text-destructive">Paste the full link, starting with https://</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={() => void save()} disabled={busy || !valid}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

function weekTitle(start: Date) {
  const end = addDays(start, 6);
  const m = (d: Date) => d.toLocaleDateString('en-US', { month: 'short' });
  return start.getMonth() === end.getMonth()
    ? `${m(start)} ${start.getDate()} – ${end.getDate()}, ${end.getFullYear()}`
    : `${m(start)} ${start.getDate()} – ${m(end)} ${end.getDate()}, ${end.getFullYear()}`;
}

/* ── Month ───────────────────────────────────────────────────────────────── */

function MonthGrid({ cursor, now, byDay, onOpen, onDay }: {
  cursor: Date;
  now: Date;
  byDay: Map<string, Meeting[]>;
  onOpen: (m: Meeting) => void;
  onDay: (d: Date) => void;
}) {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const start = startOfWeek(first);
  const weeks = Math.ceil((first.getDay() + new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
  const MAX = 3;

  return (
    <div>
      <div className="grid grid-cols-7 border-b">
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-2 text-center text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const list = byDay.get(dayKey(d)) ?? [];
          const inMonth = d.getMonth() === cursor.getMonth();
          const today = sameDay(d, now);
          return (
            <div
              key={i}
              className={cn(
                'min-h-[112px] border-b border-r p-1.5 [&:nth-child(7n)]:border-r-0',
                !inMonth && 'bg-muted/30',
              )}
            >
              <div className="mb-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => onDay(d)}
                  className={cn(
                    'flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs transition-colors',
                    today ? 'bg-primary font-semibold text-primary-foreground' : 'hover:bg-muted',
                    !inMonth && !today && 'text-muted-foreground',
                  )}
                >
                  {d.getDate() === 1 ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : d.getDate()}
                </button>
              </div>
              <div className="space-y-0.5">
                {list.slice(0, MAX).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpen(m)}
                    title={`${time(m.starts_at)} · ${who(m)}${m.company && m.name ? ` · ${m.company}` : ''}`}
                    className={cn(
                      'flex w-full items-center gap-1.5 truncate rounded px-1.5 py-0.5 text-left text-xs transition-colors',
                      KIND[m.source].chip,
                      isOff(m) && 'line-through opacity-50',
                    )}
                  >
                    <span className={cn('h-2 w-2 shrink-0 rounded-full', KIND[m.source].dot)} />
                    <span className="shrink-0 text-muted-foreground">{shortTime(m.starts_at)}</span>
                    <span className="truncate font-medium">{who(m)}</span>
                  </button>
                ))}
                {list.length > MAX && (
                  <button
                    type="button"
                    onClick={() => onDay(d)}
                    className="w-full rounded px-1.5 py-0.5 text-left text-xs font-medium text-muted-foreground hover:bg-muted"
                  >
                    {list.length - MAX} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Week ────────────────────────────────────────────────────────────────── */

function WeekGrid({ weekStart, now, byDay, onOpen }: {
  weekStart: Date;
  now: Date;
  byDay: Map<string, Meeting[]>;
  onOpen: (m: Meeting) => void;
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const inWeek = days.flatMap((d) => byDay.get(dayKey(d)) ?? []);

  // Working hours by default; widened to fit any meeting outside them.
  let from = 8;
  let to = 19;
  for (const m of inWeek) {
    const s = new Date(m.starts_at);
    const e = new Date(m.ends_at);
    from = Math.min(from, s.getHours());
    to = Math.max(to, e.getHours() + (e.getMinutes() ? 1 : 0));
  }
  to = Math.min(24, Math.max(to, from + 1));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const top = (d: Date) => ((d.getHours() - from) * 60 + d.getMinutes()) / 60 * HOUR_PX;

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[720px]">
        {/* Day heads */}
        <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b">
          <div />
          {days.map((d) => {
            const today = sameDay(d, now);
            return (
              <div key={d.toISOString()} className="py-2 text-center">
                <div className={cn('text-[11px] font-medium uppercase tracking-wide', today ? 'text-primary' : 'text-muted-foreground')}>
                  {WEEKDAYS[d.getDay()]}
                </div>
                <div
                  className={cn(
                    'mx-auto mt-0.5 flex h-9 w-9 items-center justify-center rounded-full text-lg',
                    today ? 'bg-primary text-primary-foreground' : 'text-foreground',
                  )}
                >
                  {d.getDate()}
                </div>
              </div>
            );
          })}
        </div>

        {/* Time grid */}
        <div className="grid grid-cols-[56px_repeat(7,1fr)]">
          <div className="relative" style={{ height: hours.length * HOUR_PX }}>
            {hours.map((h, i) => (
              <div key={h} className="absolute right-2 -translate-y-1/2 text-[10px] text-muted-foreground" style={{ top: i * HOUR_PX }}>
                {i === 0 ? '' : `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`}
              </div>
            ))}
          </div>
          {days.map((d) => {
            const list = [...(byDay.get(dayKey(d)) ?? [])].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
            // Side by side when two meetings overlap.
            const lanes: number[] = [];
            const placed = list.map((m) => {
              const s = new Date(m.starts_at).getTime();
              let lane = lanes.findIndex((end) => end <= s);
              if (lane === -1) { lane = lanes.length; lanes.push(0); }
              lanes[lane] = new Date(m.ends_at).getTime();
              return { m, lane };
            });
            const width = 100 / Math.max(1, lanes.length);
            const today = sameDay(d, now);
            return (
              <div key={d.toISOString()} className="relative border-l" style={{ height: hours.length * HOUR_PX }}>
                {hours.map((h, i) => (
                  <div key={h} className="absolute inset-x-0 border-t border-border/60" style={{ top: i * HOUR_PX }} />
                ))}
                {placed.map(({ m, lane }) => {
                  const s = new Date(m.starts_at);
                  const e = new Date(m.ends_at);
                  const height = Math.max(22, top(e) - top(s) - 2);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onOpen(m)}
                      className={cn(
                        'absolute overflow-hidden rounded-md border-l-[3px] px-1.5 py-0.5 text-left text-xs transition-shadow hover:shadow-md',
                        KIND[m.source].block,
                        isOff(m) && 'line-through opacity-50',
                      )}
                      style={{ top: top(s) + 1, height, left: `calc(${lane * width}% + 2px)`, width: `calc(${width}% - 4px)` }}
                    >
                      <div className="truncate font-medium">{who(m)}</div>
                      {height > 34 && <div className="truncate opacity-80">{time(m.starts_at)} – {time(m.ends_at)}</div>}
                    </button>
                  );
                })}
                {today && now.getHours() >= from && now.getHours() < to && (
                  <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: top(now) }}>
                    <div className="relative h-0.5 bg-destructive">
                      <span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-destructive" />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ── Schedule (a plain list, day by day) ─────────────────────────────────── */

function Schedule({ from, meetings, now, onOpen }: {
  from: Date;
  meetings: Meeting[];
  now: Date;
  onOpen: (m: Meeting) => void;
}) {
  const list = meetings.filter((m) => new Date(m.starts_at) >= from);
  if (list.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 p-12 text-center text-sm text-muted-foreground">
        <CalendarDays className="h-8 w-8 opacity-50" />
        No meetings booked from {from.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} on.
      </div>
    );
  }
  const groups: { day: Date; items: Meeting[] }[] = [];
  for (const m of list) {
    const d = startOfDay(new Date(m.starts_at));
    const g = groups[groups.length - 1];
    if (g && sameDay(g.day, d)) g.items.push(m);
    else groups.push({ day: d, items: [m] });
  }
  return (
    <div className="divide-y">
      {groups.map((g) => {
        const today = sameDay(g.day, now);
        return (
          <div key={g.day.toISOString()} className="flex gap-4 px-4 py-3">
            <div className="w-24 shrink-0 pt-0.5">
              <div className={cn('flex items-baseline gap-2', today && 'text-primary')}>
                <span className={cn('flex h-8 w-8 items-center justify-center rounded-full text-lg', today && 'bg-primary text-primary-foreground')}>
                  {g.day.getDate()}
                </span>
                <span className="text-xs uppercase text-muted-foreground">
                  {g.day.toLocaleDateString('en-US', { month: 'short' })}, {WEEKDAYS[g.day.getDay()]}
                </span>
              </div>
            </div>
            <div className="flex-1 space-y-1">
              {g.items.map((m) => {
                const o = outcome(m);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpen(m)}
                    className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted"
                  >
                    <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', KIND[m.source].dot)} />
                    <span className="w-40 shrink-0 text-muted-foreground">{time(m.starts_at)} – {time(m.ends_at)}</span>
                    <span className={cn('min-w-0 flex-1 truncate', isOff(m) && 'line-through opacity-60')}>
                      <span className="font-medium">{who(m)}</span>
                      {m.company && m.name && <span className="text-muted-foreground"> · {m.company}</span>}
                    </span>
                    <span className={cn('shrink-0 text-xs font-medium', o.className)}>{o.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ── One meeting ─────────────────────────────────────────────────────────── */

function MeetingDialog({ meeting: m, onClose, onAddLink }: { meeting: Meeting | null; onClose: () => void; onAddLink: () => void }) {
  if (!m) return <Dialog open={false} />;
  const s = new Date(m.starts_at);
  const o = outcome(m);
  const theirTime = m.timezone && m.timezone !== Intl.DateTimeFormat().resolvedOptions().timeZone
    ? s.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: m.timezone, timeZoneName: 'short' })
    : null;
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className={cn('h-2.5 w-2.5 rounded-full', KIND[m.source].dot)} />
            {KIND[m.source].label}
            <span className={cn('ml-auto font-medium', o.className)}>{o.label}</span>
          </div>
          <DialogTitle className={cn(isOff(m) && 'line-through opacity-60')}>{who(m)}</DialogTitle>
          <DialogDescription>
            {longDay(s)} · {time(m.starts_at)} – {time(m.ends_at)}
            {theirTime && <span className="block">Their time: {theirTime}</span>}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5 text-sm">
          <Row label="Meeting">
            {m.meeting_url ? (
              <span className="flex items-center gap-1.5">
                <a href={m.meeting_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1.5 text-primary hover:underline">
                  <Video className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{m.meeting_url.replace(/^https?:\/\//, '')}</span>
                </a>
                <button type="button" title="Copy" aria-label="Copy meeting link" onClick={() => void copy(m.meeting_url!)} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </span>
            ) : m.source === 'website' ? (
              <span className="text-muted-foreground">No link came with this booking</span>
            ) : (
              <button type="button" onClick={onAddLink} className="text-primary hover:underline">No meeting link set yet. Add it</button>
            )}
          </Row>
          {m.company && (
            <Row label="Company">
              {m.tenant_id
                ? <Link href={`/admin/rentals/${m.tenant_id}`} className="text-primary hover:underline">{m.company}</Link>
                : m.company}
            </Row>
          )}
          {m.email && (
            <Row label="Email">
              <a href={`mailto:${m.email}`} className="inline-flex items-center gap-1.5 text-primary hover:underline">
                <Mail className="h-3.5 w-3.5" />{m.email}
              </a>
            </Row>
          )}
          {m.phone && (
            <Row label="Phone">
              <a href={`tel:${m.phone}`} className="inline-flex items-center gap-1.5 text-primary hover:underline">
                <Phone className="h-3.5 w-3.5" />{m.phone}
              </a>
            </Row>
          )}
          {m.notes && (
            <Row label="Notes"><span className="whitespace-pre-wrap">{m.notes}</span></Row>
          )}
          {m.booked_at && (
            <Row label="Booked">
              <span className="text-muted-foreground">
                {new Date(m.booked_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </span>
            </Row>
          )}
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          {m.meeting_url && !isOff(m) && (
            <Button asChild className="h-8 rounded-full">
              <a href={m.meeting_url} target="_blank" rel="noopener noreferrer"><Video className="mr-1.5 h-4 w-4" />Join meeting</a>
            </Button>
          )}
          {m.lead_id && (
            <Button asChild variant="outline" className="h-8 rounded-full">
              <Link href={`/admin/leads/${m.lead_id}`}>Open lead</Link>
            </Button>
          )}
          {m.tenant_id && (
            <Button asChild variant="outline" className="h-8 rounded-full">
              <Link href={`/admin/rentals/${m.tenant_id}`}>Open company</Link>
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="w-20 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 break-words">{children}</span>
    </div>
  );
}
