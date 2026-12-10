"use client";

import { useState, type CSSProperties } from "react";
import { ENTERPRISE_LOOK, LOOKS, ROWS, type Val } from "@/components/pricing/pricing-breakdown";
import type { EnterpriseCard } from "@/lib/enterprise-card-server";
import { formatPlanPriceUsd, SIGNUP_PLANS, type SignupPlan } from "@/lib/plans";
import { discountedCents, formatUsdCents, type PromoOffer } from "@/lib/promo-offer";
import { turoFeesAMonth, usd } from "./fleet-math";
import { turoAltHref } from "./signup-href";
import { trackFill, useCalc } from "./ta5-calc-state";

/**
 * The pricing section's fleet slider and plan table (Neema's handover, 11 Dec 2026). The plans,
 * their prices and the running offer are the live ones, the same the landing page's cards show
 * (lib/plans-server.ts, lib/campaign-offer-server.ts); the per-car, support, onboarding and Slack
 * lines are the cards' own (ROWS in pricing-breakdown.tsx), so the two pages can never disagree.
 *
 * Moving the slider marks the plan that fits; on a phone that plan opens as a card and the others
 * are one line each, which a tap opens instead.
 */

const FLEET_MAX = 60;

interface PlanRow {
  key: string;
  nick: string;
  band: string;
  /** The most cars it is sized for; Infinity for the enterprise row. */
  top: number;
  popular: boolean;
  /** Standard and offer prices, "$129" and "$103.20"; null for the enterprise row. */
  standard: string | null;
  now: string | null;
  priceLabel: string;
  perCar: Val;
  support: Val;
  onboarding: Val;
  slack: Val;
  cta: { label: string; href: string; position?: string };
}

const row = (label: string) => ROWS.find((r) => r.label.startsWith(label))!;

function text(val: Val): { text: string; quiet?: boolean } {
  if (val === "yes") return { text: "Included" };
  if (val === "addon") return { text: "Add-on" };
  return val;
}

/** "for 3 months, then $129 a month" (the phone card's line under the price). */
function offerAfter(offer: PromoOffer | null, standard: string): string {
  if (!offer || offer.duration === "forever") return "";
  const months = offer.duration === "once" ? 1 : offer.durationMonths ?? 1;
  return `for ${months === 1 ? "your first month" : `${months} months`}, then ${standard} a month`;
}

function planRows(plans: readonly SignupPlan[], enterprise: EnterpriseCard | null, offer: PromoOffer | null): PlanRow[] {
  const catalogue = plans.length > 0 ? plans : SIGNUP_PLANS;
  const rows: PlanRow[] = catalogue.map((plan, i) => {
    const nick = LOOKS[Math.min(i, LOOKS.length - 1)].nick;
    const position = `plan-${nick.replace(/^The /, "").toLowerCase()}`;
    const standard = formatPlanPriceUsd(plan);
    const now = offer ? formatUsdCents(discountedCents(plan.amountCents, offer)) : standard;
    const perCar = text(row("Per car").plan(plan));
    return {
      key: plan.id,
      nick,
      band: plan.fleetBand,
      top: plan.maxVehicles,
      popular: plan.highlighted,
      standard,
      now,
      priceLabel: now,
      perCar: { ...perCar, text: perCar.text.replace(/ a month$/, "") },
      support: row("Support").plan(plan),
      // The cards say "30 minutes, free"; the handover's table says "30-minute call".
      onboarding: (() => {
        const v = text(row("Onboarding").plan(plan));
        return v.text === "30 minutes, free" ? { text: "30-minute call" } : v;
      })(),
      slack: row("Slack").plan(plan),
      cta: { label: "Start free trial", href: turoAltHref(position), position },
    };
  });
  if (enterprise) {
    rows.push({
      key: "enterprise",
      nick: ENTERPRISE_LOOK.nick,
      band: enterprise.fleetBand,
      top: Number.POSITIVE_INFINITY,
      popular: false,
      standard: null,
      now: null,
      priceLabel: enterprise.priceLabel,
      perCar: row("Per car").enterprise(enterprise),
      support: row("Support").enterprise(enterprise),
      onboarding: row("Onboarding").enterprise(enterprise),
      slack: row("Slack").enterprise(enterprise),
      cta: { label: enterprise.ctaLabel, href: enterprise.ctaHref },
    });
  }
  return rows;
}

function Cell({ col, val }: { col: string; val: Val }) {
  const v = text(val);
  return (
    <td data-col={col} className={v.quiet ? "no" : undefined}>
      {v.text}
    </td>
  );
}

