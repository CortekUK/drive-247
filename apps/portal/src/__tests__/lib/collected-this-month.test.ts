import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => ({ tenant: null }) }));
const { netCollected } = await import('@/hooks/use-dashboard-revenue-series');

describe('money collected this month', () => {
  it('adds the payments and takes refunds off', () =>
    expect(netCollected([{ amount: 339.71, refund_amount: null }, { amount: 595.01, refund_amount: 100 }, { amount: 250, refund_amount: 0 }])).toBe(1084.72));
  it('stays exact to the cent', () => expect(netCollected(Array.from({ length: 3 }, () => ({ amount: 0.1, refund_amount: null })))).toBe(0.3));
  it('is zero with no payments', () => expect(netCollected([])).toBe(0));
});
