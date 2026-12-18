import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { requireAgreementStaff } from '@/lib/esign-staff';

const A = 'company-a';
const tables: Record<string, any[]> = {
  app_users: [
    { auth_user_id: 'staff-a', tenant_id: A, is_active: true, is_super_admin: false },
    { auth_user_id: 'staff-b', tenant_id: 'company-b', is_active: true, is_super_admin: false },
    { auth_user_id: 'left-a', tenant_id: A, is_active: false, is_super_admin: false },
    { auth_user_id: 'super', tenant_id: null, is_active: true, is_super_admin: true },
    { auth_user_id: 'no-company', tenant_id: null, is_active: true, is_super_admin: false },
  ],
  rentals: [
    { id: 'r1', tenant_id: A, docusign_envelope_id: 'old-doc' },
    { id: 'r2', tenant_id: 'company-b', docusign_envelope_id: null },
    { id: 'r3', tenant_id: null, docusign_envelope_id: null },
  ],
  rental_agreements: [
    { id: 'a1', rental_id: 'r1', document_id: 'doc1' },
    { id: 'a2', rental_id: 'r2', document_id: 'doc2' },
  ],
};

// The token is the user id; 'bad' is refused, as an expired session is.
const db: any = {
  auth: { getUser: async (t: string) => (t === 'bad' ? { data: { user: null }, error: {} } : { data: { user: { id: t } }, error: null }) },
  from: (name: string) => {
    let rows = tables[name];
    const q: any = {
      select: () => q,
      eq: (c: string, v: any) => ((rows = rows.filter((r) => r[c] === v)), q),
      maybeSingle: async () => ({ data: rows[0] ?? null }),
    };
    return q;
  },
};

const check = async (token: string | null, target: object) => {
  const request = new NextRequest('http://x/api/esign/view', { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {} });
  const res = await requireAgreementStaff(request, db, target);
  return res.ok === true ? res.rentalId : (res as any).response.status;
};

describe('who may open an agreement in the portal', () => {
  it.each([
    ['own company, by rental', 'staff-a', { rentalId: 'r1' }, 'r1'],
    ['own company, by agreement', 'staff-a', { agreementId: 'a1' }, 'r1'],
    ['own company, by document', 'staff-a', { envelopeId: 'doc1' }, 'r1'],
    ['own company, document only on the rental', 'staff-a', { rentalId: 'r1', envelopeId: 'old-doc' }, 'r1'],
    ['super admin, any company', 'super', { rentalId: 'r2' }, 'r2'],
    ['nobody signed in', null, { rentalId: 'r1' }, 401],
    ['an expired session', 'bad', { rentalId: 'r1' }, 401],
    ['a renter, who is not staff', 'renter', { rentalId: 'r1' }, 404],
    ['staff who were deactivated', 'left-a', { rentalId: 'r1' }, 404],
    ['another company', 'staff-b', { rentalId: 'r1' }, 404],
    ['own rental with another company\'s agreement', 'staff-a', { rentalId: 'r1', agreementId: 'a2' }, 404],
    ['own rental with another company\'s document', 'staff-a', { rentalId: 'r1', envelopeId: 'doc2' }, 404],
    ['an unknown document', 'staff-a', { envelopeId: 'nope' }, 404],
    ['no id at all', 'staff-a', {}, 404],
    ['staff and rental both without a company', 'no-company', { rentalId: 'r3' }, 404],
  ])('%s', async (_n, token, target, expected) => {
    expect(await check(token as string | null, target)).toBe(expected);
  });
});
