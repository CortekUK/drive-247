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

export const STEP: Record<string, { label: string; className: string }> = {
  details: { label: 'Your details', className: 'border-border bg-muted text-muted-foreground' },
  business: { label: 'Business', className: 'border-warning/30 bg-warning/10 text-warning' },
  card: { label: 'Card', className: 'border-primary/30 bg-primary/10 text-primary' },
};

export const PLACEHOLDERS: Array<{ key: string; hint: string }> = [
  { key: 'first_name', hint: 'Their first name' },
  { key: 'full_name', hint: 'Their full name' },
  { key: 'step', hint: 'The step they stopped at' },
  { key: 'host_name', hint: "Bryan's name, from Call Calendar" },
  { key: 'booking_link', hint: "The booking page on Bryan's calendar" },
  { key: 'signup_link', hint: 'The signup page' },
];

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

export function shortDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
