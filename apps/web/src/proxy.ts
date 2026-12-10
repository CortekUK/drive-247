import { NextResponse, type NextRequest } from "next/server";
import { COUNTRY_COOKIE } from "@/lib/privacy-choices";

/**
 * Tells the page which country the visitor is in, so the privacy gate (lib/privacy-choices.ts) knows
 * whether to ask for cookie consent first (UK/EU). Vercel puts the country in `x-vercel-ip-country`;
 * this copies it into a short-lived first-party cookie the page can read. Nothing else is touched.
 * Without the header (a local dev server) no cookie is set and the page falls back to the time zone.
 */
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const country = request.headers.get("x-vercel-ip-country")?.toUpperCase() ?? "";
  if (/^[A-Z]{2}$/.test(country) && request.cookies.get(COUNTRY_COOKIE)?.value !== country) {
    response.cookies.set(COUNTRY_COOKIE, country, {
      path: "/",
      maxAge: 60 * 60 * 24,
      sameSite: "lax",
      secure: true,
    });
  }
  return response;
}

export const config = {
  // Pages only: not Next's own files, the API routes, or files with an extension (images, icons).
  matcher: ["/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)"],
};
