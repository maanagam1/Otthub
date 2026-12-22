import { AlertTriangle, FileText, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CopyrightNotice } from '../components/common/CopyrightNotice';
import { usePlatformSettings } from '../hooks/useCatalog';

const LAST_UPDATED = 'December 20, 2026';

export function TermsPage() {
  const { data: settings } = usePlatformSettings();
  const siteName = settings?.siteName?.trim() || 'OTT HUB';
  const websiteUrl = settings?.websiteUrl?.trim() || '';
  const supportEmail = settings?.supportEmail?.trim() || '';
  const copyrightEmail = settings?.copyrightEmail?.trim() || '';
  const businessContactInfo = settings?.businessContactInfo?.trim() || '';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-20">
      <div className="mb-8">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-violet-300 mb-3">
          <FileText className="w-4 h-4" />
          Legal Documentation
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Terms & Conditions
        </h1>
        <p className="mt-2 text-sm text-[#A1A1AA]">
          Last updated: {LAST_UPDATED} · Governing access to {siteName}
          {websiteUrl ? ` (${websiteUrl})` : ''}
        </p>
      </div>

      {/* Clear Copyright Authorization Notice */}
      <div className="mb-6 rounded-2xl border border-[#E50914]/35 bg-[#E50914]/[0.08] p-5 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#ff7b82] shrink-0 mt-0.5" />
        <p className="text-sm leading-relaxed text-[#f5d0d3]">
          <strong className="text-white">Important Legal Clarification:</strong> A website
          disclaimer or terms page does <strong className="text-white">not</strong> replace valid
          copyright ownership, licensing, or distribution authorization. Content is made available
          on {siteName} only where the necessary rights or permissions exist, and any disputed or
          unverified material may be disabled immediately pending review.
        </p>
      </div>

      <div className="space-y-6 text-sm leading-relaxed text-[#D4D4DC]">
        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">1. Acceptable Website Usage</h2>
          <p>
            By accessing or using {siteName}, you agree to use the platform strictly for lawful,
            personal, non-commercial entertainment and communication. You must not:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-[#B4B4BD]">
            <li>Attempt to bypass authentication, free preview limits, access controls, or security rules.</li>
            <li>Upload, share, or link unlawful, defamatory, infringing, hateful, or harmful material.</li>
            <li>Scrape, copy, redistribute, or exploit platform content or user data without authorization.</li>
            <li>Interfere with platform stability, submit fraudulent payment references, or abuse complaint forms.</li>
            <li>Harass, impersonate, or spam other users through reviews, requests, or private chat.</li>
          </ul>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">2. User Responsibilities</h2>
          <p>
            You are responsible for ensuring that information you submit—including profile details,
            movie requests, reviews, payment verification references, chat messages, and copyright
            notices—is accurate, truthful, and lawful. You agree to follow community standards and
            cooperate in good faith with moderation or legal reviews.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">3. Account Security</h2>
          <p>
            You are responsible for maintaining the confidentiality of your account credentials and
            for activity conducted through your account. If you suspect unauthorized access, sign
            out immediately, update your credentials with your identity provider (e.g., Google),
            and contact the administrator. We may suspend or restrict accounts involved in abuse,
            fraud, or security violations.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">4. Subscription & Payment Terms</h2>
          <p>
            {siteName} may offer configurable free preview limits alongside optional paid Premium
            membership plans. Where manual UPI payment verification is enabled:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-[#B4B4BD]">
            <li>Submitting a transaction ID / UTR does not automatically activate membership; access is granted only after manual verification by an authorized administrator.</li>
            <li>Each transaction reference may only be used once. Duplicate, forged, or mismatched payment submissions may be rejected and result in account restriction.</li>
            <li>Manual UPI memberships do not auto-renew. Validity periods and plan benefits are displayed prior to payment submission.</li>
            <li>Refund or billing inquiries must be sent to the official support contact configured below.</li>
          </ul>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">5. Third-Party Links & Embedded Media</h2>
          <p>
            {siteName} may display metadata, links, or embedded players provided by approved
            third-party sources. We do not control the availability, uptime, privacy practices, or
            technical modifications of external websites or third-party media servers. Use of
            embedded third-party players may also be subject to the respective provider&apos;s own
            terms.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">6. Intellectual Property Ownership</h2>
          <p>
            The {siteName} platform name, interface design, custom graphics, and software code are
            owned by their respective creators or licensors. All third-party movie titles, posters,
            trademarks, audio, video, and intellectual property belong strictly to their respective
            owners. {siteName} does not claim ownership over third-party media.
          </p>
          <p className="text-[#B4B4BD]">
            Stating ownership disclaimers on this website does <strong className="text-white">not</strong>{' '}
            create a license or substitute for formal copyright authorization or distribution rights.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">7. Copyright Complaints</h2>
          <p>
            Rights holders and their authorized representatives who believe material accessible on{' '}
            {siteName} infringes their copyright may submit a formal notice through our{' '}
            <Link
              to="/copyright#complaint-form"
              className="text-violet-300 hover:text-white underline underline-offset-2"
            >
              Copyright Complaint Form
            </Link>
            . Each valid submission receives a unique Complaint ID for status tracking and is
            reviewed by authorized administrators.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">8. Content Removal & Suspension</h2>
          <p>
            {siteName} reserves the right to restrict, disable, unpublish, or permanently remove
            any title, streaming link, review, or user-submitted content at any time—including
            emergency disabling upon receipt of a copyright dispute, rights-verification concern,
            or legal notice—with or without prior notice. Content marked Unverified, Disputed, or
            Removed remains unavailable to the public until proper authorization is verified.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">9. External Website Disclaimers</h2>
          <p>
            Links to external websites (including WhatsApp share targets, UPI apps, third-party
            players, or reference documentation) are provided for convenience. {siteName} does not
            endorse, warrant, or assume responsibility for external websites, their content, or
            their availability. Again, this disclaimer limits endorsement statements only and does
            not replace the requirement to obtain lawful rights for hosted or embedded media.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">10. Applicable Indian Laws</h2>
          <p>
            These Terms & Conditions are governed by and construed in accordance with the laws of
            India, including where applicable:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-[#B4B4BD]">
            <li>The Information Technology Act, 2000 and the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021.</li>
            <li>The Copyright Act, 1957 (and applicable amendments).</li>
            <li>The Indian Contract Act, 1872 and applicable consumer protection laws.</li>
          </ul>
          <p className="text-[#B4B4BD]">
            Any disputes arising out of or relating to these Terms shall be subject to the
            jurisdiction of competent courts in India.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">11. Limitation of Liability</h2>
          <p>
            To the fullest extent permitted by applicable law, {siteName} is provided on an
            &quot;as is&quot; and &quot;as available&quot; basis without warranties of uninterrupted
            availability, accuracy, or fitness for a particular purpose. To the extent permitted by
            law, {siteName} and its operators shall not be liable for indirect, incidental, or
            consequential damages arising from platform downtime, third-party link failures, or
            unauthorized user conduct. Nothing in these Terms excludes liabilities that cannot be
            excluded under applicable Indian law, including copyright obligations.
          </p>
        </section>

        <section className="rounded-2xl border border-violet-500/25 bg-violet-500/[0.06] p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <Mail className="w-5 h-5 text-violet-300" />
            Contact & Grievance Information
          </h2>
          <div className="space-y-2 text-[#D4D4DC]">
            <p>
              <span className="text-[#A1A1AA]">Support Email: </span>
              {supportEmail ? (
                <a
                  href={`mailto:${supportEmail}`}
                  className="text-violet-300 hover:text-white underline underline-offset-2"
                >
                  {supportEmail}
                </a>
              ) : (
                <span className="text-amber-300/90">
                  Not yet configured by the administrator.
                </span>
              )}
            </p>
            <p>
              <span className="text-[#A1A1AA]">Copyright Contact Email: </span>
              {copyrightEmail ? (
                <a
                  href={`mailto:${copyrightEmail}`}
                  className="text-violet-300 hover:text-white underline underline-offset-2"
                >
                  {copyrightEmail}
                </a>
              ) : (
                <span className="text-amber-300/90">
                  Not yet configured by the administrator.
                </span>
              )}
            </p>
            <p>
              <span className="text-[#A1A1AA]">Business / Grievance Details: </span>
              {businessContactInfo ? (
                <span className="whitespace-pre-line">{businessContactInfo}</span>
              ) : (
                <span className="text-amber-300/90">
                  Not yet configured by the administrator.
                </span>
              )}
            </p>
          </div>
          <div className="pt-2 flex flex-wrap gap-3 text-xs">
            <Link to="/privacy-policy" className="text-violet-300 hover:text-white underline underline-offset-2">
              Privacy Policy
            </Link>
            <Link to="/copyright" className="text-violet-300 hover:text-white underline underline-offset-2">
              Copyright Policy & Complaint Form
            </Link>
          </div>
        </section>

        <CopyrightNotice />
      </div>
    </div>
  );
}
