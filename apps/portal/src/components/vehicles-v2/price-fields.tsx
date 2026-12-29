"use client";

/** The boxes of the Edit price window: rates, deposit, the lengths on offer, and mileage. */

import {
  Aside,
  Field,
  List,
  NumberInput,
  Section,
  SwitchRow,
  useFmt,
} from "./kit";
import type { VehicleRecord } from "./use-vehicle-record";

export function PriceFields({
  vehicle,
  patch,
  patchNow,
  depositMode,
  globalDeposit,
  monthlyTierDays,
}: {
  vehicle: VehicleRecord;
  patch: (fields: Partial<VehicleRecord>) => void;
  patchNow: (fields: Partial<VehicleRecord>) => void;
  /** `global` means the tenant charges one deposit for every car. */
  depositMode: "global" | "per_vehicle" | null;
  globalDeposit: number | null;
  /** Where the monthly tier starts, from the tenant's rental settings. */
  monthlyTierDays: number;
}) {
  const fmt = useFmt();
  const daily = Number(vehicle.daily_rent) || 0;

  /** The per-day figure an operator works out in their head for every long rate. */
  const perDay = (total: number | null, days: number) => {
    const t = Number(total) || 0;
    if (!t || !daily) return undefined;
    const off = Math.round((1 - t / days / daily) * 100);
    return `${fmt.money(Math.round(t / days))}/day${off > 0 ? ` · ${off}% off` : ""}`;
  };

  /** A longer hire priced below a shorter one is a typo the booking site would sell at face value. */
  const weekly = Number(vehicle.weekly_rent) || 0;
  const monthly = Number(vehicle.monthly_rent) || 0;
  const weeklyIssue =
    weekly > 0 && daily > 0 && weekly < daily
      ? `A whole week for less than one day (${fmt.money(daily)}). Customers would be charged this. Check the figure.`
      : null;
  const monthlyIssue =
    monthly > 0 && weekly > 0 && monthly < weekly
      ? `A whole month for less than one week (${fmt.money(weekly)}). Customers would be charged this. Check the figure.`
      : null;

  const noneOn = !vehicle.available_daily && !vehicle.available_weekly && !vehicle.available_monthly;
  const depositIsGlobal = depositMode === "global";

  return (
    <>
      <Section title="Rates">
        <div className="grid grid-cols-2 gap-5">
          <Field label="Daily">
            <NumberInput
              value={vehicle.daily_rent}
              onChange={(n) => patch({ daily_rent: n })}
              max={100_000}
              prefix={fmt.currencySymbol}
              suffix="/day"
              placeholder="0"
            />
          </Field>
          <Field label="Weekly" hint={perDay(vehicle.weekly_rent, 7)}>
            <NumberInput
              value={vehicle.weekly_rent}
              onChange={(n) => patch({ weekly_rent: n })}
              max={100_000}
              prefix={fmt.currencySymbol}
              suffix="/week"
              placeholder="0"
            />
            {weeklyIssue && (
              <span role="alert" className="mt-1.5 block text-xs text-destructive">
                {weeklyIssue}
              </span>
            )}
          </Field>
          <Field label="Monthly" hint={perDay(vehicle.monthly_rent, monthlyTierDays)}>
            <NumberInput
              value={vehicle.monthly_rent}
              onChange={(n) => patch({ monthly_rent: n })}
              max={1_000_000}
              prefix={fmt.currencySymbol}
              suffix="/month"
              placeholder="0"
            />
            {monthlyIssue && (
              <span role="alert" className="mt-1.5 block text-xs text-destructive">
                {monthlyIssue}
              </span>
            )}
          </Field>
          <Field
            label="Deposit"
            hint={
              depositIsGlobal
                ? `The same for every car, set in Settings: ${fmt.money(globalDeposit)}.`
                : "Held, not charged."
            }
          >
            <NumberInput
              value={depositIsGlobal ? globalDeposit : vehicle.security_deposit}
              onChange={(n) => patch({ security_deposit: n })}
              prefix={fmt.currencySymbol}
              placeholder="0"
              disabled={depositIsGlobal}
            />
          </Field>
        </div>

        <div data-tour="vehicle-hire-lengths" className="mt-5">
          <List>
            <SwitchRow
              checked={vehicle.available_daily}
              onChange={(v) => patchNow({ available_daily: v })}
              label="By the day"
              hint="Under 7 days"
            />
            <SwitchRow
              checked={vehicle.available_weekly}
              onChange={(v) => patchNow({ available_weekly: v })}
              label="By the week"
              hint={`7 to ${monthlyTierDays - 1} days`}
            />
            <SwitchRow
              checked={vehicle.available_monthly}
              onChange={(v) => patchNow({ available_monthly: v })}
              label="By the month"
              hint={`${monthlyTierDays} days and over`}
            />
          </List>
          {noneOn && (
            <div className="mt-3">
              <Aside tone="warning">
                Nothing is switched on, so this car is not on your website and nobody can book it.
              </Aside>
            </div>
          )}
        </div>
      </Section>

      <MileageFields vehicle={vehicle} patch={patch} />
    </>
  );
}

