'use client';

/**
 * The link every v1 screen hands out (the booking widget, the customer portal, the invite form, the v1
 * portal, a second driver's email). It runs the Didit check, the same one as /id/<token>. Where Didit is
 * not set up, the server says so and this page takes the photos itself, as it always has.
 */

import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { callCheck, DiditCheck, type PageModel } from '@/components/didit-check';
import { PhotoCheck } from '@/components/photo-check';

export default function VerifyPage() {
  const token = useParams<{ token: string }>()?.token ?? '';
  const done = useSearchParams()?.get('done') === '1';
  const [engine, setEngine] = useState<'loading' | 'didit' | 'photos'>('loading');
  const [model, setModel] = useState<PageModel | null>(null);

  useEffect(() => {
    let live = true;
    void callCheck<PageModel & { engine?: 'photos' }>({ action: 'open', token, done }).then(({ data }) => {
      if (!live) return;
      // No answer, or a link it does not know: the photo page explains itself, as before.
      if (!data || data.engine === 'photos') return setEngine('photos');
      setModel(data);
      setEngine('didit');
    });
    return () => { live = false; };
  }, [token, done]);

  if (engine === 'photos') return <PhotoCheck />;
  if (engine === 'didit') return <DiditCheck token={token} initial={model} />;
  return <main className="mx-auto min-h-[100dvh] w-full max-w-md px-5 py-8 text-[15px] text-muted-foreground">Loading…</main>;
}
