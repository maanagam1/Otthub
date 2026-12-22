import { Lock, Mail, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CopyrightNotice } from '../components/common/CopyrightNotice';
import { usePlatformSettings } from '../hooks/useCatalog';

const LAST_UPDATED = 'December 20, 2026';

export function PrivacyPolicyPage() {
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
          <Lock className="w-4 h-4" />
          Legal Documentation
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Privacy Policy
        </h1>
        <p className="mt-2 text-sm text-[#A1A1AA]">
          Last updated: {LAST_UPDATED} · Applies to {siteName}
          {websiteUrl ? ` (${websiteUrl})` : ''}
        </p>
      </div>

      <div className="space-y-6 text-sm leading-relaxed text-[#D4D4DC]">
        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">1. Information We Collect</h2>
          <p>
            When you visit or use {siteName}, we collect only the information needed to provide
            account access, streaming catalog features, user preferences, community requests,
            messaging, copyright handling, and optional paid membership verification. Depending on
            the features you use, this may include:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-[#B4B4BD]">
            <li>Account identifiers such as your name, email address, and unique user ID.</li>
            <li>Optional profile details such as username, bio, and profile picture.</li>
            <li>Viewing preferences, watchlist items, watch history, and playback progress.</li>
            <li>Content requests, community votes, reviews, and private chat messages.</li>
            <li>Manual payment verification records when you submit a membership payment proof.</li>
            <li>Copyright complaint submissions and optional supporting evidence files.</li>
            <li>Basic device/browser category and technical error information used to maintain service reliability.</li>
          </ul>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">2. Firebase Authentication & Account Information</h2>
          <p>
            {siteName} uses Google Firebase Authentication to handle account sign-up and sign-in
            (such as Google Sign-In and email/password authentication where enabled). Firebase
            Authentication processes your login credentials, email verification state, and session
            tokens so you can stay signed in securely. We do not store raw account passwords in our
            application database.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">3. User Profile Information</h2>
          <p>
            If you customize your account, we store your display name, username, short bio,
            preferred playback quality, download preference flags, and optional uploaded profile
            picture (stored in Firebase Storage). A separate public-safe profile containing only your
            display name, username, avatar, and bio may be visible to other signed-in users so
            features like User Search and Chat can function. Private email addresses are not exposed
            in the public profile directory.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">4. Watchlist & Viewing History</h2>
          <p>
            For signed-in accounts, we store titles added to My List, recently watched history,
            continue-watching progress, and authorized download history metadata in Cloud Firestore
            so your experience stays synchronized across sessions. Free Preview timer consumption is
            also recorded per account and content item to enforce configured preview limits.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">5. Movie & Web Series Requests</h2>
          <p>
            When you submit a movie or web series request, we store the request details (title,
            content type, release year, preferred language, optional genre, description, notes, and
            optional poster image) linked to your account. A non-personal summary (without your
            email address) may be shown in the community request voting list so other members can
            vote on titles.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">6. Payment Verification Information</h2>
          <p>
            If you apply for a paid membership via manual UPI transfer, we collect the payment
            reference / UTR transaction ID, amount paid, payment date, optional note, and optional
            uploaded payment screenshot solely to verify your transaction and activate your
            membership. We do not ask for or store your UPI PIN, net-banking passwords, or card
            numbers.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">7. Cookies, Local Storage & Analytics</h2>
          <p>
            {siteName} uses browser local storage and essential session storage to maintain your
            signed-in state, interface preferences, anti-spam cooldown timers (such as copyright form
            submission cooldown), and cached playback preferences. We may also log limited
            operational events (such as views, playback errors, and device category) to monitor
            service health and diagnose broken media links. You can clear browser storage at any
            time via your browser settings, which may sign you out or reset local preferences.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">8. Data Security</h2>
          <p>
            We apply reasonable technical and administrative safeguards—including Firebase
            Authentication checks, role-based Firestore and Storage security rules, input
            validation, HTTPS-only URL checks, and restricted access to private complaints and
            payment records—to help protect user data against unauthorized access or misuse.
          </p>
          <p className="text-[#B4B4BD]">
            However, no website, cloud service, or internet transmission can guarantee absolute
            security. Users should protect their login credentials and avoid sharing sensitive
            personal or financial secrets inside requests, reviews, or chat messages.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">9. Third-Party Services</h2>
          <p>
            {siteName} relies on third-party infrastructure providers, primarily Google Firebase
            (Authentication, Cloud Firestore, and Cloud Storage), to host account and application
            data. In addition, certain titles may link to or embed authorized third-party media
            players or external sources. Those third-party services operate under their own privacy
            policies and terms, and may process technical request data (such as IP address or
            browser headers) when loaded by your device.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">10. User Privacy Rights</h2>
          <p>
            Subject to applicable Indian law, you may request access to, correction of, or removal
            of personal information associated with your account. You can directly update profile
            fields, toggle online/last-seen visibility in Chat settings, remove saved items from My
            List, and clear your own watch history entries inside the app.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white">11. Data Deletion Requests</h2>
          <p>
            To request deletion of your account data, profile records, or uploaded files, please
            contact the platform administrator using the official contact details below and include
            your registered email address or user ID so your identity can be verified. Certain
            records—such as immutable audit logs, resolved legal/copyright complaints, or payment
            verification records—may be retained for legitimate legal, dispute-resolution, or
            fraud-prevention requirements.
          </p>
        </section>

        <section className="rounded-2xl border border-violet-500/25 bg-violet-500/[0.06] p-6 space-y-3">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <Mail className="w-5 h-5 text-violet-300" />
            12. Contact Information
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
            <Link
              to="/terms"
              className="inline-flex items-center gap-1.5 text-violet-300 hover:text-white underline underline-offset-2"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Read Terms & Conditions
            </Link>
            <Link
              to="/copyright"
              className="inline-flex items-center gap-1.5 text-violet-300 hover:text-white underline underline-offset-2"
            >
              View Copyright Policy & Complaint Form
            </Link>
          </div>
        </section>

        <CopyrightNotice />
      </div>
    </div>
  );
}
