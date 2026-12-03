import { NextResponse, type NextRequest } from "next/server";
import { normalizeReferralCode, REFERRAL_COOKIE, REFERRAL_COOKIE_DAYS } from "@/lib/referral-cookie";
import { fetchCurrentOffer } from "@/lib/campaign";

/**
 * A referral link: drive-247.com/r/SUNSET-4821.
 *
 * Remembers the code (cookie — the signup journey's redirects drop query
 * strings) and lands the visitor on the home page, whose banner says who
 * invited them and what they get. Whether the code is still good is checked
 * there and again at checkout, never here: this route only carries it.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = normalizeReferralCode(decodeURIComponent(raw ?? ""));
  const home = new URL("/", req.url);
  if (!code) return NextResponse.redirect(home, 307);

  home.searchParams.set("ref", code);
  home.hash = "pricing";
  // feat-005 F8: remembered for as long as super admin set ("Remember a referral
  // link for (days)"), 90 when the setting cannot be read. Kept between 1 and 365.
  const setDays = (await fetchCurrentOffer(null)).linkCookieDays;
  const days = setDays && setDays >= 1 && setDays <= 365 ? Math.round(setDays) : REFERRAL_COOKIE_DAYS;
  const res = NextResponse.redirect(home, 307);
  res.cookies.set(REFERRAL_COOKIE, code, {
    maxAge: days * 24 * 60 * 60,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: false,
  });
  return res;
}
