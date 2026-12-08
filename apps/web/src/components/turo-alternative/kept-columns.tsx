import { usd } from "./fleet-math";

/**
 * What a host keeps in a year, as two big columns side by side (Ghulam, 8 Dec 2026: a stacked bar
 * and a line chart were both turned down; the job is comparing two amounts, so: columns).
 *
 * Each column's height is the money kept, on one shared scale (the year's bookings = full height).
 * The value sits above each column, and what went to fees and costs is named under it. A dashed
 * line carries the marketplace column's height across to the Drive247 column, and the part of the
 * Drive247 column above that line, the difference, is lit and labelled. Indigo is Drive247 (the
 * point), grey the marketplace (context). Server-rendered; every figure is printed, so nothing
 * depends on hover.
 */
export function KeptColumns({
  bookings,
  marketplaceKeeps,
  marketplaceFee,
  ownKeeps,
  ownCosts,
}: {
  bookings: number;
  marketplaceKeeps: number;
  marketplaceFee: number;
  ownKeeps: number;
  ownCosts: number;
}) {
  const height = (amount: number) => `${(amount / bookings) * 100}%`;
  const gap = ownKeeps - marketplaceKeeps;
  // The difference as a share of the Drive247 column itself (it is drawn inside that column).
  const gapShare = ownKeeps > 0 ? `${(gap / ownKeeps) * 100}%` : "0%";

  return (
    <div
      className="ta-cols"
      role="img"
      aria-label={`Money kept in a year from ${usd(bookings)} of bookings. On a marketplace: ${usd(
        marketplaceKeeps,
      )}, after ${usd(marketplaceFee)} in fees. With Drive247: ${usd(ownKeeps)}, after ${usd(
        ownCosts,
      )} in card processing and the plan. ${usd(gap)} more with Drive247.`}
    >
      <div className="ta-cols-plot" aria-hidden>
        <div className="ta-cols-area">
        <div className="ta-col is-mk">
          <div className="ta-col-bar" style={{ height: height(marketplaceKeeps) }}>
            <span className="ta-col-value">{usd(marketplaceKeeps)}</span>
          </div>
        </div>
        <div className="ta-col is-us">
          <div className="ta-col-bar" style={{ height: height(ownKeeps) }}>
            <span className="ta-col-value">{usd(ownKeeps)}</span>
            <span className="ta-col-extra" style={{ height: gapShare }}>
              <b>+{usd(gap)}</b>
            </span>
          </div>
        </div>
        {/* The marketplace column's height, carried across (inside the columns' own box, so the
            percentage is of the columns' height, not of the padding above them). */}
        <span className="ta-cols-level" style={{ bottom: height(marketplaceKeeps) }} />
        </div>
      </div>

      <div className="ta-cols-x" aria-hidden>
        <div>
          <b>On a marketplace</b>
          <span>after {usd(-marketplaceFee)} in fees</span>
        </div>
        <div>
          <b>With Drive247</b>
          <span>after {usd(-ownCosts)} in costs</span>
        </div>
      </div>
    </div>
  );
}
