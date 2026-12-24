/**
 * Leads (Ghulam, 21 Dec 2026): the shapes and small helpers shared by the
 * Leads page and its dialogs.
 */

import { cn } from '@/lib/utils';

/** One row of public.admin_leads(). */
export interface LeadRow {
  lead_id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  fleet_size: string | null;
  heard_about: string | null;
  heard_about_other: string | null;
  city_state: string | null;
  plan_id: string | null;
  last_step: string | null;
  has_login: boolean;
  in_app_browser: string | null;
  promo_code: string | null;
  utm: Record<string, string> | null;
  posthog_distinct_id: string | null;
  posthog_session_ids: string[] | null;
  created_at: string;
  updated_at: string;
  dropoff_sent_at: string | null;
  dropoff_due_at: string | null;
  followup_status: string | null;
  next_call_at: string | null;
  event_count: number;
  /** meta | google | tiktok | organic | direct | manual | another utm_source. */
  source: string | null;
  dropoff_email_at: string | null;
  dropoff_sms_at: string | null;
  /** Set once Bryan emailed, texted or called them: the Contacted tab. */
  contacted_at: string | null;
  last_contact_at: string | null;
  last_contact_kind: string | null;
  offer_code: string | null;
  offer_label: string | null;
  /** Who added the lead by hand; null for a lead from the signup. */
  added_by: string | null;
}

/** One row of public.lead_events. */
export interface LeadEvent {
  id: string;
  lead_id: string;
  kind: string;
  channel: 'email' | 'sms' | 'push' | 'system' | 'call' | null;
  recipient: string | null;
  status: 'ok' | 'sent' | 'failed' | 'skipped';
  http_status: number | null;
  summary: string;
  detail: Record<string, unknown> | null;
  created_at: string;
}

/** The row of public.lead_outreach_settings. */
export interface LeadSettings {
  is_enabled: boolean;
  delay_minutes: number;
  starts_from: string;
  email_subject: string;
  email_body: string;
  sms_enabled: boolean;
  sms_body: string;
  alert_emails: string[];
  lead_line_number: string;
  updated_at: string;
}

/**
 * Stopped at and Source are plain words, no colours (Ghulam, 22 Dec: "either
 * give every one a colour or none; my advice, none").
 */
export const STEP: Record<string, { label: string }> = {
  details: { label: 'Your details' },
  business: { label: 'Business' },
  card: { label: 'Card' },
};

/** Where a lead came from (admin_leads().source). */
export const SOURCE: Record<string, { label: string }> = {
  meta: { label: 'Meta ad' },
  google: { label: 'Google ad' },
  tiktok: { label: 'TikTok ad' },
  organic: { label: 'Search' },
  direct: { label: 'Direct' },
  manual: { label: 'Added by hand' },
};
export function sourceOf(r: Pick<LeadRow, 'source'>) {
  const k = (r.source ?? 'direct').toLowerCase();
  return SOURCE[k] ?? { label: k.charAt(0).toUpperCase() + k.slice(1) };
}

/** The three offers Bryan can give (lead-contact OFFERS; `given` is its label). */
export const OFFERS = [
  { key: 'percent10', label: '10% off the first 3 months', given: '10% off your first 3 months' },
  { key: 'free1', label: 'First month free', given: 'Your first month free' },
  { key: 'free2', label: 'First 2 months free', given: 'Your first 2 months free' },
] as const;

/**
 * The saved messages keep {{first_name}}-style keys (the sender fills them in).
 * Nobody types those (Ghulam, 22 Dec): the editor shows them as plain words in
 * square brackets, and turns them back on save.
 */
const WORDS: Array<[string, string]> = [
  ['first_name', '[First name]'],
  ['full_name', '[Full name]'],
  ['step', '[Step they stopped at]'],
  ['host_name', '[Bryan]'],
  ['booking_link', '[Booking link]'],
  ['signup_link', '[Signup link]'],
];
export function toWords(template: string): string {
  return WORDS.reduce((t, [k, w]) => t.replace(new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, 'g'), w), template);
}
export function fromWords(text: string): string {
  return WORDS.reduce((t, [k, w]) => t.split(w).join(`{{${k}}}`), text);
}
/** The message as a lead would see it, with sample answers. */
export function sampleFill(text: string, host = 'Bryan'): string {
  const v: Record<string, string> = {
    '[First name]': 'Maria',
    '[Full name]': 'Maria Lopez',
    '[Step they stopped at]': 'Business',
    '[Bryan]': host,
    '[Booking link]': 'drive-247.com/book-a-call',
    '[Signup link]': 'drive-247.com/signup',
  };
  return Object.entries(v).reduce((t, [w, x]) => t.split(w).join(x), text);
}

/**
 * The PostHog recording for this lead: their latest session, else every
 * recording of the person. PostHog adds the project to a project-less link.
 */
export function posthogRecordingUrl(r: Pick<LeadRow, 'posthog_session_ids' | 'posthog_distinct_id'>): string | null {
  const sessions = r.posthog_session_ids ?? [];
  if (sessions.length) return `https://us.posthog.com/project/734795/replay/${encodeURIComponent(sessions[sessions.length - 1])}`;
  if (r.posthog_distinct_id) return `https://us.posthog.com/project/734795/person/${encodeURIComponent(r.posthog_distinct_id)}#activeTab=sessionRecordings`;
  return null;
}

export function Pill({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className={cn('inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium leading-none whitespace-nowrap', className)}>
      {children}
    </span>
  );
}

export function ago(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 14 ? `${d} day${d === 1 ? '' : 's'} ago` : new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** "Mon, Dec 22 · 1:46 AM": the day, the date and the time (Ghulam, 22 Dec). */
export function dayTime(iso: string) {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}

/** "Tue, Dec 22": the day and date, no time (Ghulam, 22 Dec: the list shows no time). */
export function dayDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function shortDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
