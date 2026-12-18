"use client";

/**
 * Website analytics: the top of the v2 Website landing screen (northwind).
 *
 * Real numbers. The booking site records each page a visitor opens in
 * `site_page_views`; `useWebsiteAnalytics` counts them and the website
 * bookings for the chosen period.
 *
 * Styling follows the v2 dashboard: `.pv` tokens (HOME_PALETTE), flat 1px
 * cards with no shadow and a single accent for magnitude.
 */

import { useMemo, useState, type ReactNode } from "react";
import { format } from "date-fns";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { cn } from "@/lib/utils";
import { Eyebrow, MagnitudeBar, Spark } from "@/components/dashboard-v2/home/ui";
import { useVisitorsNow, useWebsiteAnalytics, type DayPoint } from "@/hooks/use-website-analytics";

type Range = "7d" | "30d" | "90d";
const RANGES: { key: Range; label: string; days: number }[] = [
  { key: "7d", label: "7 days", days: 7 },
  { key: "30d", label: "30 days", days: 30 },
  { key: "90d", label: "90 days", days: 90 },
];

/* ─── helpers ───────────────────────────────────────────────────────────── */

const num = (n: number) => n.toLocaleString("en-US");
// Nothing to compare with when the period before had none.
const pctChange = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

function Change({ value, suffix = "%" }: { value: number | null; suffix?: string }) {
  if (value === null) return null;
  const up = value >= 0;
  return (
    <span className={cn("text-[11.5px] font-semibold tabular-nums", up ? "text-[var(--pv-clear)]" : "text-[var(--pv-late)]")}>
      {up ? "↑" : "↓"} {Math.abs(value)}
      {suffix}
    </span>
  );
}

/** A flat panel: 1px line, no shadow, the v2 motion on entry. */
function Panel({
  title,
  aside,
  delay = 0,
  className,
  children,
}: {
  title: string;
  aside?: ReactNode;
  delay?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col rounded-2xl border border-[var(--pv-line)] bg-[var(--pv-paper)] p-5 max-sm:p-4",
        "animate-in fade-in-0 slide-in-from-bottom-3 fill-mode-both duration-200 ease-out",
        className,
      )}
      style={{ animationDelay: `${delay}ms` }}
    >
      <header className="mb-4 flex items-center justify-between gap-3">
        <Eyebrow>{title}</Eyebrow>
        {aside}
      </header>
      {children}
    </section>
  );
}

function TipShell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-[170px] rounded-xl border border-[var(--pv-line)] bg-[var(--pv-paper)] px-3.5 py-3 text-[12px]">
      <p className="text-[11px] font-medium text-[var(--pv-ink-3)]">{label}</p>
      {children}
    </div>
  );
}

function TipRow({ label, value, swatch }: { label: string; value: string; swatch?: ReactNode }) {
  return (
    <p className="mt-1 flex items-center justify-between gap-4 text-[var(--pv-ink-2)]">
      <span className="flex items-center gap-1.5">
        {swatch}
        {label}
      </span>
      <span className="font-semibold tabular-nums text-[var(--pv-ink)]">{value}</span>
    </p>
  );
}

/** Visitors on the site right now. Demo: drifts a little every few seconds. */
function LiveNow() {
  const { data: n = 0 } = useVisitorsNow();
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-[var(--pv-line)] bg-[var(--pv-paper)] px-3 py-1 text-[12px] text-[var(--pv-ink-2)]">
      <span className="relative flex size-2">
        {n > 0 && <span className="absolute inline-flex size-full animate-ping rounded-full bg-[var(--pv-clear)] opacity-60" />}
        <span
          className={cn("relative inline-flex size-2 rounded-full", n > 0 ? "bg-[var(--pv-clear)]" : "bg-[var(--pv-line-2)]")}
        />
      </span>
      <span className="font-semibold tabular-nums text-[var(--pv-ink)]">{n}</span> on your site now
    </span>
  );
}

