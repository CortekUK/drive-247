import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FINISHED_AFTER_DAYS, finishedRentalIds, proofFrom, wentOutAgain, type PastRental } from '@nw/lib/vehicles/finished-rentals';
import { openingPeriod, openingRate, type FleetVehicle } from '@nw/components/fleet/fleet-vehicle';
import { isSellableOnline } from '@nw/lib/vehicles/sellable';

const TODAY = '2026-12-19';
const r = (id: string, start: string, end: string | null, status = 'Active', vehicle = 'car'): PastRental => ({ id, vehicle_id: vehicle, status, start_date: start, end_date: end });
const run = (rows: PastRental[], renewing: string[] = []) => [...finishedRentalIds(rows, new Set(renewing), TODAY)].sort();

describe('finished rentals that were never closed', () => {
  it('a few days late still holds the car', () => expect(run([r('a', '2026-12-10', '2026-12-14')])).toEqual([]));
  it('exactly 7 days late still holds it; 8 days does not', () => {
    expect(run([r('a', '2026-12-01', '2026-12-12')])).toEqual([]);
    expect(run([r('a', '2026-12-01', '2026-12-11')])).toEqual(['a']);
  });
  it('the car went out again, so the earlier rental is over', () => {
    expect(run([r('old', '2026-12-05', '2026-12-14'), r('new', '2026-12-15', '2027-01-01')])).toEqual(['old']);
    expect(run([r('old', '2026-12-05', '2026-12-14'), r('closed', '2026-12-14', '2026-12-16', 'Closed')])).toEqual(['old']);
  });
  it('a later booking that has not started, or only Pending, proves nothing', () => {
    expect(run([r('late', '2026-12-05', '2026-12-14'), r('next', '2026-12-24', '2026-12-30')])).toEqual([]);
    expect(run([r('late', '2026-12-05', '2026-12-14'), r('ask', '2026-12-16', '2026-12-18', 'Pending')])).toEqual([]);
  });
  it('another car proves nothing', () => expect(run([r('late', '2026-12-05', '2026-12-14'), r('b', '2026-12-15', '2027-01-01', 'Active', 'other')])).toEqual([]));
  it('a renewing rental keeps its car however old the paper date is', () => expect(run([r('a', '2026-10-01', '2026-11-20')], ['a'])).toEqual([]));
  it('unless the car went out again since', () => expect(run([r('a', '2026-10-01', '2026-11-20'), r('b', '2026-12-02', '2026-12-30')], ['a'])).toEqual(['a']));
  it('a renewing booking that never started does not hold a car for ever', () => expect(run([r('a', '2026-11-27', '2026-12-03', 'Pending')], ['a'])).toEqual(['a']));
  it('today, the future and open-ended are never finished', () => expect(run([r('a', '2026-12-10', TODAY), r('b', '2027-01-01', '2027-01-05'), r('c', '2026-01-01', null)])).toEqual([]));
  it('two rentals on the same single day do not cancel each other', () => expect(run([r('a', '2026-12-15', '2026-12-15'), r('b', '2026-12-15', '2026-12-15')])).toEqual([]));
  it('reads 60 days back for proof, across the year end', () => {
    expect(proofFrom('2027-01-15')).toBe('2026-11-16');
  });
  it('the portal draws the same line', () => {
    const portal = readFileSync(new URL('../../../../portal/src/hooks/use-finished-rentals.ts', import.meta.url), 'utf8');
    expect(portal).toContain(`FINISHED_AFTER_DAYS = ${FINISHED_AFTER_DAYS};`);
  });
});

describe('a car that looks late but came back', () => {
  const late = r('R-26512a', '2026-11-20', '2026-11-26');
  it('it went out again on Dec 2 (Moore Luxe, a BMW X4)', () => expect(wentOutAgain(late, [r('R-685ed4', '2026-12-02', '2027-01-01')], TODAY)).toBe(true));
  it('nothing since: it may really be late', () => expect(wentOutAgain(late, [late, r('x', '2026-12-02', '2027-01-01', 'Active', 'other')], TODAY)).toBe(false));
  it('a booking that is only Pending does not prove it', () => expect(wentOutAgain(late, [r('p', '2026-12-02', '2026-12-05', 'Pending')], TODAY)).toBe(false));
  it('a rental with no car cannot be judged', () => expect(wentOutAgain({ ...late, vehicle_id: null }, [r('y', '2026-12-02', '2026-12-05')], TODAY)).toBe(false));
});

describe('a car that can be sold online', () => {
  const car = { dailyRent: null, weeklyRent: null, monthlyRent: null, availableDaily: true, availableWeekly: true, availableMonthly: true };
  it('priced by the week only, and offered by the week', () => expect(isSellableOnline({ ...car, weeklyRent: 400, availableDaily: false, availableMonthly: false })).toBe(true));
  it('priced by the month only, and offered by the month', () => expect(isSellableOnline({ ...car, monthlyRent: '1200', availableDaily: false, availableWeekly: false })).toBe(true));
  it('a weekly price that is switched off sells nothing', () => expect(isSellableOnline({ ...car, weeklyRent: 400, availableWeekly: false })).toBe(false));
  it('a daily price sells every length that is on, as before', () => {
    expect(isSellableOnline({ ...car, dailyRent: 60, availableDaily: false, availableMonthly: false })).toBe(true);
    expect(isSellableOnline({ ...car, dailyRent: 60, availableDaily: false, availableWeekly: false, availableMonthly: false })).toBe(false);
  });
  it('no price, a zero price or a passed inspection sells nothing', () => {
    expect(isSellableOnline(car)).toBe(false);
    expect(isSellableOnline({ ...car, dailyRent: 0, weeklyRent: '0' })).toBe(false);
    expect(isSellableOnline({ ...car, weeklyRent: 400, certificatesExpired: true })).toBe(false);
  });
});

describe('the price shown before dates are chosen', () => {
  const car = (over: Partial<FleetVehicle>) => ({ dailyRent: 60, weeklyRent: 350, monthlyRent: 1200, availableDaily: true, availableWeekly: true, availableMonthly: true, ...over }) as FleetVehicle;
  const weeklyOnly = car({ dailyRent: null, monthlyRent: null, availableDaily: false, availableMonthly: false });
  it('is the shortest length the car is let for', () => {
    expect(openingRate(car({}))).toEqual({ amount: 60, period: 'day' });
    expect(openingRate(car({ availableDaily: false }))).toEqual({ amount: 350, period: 'week' });
    expect(openingRate(weeklyOnly)).toEqual({ amount: 350, period: 'week' });
  });
  it('falls back to the daily price when the offered length has none of its own', () =>
    expect(openingRate(car({ availableDaily: false, weeklyRent: null, monthlyRent: null }))).toEqual({ amount: 60, period: 'day' }));
  it('the Fleet page opens on the first length that has a car', () => {
    expect(openingPeriod([weeklyOnly])).toBe('week');
    expect(openingPeriod([weeklyOnly, car({})])).toBe('day');
    expect(openingPeriod([])).toBe('day');
  });
});
