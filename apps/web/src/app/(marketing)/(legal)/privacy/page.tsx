import type { Metadata } from "next";

import { PublishedLegalDocument } from "@/components/legal/published-legal-document";
import { fetchLegalDocument } from "@/lib/legal/legal-documents-server";

/**
 * THE CANONICAL Drive247 Privacy Policy — drive-247.com/privacy
 *
 * Replaced on 11 Dec 2026 with the policy in the dev brief "Privacy policy
 * update for drive-247.com" (10 Dec 2026), word for word (Ghulam: "update it
 * exactly"). The brief's [confirm] items are filled in as follows:
 *   · hosting provider: Vercel and Supabase
 *   · email provider: Resend
 *   · AI provider used by Trax: OpenAI
 *   · analytics and session recordings: 90 days; unfinished signups: 12 months
 *     (the brief's own figures)
 *
 * The portal's /privacy-policy redirects here, so this is also the policy a
 * rental company and its staff accept. #your-choices is the anchor the brief's
 * "Do Not Sell or Share" footer link points at.
 */

export const metadata: Metadata = {
  alternates: { canonical: "/privacy" },
  title: "Privacy Policy — Drive247",
  description:
    "What Drive247 collects, why, who we share it with and the choices you have.",
};

const PRIVACY_EMAIL = "privacy@cortek.co";

function PrivacyEmail() {
  return <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>;
}

/**
 * A super admin can author this document in apps/admin, and what they publish
 * wins. The policy below is the fallback, and today the live page: nothing is
 * published in platform_legal_documents. See the note in `terms/page.tsx` for
 * why a compiled fallback is load-bearing rather than a nicety.
 */
