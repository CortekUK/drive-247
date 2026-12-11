"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

/**
 * The calculator's three sliders, shared with the pricing section further down: its "Turo fees on
 * the same bookings" line uses the calculator's days a month and daily rate (Neema's handover,
 * 11 Dec 2026). The handover's starting values: 5 cars, 20 days, $100 a day.
 */
export const CALC_START = { cars: 5, days: 20, rate: 100 } as const;

export type CalcKey = keyof typeof CALC_START;

interface CalcState {
  cars: number;
  days: number;
  rate: number;
  set(key: CalcKey, value: number): void;
}

const CalcContext = createContext<CalcState | null>(null);

export function Ta5CalcProvider({ children }: { children: ReactNode }) {
  const [values, setValues] = useState<{ cars: number; days: number; rate: number }>(CALC_START);
  const state = useMemo<CalcState>(
    () => ({ ...values, set: (key, value) => setValues((now) => ({ ...now, [key]: value })) }),
    [values],
  );
  return <CalcContext.Provider value={state}>{children}</CalcContext.Provider>;
}

export function useCalc(): CalcState {
  const state = useContext(CalcContext);
  if (!state) throw new Error("useCalc needs <Ta5CalcProvider>");
  return state;
}

/** Where a slider's value sits on its track, for the filled part (--p). */
export function trackFill(value: number, min: number, max: number): string {
  return `${max > min ? ((value - min) / (max - min)) * 100 : 0}%`;
}