/** What is included and what each extra one costs. Also a window of its own, from "Finish this car". */
export function MileageFields({
  vehicle,
  patch,
}: {
  vehicle: VehicleRecord;
  patch: (fields: Partial<VehicleRecord>) => void;
}) {
  const fmt = useFmt();
  return (
    <Section title="Mileage" hint="What is included, and what each extra one costs.">
      <div className="grid grid-cols-2 gap-5">
        <Field label="Daily">
          <NumberInput
            value={vehicle.daily_mileage}
            integer
            onChange={(n) => patch({ daily_mileage: n || null })}
            suffix={fmt.distUnit}
            placeholder="Unlimited"
          />
        </Field>
        <Field label="Weekly">
          <NumberInput
            value={vehicle.weekly_mileage}
            integer
            onChange={(n) => patch({ weekly_mileage: n || null })}
            suffix={fmt.distUnit}
            placeholder="Unlimited"
          />
        </Field>
        <Field label="Monthly">
          <NumberInput
            value={vehicle.monthly_mileage}
            integer
            onChange={(n) => patch({ monthly_mileage: n || null })}
            suffix={fmt.distUnit}
            placeholder="Unlimited"
          />
        </Field>
        <Field label="Over the limit">
          <NumberInput
            value={vehicle.excess_mileage_rate}
            onChange={(n) => patch({ excess_mileage_rate: n || null })}
            prefix={fmt.currencySymbol}
            suffix={`/${fmt.distUnit}`}
            placeholder="0.00"
          />
        </Field>
      </div>

      <div className="mt-5">
        <List>
          <SwitchRow
            checked={vehicle.unlimited_mileage_available}
            onChange={(v) => patch({ unlimited_mileage_available: v })}
            label="Offer unlimited mileage"
            hint="A paid upgrade the customer picks at checkout"
          />
        </List>
        {vehicle.unlimited_mileage_available && (
          <div className="mt-3 grid grid-cols-1 gap-5 rounded-3xl bg-primary-light/50 p-5 ring-1 ring-primary/20 sm:grid-cols-3">
            <Field label="Per daily hire">
              <NumberInput
                value={vehicle.unlimited_mileage_price_daily}
                onChange={(n) => patch({ unlimited_mileage_price_daily: n || null })}
                prefix={fmt.currencySymbol}
                placeholder="0"
              />
            </Field>
            <Field label="Per weekly hire">
              <NumberInput
                value={vehicle.unlimited_mileage_price_weekly}
                onChange={(n) => patch({ unlimited_mileage_price_weekly: n || null })}
                prefix={fmt.currencySymbol}
                placeholder="0"
              />
            </Field>
            <Field label="Per monthly hire">
              <NumberInput
                value={vehicle.unlimited_mileage_price_monthly}
                onChange={(n) => patch({ unlimited_mileage_price_monthly: n || null })}
                prefix={fmt.currencySymbol}
                placeholder="0"
              />
            </Field>
          </div>
        )}
      </div>
    </Section>
  );
}
