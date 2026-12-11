import { META_PIXEL_SCRIPT } from "@/lib/meta-pixel-snippet";

// The Meta pixel snippet as a file (see lib/meta-pixel-snippet.ts). Built once, served from the edge cache.
export const dynamic = "force-static";

export function GET(): Response {
  return new Response(META_PIXEL_SCRIPT, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=3600",
    },
  });
}