/** Shown in a panel that has nothing to show yet. */
function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="flex flex-1 items-center justify-center py-8 text-center text-[12.5px] text-[var(--pv-ink-3)]">{children}</p>
  );
}

function RangeSwitch({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return (
    <div className="inline-flex rounded-full border border-[var(--pv-line)] bg-[var(--pv-paper)] p-0.5">
      {RANGES.map((r) => (
        <button
          key={r.key}
          type="button"
          onClick={() => onChange(r.key)}
          className={cn(
            "rounded-full px-3 py-1 text-[12px] font-medium transition-colors duration-200",
            value === r.key
              ? "bg-[var(--pv-accent-bg)] text-[var(--pv-accent-ink)]"
              : "text-[var(--pv-ink-3)] hover:text-[var(--pv-ink)]",
          )}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

/* ─── main ──────────────────────────────────────────────────────────────── */

export function WebsiteAnalytics() {
  const [range, setRange] = useState<Range>("30d");
  const days = RANGES.find((r) => r.key === range)!.days;
  const { data, isLoading, isError } = useWebsiteAnalytics(days);

  // 90 days of daily bars is a comb; group them into weeks.
  const bookingBars = useMemo(() => {
    if (!data) return [];
    if (days <= 30)
      return data.days.map((d) => ({
        date: d.date,
        bookings: d.bookings,
        label: format(new Date(d.date), "EEE, MMM d"),
        short: format(new Date(d.date), "MMM d"),
      }));
    const weeks: { date: string; bookings: number; label: string; short: string }[] = [];
    for (let i = 0; i < data.days.length; i += 7) {
      const chunk = data.days.slice(i, i + 7);
      weeks.push({
        date: chunk[0].date,
        bookings: chunk.reduce((a, d) => a + d.bookings, 0),
        label: `Week of ${format(new Date(chunk[0].date), "d MMM")}`,
        short: `week of ${format(new Date(chunk[0].date), "d MMM")}`,
      });
    }
    return weeks;
  }, [data, days]);
  // The first bar with the most bookings, for "Best day".
  const bestBar = bookingBars.reduce<(typeof bookingBars)[number] | null>(
    (best, b) => (!best || b.bookings > best.bookings ? b : best),
    null
  );

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <LiveNow />
          <RangeSwitch value={range} onChange={setRange} />
        </div>
        {isError ? (
          <p className="rounded-2xl border border-[var(--pv-line)] bg-[var(--pv-paper)] p-6 text-[13px] text-[var(--pv-ink-2)]">
            Could not load your website numbers. Refresh the page to try again.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-4 max-sm:gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-[132px] animate-pulse rounded-2xl border border-[var(--pv-line)] bg-[var(--pv-wash)]" />
            ))}
          </div>
        )}
      </div>
    );
  }
  const { totals, previous } = data;

  const kpis = [
    {
      label: "Visitors",
      value: num(totals.visitors),
      change: pctChange(totals.visitors, previous.visitors),
      spark: data.days.map((d) => d.visitors),
    },
    {
      label: "Bookings from the site",
      value: num(totals.bookings),
      change: pctChange(totals.bookings, previous.bookings),
      spark: data.days.map((d) => d.bookings),
    },
    {
      label: "Visitors who book",
      value: `${totals.conversion.toFixed(1)}%`,
      change: previous.visitors > 0 ? Math.round((totals.conversion - previous.conversion) * 10) / 10 : null,
      suffix: "pt",
      spark: data.days.map((d) => (d.visitors > 0 ? Math.min(100, (d.bookings / d.visitors) * 100) : 0)),
    },
    {
      label: "Signed-in customers",
      value: num(totals.signedIn),
      change: pctChange(totals.signedIn, previous.signedIn),
      spark: data.days.map((d) => d.signedIn),
    },
  ];

  const funnelMax = Math.max(1, ...data.funnel.map((s) => s.value));
  const sourceMax = data.sources[0]?.value ?? 1;
  const pageMax = data.pages[0]?.views ?? 1;
  const noVisits = totals.visitors === 0;
  const tickEvery = days <= 7 ? 0 : days <= 30 ? 6 : 14;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LiveNow />
        <RangeSwitch value={range} onChange={setRange} />
      </div>

      {/* Headline numbers */}
      <div className="grid grid-cols-2 gap-4 max-sm:gap-3 lg:grid-cols-4">
        {kpis.map((k, i) => (
          <section
            key={k.label}
            className="animate-in fade-in-0 slide-in-from-bottom-3 fill-mode-both rounded-2xl border border-[var(--pv-line)] bg-[var(--pv-paper)] p-5 duration-200 ease-out max-sm:p-4"
            style={{ animationDelay: `${i * 40}ms` }}
          >
            <p className="text-[12px] text-[var(--pv-ink-3)]">{k.label}</p>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--pv-ink)]">
                {k.value}
              </span>
              <Change value={k.change} suffix={k.suffix} />
            </div>
            <div className="mt-4">
              <Spark data={k.spark} color="var(--pv-accent)" height={30} />
            </div>
          </section>
        ))}
      </div>

      {/* Visitors over time + funnel */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title="Visitors"
          delay={160}
          className="lg:col-span-2"
          aside={
            <span className="flex items-center gap-4 text-[11.5px] text-[var(--pv-ink-3)]">
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 rounded-full bg-[var(--pv-accent)]" />
                This period
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3.5 border-t-2 border-dashed border-[var(--pv-line-2)]" />
                Period before
              </span>
            </span>
          }
        >
          <div className="h-[230px] text-[var(--pv-accent)]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.days} margin={{ top: 6, right: 6, bottom: 0, left: -18 }}>
                <defs>
                  <linearGradient id="wa-visitors" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" style={{ stopColor: "currentColor", stopOpacity: 0.22 }} />
                    <stop offset="100%" style={{ stopColor: "currentColor", stopOpacity: 0 }} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--pv-line)" />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  interval={tickEvery}
                  tick={{ fontSize: 11, fill: "var(--pv-ink-3)" }}
                  tickFormatter={(d) => format(new Date(d), days <= 7 ? "EEE" : "MMM d")}
                  dy={6}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  domain={[0, (max: number) => Math.max(2, max)]}
                  width={48}
                  tick={{ fontSize: 11, fill: "var(--pv-ink-3)" }}
                />
                <Tooltip
                  cursor={{ stroke: "var(--pv-line-2)", strokeWidth: 1 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload as DayPoint;
                    return (
                      <TipShell label={format(new Date(p.date), "EEEE, MMM d")}>
                        <p className="mt-1 text-[17px] font-semibold tabular-nums tracking-[-0.02em] text-[var(--pv-ink)]">
                          {num(p.visitors)}
                        </p>
                        <p className="text-[11.5px] text-[var(--pv-ink-3)]">visitors</p>
                        <div className="mt-2 border-t border-[var(--pv-line)] pt-1.5">
                          <TipRow label="Period before" value={num(p.previous)} />
                          <TipRow label="Bookings" value={num(p.bookings)} />
                        </div>
                      </TipShell>
                    );
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="previous"
                  stroke="var(--pv-line-2)"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                  activeDot={false}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="visitors"
                  stroke="currentColor"
                  strokeWidth={2}
                  fill="url(#wa-visitors)"
                  activeDot={{
                    r: 4.5,
                    stroke: "var(--pv-paper)",
                    strokeWidth: 2,
                    fill: "currentColor",
                  }}
                  animationDuration={500}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="From visit to booking" delay={200}>
          <ol className="flex flex-1 flex-col justify-between gap-4">
            {data.funnel.map((s, i) => {
              const prev = i > 0 ? data.funnel[i - 1].value : null;
              return (
                <li key={s.label}>
                  <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                    <span className="text-[var(--pv-ink-2)]">{s.label}</span>
                    <span className="font-semibold tabular-nums text-[var(--pv-ink)]">{num(s.value)}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--pv-wash)]">
                    <div
                      className="h-full rounded-full bg-[var(--pv-accent)] transition-[width] duration-500 ease-out"
                      style={{
                        width: `${Math.max(2, (s.value / funnelMax) * 100)}%`,
                        opacity: 1 - i * 0.18,
                      }}
                    />
                  </div>
                  {prev !== null && prev > 0 && s.value > 0 && s.value <= prev && (
                    <p className="mt-1 text-[11px] tabular-nums text-[var(--pv-ink-3)]">
                      {((s.value / prev) * 100).toFixed(0)}% of the step before
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          {/* Bookings can outnumber counted visits: made before counting began, or on another phone or computer. */}
          {data.funnel[data.funnel.length - 1].value > data.funnel[0].value && (
            <p className="mt-4 rounded-xl bg-[var(--pv-wash)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--pv-ink-3)]">
              More bookings than visits: some came from visits before we started counting, or from a customer who
              looked on one device and booked on another.
            </p>
          )}
        </Panel>
      </div>

      {/* Bookings, sources */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title="Bookings from the site"
          delay={240}
          className="lg:col-span-2"
        >
          {/* The numbers an owner asks first: how many, the best day, a normal day, and against last time. */}
          <dl className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { k: "Bookings", v: num(totals.bookings) },
              {
                k: days > 30 ? "Best week" : "Best day",
                v: bestBar && bestBar.bookings > 0 ? `${bestBar.bookings} on ${bestBar.short}` : "-",
              },
              {
                // A small site books a few times a week, so longer periods read better per week than per day.
                k: days <= 7 ? "Average a day" : "Average a week",
                v: (days <= 7 ? totals.bookings / 7 : totals.bookings / (days / 7)).toFixed(1),
              },
              {
                k: "Last period",
                v:
                  previous.bookings === 0 && totals.bookings === 0
                    ? "-"
                    : `${num(previous.bookings)} (${totals.bookings >= previous.bookings ? "+" : ""}${totals.bookings - previous.bookings})`,
              },
            ].map((s) => (
              <div key={s.k} className="rounded-xl bg-[var(--pv-wash)] px-3 py-2.5">
                <dt className="text-[11px] text-[var(--pv-ink-3)]">{s.k}</dt>
                <dd className="mt-0.5 text-[15px] font-semibold tabular-nums text-[var(--pv-ink)]">{s.v}</dd>
              </div>
            ))}
          </dl>
          {totals.bookings === 0 ? (
            <Empty>No bookings from the website in this period yet.</Empty>
          ) : (
            <div className="min-h-[200px] flex-1 text-[var(--pv-accent)]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={bookingBars}
                  margin={{ top: 18, right: 0, bottom: 0, left: -12 }}
                  barCategoryGap={days <= 7 ? "28%" : "18%"}
                >
                  <defs>
                    <linearGradient id="booking-bar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="currentColor" stopOpacity={1} />
                      <stop offset="100%" stopColor="currentColor" stopOpacity={0.55} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--pv-line)" />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    interval={days > 30 ? 1 : tickEvery}
                    tick={{ fontSize: 11, fill: "var(--pv-ink-3)" }}
                    tickFormatter={(d) => format(new Date(d), days <= 7 ? "EEE" : "MMM d")}
                    dy={6}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                    domain={[0, (max: number) => Math.max(2, max)]}
                    width={40}
                    tick={{ fontSize: 11, fill: "var(--pv-ink-3)" }}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--pv-wash)" }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const p = payload[0].payload as {
                        label: string;
                        bookings: number;
                      };
                      return (
                        <TipShell label={p.label}>
                          <p className="mt-1 text-[17px] font-semibold tabular-nums text-[var(--pv-ink)]">{p.bookings}</p>
                          <p className="text-[11.5px] text-[var(--pv-ink-3)]">{p.bookings === 1 ? "booking" : "bookings"}</p>
                        </TipShell>
                      );
                    }}
                  />
                  <Bar
                    dataKey="bookings"
                    fill="url(#booking-bar)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                    background={{ fill: "var(--pv-wash)", radius: 6 }}
                    animationDuration={500}
                  >
                    <LabelList
                      dataKey="bookings"
                      position="top"
                      offset={6}
                      formatter={(v: number) => (v > 0 ? v : "")}
                      style={{ fontSize: 11, fontWeight: 600, fill: "var(--pv-ink-2)" }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel title="Where visitors come from" delay={320}>
          {noVisits ? (
            <Empty>No visits in this period yet.</Empty>
          ) : (
            <ul className="space-y-3">
              {data.sources.map((s) => (
                <li key={s.label}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[12.5px]">
                    <span className="text-[var(--pv-ink-2)]">{s.label}</span>
                    <span className="tabular-nums text-[var(--pv-ink)]">
                      <span className="font-semibold">{num(s.value)}</span>
                      <span className="ml-1.5 text-[11px] text-[var(--pv-ink-3)]">
                        {Math.round((s.value / totals.visitors) * 100)}%
                      </span>
                    </span>
                  </div>
                  <MagnitudeBar value={s.value} max={sourceMax} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Pages + devices */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Most viewed pages" delay={360} className="lg:col-span-2">
          {noVisits ? (
            <Empty>No visits in this period yet.</Empty>
          ) : (
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="text-left text-[11px] text-[var(--pv-ink-3)]">
                  <th className="pb-2 font-medium max-sm:w-[44%]">Page</th>
                  <th className="w-[40%] pb-2 font-medium max-sm:w-[22%]" />
                  <th className="pb-2 text-right font-medium">Views</th>
                  <th className="pb-2 pl-4 text-right font-medium max-sm:pl-3">Time on page</th>
                </tr>
              </thead>
              <tbody>
                {data.pages.map((p) => (
                  <tr key={p.path} className="border-t border-[var(--pv-line)]">
                    <td className="py-2.5">
                      <span className="font-medium text-[var(--pv-ink)]">{p.name}</span>
                      <span className="ml-2 text-[11px] text-[var(--pv-ink-3)] max-sm:ml-0 max-sm:block">{p.path}</span>
                    </td>
                    <td className="py-2.5 pr-2">
                      <MagnitudeBar value={p.views} max={pageMax} />
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums text-[var(--pv-ink)]">{num(p.views)}</td>
                    <td className="py-2.5 pl-4 text-right tabular-nums text-[var(--pv-ink-2)] max-sm:pl-3">{p.avgTime}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title="Devices" delay={400}>
          {noVisits ? (
            <Empty>No visits in this period yet.</Empty>
          ) : (
            <>
              <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full">
                {data.devices.map((d, i) => (
                  <span
                    key={d.label}
                    className="h-full bg-[var(--pv-accent)] first:rounded-l-full last:rounded-r-full"
                    style={{ width: `${d.share}%`, opacity: 1 - i * 0.32 }}
                  />
                ))}
              </div>
              <ul className="mt-5 space-y-3 text-[12.5px]">
                {data.devices.map((d, i) => (
                  <li key={d.label} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-[var(--pv-ink-2)]">
                      <span className="size-2 rounded-full bg-[var(--pv-accent)]" style={{ opacity: 1 - i * 0.32 }} />
                      {d.label}
                    </span>
                    <span className="font-semibold tabular-nums text-[var(--pv-ink)]">{d.share}%</span>
                  </li>
                ))}
              </ul>
              {data.devices[0]?.label === "Phone" && (
                <p className="mt-auto pt-5 text-[12px] leading-relaxed text-[var(--pv-ink-3)]">
                  Most of your visitors come on a phone, so the phone site is the one that earns.
                </p>
              )}
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
