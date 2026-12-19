import { describe, expect, it } from 'vitest';
import { shortDay } from '@/lib/short-day';

const now = new Date('2026-12-19T12:00:00');
describe('short dates', () => {
  it('leaves this year out', () => expect(shortDay(new Date('2026-12-30T00:00:00'), now)).toBe('Dec 30'));
  it('says another year', () => {
    expect(shortDay(new Date('2025-12-30T00:00:00'), now)).toBe('Dec 30, 2025');
    expect(shortDay(new Date('2027-01-02T00:00:00'), now)).toBe('Jan 2, 2027');
  });
});
