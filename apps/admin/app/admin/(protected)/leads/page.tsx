'use client';

/**
 * /admin/leads — people who started signing up and have no portal yet
 * (Ghulam, 21 Dec 2026). See components/admin/leads/leads-page.tsx.
 */

import { Suspense } from 'react';
import { LeadsPage } from '@/components/admin/leads/leads-page';

export default function LeadsRoute() {
  return (
    <Suspense fallback={null}>
      <LeadsPage />
    </Suspense>
  );
}
