import type { Metadata } from "next";
import { DoNotSellChoice } from "@/components/legal/do-not-sell-choice";

/**
 * "Do Not Sell or Share My Personal Information" (privacy policy, section 8), linked from every
 * footer. The opt-out itself is lib/privacy-choices.ts; the server side is
 * supabase/functions/_shared/ad-opt-out.ts.
 */
export const metadata: Metadata = {
  alternates: { canonical: "/do-not-sell" },
  title: "Do Not Sell or Share My Personal Information — Drive247",
  description: "Opt out of Drive247 sharing your information with advertising platforms.",
};

export default function DoNotSellPage() {
  return (
    <article className="prose prose-zinc mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1>Do Not Sell or Share My Personal Information</h1>
      <p className="lead">
        We do not sell your personal information for money. To measure our ads, we share some information with
        advertising platforms (Meta and Google). Under some US state laws this counts as &quot;sharing&quot; for
        cross-context behavioral advertising. You can opt out here.
      </p>

      <DoNotSellChoice />

      <h2>What opting out does</h2>
      <ul>
        <li>This browser stops loading the Meta, Google and TikTok tags on drive-247.com.</li>
        <li>If you sign up from this browser, we do not send your details to Meta or Google.</li>
        <li>
          It does not stop the cookies the site needs to work, such as signing in, or our own analytics of how the site
          is used.
        </li>
      </ul>

      <h2>Global Privacy Control</h2>
      <p>
        If your browser sends Global Privacy Control, we treat it as an opt-out, the same as the button above.
      </p>

      <p>
        For your other rights, see our <a href="/privacy#your-choices">Privacy Policy</a> or email{" "}
        <a href="mailto:privacy@cortek.co">privacy@cortek.co</a>.
      </p>
    </article>
  );
}
