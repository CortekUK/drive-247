'use client';

import { useParams } from 'next/navigation';
import { DiditCheck } from '@/components/didit-check';

/** A check started from the v2 portal or the booking site (feat-003, spec 06). */
export default function VerifyIdPage() {
  return <DiditCheck token={useParams<{ token: string }>()?.token ?? ''} />;
}
