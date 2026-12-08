"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Link2 } from "lucide-react";

import {
  CARD_RATE,
  LIMITS,
  TURO_PLANS,
  cleanCars,
  cleanDays,
  cleanPrice,
  dollars,
  ownSiteYear,
  percent,
  planById,
  readNumber,
  subscriptionFor,
  toQuery,
  turoSplit,
  type CalcInputs,
  type SubscriptionOption,
} from "./fee-math";
import "./fee-calculator.css";

type Field = "cars" | "price" | "days";

const CLEAN: Record<Field, (value: number | null) => number> = {
  cars: cleanCars,
  price: cleanPrice,
  days: cleanDays,
};

function draftsOf(inputs: CalcInputs): Record<Field, string> {
  return { cars: String(inputs.cars), price: String(inputs.price), days: String(inputs.days) };
}

/** Mirror the inputs into the address bar, keeping any other parameters (utm_* and so on). */
function writeAddress(inputs: CalcInputs) {
  try {
    const url = new URL(window.location.href);
    new URLSearchParams(toQuery(inputs)).forEach((value, key) => url.searchParams.set(key, value));
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  } catch {
    /* an address we cannot write is not worth breaking the calculator for */
  }
}

/** The link to share: this page with the four inputs and nothing else (no ad tags). */
function shareLink(inputs: CalcInputs): string {
  return `${window.location.origin}${window.location.pathname}?${toQuery(inputs)}`;
}

/**
 * The Turo fee calculator. The page reads the address on the server and passes `initial`, so a
 * shared link renders its own numbers with no flash; every change is written back to the address
 * with history.replaceState, and "Copy link" copies it.
 *
 * `subscriptions` are the live Drive247 plans (price and fleet cap only), for the illustrative
 * own-site comparison. Empty when pricing is switched off: the comparison then names the
 * subscription without a figure.
 */