export function Ta5Pricing({
  plans,
  enterprise,
  offer,
}: {
  plans: readonly SignupPlan[];
  enterprise: EnterpriseCard | null;
  offer: PromoOffer | null;
}) {
  const calc = useCalc();
  const [fleet, setFleet] = useState(5);
  const rows = planRows(plans, enterprise, offer);
  const match = rows.find((r) => r.top >= fleet) ?? rows[rows.length - 1];
  const priced = rows.filter((r) => Number.isFinite(r.top));
  const fleetText = fleet >= FLEET_MAX ? `${FLEET_MAX}+` : String(fleet);
  const offerMonths = offer && offer.duration !== "forever" ? (offer.duration === "once" ? 1 : offer.durationMonths ?? 1) : 0;
  const turo = turoFeesAMonth(fleet, calc.days, calc.rate);

  return (
    <>
      <div className="fleet">
        <div className="fleet-in">
          <label htmlFor="fleet">How many cars do you run?</label>
          <p className="fleet-val" aria-hidden="true">
            <output className="num">{fleetText}</output>
            <span>{fleet === 1 ? "car" : "cars"}</span>
          </p>
          <input
            type="range"
            id="fleet"
            min={1}
            max={FLEET_MAX}
            step={1}
            value={fleet}
            aria-valuetext={`${fleetText} ${fleet === 1 ? "car" : "cars"}`}
            aria-describedby="fit"
            style={{ "--p": trackFill(fleet, 1, FLEET_MAX) } as CSSProperties}
            onChange={(e) => setFleet(Number(e.target.value))}
          />
          <div className="ticks" aria-hidden="true">
            {priced.map((r) => (
              <span key={r.key} style={{ left: trackFill(r.top, 1, FLEET_MAX) }}>
                {r.top}
              </span>
            ))}
            <span style={{ left: "100%" }}>{FLEET_MAX}+</span>
          </div>
        </div>
        <div className="fit" id="fit" aria-live="polite">
          <p className="fit-plan">
            Fits <strong>{match.nick}</strong>
          </p>
          <div className="fit-row">
            <span>Drive247 plan</span>
            <b className="num">
              {match.priceLabel}
              {match.now && <small>/month</small>}
            </b>
          </div>
          <div className="fit-row fee">
            <span>Turo fees on the same bookings</span>
            <b className="num">
              up to {usd(turo)}
              <small>/month</small>
            </b>
          </div>
          <p className="fit-note">
            {match.now
              ? offerMonths > 0 && `Plan price for your first ${offerMonths === 1 ? "month" : `${offerMonths} months`}, then ${match.standard}. `
              : `Custom pricing for ${match.band}. `}
            Turo figure uses {calc.days} days a month at {usd(calc.rate)} a day, from the{" "}
            <a className="link" href="#calculator">
              calculator
            </a>
            .
          </p>
        </div>
      </div>
      <p className="small plans-hint">Tap another plan to compare it.</p>
      <table className="ptable">
        <thead>
          <tr>
            <th scope="col">Plan</th>
            <th scope="col">Monthly price</th>
            <th scope="col">Per car</th>
            <th scope="col">Support</th>
            <th scope="col">Onboarding</th>
            <th scope="col">Slack channel</th>
            <th scope="col">
              <span className="skip">Get started</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const on = r === match;
            const pick = () => setFleet(Number.isFinite(r.top) ? r.top : FLEET_MAX);
            return (
              <tr
                key={r.key}
                className={[r.popular && "pop", on && "match"].filter(Boolean).join(" ") || undefined}
                tabIndex={on ? undefined : 0}
                onClick={(e) => {
                  if (!on && !(e.target as HTMLElement).closest("a")) pick();
                }}
                onKeyDown={(e) => {
                  if (!on && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
                    e.preventDefault();
                    pick();
                  }
                }}
              >
                <th scope="row">
                  <span className="pn">{r.nick}</span>
                  <span className="pf">{r.band}</span>
                </th>
                <td data-col="Monthly price" data-after={r.standard ? offerAfter(offer, r.standard) || undefined : undefined}>
                  <span>
                    {offer && r.standard && r.now !== r.standard && <s className="num">{r.standard}</s>}
                    <span className="amt">{r.priceLabel}</span>
                  </span>
                </td>
                <Cell col="Per car" val={r.perCar} />
                <Cell col="Support" val={r.support} />
                <Cell col="Onboarding" val={r.onboarding} />
                <Cell col="Slack channel" val={r.slack} />
                <td className="cta">
                  <a className="btn line-dark" href={r.cta.href} {...(r.cta.position ? { "data-cta": r.cta.position } : {})}>
                    {r.cta.label}
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
