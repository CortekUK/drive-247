'use client';

/**
 * The one-rental model on the customer's own rental page (feat-033).
 *
 *   the end      "Keep it longer, or return it?", asked a week before the
 *                return day (and by the email's two buttons). Keeping it is a
 *                request the company answers; returning it shows when and where.
 *   the plan     a rental paid in parts: each payment, its day, where it
 *                stands, and "Pay now" to pay the next one early.
 *
 * It only reads, and asks the server: a payment is brought forward, an
 * extension is requested, an answer is saved. No money is worked out here, and
 * what is owed is paid with the page's own Pay button, like anything else.
 */

import { useEffect, useState } from 'react';
import { DateInput } from "@/components/ui/date-input";
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { formatDate } from '@nw/components/portal/format';
import { formatBookingDates } from '@nw/portal-v2/rentals/format';
import { formatClockLabel } from '@nw/components/booking/time-utils';
import { useCustomerPayments } from '@nw/hooks/use-customer-payments';
import type { CustomerRentalDetail } from '@nw/hooks/use-customer-rental';
import { useTenantBranding } from '@nw/hooks/use-tenant-branding';
import { useTenant } from '@nw/contexts/TenantContext';
import { supabase } from '@nw/integrations/supabase/client';
import { addDays, amountToCents, daysBetween, type SplitState } from '@nw/lib/split/split-rules';
import { cn } from '@nw/lib/utils';
import { usePay } from '@nw/portal-v2/pay/pay-provider';
import { V2_BUTTON_DEFAULT_SM, V2_BUTTON_OUTLINE_SM } from '@portal-v2-shared/button-styles';
import { Card, CardHeader, CardTitle } from '@portal-v2-shared/card';

// Newer than the generated types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from: (table: string) => any };

interface PlanRow { status: string; pay_way: string | null; split_every_days: number | null; daily_rate: number | string; end_answer: 'keep' | 'return' | null; end_asked_week_at: string | null; end_asked_day_at: string | null }
interface SplitRow { id: string; seq: number; kind: string; period_start: string; period_end: string; charge_on: string; total_amount: number | string; remaining_amount: number | string; state: SplitState; link_sent_at: string | null }
interface RequestRow { id: string; requested_end_date: string; current_end_date: string; status: string; note: string | null }

const PLAN_KEY = 'nw-rental-plan';

/** "Oct 1": the charged extra days beside these are written without the year too. */
const dayOnly = (iso: string) => formatDate(iso).replace(/, \d{4}$/, '');

