'use client';

/**
 * /admin/leads moved into Rental Companies as its Leads tab (Ghulam, 22 Dec
 * 2026). Old links, and the team alert emails' ?lead=<id>, land there.
 */

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function LeadsRedirect() {
  const router = useRouter();
  useEffect(() => {
    const lead = new URL(window.location.href).searchParams.get('lead');
    router.replace(`/admin/rentals?view=leads${lead ? `&lead=${encodeURIComponent(lead)}` : ''}`);
  }, [router]);
  return null;
}