export function FeeCalculator({
  initial,
  subscriptions,
}: {
  initial: CalcInputs;
  subscriptions: readonly SubscriptionOption[];
}) {
  const id = useId();
  const [inputs, setInputs] = useState<CalcInputs>(initial);
  const [drafts, setDrafts] = useState<Record<Field, string>>(() => draftsOf(initial));
  const [copy, setCopy] = useState<{ state: "idle" | "copied" | "failed"; link: string }>({
    state: "idle",
    link: "",
  });
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    },
    [],
  );

  function commit(next: CalcInputs) {
    setInputs(next);
    writeAddress(next);
    if (copy.state !== "idle") setCopy({ state: "idle", link: "" });
  }

  function onNumber(field: Field, text: string) {
    setDrafts((d) => ({ ...d, [field]: text }));
    const value = readNumber(text);
    if (value === null) return; // keep the last good figure while the field is being edited
    commit({ ...inputs, [field]: CLEAN[field](value) });
  }

  function onBlur(field: Field) {
    // Show the figure the calculator is using (clamped, rounded) once the field is left.
    setDrafts((d) => ({ ...d, [field]: String(inputs[field]) }));
  }

  async function onCopy() {
    const link = shareLink(inputs);
    if (resetTimer.current) clearTimeout(resetTimer.current);
    try {
      await navigator.clipboard.writeText(link);
      setCopy({ state: "copied", link });
      resetTimer.current = setTimeout(() => setCopy({ state: "idle", link: "" }), 3000);
    } catch {
      // No clipboard (an in-app browser, a blocked permission): show the link to copy by hand.
      setCopy({ state: "failed", link });
    }
  }

  const { month, year, plan } = turoSplit(inputs);
  const subscription = subscriptionFor(inputs.cars, subscriptions);
  const own = ownSiteYear(inputs, subscription?.amountCents ?? 0);
  const turoShare = 1 - plan.hostShare;

  const ids = {
    cars: `${id}-cars`,
    price: `${id}-price`,
    days: `${id}-days`,
    plan: `${id}-plan`,
    planHint: `${id}-plan-hint`,
    carsHint: `${id}-cars-hint`,
    daysHint: `${id}-days-hint`,
    link: `${id}-link`,
  };

  return (
    <div className="fc">
      <form className="fc-inputs" aria-label="Your numbers" onSubmit={(e) => e.preventDefault()}>
        <div className="fc-field">
          <label htmlFor={ids.cars}>Number of cars</label>
          <div className="fc-box">
            <input
              id={ids.cars}
              name="cars"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={drafts.cars}
              onChange={(e) => onNumber("cars", e.target.value)}
              onBlur={() => onBlur("cars")}
              aria-describedby={ids.carsHint}
            />
            <span className="fc-unit" aria-hidden>
              cars
            </span>
          </div>
          <p id={ids.carsHint} className="fc-hint">
            {LIMITS.cars.min} to {LIMITS.cars.max}.
          </p>
        </div>

        <div className="fc-field">
          <label htmlFor={ids.price}>Average daily price</label>
          <div className="fc-box">
            <span className="fc-unit is-pre" aria-hidden>
              $
            </span>
            <input
              id={ids.price}
              name="price"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={drafts.price}
              onChange={(e) => onNumber("price", e.target.value)}
              onBlur={() => onBlur("price")}
            />
            <span className="fc-unit" aria-hidden>
              a day
            </span>
          </div>
        </div>

        <div className="fc-field">
          <label htmlFor={ids.days}>Booked days per month, per car</label>
          <div className="fc-box">
            <input
              id={ids.days}
              name="days"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={drafts.days}
              onChange={(e) => onNumber("days", e.target.value)}
              onBlur={() => onBlur("days")}
              aria-describedby={ids.daysHint}
            />
            <span className="fc-unit" aria-hidden>
              days
            </span>
          </div>
          <p id={ids.daysHint} className="fc-hint">
            {LIMITS.days.min} to {LIMITS.days.max}.
          </p>
        </div>

        <div className="fc-field">
          <label htmlFor={ids.plan}>Turo earnings plan</label>
          <div className="fc-box is-select">
            <select
              id={ids.plan}
              name="plan"
              value={inputs.plan}
              onChange={(e) => commit({ ...inputs, plan: planById(Number(e.target.value)).id })}
              aria-describedby={ids.planHint}
            >
              {TURO_PLANS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}: you keep {percent(p.hostShare)}
                </option>
              ))}
            </select>
          </div>
          <p id={ids.planHint} className="fc-hint">
            US plans for trips booked on or after Jan 7, 2026. Damage responsibility on this plan:{" "}
            {dollars(plan.damageResponsibility * 100)} per claim. Not for Austin, Dallas, Detroit, Las Vegas, Maui,
            Philadelphia, Phoenix, San Diego or Seattle, where the host share varies.
          </p>
        </div>

        <div className="fc-share">
          <button type="button" className="fc-copy" onClick={onCopy}>
            {copy.state === "copied" ? <Check aria-hidden /> : <Link2 aria-hidden />}
            {copy.state === "copied" ? "Link copied" : "Copy link"}
          </button>
          <p className="fc-hint" role="status" aria-live="polite">
            {copy.state === "copied" && "The link opens this calculator with your numbers."}
            {copy.state === "failed" && "Copy the link below to share your numbers."}
          </p>
          {copy.state === "failed" && (
            <>
              <label htmlFor={ids.link} className="sr-only">
                Link to your numbers
              </label>
              <input
                id={ids.link}
                className="fc-link"
                type="text"
                readOnly
                value={copy.link}
                onFocus={(e) => e.currentTarget.select()}
              />
            </>
          )}
        </div>
      </form>

      <div className="fc-results">
        <p className="fc-tag">Illustrative</p>
        <h3 className="fc-results-title">On Turo, {plan.name} plan</h3>
        <table className="fc-table">
          <caption className="sr-only">
            Trip revenue, Turo&rsquo;s cut and what you keep, per month and per year
          </caption>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Amount</span>
              </th>
              <th scope="col">Per month</th>
              <th scope="col">Per year</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Trip revenue</th>
              <td>{dollars(month.revenue)}</td>
              <td>{dollars(year.revenue)}</td>
            </tr>
            <tr className="is-cut">
              <th scope="row">Turo&rsquo;s cut ({percent(turoShare)})</th>
              <td>{dollars(-month.turoCut)}</td>
              <td>{dollars(-year.turoCut)}</td>
            </tr>
            <tr className="is-keep">
              <th scope="row">You keep ({percent(plan.hostShare)})</th>
              <td>{dollars(month.hostKeeps)}</td>
              <td>{dollars(year.hostKeeps)}</td>
            </tr>
          </tbody>
        </table>
        <p className="fc-summary" aria-live="polite">
          Turo&rsquo;s cut comes to <b>{dollars(year.turoCut)}</b> a year on these numbers.
        </p>

        <div className="fc-own">
          <p className="fc-tag is-light">Illustrative</p>
          <h3 className="fc-own-title">On your own booking site, a year</h3>
          <dl className="fc-own-list">
            <div>
              <dt>Trip revenue, 0% commission</dt>
              <dd>{dollars(own.revenue)}</dd>
            </div>
            <div>
              <dt>Card processing, about {percent(CARD_RATE)}</dt>
              <dd>{dollars(-own.card)}</dd>
            </div>
            <div>
              <dt>Your monthly subscription, 12 months</dt>
              <dd>{subscription ? dollars(-own.subscription) : "Not counted here"}</dd>
            </div>
            <div className="is-total">
              <dt>You keep</dt>
              <dd>{dollars(own.keeps)}</dd>
            </div>
          </dl>
          <p className="fc-own-diff">
            {own.difference >= 0 ? (
              <>
                <b>{dollars(own.difference)}</b> more a year than on Turo&rsquo;s {plan.name} plan
                {subscription ? "." : ", before your monthly subscription."}
              </>
            ) : (
              <>
                On these numbers Turo&rsquo;s {plan.name} plan leaves you <b>{dollars(-own.difference)}</b> more a
                year.
              </>
            )}
          </p>
          {subscription && !subscription.fits && (
            <p className="fc-own-fine">For a fleet this size the largest standard plan is used here.</p>
          )}
        </div>
      </div>
    </div>
  );
}
