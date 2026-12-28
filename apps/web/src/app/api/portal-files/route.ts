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
      if (page.ok) {
        const html = await page.text();
        // Vercel puts the build's id on every script and stylesheet address (not
        // on fonts). Without it the browser takes them for other files.
        const build = /\?dpl=[\w-]+/.exec(html)?.[0] ?? "";
        files = [...new Set(html.match(FILE) ?? [])].slice(0, 150).map((f) => (f.endsWith(".woff2") ? f : f + build));
        // The page draws nothing until this one has arrived.
        const font = /https:\/\/fonts\.googleapis\.com\/css2[^"]*/.exec(html)?.[0].replace(/&amp;/g, "&");
        if (font) files.push(font);
      }
    } catch {
      /* no list: the portal simply loads its files when it opens */
    }
  }
  return NextResponse.json(
    { files },
    {
      headers: {
        "Cache-Control": files.length ? "public, max-age=60, s-maxage=60, stale-while-revalidate=600" : "no-store",
      },
    },
  );
}
