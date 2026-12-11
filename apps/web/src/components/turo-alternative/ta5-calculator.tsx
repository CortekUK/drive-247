"use client";

import { useRef, type CSSProperties } from "react";
import type { SignupPlan } from "@/lib/plans";
import { pct, usd, yearMath } from "./fleet-math";
import { trackFill, useCalc } from "./ta5-calc-state";

/** Once per visit (handover note 11), and only when PostHog is on the page. */
const USED_KEY = "d247.turoAltCalculatorUsed";

function reportUsed(values: { cars: number; days: number; rate: number }) {
  try {
    if (sessionStorage.getItem(USED_KEY)) return;
    const ph = (window as unknown as { posthog?: { capture?: (event: string, props?: Record<string, unknown>) => void } })
      .posthog;
    if (typeof ph?.capture !== "function") return;
    ph.capture("turo_alt_calculator_used", values);
    sessionStorage.setItem(USED_KEY, "1");
  } catch {
    /* analytics never gets in the way */
  }
}

const SLIDERS = [
  { key: "cars", label: "Cars in your fleet", min: 1, max: 50, step: 1, show: (v: number) => String(v) },
  { key: "days", label: "Days each car is rented a month", min: 5, max: 30, step: 1, show: (v: number) => String(v) },
  { key: "rate", label: "Average daily rate", min: 30, max: 300, step: 5, show: (v: number) => usd(v) },
] as const;

/** The calculator section's two columns: the sliders, and the year they add up to. */
export function Ta5Calculator({ plans, trialHref }: { plans: readonly SignupPlan[]; trialHref: string }) {
  const calc = useCalc();
  const reported = useRef(false);
  const year = yearMath(calc.cars, calc.days, calc.rate, plans);
  const widest = Math.max(year.keptOnTuro, year.keptOwn, 0);
  const ahead = year.difference >= 0;

  return (
    <div className="calc">
      <div>
        <h2>See what a year looks like with your fleet.</h2>
        <p className="lead">Turo fees on one side. Card processing and your Drive247 plan on the other.</p>
        <div className="sliders">
          {SLIDERS.map((s) => {
            const value = calc[s.key];
            return (
              <div key={s.key} className="field">
                <label htmlFor={s.key}>
                  {s.label}{" "}
                  <output htmlFor={s.key} className="num">
                    {s.show(value)}
                  </output>
                </label>
                <input
                  type="range"
                  id={s.key}
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={value}
                  style={{ "--p": trackFill(value, s.min, s.max) } as CSSProperties}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    const next = { cars: calc.cars, days: calc.days, rate: calc.rate, [s.key]: v };
                    calc.set(s.key, v);
                    if (!reported.current) {
                      reported.current = true;
                      reportUsed(next);
                    }
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className="result" aria-live="polite">
        <div className="yr">
          <p className="lbl">{ahead ? "More in your pocket each year" : "Less in your pocket each year"}</p>
          <div className="big">{ahead ? `+${usd(year.difference)}` : usd(year.difference)}</div>
          <p className="per">
            on <span className="num">{usd(year.bookings)}</span> of bookings a year
          </p>
        </div>
        <div className="lines">
          <div className="cline">
            <div className="t">
              <span>Kept on Turo</span>
              <span>{usd(year.keptOnTuro)}</span>
            </div>
            <div className="s">after up to {usd(year.turoFees)} in Turo fees</div>
            <div className="track">
              <div className="fill" style={{ width: pct(Math.max(year.keptOnTuro, 0), widest) }} />
            </div>
          </div>
          <div className="cline">
            <div className="t">
              <span>Kept with Drive247</span>
              <span>{usd(year.keptOwn)}</span>
            </div>
            <div className="s">after {usd(year.ownCosts)} in card processing and your plan</div>
            <div className="track">
              <div className="fill us" style={{ width: pct(Math.max(year.keptOwn, 0), widest) }} />
            </div>
          </div>
        </div>
        <a className="btn white" data-cta="calculator" href={trialHref}>
          Start your free trial
        </a>
      </div>
    </div>
  );
}
