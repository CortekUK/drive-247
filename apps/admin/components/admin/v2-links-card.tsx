'use client';

/**
 * A company's v2 links, on its page in the super admin (Ghulam, 18 Dec 2026).
 *
 * A company still on v1 gets the two `v2-…` addresses here, to open or to copy
 * and send. Its own addresses keep showing v1. A company already on v2 is told
 * so, with the addresses it already has.
 */

import { ArrowUpRight, Copy } from 'lucide-react';
import { toast } from '@/components/ui/sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { v2LinksFor } from '@/lib/v2-links';

export function V2LinksCard({ slug, portalExperience }: { slug: string; portalExperience: string | null | undefined }) {
  const links = v2LinksFor(slug, portalExperience);
  const rows = [
    { name: 'v2 portal', what: 'For their staff', url: links.portal },
    { name: 'v2 booking site', what: 'For their customers', url: links.booking },
  ];
  const copy = (url: string) => {
    void navigator.clipboard?.writeText(url).then(
      () => toast.success('Link copied'),
      () => toast.error('Could not copy. Select the link and copy it by hand.'),
    );
  };
  return (
    <Card className="shrink-0">
      <CardContent className="px-7 py-5 max-md:px-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-sm font-semibold">v2 links</p>
          <p className="text-xs text-muted-foreground">
            {links.onV2
              ? 'This company is on v2. These are its own addresses.'
              : 'This company is on v1. These open the same company and data in v2; its own addresses stay on v1.'}
          </p>
        </div>
        <ul className="mt-3 divide-y divide-border">
          {rows.map((row) => (
            <li key={row.name} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
              <span className="w-36 shrink-0">
                <span className="block text-sm font-medium">{row.name}</span>
                <span className="block text-xs text-muted-foreground">{row.what}</span>
              </span>
              <a
                href={row.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex min-w-0 flex-1 items-center gap-1 break-all text-sm text-primary hover:underline"
              >
                {row.url.replace('https://', '')}
                <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
              </a>
              <Button size="sm" variant="outline" className="h-8 rounded-lg px-3 text-[13px]" onClick={() => copy(row.url)}>
                <Copy className="mr-1.5 size-3.5" />
                Copy
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
