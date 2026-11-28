import type { Metadata } from "next";
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_SUPPORT_EMAIL,
  LegalPage,
  LegalSection,
} from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "The agreement covering your use of SchedulAl: accounts, connected social platforms, acceptable use, content ownership, AI output and liability.",
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro="These terms are the agreement between you and SchedulAl. They cover the workspace, the accounts you connect to it, and what you and we are responsible for."
    >
      <LegalSection id="agreement" title="1. Agreement">
        <p>
          By creating an account, connecting a social account or using the service, you agree to
          these terms. If you use SchedulAl for a company or another person, you confirm you have
          authority to accept them on its behalf. If you do not agree, do not use the service.
        </p>
        <p>
          Our <a href="/privacy">Privacy Policy</a> explains how we handle data and forms part of
          this agreement.
        </p>
      </LegalSection>

      <LegalSection id="accounts" title="2. Your account">
        <ul>
          <li>Give accurate details and keep your sign-in credentials secure.</li>
          <li>
            You are responsible for everything done through your account and by the workspace
            members you invite, including posts they schedule.
          </li>
          <li>One account per person. Do not share credentials; invite colleagues instead.</li>
          <li>Tell us promptly if you believe your account has been accessed without permission.</li>
          <li>You must be old enough to hold the social accounts you connect, and at least 13 (16 in the EEA and the UK).</li>
        </ul>
      </LegalSection>

      <LegalSection id="platforms" title="3. Connected accounts and platform rules">
        <p>
          You may only connect accounts you own or are authorized to manage. When you connect one,
          you authorize us — through our integration provider, Composio — to make the API calls that
          the features you use require: publishing posts, reading comments on your posts, and
          reading the metrics the platform returns.
        </p>
        <p>
          Your use of each network is also governed by that network&rsquo;s own terms and developer
          policies, including the Meta Platform Terms, the Threads and Instagram API terms, the
          TikTok Developer Terms of Service and TikTok&rsquo;s Community Guidelines, and the
          equivalent documents for LinkedIn, YouTube and WhatsApp. Where those rules are stricter
          than these terms, they win for that platform.
        </p>
        <p>
          Platforms change their APIs, review their apps and rate-limit requests. We cannot promise
          that every feature will be available on every account at all times. If a platform suspends
          your access or rejects our app, the affected features stop working until that is resolved.
        </p>
      </LegalSection>

      <LegalSection id="acceptable-use" title="4. Acceptable use">
        <p>You agree not to use SchedulAl to:</p>
        <ul>
          <li>
            publish spam, unsolicited bulk messages, engagement-bait or content that violates a
            connected platform&rsquo;s rules;
          </li>
          <li>
            automate actions at a volume or cadence that a platform prohibits, or work around its
            rate limits, review process or safeguards;
          </li>
          <li>post unlawful, deceptive, harassing, hateful or infringing content, or content that harms minors;</li>
          <li>
            misrepresent who is speaking — every automated reply and AI-generated caption must be
            accurate about your business, and disclosures required by law or the platform must be
            made;
          </li>
          <li>impersonate a person or organization, or connect an account you are not authorized to manage;</li>
          <li>
            scrape, reverse engineer, resell or redistribute the service, or attempt to access data
            belonging to another workspace;
          </li>
          <li>probe, overload or disrupt the service or the infrastructure it runs on.</li>
        </ul>
        <p>
          We may suspend automation or the whole workspace if an account&rsquo;s activity risks a
          platform penalty, harms other users or breaks the law.
        </p>
      </LegalSection>

      <LegalSection id="your-content" title="5. Your content">
        <p>
          You keep ownership of everything you upload or write: captions, media, brand facts,
          automation rules. You grant us a limited licence to host, copy, transmit, resize and
          display that content, and to deliver it to the platforms you publish to — only to run the
          service for you. That licence ends when you delete the content or your account, except for
          copies held in backups for the period described in the Privacy Policy.
        </p>
        <p>
          You are responsible for having the rights you need in the text, images, video, music and
          trademarks you publish, and for the claims your posts make. Do not upload content you do
          not have permission to use.
        </p>
      </LegalSection>

      <LegalSection id="ai" title="6. AI-generated content">
        <p>
          AI features produce drafts, not facts. Output can be inaccurate, incomplete or unsuitable
          for your audience, and it may resemble output generated for someone else. You are the
          publisher: review every caption, reply and translation before it goes out, and check
          prices, offers, claims and legal disclosures yourself.
        </p>
        <p>
          Do not rely on AI output as legal, medical, financial or professional advice. Where a
          platform or the law requires you to disclose that content was generated or assisted by AI,
          making that disclosure is your responsibility.
        </p>
      </LegalSection>

      <LegalSection id="third-parties" title="7. Third-party services">
        <p>
          SchedulAl depends on services we do not control — the social platforms, our hosting,
          database, media, job and AI providers. Their availability and their terms apply to their
          part of the work. We are not responsible for a platform&rsquo;s decision to remove a post,
          restrict an account or change its API, and we cannot restore content a platform deletes.
        </p>
      </LegalSection>

      <LegalSection id="availability" title="8. Availability and changes">
        <p>
          We work to keep the service available and the queue accurate, but it is provided on an
          &ldquo;as available&rdquo; basis without an uptime guarantee. We may perform maintenance,
          and we may add, change or retire features. If we retire something you rely on, we give
          reasonable notice in the dashboard or by email.
        </p>
      </LegalSection>

      <LegalSection id="fees" title="9. Fees">
        <p>
          The service is currently provided free of charge. If we introduce paid plans, we will
          publish the prices and give notice before anything is charged, and you will be able to
          decline by not subscribing. Nothing in these terms obliges you to pay for a feature you
          have not chosen to purchase.
        </p>
      </LegalSection>

      <LegalSection id="termination" title="10. Suspension and termination">
        <p>
          You can stop using SchedulAl at any time and delete your account from settings. We may
          suspend or terminate access if you materially breach these terms, if a connected platform
          requires it, if your use puts the service or other users at risk, or if the law requires
          it. Where it is reasonable to do so, we tell you why and give you a chance to fix the
          problem first.
        </p>
        <p>
          On termination your right to use the service ends, scheduled work stops, and your data is
          deleted on the schedule in the Privacy Policy. Sections that by their nature should survive
          — content ownership, disclaimers, liability, indemnity — continue to apply.
        </p>
      </LegalSection>

      <LegalSection id="disclaimers" title="11. Disclaimers">
        <p>
          To the extent the law allows, the service is provided without warranties of any kind,
          express or implied, including fitness for a particular purpose, accuracy and
          non-infringement. We do not warrant that a post will be accepted by a platform, that a
          scheduled time will be honoured during a provider outage, or that content will reach any
          particular audience. Metrics shown are what the platform reported, and are absent where it
          reports nothing.
        </p>
        <p>Nothing in these terms excludes liability that cannot lawfully be excluded.</p>
      </LegalSection>

      <LegalSection id="liability" title="12. Limitation of liability">
        <p>
          To the extent the law allows, neither party is liable for indirect, incidental, special or
          consequential loss, or for lost profits, revenue, goodwill or data. Our total liability
          arising from the service is limited to the greater of the amount you paid us in the twelve
          months before the claim and USD 100.
        </p>
        <p>
          These limits do not apply to your obligation to pay amounts owed, to either party&rsquo;s
          fraud or wilful misconduct, or to anything else that cannot be limited by law.
        </p>
      </LegalSection>

      <LegalSection id="indemnity" title="13. Indemnity">
        <p>
          You agree to cover us for third-party claims, losses and reasonable costs arising from
          content you publish through the service, accounts you connect without authority, or your
          breach of these terms or of a connected platform&rsquo;s rules.
        </p>
      </LegalSection>

      <LegalSection id="law" title="14. Governing law">
        <p>
          These terms are governed by the laws that apply at our principal place of business,
          without regard to conflict-of-law rules, and the courts there have exclusive jurisdiction
          — except that either party may seek relief in any court where that is necessary to protect
          its rights. If you are a consumer, you keep the protection of the mandatory consumer law
          of the country where you live.
        </p>
      </LegalSection>

      <LegalSection id="changes" title="15. Changes to these terms">
        <p>
          We may update these terms as the product or the law changes. The date at the top shows the
          current version. For a material change we give notice by email or in the dashboard before
          it takes effect; continuing to use the service after that date means you accept the new
          terms.
        </p>
        <p>
          If any provision is found unenforceable, the rest stays in force, and the unenforceable
          part is limited to the minimum the law allows.
        </p>
      </LegalSection>

      <LegalSection id="contact" title="16. Contact">
        <p>
          Questions about these terms:{" "}
          <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>. Product support:{" "}
          <a href={`mailto:${LEGAL_SUPPORT_EMAIL}`}>{LEGAL_SUPPORT_EMAIL}</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
