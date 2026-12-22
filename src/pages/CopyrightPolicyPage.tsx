import { type FormEvent, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  FileUp,
  Mail,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { CopyrightNotice } from '../components/common/CopyrightNotice';
import { useAuth } from '../contexts/AuthContext';
import { usePlatformSettings } from '../hooks/useCatalog';
import { formatFirestoreErrorMessage } from '../lib/firebase';
import {
  getComplaintCooldownRemainingMs,
  lookupComplaintStatus,
  submitCopyrightComplaint,
  validateEvidenceFile,
} from '../services/legal';
import type {
  CopyrightComplaintStatus,
  CopyrightComplaintStatusLookup,
  CopyrightRepresentativeRole,
} from '../types';

const STATUS_STYLE: Record<CopyrightComplaintStatus, string> = {
  Submitted: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  'Under Review': 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  'Action Required': 'bg-orange-500/15 text-orange-300 border-orange-500/35',
  Resolved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  Rejected: 'bg-[#E50914]/15 text-[#ff7b82] border-[#E50914]/40',
};

function formatTimestamp(val: unknown): string {
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toLocaleString();
  }
  return '—';
}

export function CopyrightPolicyPage() {
  const { user, profile } = useAuth();
  const { data: settings } = usePlatformSettings();
  const location = useLocation();

  const siteName = settings?.siteName?.trim() || 'OTT HUB';
  const copyrightEmail = settings?.copyrightEmail?.trim() || '';
  const supportEmail = settings?.supportEmail?.trim() || '';
  const businessContactInfo = settings?.businessContactInfo?.trim() || '';

  // Form state
  const [fullName, setFullName] = useState(profile?.fullName || profile?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [representativeRole, setRepresentativeRole] =
    useState<CopyrightRepresentativeRole>('owner');
  const [originalWork, setOriginalWork] = useState('');
  const [disputedUrl, setDisputedUrl] = useState('');
  const [ownershipProofText, setOwnershipProofText] = useState('');
  const [details, setDetails] = useState('');
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [cooldownSecs, setCooldownSecs] = useState(0);

  // Status tracking state
  const [trackId, setTrackId] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [trackResult, setTrackResult] = useState<CopyrightComplaintStatusLookup | null>(null);
  const [trackSearched, setTrackSearched] = useState(false);

  useEffect(() => {
    if (!fullName && (profile?.fullName || profile?.displayName)) {
      setFullName(profile?.fullName || profile?.displayName || '');
    }
    if (!email && user?.email) {
      setEmail(user.email);
    }
  }, [profile?.fullName, profile?.displayName, user?.email, fullName, email]);

  useEffect(() => {
    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [location.hash]);

  useEffect(() => {
    const tick = () => {
      const rem = getComplaintCooldownRemainingMs();
      setCooldownSecs(rem > 0 ? Math.ceil(rem / 1000) : 0);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [submittedId]);

  const handleFileChange = (file: File | null) => {
    setFileError('');
    if (!file) {
      setEvidenceFile(null);
      return;
    }
    const err = validateEvidenceFile(file);
    if (err) {
      setFileError(err);
      setEvidenceFile(null);
      return;
    }
    setEvidenceFile(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!declarationAccepted) {
      setSubmitError('Please confirm the declaration of accuracy before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await submitCopyrightComplaint({
        fullName,
        email,
        representativeRole,
        originalWork,
        disputedUrl,
        ownershipProofText,
        details,
        declarationAccepted,
        honeypot,
        submitterUid: user?.uid || null,
        evidenceFile,
      });
      setSubmittedId(result.complaintId);
      setTrackId(result.complaintId);
      setOriginalWork('');
      setDisputedUrl('');
      setOwnershipProofText('');
      setDetails('');
      setDeclarationAccepted(false);
      setEvidenceFile(null);
      setFileError('');
    } catch (err) {
      setSubmitError(formatFirestoreErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackLookup = async (e: FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackResult(null);
    setTrackSearched(false);
    setTrackingLoading(true);
    try {
      const res = await lookupComplaintStatus(trackId);
      setTrackResult(res);
      setTrackSearched(true);
    } catch (err) {
      setTrackError(formatFirestoreErrorMessage(err));
    } finally {
      setTrackingLoading(false);
    }
  };

  const copyComplaintId = async () => {
    if (!submittedId) return;
    try {
      await navigator.clipboard.writeText(submittedId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-20 space-y-8">
      {/* Header */}
      <div>
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#ff7b82] mb-3">
          <ShieldAlert className="w-4 h-4" />
          Copyright Protection & Takedown
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Copyright Policy & Complaint Form
        </h1>
        <p className="mt-2 text-sm text-[#A1A1AA] max-w-3xl">
          {siteName} respects intellectual property rights and follows a documented review and
          takedown process consistent with applicable Indian law (including the Copyright Act, 1957
          and IT Rules, 2021).
        </p>
      </div>

      {/* Required User-Facing Copyright Notice */}
      <CopyrightNotice />

      {/* Policy Summary */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/80 p-6 space-y-4 text-sm leading-relaxed text-[#D4D4DC]">
        <h2 className="text-lg font-semibold text-white flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-violet-400" />
          How Copyright Reviews Work
        </h2>
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-300 mb-1">
              Step 1 · Submit Notice
            </p>
            <p className="text-xs text-[#B4B4BD]">
              Submit ownership details, the disputed HTTPS URL, and explanation using the form
              below. You receive a unique Complaint ID immediately.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-300 mb-1">
              Step 2 · Review & Disable
            </p>
            <p className="text-xs text-[#B4B4BD]">
              Authorized administrators review the claim and can immediately disable disputed
              content from public listings and playback while verifying rights.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300 mb-1">
              Step 3 · Resolution & Audit
            </p>
            <p className="text-xs text-[#B4B4BD]">
              Unauthorized links remain removed; verified content is restored only after
              authorization evidence is recorded. Track progress anytime using your Complaint ID.
            </p>
          </div>
        </div>
        <p className="text-xs text-[#A1A1AA]">
          Note: Filing knowingly false or misleading infringement claims may carry legal
          consequences. A disclaimer does not replace copyright authorization; content without
          verified rights will remain unavailable.
        </p>
      </section>

      {/* Track Status Widget */}
      <section
        id="track-status"
        className="rounded-2xl border border-violet-500/25 bg-[#0D1018]/90 p-6 space-y-4 scroll-mt-24"
      >
        <div>
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <Search className="w-5 h-5 text-violet-400" />
            Track Complaint Status
          </h2>
          <p className="text-xs text-[#A1A1AA] mt-1">
            Enter your unique Complaint ID to check resolution progress. Personal details, emails,
            and internal admin notes are never shown here.
          </p>
        </div>

        <form onSubmit={handleTrackLookup} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={trackId}
            onChange={(e) => setTrackId(e.target.value.toUpperCase())}
            placeholder="CC-20261220-AB12CD"
            className="flex-1 rounded-xl bg-black/50 border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500/60"
            required
          />
          <button
            type="submit"
            disabled={trackingLoading}
            className="rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white transition-colors shrink-0"
          >
            {trackingLoading ? 'Checking…' : 'Check Status'}
          </button>
        </form>

        {trackError && (
          <div className="rounded-xl border border-[#E50914]/40 bg-[#E50914]/10 px-4 py-2.5 text-xs text-[#ff7b82]">
            {trackError}
          </div>
        )}

        {trackSearched && !trackResult && !trackError && (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-[#B4B4BD]">
            No complaint found for that ID. Please double-check the exact Complaint ID provided at
            submission.
          </div>
        )}

        {trackResult && (
          <div className="rounded-xl border border-white/10 bg-black/40 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-sm font-semibold text-white">
                {trackResult.complaintId}
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_STYLE[trackResult.status]}`}
              >
                {trackResult.status}
              </span>
            </div>
            {trackResult.publicNote && (
              <p className="text-xs text-[#D4D4DC] leading-relaxed">{trackResult.publicNote}</p>
            )}
            <p className="text-[11px] text-[#71717A]">
              Last updated: {formatTimestamp(trackResult.updatedAt)}
            </p>
          </div>
        )}
      </section>

      {/* Public Complaint Form */}
      <section
        id="complaint-form"
        className="rounded-2xl border border-white/[0.08] bg-[#0D1018]/90 p-6 sm:p-8 scroll-mt-24"
      >
        <div className="mb-6">
          <h2 className="text-xl font-semibold text-white">Submit a Copyright Complaint</h2>
          <p className="text-xs text-[#A1A1AA] mt-1">
            All fields marked with * are required. Submissions are stored privately and reviewed
            only by authorized {siteName} copyright administrators.
          </p>
        </div>

        {submittedId && (
          <div className="mb-6 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-5 space-y-3">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-white">
                  Complaint Submitted Successfully
                </h3>
                <p className="text-xs text-emerald-100/90">
                  Save your Complaint ID below to track status updates anytime:
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <code className="rounded-lg bg-black/50 border border-emerald-500/30 px-3 py-1.5 text-sm font-mono font-semibold text-white">
                {submittedId}
              </code>
              <button
                type="button"
                onClick={copyComplaintId}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedId ? 'Copied!' : 'Copy ID'}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Honeypot field hidden from legitimate users */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="website_hp">Leave this field blank</label>
            <input
              id="website_hp"
              name="website_hp"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D4D4DC]">Full Name *</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full legal name"
                className="w-full rounded-xl bg-black/50 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500/60"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D4D4DC]">Contact Email *</span>
              <input
                type="email"
                required
                maxLength={180}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@organization.com"
                className="w-full rounded-xl bg-black/50 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500/60"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D4D4DC]">Your Relationship *</span>
              <select
                value={representativeRole}
                onChange={(e) =>
                  setRepresentativeRole(e.target.value as CopyrightRepresentativeRole)
                }
                className="w-full rounded-xl bg-black/50 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500/60"
              >
                <option value="owner">Copyright Owner</option>
                <option value="authorized_agent">Authorized Representative / Legal Agent</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D4D4DC]">
                Original Copyrighted Work *
              </span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={300}
                value={originalWork}
                onChange={(e) => setOriginalWork(e.target.value)}
                placeholder="Title or description of your original work"
                className="w-full rounded-xl bg-black/50 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500/60"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4DC]">
              Disputed Content URL (HTTPS) *
            </span>
            <input
              type="url"
              required
              maxLength={500}
              value={disputedUrl}
              onChange={(e) => setDisputedUrl(e.target.value)}
              placeholder="https://otthub.ai.studio/movies/..."
              className="w-full rounded-xl bg-black/50 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500/60"
            />
            <p className="text-[11px] text-[#71717A]">
              Paste the exact link to the disputed movie or page. Linking directly to an OTT HUB
              movie URL helps admins inspect and disable it quickly.
            </p>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4DC]">
              Proof of Ownership / Authorization *
            </span>
            <textarea
              required
              minLength={10}
              maxLength={1500}
              rows={3}
              value={ownershipProofText}
              onChange={(e) => setOwnershipProofText(e.target.value)}
              placeholder="Provide registration numbers, official release URLs, studio/distributor details, or letter of authorization reference."
              className="w-full rounded-xl bg-black/50 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500/60"
            />
          </label>

          {/* Optional Evidence Upload */}
          <div className="rounded-xl border border-dashed border-white/15 bg-black/30 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-medium text-[#D4D4DC] flex items-center gap-2">
                <FileUp className="w-4 h-4 text-violet-400" />
                Supporting Evidence Document (Optional · PDF, JPG, PNG, WEBP · Max 5 MB)
              </span>
              {!user && (
                <Link
                  to="/login"
                  className="text-[11px] font-medium text-violet-300 hover:text-white underline underline-offset-2"
                >
                  Sign in to upload file
                </Link>
              )}
            </div>
            {user ? (
              <div className="space-y-2">
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-[#B4B4BD] file:mr-3 file:rounded-lg file:border-0 file:bg-violet-600/25 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-violet-200 hover:file:bg-violet-600/40"
                />
                {evidenceFile && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-1.5 text-xs text-white">
                    <span className="truncate">
                      {evidenceFile.name} ({(evidenceFile.size / 1024).toFixed(0)} KB)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleFileChange(null)}
                      className="text-zinc-400 hover:text-white"
                      aria-label="Remove file"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-[#71717A]">
                Guests can submit this form directly by providing ownership proof and HTTPS
                reference links in the box above. File uploads require signing in to prevent abuse.
              </p>
            )}
            {fileError && <p className="text-xs text-[#ff7b82]">{fileError}</p>}
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4DC]">Complaint Details *</span>
            <textarea
              required
              minLength={20}
              maxLength={3000}
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Explain clearly how the referenced URL infringes your rights and the specific action you are requesting."
              className="w-full rounded-xl bg-black/50 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500/60"
            />
          </label>

          <label className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={declarationAccepted}
              onChange={(e) => setDeclarationAccepted(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-white/20 accent-violet-600"
            />
            <span className="text-xs leading-relaxed text-[#D4D4DC]">
              I state in good faith that the information in this complaint is accurate, that the
              disputed use is not authorized by the copyright owner, its agent, or the law, and
              that I am the copyright owner or authorized to act on the owner&apos;s behalf. *
            </span>
          </label>

          {submitError && (
            <div className="rounded-xl border border-[#E50914]/40 bg-[#E50914]/10 px-4 py-2.5 text-xs text-[#ff7b82]">
              {submitError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-[#71717A]">
              {cooldownSecs > 0
                ? `Cooldown active: please wait ${cooldownSecs}s before sending another notice.`
                : 'Submitting generates a unique tracking ID immediately.'}
            </p>
            <button
              type="submit"
              disabled={submitting || cooldownSecs > 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 px-6 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Submitting…' : 'Submit Copyright Complaint'}
            </button>
          </div>
        </form>
      </section>

      {/* Official Copyright Contact Box */}
      <section className="rounded-2xl border border-violet-500/25 bg-violet-500/[0.06] p-6 space-y-2 text-sm text-[#D4D4DC]">
        <h2 className="text-base font-semibold text-white flex items-center gap-2">
          <Mail className="w-4 h-4 text-violet-300" />
          Official Legal & Copyright Contact
        </h2>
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
            <span className="text-amber-300/90">Not yet configured by the administrator.</span>
          )}
        </p>
        <p>
          <span className="text-[#A1A1AA]">General Support Email: </span>
          {supportEmail ? (
            <a
              href={`mailto:${supportEmail}`}
              className="text-violet-300 hover:text-white underline underline-offset-2"
            >
              {supportEmail}
            </a>
          ) : (
            <span className="text-amber-300/90">Not yet configured by the administrator.</span>
          )}
        </p>
        {businessContactInfo && (
          <p className="whitespace-pre-line text-xs text-[#B4B4BD] pt-1">{businessContactInfo}</p>
        )}
      </section>
    </div>
  );
}
