import { NextResponse } from "next/server";

import { portalRootOf } from "@/lib/portal-warm";

/**
 * The files a portal's dashboard is made of, so the signup can load them while
 * the logo is on screen (lib/portal-warm.ts). They are the same for every
 * company, so any address will do. The site asked about is only ever the one
 * this request came to, and only one of our own (portalRootOf).
 */
export const dynamic = "force-dynamic";

const FILE = /\/_next\/static\/[\w\-./~]+\.(?:js|css|woff2)/g;

export async function GET(request: Request) {
  const root = portalRootOf(request.headers.get("host") ?? "");
  let files: string[] = [];
  if (root) {
    try {
      const page = await fetch(`https://northwind.${root}/`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (page.ok) files = [...new Set((await page.text()).match(FILE) ?? [])].slice(0, 150);
    } catch {
      /* no list: the portal simply loads its files when it opens */
    }
  }
  return NextResponse.json(
    { files },
    {
      headers: {
        "Cache-Control": files.length ? "public, max-age=60, s-maxage=60, stale-while-revalidate=3600" : "no-store",
      },
    },
  );
}