function useRentalPlan(rentalId: string) {
  return useQuery({
    queryKey: [PLAN_KEY, rentalId],
    queryFn: async () => {
      const [plan, rows, requests] = await Promise.all([
        db.from('rental_payment_plans').select('status, pay_way, split_every_days, daily_rate, end_answer, end_asked_week_at, end_asked_day_at').eq('rental_id', rentalId).maybeSingle(),
        db.from('rental_split_payments_view').select('id, seq, kind, period_start, period_end, charge_on, total_amount, remaining_amount, state, link_sent_at').eq('rental_id', rentalId).order('seq'),
        db.from('rental_extension_requests').select('id, requested_end_date, current_end_date, status, note').eq('rental_id', rentalId).order('created_at', { ascending: false }).limit(1),
      ]);
      if (plan.error) throw plan.error;
      if (rows.error) throw rows.error;
      return {
        plan: (plan.data ?? null) as PlanRow | null,
        rows: (rows.data ?? []) as SplitRow[],
        request: ((requests.data ?? [])[0] ?? null) as RequestRow | null,
      };
    },
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

/** Ask the server; a refusal arrives as an error with its own words inside. */
async function ask(body: Record<string, unknown>): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await supabase.functions.invoke('split-payments', { body });
  let answer = data as { ok?: boolean; error?: string } | null;
  if (error) {
    const context = (error as { context?: Response }).context;
    answer = context ? await context.json().catch(() => null) : null;
  }
  return answer?.ok ? { ok: true } : { ok: false, error: answer?.error ?? 'Something went wrong. Please try again.' };
}

/** What is still to come on a rental paid in parts, in the rental's money. 0 when it is paid at once. */
export function useUpcomingPayments(rentalId: string): number {
  const { data } = useRentalPlan(rentalId);
  if (!data || data.plan?.status === 'void') return 0;
  return data.rows.filter((r) => r.state === 'scheduled').reduce((sum, r) => sum + amountToCents(r.total_amount), 0) / 100;
}

/**
 * The extra days agreed after booking: the ones not on the bill yet (a charged
 * one is already in the rental's ledger), and the return day the booking was
 * priced to, which is the day the first extra days start.
 */
export function useExtraDays(rentalId: string): { toCome: Array<{ id: string; label: string; amount: number }>; bookedUntil: string | null; dropped: number } {
  const { data } = useRentalPlan(rentalId);
  const extra = (data?.rows ?? []).filter((r) => r.kind === 'extension');
  return {
    toCome: data?.plan?.status === 'void' ? [] : extra
      .filter((r) => r.state === 'scheduled')
      .map((r) => ({ id: r.id, label: `Extra days · ${dayOnly(r.period_start)} to ${dayOnly(r.period_end)}`, amount: amountToCents(r.total_amount) / 100 })),
    bookedUntil: extra.reduce<string | null>((first, r) => (first === null || r.period_start < first ? r.period_start : first), null),
    // Parts of the booking itself that will never be taken, because the rental ended first.
    dropped: (data?.rows ?? []).filter((r) => r.kind !== 'extension' && r.state === 'cancelled').reduce((sum, r) => sum + amountToCents(r.total_amount), 0) / 100,
  };
}

const WORDS: Record<SplitState, { word: string; tone: string }> = {
  paid: { word: 'Paid', tone: 'text-pv-success' },
  due: { word: 'Due now', tone: 'text-pv-warning' },
  failed: { word: 'Not paid', tone: 'text-pv-danger' },
  scheduled: { word: 'To come', tone: 'text-pv-muted-fg' },
  cancelled: { word: 'Cancelled', tone: 'text-pv-muted-fg' },
};

export function RentalPlanCard({ rental }: { rental: CustomerRentalDetail }) {
  const { formatCurrency } = useTenantBranding();
  const { tenant } = useTenant();
  const query = useRentalPlan(rental.id);
  const { refetch: refetchMoney } = useCustomerPayments();
  const queryClient = useQueryClient();
  const { payableFor, pay, payDirect } = usePay();
  const params = useSearchParams();
  const fromEmail = params?.get('end');
  // Paid in person, or emailed a link because no card was found: never promise a card will be charged.
  const cardUnsure = payDirect !== null || query.data?.plan?.pay_way === 'person' || (query.data?.rows ?? []).some((r) => r.link_sent_at && r.state === 'due');
  const [busy, setBusy] = useState<string | null>(null);
  const [picking, setPicking] = useState(fromEmail === 'keep');
  const [day, setDay] = useState('');
  // A payment was just brought forward: open the card form as soon as it shows as owed.
  const [payNext, setPayNext] = useState<string | null>(null);
  const owed = payableFor(rental.id);
  useEffect(() => {
    if (!payNext || !owed) return;
    const splitId = payNext;
    setPayNext(null);
    pay(rental.id, () => {
      // Closed without paying: it is not owed early after all, so it goes back to its own day.
      setBusy('back');
      void ask({ action: 'put-back', split_id: splitId })
        .then(() => Promise.all([query.refetch(), refetchMoney(), queryClient.invalidateQueries({ queryKey: ['nw-rental-charged-cents', rental.id] })]))
        .finally(() => setBusy(null));
    });
  }, [payNext, owed, pay, rental.id, query, queryClient, refetchMoney]);

  const data = query.data;
  const live = rental.lifecycle === 'on_rent' || rental.lifecycle === 'upcoming' || rental.lifecycle === 'pending';
  if (!data || !rental.endDate) return null;
  const { plan, rows, request } = data;
  const end = rental.endDate;
  const pending = request?.status === 'pending' ? request : null;
  // A "no" is about the return day it was asked against: once that day has moved, it is old news.
  const declined = request?.status === 'declined' && request.requested_end_date > end
    && request.current_end_date.slice(0, 10) === end.slice(0, 10) ? request : null;
  // Extra days are always a payment of their own, even when they are the only row (a rental made before plans existed).
  const isSplit = (rows.length > 1 || rows.some((r) => r.kind === 'extension')) && plan?.status !== 'void';
  const next = plan?.status === 'active' ? rows.find((r) => r.state === 'scheduled') ?? null : null;
  const today = new Date().toISOString().slice(0, 10);
  const daysLeft = daysBetween(today, end);
  // Asked already, a week or less to go, or they came from the email: the question is on.
  const asking = live && rental.lifecycle === 'on_rent' && (daysLeft <= 7 || !!plan?.end_asked_week_at || !!plan?.end_asked_day_at || !!fromEmail);
  const company = tenant?.company_name ?? 'The company';
  const rate = plan ? amountToCents(plan.daily_rate) / 100 : 0;
  const when = `${formatDate(end)}${rental.returnTime ? ` at ${formatClockLabel(rental.returnTime.slice(0, 5))}` : ''}`;

  const run = async (key: string, body: Record<string, unknown>, done: string, after?: () => void) => {
    if (busy) return;
    setBusy(key);
    try {
      const answer = await ask(body);
      if (!answer.ok) return void toast.error(answer.error);
      toast.success(done);
      // The bill moves with the plan: read one without the other and the total adds up wrong.
      await Promise.all([query.refetch(), queryClient.invalidateQueries({ queryKey: ['nw-rental-charged-cents', rental.id] })]);
      after?.();
    } finally {
      setBusy(null);
    }
  };

  const showEnd = live && (asking || pending !== null || plan?.end_answer === 'return' || picking);
  // A "no" is said here too, not only by email, whether or not the end question is showing.
  const refusal = declined ? `Your last request, to ${formatDate(declined.requested_end_date)}, could not be agreed.${declined.note ? ` ${declined.note}` : ''}` : null;
  if (!showEnd && !isSplit && !(live && (plan || refusal))) return null;

  return (
    <>
      {showEnd ? (
        <Card className="gap-0 border-pv-primary/20 bg-pv-primary/[0.04] py-0">
          <div className="flex flex-col gap-3 px-6 py-5">
            {pending ? (
              <>
                <p className="font-heading text-base font-semibold text-pv-fg">You asked to keep the car until {formatDate(pending.requested_end_date)}</p>
                <p className="text-sm text-pv-muted-fg">{company} will answer you by email. Until they say yes, it is still due back {when}.</p>
                <div>
                  <button type="button" disabled={busy !== null} className={V2_BUTTON_OUTLINE_SM}
                    onClick={() => void run('withdraw', { action: 'answer', rental_id: rental.id, answer: 'withdraw' }, 'Your request was taken back')}>
                    Take it back
                  </button>
                </div>
              </>
            ) : picking ? (
              <>
                <p className="font-heading text-base font-semibold text-pv-fg">Until when would you like to keep it?</p>
                <p className="text-sm text-pv-muted-fg">
                  It is due back {when}. {company} will say yes or no.{rate > 0 ? ` Extra days are ${formatCurrency(rate)} a day, the price of this rental.` : ''}
                </p>
                {refusal ? <p className="text-sm text-pv-muted-fg">{refusal}</p> : null}
                <div className="flex flex-wrap items-center gap-2">
                  <DateInput
                    aria-label="New return day"
                    value={day}
                    min={addDays(end, 1)}
                    onChange={(event) => setDay(event.target.value)}
                    className="h-9 rounded-full border border-pv-border bg-pv-card px-3.5 text-sm text-pv-fg outline-none focus-visible:ring-2 focus-visible:ring-pv-ring/50"
                  />
                  <button type="button" disabled={busy !== null || day <= end} className={V2_BUTTON_DEFAULT_SM}
                    onClick={() => void run('keep', { action: 'ask-extension', rental_id: rental.id, new_end: day }, 'Sent. The company will answer you.', () => setPicking(false))}>
                    {busy === 'keep' ? 'Sending…' : 'Ask to keep it'}
                  </button>
                  <button type="button" disabled={busy !== null} className={V2_BUTTON_OUTLINE_SM} onClick={() => setPicking(false)}>Not now</button>
                </div>
              </>
            ) : plan?.end_answer === 'return' ? (
              <>
                <p className="font-heading text-base font-semibold text-pv-fg">You&apos;re returning it {when}</p>
                <p className="text-sm text-pv-muted-fg">{rental.returnLocation ? `Bring it back to ${rental.returnLocation}.` : `${company} will confirm where to bring it back.`}</p>
                <div>
                  <button type="button" disabled={busy !== null} className={V2_BUTTON_OUTLINE_SM} onClick={() => setPicking(true)}>Keep it longer instead</button>
                </div>
              </>
            ) : (
              <>
                <p className="font-heading text-base font-semibold text-pv-fg">
                  {daysLeft < 0 ? `Your car was due back ${when}` : `Your rental ends ${when}`}
                </p>
                <p className="text-sm text-pv-muted-fg">Keep it longer, or return it? Let {company} know, so the car is ready for whoever has it next.</p>
                {refusal ? <p className="text-sm text-pv-muted-fg">{refusal}</p> : null}
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy !== null} className={V2_BUTTON_DEFAULT_SM} onClick={() => setPicking(true)}>Keep it longer</button>
                  <button type="button" disabled={busy !== null} className={V2_BUTTON_OUTLINE_SM}
                    onClick={() => void run('return', { action: 'answer', rental_id: rental.id, answer: 'return' }, 'Thanks. See you then.')}>
                    {busy === 'return' ? 'Saving…' : "I'll return it"}
                  </button>
                </div>
              </>
            )}
          </div>
        </Card>
      ) : live && refusal ? (
        <Card className="gap-0 py-0">
          <div className="flex flex-col gap-1 px-6 py-5">
            <p className="font-heading text-base font-semibold text-pv-fg">Your car is still due back {when}</p>
            <p className="text-sm text-pv-muted-fg">{refusal}</p>
          </div>
        </Card>
      ) : null}

      {isSplit ? (
        <Card className="gap-0 py-0">
          <CardHeader className="border-b border-pv-border px-6 py-4">
            <CardTitle className="text-base">
              Payment plan
              <span className="ml-2 text-sm font-normal text-pv-muted-fg">
                {rows.length === 1 ? 'for the extra days' : plan?.split_every_days ? `a payment every ${plan.split_every_days} ${plan.split_every_days === 1 ? 'day' : 'days'}` : 'paid in parts'}
              </span>
            </CardTitle>
          </CardHeader>
          <ol className="divide-y divide-pv-border px-6">
            {rows.map((row) => {
              const words = WORDS[row.state];
              return (
                <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
                  {/* On a phone the days go under the name, and what does not fit wraps below as one piece. */}
                  <span style={{ minWidth: '9.5rem' }} className={cn('flex-1 text-pv-fg', row.state === 'cancelled' && 'text-pv-muted-fg line-through')}>
                    {row.kind === 'extension' ? 'Extra days' : `Payment ${row.seq}`}
                    {'\u00a0 '}
                    <span className="block text-pv-muted-fg sm:inline">{formatBookingDates(row.period_start.slice(0, 10), row.period_end.slice(0, 10))}</span>
                  </span>
                  <span className="font-medium tabular-nums text-pv-fg">{formatCurrency(amountToCents(row.total_amount) / 100)}</span>
                  <span className={cn('text-right text-[13px] sm:w-36', words.tone)}>
                    {row.state === 'scheduled' ? `${cardUnsure ? 'Due' : 'Taken'} ${formatDate(row.charge_on)}` : words.word}
                  </span>
                  {live && next?.id === row.id && payDirect === null ? (
                    <button type="button" disabled={busy !== null} className={V2_BUTTON_OUTLINE_SM}
                      onClick={() => void run(`early:${row.id}`, { action: 'pay-early', split_id: row.id }, 'Ready to pay', () => { void refetchMoney().then(() => setPayNext(row.id)); })}>
                      {busy === `early:${row.id}` ? 'One moment…' : 'Pay now'}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ol>
          {rows.some((r) => r.state === 'scheduled') ? (
            <p className="border-t border-pv-border px-6 py-3 text-[13px] text-pv-muted-fg">
              {payDirect === null
                ? 'Each payment is taken from your card the day before the days it covers. No card on file? We email you a link to pay.'
                : `Pay ${payDirect} directly, the day before the days each payment covers.`}
            </p>
          ) : null}
        </Card>
      ) : null}

      {live && !showEnd && plan && rental.lifecycle === 'on_rent' ? (
        <div className="flex justify-end">
          <button type="button" className="cursor-pointer text-[13px] font-medium text-pv-primary underline-offset-4 hover:underline" onClick={() => setPicking(true)}>
            Keep the car longer
          </button>
        </div>
      ) : null}
    </>
  );
}
