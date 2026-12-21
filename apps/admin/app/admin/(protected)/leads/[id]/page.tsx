'use client';

/** One lead, on its own page (Ghulam, 22 Dec 2026). */

import { useParams } from 'next/navigation';
import { LeadDetailPage } from '@/components/admin/leads/lead-detail';

export default function LeadRoute() {
  const { id } = useParams<{ id: string }>();
  return <LeadDetailPage leadId={id} />;
}