export default async function PrivacyPage() {
  const doc = await fetchLegalDocument("privacy");
  if (doc) return <PublishedLegalDocument doc={doc} />;

  return (
    <article className="prose prose-zinc mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1>Drive247 Privacy Policy</h1>
      <p className="lead">Last updated: December 11, 2026</p>

      <h2 id="who-we-are">1. Who we are</h2>
      <p>
        Drive247 is operated by CORTEKIA INFORMATION TECHNOLOGY L.L.C S.O.C
        (&quot;Drive247&quot;, &quot;we&quot;, &quot;us&quot;), a company
        registered in Dubai, United Arab Emirates (commercial license 1585869),
        Office 2007-247B, Bur Dubai, Dubai, UAE. Contact: <PrivacyEmail />.
      </p>
      <p>
        This policy covers drive-247.com, our signup process and the Drive247
        accounts of the rental businesses that use our software
        (&quot;Operators&quot;). It explains what we collect, why, who we share
        it with and the choices you have.
      </p>

      <h2 id="information-we-collect">2. Information we collect</h2>
      <ul>
        <li>
          <strong>Account details you give us:</strong> name, email, phone
          number, business name, city and state, and how you heard about us.
        </li>
        <li>
          <strong>Payment details:</strong> handled by Stripe. Card numbers are
          entered into Stripe&rsquo;s secure fields and never reach our servers.
          We receive confirmation, card brand, last four digits and subscription
          status.
        </li>
        <li>
          <strong>Usage and device data:</strong> pages visited, clicks,
          referring site, ad campaign and click identifiers (such as gclid and
          fbclid), IP address, browser and device type.
        </li>
        <li>
          <strong>Session recordings:</strong> we record how visitors use our
          website and signup pages to find and fix problems. Passwords and
          payment fields are never recorded.
        </li>
        <li>
          <strong>Communications:</strong> emails, calls and messages with our
          team, including onboarding calls.
        </li>
      </ul>

      <h2 id="how-we-use-it">3. How we use it</h2>
      <ul>
        <li>
          To create and run your account, provide the service, start your free
          trial and bill your subscription.
        </li>
        <li>To contact you about your account, onboarding and support.</li>
        <li>
          To understand and improve our website and product, and to fix errors.
        </li>
        <li>To measure and improve our advertising (see section 4).</li>
        <li>
          To prevent fraud, keep our service secure and meet legal obligations.
        </li>
      </ul>

      <h2 id="advertising">4. Advertising and measurement</h2>
      <p>
        We advertise on Meta (Facebook and Instagram) and Google. To measure
        which ads lead to signups and to show our ads to relevant businesses, we
        use:
      </p>
      <ul>
        <li>
          <strong>Meta Pixel and Meta Conversions API</strong>
        </li>
        <li>
          <strong>
            Google tag and Google Ads conversion tracking, including enhanced
            conversions
          </strong>
        </li>
      </ul>
      <p>
        These tools collect information about your visit (such as pages viewed
        and ad click identifiers). When you sign up, we send these platforms your
        email, phone number, name and location in hashed (scrambled) form, so
        they can match your signup to an ad you saw or clicked. The platforms use
        this to report results to us and to improve ad delivery, under their own
        privacy policies (Meta:{" "}
        <a href="https://www.facebook.com/privacy/policy" rel="noopener noreferrer" target="_blank">
          facebook.com/privacy/policy
        </a>
        ; Google:{" "}
        <a href="https://policies.google.com/privacy" rel="noopener noreferrer" target="_blank">
          policies.google.com/privacy
        </a>
        ).
      </p>
      <p>
        Under some US state laws, this counts as &quot;sharing&quot; personal
        information for cross-context behavioral advertising. You can opt out at
        any time (<a href="#your-choices">section 8</a>).
      </p>

      <h2 id="cookies">5. Cookies and similar technologies</h2>
      <p>
        We use cookies and similar technologies that are:{" "}
        <strong>necessary</strong> (sign-in, security, remembering your
        choices); <strong>analytics</strong> (PostHog, to understand use and
        record sessions); and <strong>advertising</strong> (Meta and Google, as
        described in section 4). Visitors in the UK and EU are asked for consent
        before analytics and advertising cookies are used. You can also block or
        delete cookies in your browser.
      </p>

      <h2 id="sharing">6. Who we share information with</h2>
      <p>
        We do not sell your personal information for money. We share it only
        with:
      </p>
      <ul>
        <li>
          <strong>Service providers</strong> who process it for us: Stripe
          (payments), PostHog (analytics and session recording), Vercel and
          Supabase (hosting), Resend (email), OpenAI (AI used by Trax).
        </li>
        <li>
          <strong>Advertising platforms</strong> (Meta and Google), as described
          in section 4.
        </li>
        <li>
          <strong>Integrations you switch on</strong>, such as accounting
          software or on-trip insurance, only when you connect them.
        </li>
        <li>
          <strong>Authorities or others</strong> where required by law, to
          protect our rights, or as part of a merger or sale of the business.
        </li>
      </ul>

      <h2 id="renter-data">7. Data our Operators store about their renters</h2>
      <p>
        Operators use Drive247 to manage their own customers
        (&quot;Renters&quot;), for example bookings, rental agreements,
        driver&rsquo;s license and ID checks, and deposits. For that data, the
        Operator decides how it is used and we process it on the
        Operator&rsquo;s behalf. Renters should contact the rental business
        directly about their data. We help Operators respond to those requests.
      </p>

      <h2 id="your-choices">8. Your choices and rights</h2>
      <ul>
        <li>
          <strong>Opt out of sharing for advertising:</strong> use the &quot;Do
          Not Sell or Share My Personal Information&quot; link in our footer, or
          turn on Global Privacy Control in your browser. We honor both.
        </li>
        <li>
          <strong>Access, correct or delete</strong> your personal information,
          or get a copy of it, by emailing <PrivacyEmail />.
        </li>
        <li>
          <strong>Marketing emails:</strong> unsubscribe using the link in any
          email.
        </li>
        <li>
          <strong>UK and EU visitors</strong> also have the right to object to or
          restrict processing, to withdraw consent at any time, and to complain
          to their data protection authority.
        </li>
      </ul>
      <p>
        We won&rsquo;t treat you differently for using these rights. We may need
        to verify your identity before acting on a request, and will respond
        within the time the law requires.
      </p>

      <h2 id="retention">9. How long we keep it</h2>
      <p>
        We keep account and billing records while your account is active and for
        as long as needed for legal, tax and accounting purposes afterward.
        Analytics and session recordings are kept for 90 days. Signup details
        from people who don&rsquo;t complete signup are kept for 12 months
        unless they ask us to delete them sooner.
      </p>

      <h2 id="international-transfers">10. International transfers</h2>
      <p>
        We are based in the UAE and our providers may process data in the United
        States and other countries. Where required, we rely on appropriate
        safeguards such as standard contractual clauses.
      </p>

      <h2 id="security">11. Security</h2>
      <p>
        We use encryption in transit, access controls and reputable providers to
        protect your information. No system is completely secure, and we will
        notify you and the authorities of a breach where the law requires.
      </p>

      <h2 id="children">12. Children</h2>
      <p>
        Drive247 is a business service and is not directed to anyone under 18.
        We do not knowingly collect information from children.
      </p>

      <h2 id="changes">13. Changes</h2>
      <p>
        We will update this page when our practices change and show the new
        &quot;Last updated&quot; date. If changes are significant, we will tell
        account holders by email.
      </p>

      <h2 id="contact">14. Contact</h2>
      <p>
        CORTEKIA INFORMATION TECHNOLOGY L.L.C S.O.C, Office 2007-247B, Bur
        Dubai, Dubai, UAE. Email: <PrivacyEmail />.
      </p>
    </article>
  );
}
