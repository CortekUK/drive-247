import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FinishSignup } from "@/components/onboarding/finish-signup";
import { earlyRedeemScript } from "@/lib/early-redeem";
import { fetchSignupPlans } from "@/lib/plans-server";

/**
 * `/signup/finish?signup=finish&t=<token>`: the card step on a page of its own (12 Dec 2026).
 *
 * Google Pay and Apple Pay inside the Facebook / Instagram app open this in Chrome or Safari. It
 * used to be the home page, which has to load all of itself before the signup on top of it can
 * start. Here there is only the signup, and the page is prerendered, so the first paint does not
 * wait for a server. Nothing on the server reads the address: the signup in the browser does.
 */
export const metadata: Metadata = {
  title: "Finish your signup — Drive247",
  robots: { index: false, follow: false },
};

export const revalidate = 10;

export default async function FinishSignupPage() {
  const plans = await fetchSignupPlans();
  // Every plan switched off in super admin: there is no signup to finish.
  if (plans.length === 0) redirect("/");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return (
    <>
      {url && anonKey && <script dangerouslySetInnerHTML={{ __html: earlyRedeemScript(url, anonKey) }} />}
      <link rel="preconnect" href="https://js.stripe.com" crossOrigin="anonymous" />
      {url && <link rel="preconnect" href={url} crossOrigin="anonymous" />}
      <FinishSignup plans={plans} />
    </>
  );
}
