import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ExternalLink,
  FileText,
  Mail,
  RotateCcw,
  Save,
  Scale,
  ScrollText,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { legalContactSettingsSchema } from '../../lib/validation';
import { logSuperAdminAction, saveExtendedPlatformSettings } from '../../services/admin';
import {
  buildComplainantMailtoUrl,
  emergencyDisableMovie,
  getRightsBadgeMeta,
  logLegalAuditAction,
  restoreMovieAfterVerification,
  updateComplaintAdmin,
  updateMovieRightsAdmin,
  type LegalActor,
} from '../../services/legal';
import type {
  ContentAvailabilityStatus,
  ContentRightsStatus,
  CopyrightComplaint,
  CopyrightComplaintStatus,
  LegalAuditLog,
  Movie,
  PlatformSettings,
} from '../../types';

interface AdminCopyrightTabProps {
  complaints: CopyrightComplaint[];
  auditLogs: LegalAuditLog[];
  movies: Movie[];
  settings?: PlatformSettings;
  actor: LegalActor;
  onRefresh: () => void;
}

const COMPLAINT_STATUS_OPTIONS: CopyrightComplaintStatus[] = [
  'Submitted',
  'Under Review',
  'Action Required',
  'Resolved',
  'Rejected',
];

const COMPLAINT_STATUS_BADGE: Record<CopyrightComplaintStatus, string> = {
  Submitted: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  'Under Review': 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  'Action Required': 'bg-orange-500/15 text-orange-300 border-orange-500/35',
  Resolved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  Rejected: 'bg-[#E50914]/15 text-[#ff7b82] border-[#E50914]/40',
};

function fmtDate(val: unknown): string {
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

export function AdminCopyrightTab({
  complaints,
  auditLogs,
  movies,
  settings,
  actor,
  onRefresh,
}: AdminCopyrightTabProps) {
  const { showToast } = useToast();
  const [subTab, setSubTab] = useState<'complaints' | 'rights' | 'contacts' | 'logs'>('complaints');

  // Complaints filter
  const [complaintSearch, setComplaintSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CopyrightComplaintStatus>('all');
  const [selectedComplaint, setSelectedComplaint] = useState<CopyrightComplaint | null>(null);
  const [cStatus, setCStatus] = useState<CopyrightComplaintStatus>('Under Review');
  const [cInternalNotes, setCInternalNotes] = useState('');
  const [cDecisionSummary, setCDecisionSummary] = useState('');
  const [cLinkedMovieId, setCLinkedMovieId] = useState('');
  const [cNotify, setCNotify] = useState(true);
  const [cBusy, setCBusy] = useState(false);

  // Content rights filter & modal
  const [rightsSearch, setRightsSearch] = useState('');
  const [rightsFilter, setRightsFilter] = useState<'all' | 'needs_review' | 'authorized' | 'blocked'>('all');
  const [editingMovie, setEditingMovie] = useState<Movie | null>(null);
  const [rSource, setRSource] = useState('');
  const [rOriginalUrl, setROriginalUrl] = useState('');
  const [rEmbedUrl, setREmbedUrl] = useState('');
  const [rStatus, setRStatus] = useState<ContentRightsStatus>('Unverified');
  const [rEvidence, setREvidence] = useState('');
  const [rNotes, setRNotes] = useState('');
  const [rAvailability, setRAvailability] = useState<ContentAvailabilityStatus>('active');
  const [rBusy, setRBusy] = useState(false);

  // Restore modal
  const [restoreMovie, setRestoreMovie] = useState<Movie | null>(null);
  const [restoreStatus, setRestoreStatus] = useState<'Licensed' | 'Authorized'>('Authorized');
  const [restoreEvidence, setRestoreEvidence] = useState('');
  const [restoreNote, setRestoreNote] = useState('');
  const [restorePublish, setRestorePublish] = useState(true);

  // Disable modal
  const [disableMovie, setDisableMovie] = useState<Movie | null>(null);
  const [disableReason, setDisableReason] = useState('');
  const [disablePermanent, setDisablePermanent] = useState(false);

  // Legal contact settings
  const [siteName, setSiteName] = useState('OTT HUB');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [copyrightEmail, setCopyrightEmail] = useState('');
  const [businessContactInfo, setBusinessContactInfo] = useState('');
  const [savingContacts, setSavingContacts] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setSiteName(settings.siteName || 'OTT HUB');
    setWebsiteUrl(settings.websiteUrl || '');
    setSupportEmail(settings.supportEmail || '');
    setCopyrightEmail(settings.copyrightEmail || '');
    setBusinessContactInfo(settings.businessContactInfo || '');
  }, [settings]);

  const openComplaint = (c: CopyrightComplaint) => {
    setSelectedComplaint(c);
    setCStatus(c.status);
    setCInternalNotes(c.internalNotes || '');
    setCDecisionSummary(c.decisionSummary || '');
    setCLinkedMovieId(c.linkedMovieId || '');
    setCNotify(true);
  };

  const openRightsEditor = (m: Movie) => {
    setEditingMovie(m);
    setRSource(m.contentSource || '');
    setROriginalUrl(m.originalSourceUrl || '');
    setREmbedUrl(m.embedUrl || '');
    setRStatus(m.rightsStatus || 'Unverified');
    setREvidence(m.authorizationEvidence || '');
    setRNotes(m.rightsNotes || '');
    setRAvailability(m.availabilityStatus || (m.status === 'published' ? 'active' : 'disabled'));
  };

  const filteredComplaints = useMemo(() => {
    const q = complaintSearch.trim().toLowerCase();
    return complaints.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (
        q &&
        !c.complaintId.toLowerCase().includes(q) &&
        !c.originalWork.toLowerCase().includes(q) &&
        !c.fullName.toLowerCase().includes(q) &&
        !c.email.toLowerCase().includes(q) &&
        !c.disputedUrl.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [complaints, complaintSearch, statusFilter]);

  const filteredMovies = useMemo(() => {
    const q = rightsSearch.trim().toLowerCase();
    return movies.filter((m) => {
      if (q && !m.title.toLowerCase().includes(q) && !(m.contentSource || '').toLowerCase().includes(q)) {
        return false;
      }
      if (rightsFilter === 'needs_review') return !m.rightsStatus || m.rightsStatus === 'Unverified';
      if (rightsFilter === 'authorized') return m.rightsStatus === 'Licensed' || m.rightsStatus === 'Authorized';
      if (rightsFilter === 'blocked') {
        return (
          m.availabilityStatus === 'disabled' ||
          m.rightsStatus === 'Disputed' ||
          m.rightsStatus === 'Removed' ||
          m.rightsStatus === 'Unverified'
        );
      }
      return true;
    });
  }, [movies, rightsSearch, rightsFilter]);

  const linkedMovieForComplaint = useMemo(
    () => (cLinkedMovieId ? movies.find((m) => m.id === cLinkedMovieId) || null : null),
    [cLinkedMovieId, movies]
  );

  const openCount = complaints.filter(
    (c) => c.status === 'Submitted' || c.status === 'Under Review' || c.status === 'Action Required'
  ).length;
  const blockedMoviesCount = movies.filter(
    (m) =>
      m.availabilityStatus === 'disabled' ||
      m.rightsStatus === 'Disputed' ||
      m.rightsStatus === 'Removed' ||
      m.rightsStatus === 'Unverified'
  ).length;
  const legacyCount = movies.filter((m) => !m.rightsStatus).length;

  const handleSaveComplaint = async () => {
    if (!selectedComplaint) return;
    setCBusy(true);
    try {
      await updateComplaintAdmin({
        complaint: selectedComplaint,
        status: cStatus,
        internalNotes: cInternalNotes,
        decisionSummary: cDecisionSummary,
        linkedMovieId: cLinkedMovieId,
        notifyComplainant: cNotify,
        actor,
      });
      showToast('Complaint updated', `${selectedComplaint.complaintId} → ${cStatus}`, 'success');
      setSelectedComplaint(null);
      onRefresh();
    } catch (err) {
      showToast('Update failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setCBusy(false);
    }
  };

  const handleSaveRights = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMovie) return;
    setRBusy(true);
    try {
      const res = await updateMovieRightsAdmin({
        movie: editingMovie,
        contentSource: rSource,
        originalSourceUrl: rOriginalUrl,
        embedUrl: rEmbedUrl,
        rightsStatus: rStatus,
        authorizationEvidence: rEvidence,
        rightsNotes: rNotes,
        availabilityStatus: rAvailability,
        actor,
      });
      showToast(
        'Rights updated',
        res.forcedUnpublished
          ? `"${editingMovie.title}" was automatically unpublished and disabled.`
          : `"${editingMovie.title}" rights saved.`,
        res.forcedUnpublished ? 'info' : 'success'
      );
      setEditingMovie(null);
      onRefresh();
    } catch (err) {
      showToast('Save failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setRBusy(false);
    }
  };

  const handleConfirmDisable = async () => {
    if (!disableMovie) return;
    setRBusy(true);
    try {
      await emergencyDisableMovie({
        movie: disableMovie,
        reason: disableReason || 'Emergency copyright/rights disable by administrator.',
        markAsRemoved: disablePermanent,
        actor,
      });
      showToast(
        disablePermanent ? 'Content removed' : 'Content disabled',
        `"${disableMovie.title}" is now blocked from public listings and playback.`,
        'info'
      );
      setDisableMovie(null);
      setDisableReason('');
      setDisablePermanent(false);
      onRefresh();
    } catch (err) {
      showToast('Disable failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setRBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreMovie) return;
    setRBusy(true);
    try {
      await restoreMovieAfterVerification({
        movie: restoreMovie,
        rightsStatus: restoreStatus,
        authorizationEvidence: restoreEvidence,
        note: restoreNote,
        publishImmediately: restorePublish,
        actor,
      });
      showToast(
        'Content restored',
        `"${restoreMovie.title}" marked ${restoreStatus}${restorePublish ? ' & published' : ''}.`,
        'success'
      );
      setRestoreMovie(null);
      setRestoreEvidence('');
      setRestoreNote('');
      onRefresh();
    } catch (err) {
      showToast('Restore failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setRBusy(false);
    }
  };

  const handleSaveContacts = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = legalContactSettingsSchema.safeParse({
      siteName,
      websiteUrl,
      supportEmail,
      copyrightEmail,
      businessContactInfo,
    });
    if (!parsed.success) {
      showToast('Validation error', parsed.error.issues[0]?.message || 'Check your inputs.', 'error');
      return;
    }
    setSavingContacts(true);
    try {
      await saveExtendedPlatformSettings(
        {
          siteName: parsed.data.siteName,
          tagline: settings?.tagline || 'Your Entertainment. Your Universe.',
          description: settings?.description || '',
          announcement: settings?.announcement || '',
          logoUrl: settings?.logoUrl || '',
          faviconUrl: settings?.faviconUrl || '',
          contactEmail: settings?.contactEmail || parsed.data.supportEmail || '',
          supportEmail: parsed.data.supportEmail || '',
          copyrightEmail: parsed.data.copyrightEmail || '',
          businessContactInfo: parsed.data.businessContactInfo || '',
          websiteUrl: parsed.data.websiteUrl || '',
          registrationEnabled: settings?.registrationEnabled !== false,
          googleLoginEnabled: settings?.googleLoginEnabled !== false,
          emailLoginEnabled: settings?.emailLoginEnabled !== false,
          maintenanceMode: Boolean(settings?.maintenanceMode),
          maintenanceMessage: settings?.maintenanceMessage || '',
          allowAdminDuringMaintenance: settings?.allowAdminDuringMaintenance !== false,
          defaultLanguage: settings?.defaultLanguage || 'English',
          supportedLanguages: settings?.supportedLanguages || ['English', 'Hindi'],
          themeAccent: settings?.themeAccent || '#E50914',
          approvedEmbedDomains: settings?.approvedEmbedDomains || [],
          maxSimultaneousDownloads: settings?.maxSimultaneousDownloads || 2,
        },
        actor.uid
      );
      await Promise.all([
        logLegalAuditAction({
          actor,
          action: 'UPDATE_LEGAL_CONTACTS',
          targetType: 'settings',
          targetId: 'main',
          details: `Updated legal contacts (support=${parsed.data.supportEmail || 'unset'}, copyright=${parsed.data.copyrightEmail || 'unset'})`,
        }),
        logSuperAdminAction({
          adminUid: actor.uid,
          adminEmail: actor.email || '',
          actorRole: actor.role || 'ADMIN',
          action: 'UPDATE_LEGAL_CONTACTS',
          targetType: 'settings',
          targetId: 'main',
          details: `Updated official legal & copyright contact information`,
        }),
      ]);
      onRefresh();
      showToast('Legal contacts saved', 'Updated live across Privacy, Terms & Copyright pages.', 'success');
    } catch (err) {
      showToast('Save failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setSavingContacts(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.07] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#8D8DA6]">Open Complaints</p>
          <p className="mt-1 text-2xl font-bold text-white tabular-nums">{openCount}</p>
        </div>
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.07] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#8D8DA6]">Total Complaints</p>
          <p className="mt-1 text-2xl font-bold text-white tabular-nums">{complaints.length}</p>
        </div>
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.07] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#8D8DA6]">Blocked / Disputed Titles</p>
          <p className="mt-1 text-2xl font-bold text-[#ff7b82] tabular-nums">{blockedMoviesCount}</p>
        </div>
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.07] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#8D8DA6]">Legacy Titles To Review</p>
          <p className="mt-1 text-2xl font-bold text-violet-300 tabular-nums">{legacyCount}</p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'complaints', label: `Complaints (${complaints.length})`, icon: ShieldAlert },
            { id: 'rights', label: `Content Rights & Sources (${movies.length})`, icon: Scale },
            { id: 'contacts', label: 'Legal Contact Settings', icon: Mail },
            { id: 'logs', label: `Audit Logs (${auditLogs.length})`, icon: ScrollText },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold border transition-colors ${
              subTab === id
                ? 'bg-[#E50914] border-[#E50914] text-white'
                : 'bg-[#11111A] border-white/[0.08] text-[#A1A1B5] hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: COMPLAINTS */}
      {subTab === 'complaints' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[#707089] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={complaintSearch}
                onChange={(e) => setComplaintSearch(e.target.value)}
                placeholder="Search by Complaint ID, original work, email, or URL…"
                className="w-full rounded-xl bg-[#11111A] border border-white/[0.08] pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | CopyrightComplaintStatus)}
              className="rounded-xl bg-[#11111A] border border-white/[0.08] px-3 py-2 text-xs text-white"
            >
              <option value="all">All Statuses</option>
              {COMPLAINT_STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-2xl bg-[#11111A] border border-white/[0.07] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.03] text-[#8D8DA6] border-b border-white/[0.06]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Complaint ID</th>
                    <th className="px-4 py-3 font-medium">Claimant</th>
                    <th className="px-4 py-3 font-medium">Original Work</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Submitted</th>
                    <th className="px-4 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {filteredComplaints.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-[#8D8DA6]">
                        No copyright complaints match your filters.
                      </td>
                    </tr>
                  ) : (
                    filteredComplaints.map((c) => (
                      <tr key={c.complaintId} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3 font-mono font-semibold text-white whitespace-nowrap">
                          {c.complaintId}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-white font-medium">{c.fullName}</p>
                          <p className="text-[#8D8DA6]">{c.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-white truncate max-w-[220px]">{c.originalWork}</p>
                          <p className="text-[#8D8DA6] truncate max-w-[220px]">{c.disputedUrl}</p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${COMPLAINT_STATUS_BADGE[c.status]}`}
                          >
                            {c.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[#8D8DA6] whitespace-nowrap">
                          {fmtDate(c.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openComplaint(c)}
                            className="rounded-lg bg-violet-600/20 hover:bg-violet-600/35 border border-violet-500/30 px-3 py-1.5 text-[11px] font-semibold text-violet-200"
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CONTENT RIGHTS & SOURCES */}
      {subTab === 'rights' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3.5 text-xs text-amber-100/90 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
            <span>
              Only titles marked <strong>Licensed</strong> or <strong>Authorized</strong> may be
              streamed publicly. Setting a title to <strong>Unverified</strong>,{' '}
              <strong>Disputed</strong>, or <strong>Removed</strong> automatically moves it to
              draft and blocks public playback. Legacy titles without a rights status remain marked
              for review.
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[#707089] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={rightsSearch}
                onChange={(e) => setRightsSearch(e.target.value)}
                placeholder="Search movies by title or content source…"
                className="w-full rounded-xl bg-[#11111A] border border-white/[0.08] pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
              />
            </div>
            <select
              value={rightsFilter}
              onChange={(e) => setRightsFilter(e.target.value as typeof rightsFilter)}
              className="rounded-xl bg-[#11111A] border border-white/[0.08] px-3 py-2 text-xs text-white"
            >
              <option value="all">All Movies</option>
              <option value="needs_review">Needs Review / Legacy</option>
              <option value="authorized">Licensed / Authorized</option>
              <option value="blocked">Disabled / Disputed / Removed</option>
            </select>
          </div>

          <div className="rounded-2xl bg-[#11111A] border border-white/[0.07] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.03] text-[#8D8DA6] border-b border-white/[0.06]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Title</th>
                    <th className="px-4 py-3 font-medium">Content Source</th>
                    <th className="px-4 py-3 font-medium">Rights Status</th>
                    <th className="px-4 py-3 font-medium">Availability</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {filteredMovies.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-[#8D8DA6]">
                        No movies match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredMovies.map((m) => {
                      const badge = getRightsBadgeMeta(m.rightsStatus, m.availabilityStatus);
                      const isBlocked = badge.isBlocked || m.status !== 'published';
                      return (
                        <tr key={m.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3">
                            <p className="text-white font-semibold truncate max-w-[220px]">{m.title}</p>
                            <p className="text-[#707089] text-[11px] truncate max-w-[220px]">
                              {m.year} · {m.language} · ID: {m.id}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-[#B4B4BD]">
                            <p className="truncate max-w-[180px]">{m.contentSource || '—'}</p>
                            {m.originalSourceUrl && (
                              <a
                                href={m.originalSourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-violet-300 hover:text-white"
                              >
                                Source <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`text-[11px] font-semibold ${
                                isBlocked ? 'text-[#ff7b82]' : 'text-emerald-300'
                              }`}
                            >
                              {m.availabilityStatus === 'disabled'
                                ? 'Disabled'
                                : m.status === 'published'
                                  ? 'Active · Live'
                                  : 'Draft'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openRightsEditor(m)}
                                className="rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-2.5 py-1.5 text-[11px] font-semibold text-white"
                              >
                                Edit Rights
                              </button>
                              {isBlocked ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRestoreMovie(m);
                                    setRestoreStatus(
                                      m.rightsStatus === 'Licensed' ? 'Licensed' : 'Authorized'
                                    );
                                    setRestoreEvidence(m.authorizationEvidence || '');
                                    setRestoreNote('');
                                    setRestorePublish(true);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300"
                                >
                                  <RotateCcw className="h-3 w-3" /> Restore
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDisableMovie(m);
                                    setDisableReason('');
                                    setDisablePermanent(false);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#E50914]/20 hover:bg-[#E50914]/35 border border-[#E50914]/40 px-2.5 py-1.5 text-[11px] font-semibold text-[#ff7b82]"
                                >
                                  <Ban className="h-3 w-3" /> Disable
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: LEGAL CONTACT SETTINGS */}
      {subTab === 'contacts' && (
        <form
          onSubmit={(e) => void handleSaveContacts(e)}
          className="max-w-3xl rounded-2xl bg-[#11111A] border border-white/[0.07] p-6 space-y-4"
        >
          <div>
            <h3 className="text-base font-semibold text-white">Editable Legal Contact Information</h3>
            <p className="text-xs text-[#8D8DA6] mt-1">
              These official values populate Privacy Policy, Terms & Conditions, and Copyright
              Policy pages automatically. Leave fields empty if not yet configured.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <label className="block space-y-1">
              <span className="text-[#A1A1B5]">Website Name *</span>
              <input
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                required
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#A1A1B5]">Website URL (HTTPS)</span>
              <input
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://otthub.ai.studio"
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#A1A1B5]">Official Support Email</span>
              <input
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                placeholder="Enter your real support email"
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#A1A1B5]">Official Copyright Contact Email</span>
              <input
                type="email"
                value={copyrightEmail}
                onChange={(e) => setCopyrightEmail(e.target.value)}
                placeholder="Enter your real copyright email"
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[#A1A1B5]">Business / Grievance Officer Details</span>
            <textarea
              rows={3}
              maxLength={600}
              value={businessContactInfo}
              onChange={(e) => setBusinessContactInfo(e.target.value)}
              placeholder="Optional legal entity name, grievance officer name, postal address, or response hours."
              className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
            />
          </label>
          <button
            type="submit"
            disabled={savingContacts}
            className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] hover:bg-[#F4111D] disabled:opacity-60 px-5 py-2 text-xs font-semibold text-white"
          >
            <Save className="h-4 w-4" />
            {savingContacts ? 'Saving…' : 'Save Legal Contact Settings'}
          </button>
        </form>
      )}

      {/* SUB-TAB 4: AUDIT LOGS */}
      {subTab === 'logs' && (
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.07] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.03] text-[#8D8DA6] border-b border-white/[0.06]">
                <tr>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Target</th>
                  <th className="px-4 py-3 font-medium">Actor</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-[#8D8DA6]">
                      No legal audit records yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-semibold text-white whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="px-4 py-3 text-[#B4B4BD] whitespace-nowrap">
                        {log.targetType}
                        {log.targetId ? ` · ${log.targetId}` : ''}
                      </td>
                      <td className="px-4 py-3 text-[#B4B4BD]">
                        {log.actorEmail || log.actorUid}
                        {log.actorRole ? ` (${log.actorRole})` : ''}
                      </td>
                      <td className="px-4 py-3 text-[#D4D4E4] max-w-md">{log.details || '—'}</td>
                      <td className="px-4 py-3 text-[#8D8DA6] whitespace-nowrap">
                        {fmtDate(log.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* COMPLAINT REVIEW MODAL */}
      {selectedComplaint && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-2xl my-8 rounded-2xl bg-[#11111A] border border-white/10 overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between">
              <div>
                <p className="text-[11px] font-mono text-violet-300">
                  {selectedComplaint.complaintId}
                </p>
                <h3 className="text-lg font-bold text-white">Review Copyright Complaint</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedComplaint(null)}
                className="text-[#8D8DA6] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 max-h-[75vh] overflow-y-auto space-y-4 text-xs">
              <div className="rounded-xl bg-[#171724] p-4 space-y-2">
                <div className="grid sm:grid-cols-2 gap-2">
                  <p>
                    <span className="text-[#8D8DA6]">Claimant: </span>
                    <span className="text-white font-medium">{selectedComplaint.fullName}</span>
                  </p>
                  <p>
                    <span className="text-[#8D8DA6]">Role: </span>
                    <span className="text-white">
                      {selectedComplaint.representativeRole === 'owner'
                        ? 'Copyright Owner'
                        : 'Authorized Agent'}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#8D8DA6]">Email: </span>
                    <span className="text-white">{selectedComplaint.email}</span>
                  </p>
                  <p>
                    <span className="text-[#8D8DA6]">Submitted: </span>
                    <span className="text-white">{fmtDate(selectedComplaint.createdAt)}</span>
                  </p>
                </div>
                <p>
                  <span className="text-[#8D8DA6]">Original Work: </span>
                  <span className="text-white font-medium">{selectedComplaint.originalWork}</span>
                </p>
                <p className="break-all">
                  <span className="text-[#8D8DA6]">Disputed URL: </span>
                  <a
                    href={selectedComplaint.disputedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-violet-300 hover:text-white underline"
                  >
                    {selectedComplaint.disputedUrl}
                  </a>
                </p>
                <div>
                  <p className="text-[#8D8DA6] mb-0.5">Ownership Proof:</p>
                  <p className="text-[#E4E4EE] whitespace-pre-line">
                    {selectedComplaint.ownershipProofText}
                  </p>
                </div>
                <div>
                  <p className="text-[#8D8DA6] mb-0.5">Details:</p>
                  <p className="text-[#E4E4EE] whitespace-pre-line">{selectedComplaint.details}</p>
                </div>
                {selectedComplaint.evidenceFileURL && (
                  <a
                    href={selectedComplaint.evidenceFileURL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-violet-500/20 px-3 py-1.5 text-violet-200 hover:bg-violet-500/30 font-semibold"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Open Evidence File ({selectedComplaint.evidenceFileName || 'attachment'})
                  </a>
                )}
              </div>

              {/* Linked Movie Controls */}
              <div className="rounded-xl bg-[#171724] border border-white/[0.06] p-4 space-y-3">
                <label className="block space-y-1">
                  <span className="text-[#A1A1B5] font-medium">Link to Catalog Movie</span>
                  <select
                    value={cLinkedMovieId}
                    onChange={(e) => setCLinkedMovieId(e.target.value)}
                    className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white"
                  >
                    <option value="">No linked movie</option>
                    {movies.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} ({m.year}) — {m.rightsStatus || 'Legacy'} / {m.status}
                      </option>
                    ))}
                  </select>
                </label>
                {linkedMovieForComplaint && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDisableMovie(linkedMovieForComplaint);
                        setDisableReason(`Linked to complaint ${selectedComplaint.complaintId}`);
                        setDisablePermanent(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914]/20 hover:bg-[#E50914]/35 border border-[#E50914]/40 px-3 py-1.5 font-semibold text-[#ff7b82]"
                    >
                      <Ban className="h-3.5 w-3.5" /> Disable Content
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDisableMovie(linkedMovieForComplaint);
                        setDisableReason(`Removed per complaint ${selectedComplaint.complaintId}`);
                        setDisablePermanent(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-700/40 hover:bg-zinc-700/60 border border-white/15 px-3 py-1.5 font-semibold text-white"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" /> Remove Unauthorized
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRestoreMovie(linkedMovieForComplaint);
                        setRestoreStatus('Authorized');
                        setRestoreEvidence(linkedMovieForComplaint.authorizationEvidence || '');
                        setRestoreNote(`Verified during ${selectedComplaint.complaintId}`);
                        setRestorePublish(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 px-3 py-1.5 font-semibold text-emerald-300"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" /> Restore After Verification
                    </button>
                  </div>
                )}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[#A1A1B5]">Status</span>
                  <select
                    value={cStatus}
                    onChange={(e) => setCStatus(e.target.value as CopyrightComplaintStatus)}
                    className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
                  >
                    {COMPLAINT_STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-end">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-[#D4D4E4]">
                    <input
                      type="checkbox"
                      checked={cNotify}
                      onChange={(e) => setCNotify(e.target.checked)}
                      className="accent-violet-600"
                    />
                    {selectedComplaint.submitterUid
                      ? 'Send in-app notification to complainant'
                      : 'Mark complainant notified (use email draft)'}
                  </label>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-[#A1A1B5]">
                  Public Decision Summary (visible in Complaint ID tracker)
                </span>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={cDecisionSummary}
                  onChange={(e) => setCDecisionSummary(e.target.value)}
                  placeholder="Do NOT put internal notes or personal info here."
                  className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[#A1A1B5]">Internal Admin Notes (private)</span>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={cInternalNotes}
                  onChange={(e) => setCInternalNotes(e.target.value)}
                  placeholder="Verification details, correspondence notes, next steps…"
                  className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <a
                  href={buildComplainantMailtoUrl({
                    complaint: selectedComplaint,
                    status: cStatus,
                    decisionSummary: cDecisionSummary,
                    copyrightEmail: settings?.copyrightEmail,
                  })}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] px-3 py-2 font-semibold text-white"
                >
                  <Mail className="h-3.5 w-3.5" /> Open Email Draft
                </a>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedComplaint(null)}
                    className="rounded-lg bg-white/10 hover:bg-white/15 px-4 py-2 font-semibold text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={cBusy}
                    onClick={() => void handleSaveComplaint()}
                    className="rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-60 px-5 py-2 font-semibold text-white"
                  >
                    {cBusy ? 'Saving…' : 'Save Decision'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT CONTENT RIGHTS MODAL */}
      {editingMovie && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <form
            onSubmit={(e) => void handleSaveRights(e)}
            className="w-full max-w-xl my-8 rounded-2xl bg-[#11111A] border border-white/10 overflow-hidden text-xs"
          >
            <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                Content Rights — {editingMovie.title}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMovie(null)}
                className="text-[#8D8DA6] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-3.5">
              <label className="block space-y-1">
                <span className="text-[#A1A1B5]">Content Source</span>
                <input
                  value={rSource}
                  onChange={(e) => setRSource(e.target.value)}
                  placeholder="Distributor / Studio / Official Partner"
                  className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#A1A1B5]">Original Source URL (HTTPS)</span>
                <input
                  type="url"
                  value={rOriginalUrl}
                  onChange={(e) => setROriginalUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#A1A1B5]">Embedded Video URL (HTTPS)</span>
                <input
                  type="url"
                  value={rEmbedUrl}
                  onChange={(e) => setREmbedUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white font-mono"
                />
              </label>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[#A1A1B5]">Rights Status</span>
                  <select
                    value={rStatus}
                    onChange={(e) => setRStatus(e.target.value as ContentRightsStatus)}
                    className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
                  >
                    <option value="Licensed">Licensed (public allowed)</option>
                    <option value="Authorized">Authorized (public allowed)</option>
                    <option value="Unverified">Unverified (blocked)</option>
                    <option value="Disputed">Disputed (blocked)</option>
                    <option value="Removed">Removed (blocked)</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[#A1A1B5]">Availability Status</span>
                  <select
                    value={rAvailability}
                    onChange={(e) => setRAvailability(e.target.value as ContentAvailabilityStatus)}
                    className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
                  >
                    <option value="active">Active</option>
                    <option value="disabled">Disabled</option>
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[#A1A1B5]">Authorization / License Evidence</span>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={rEvidence}
                  onChange={(e) => setREvidence(e.target.value)}
                  placeholder="Agreement reference ID, licensing contact, or verification link…"
                  className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#A1A1B5]">Internal Rights Notes</span>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={rNotes}
                  onChange={(e) => setRNotes(e.target.value)}
                  className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMovie(null)}
                  className="rounded-lg bg-white/10 px-4 py-2 font-semibold text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rBusy}
                  className="rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-60 px-5 py-2 font-semibold text-white"
                >
                  {rBusy ? 'Saving…' : 'Save Rights'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* EMERGENCY DISABLE MODAL */}
      {disableMovie && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#11111A] border border-[#E50914]/40 p-6 space-y-4 text-xs">
            <div className="flex items-start gap-3">
              <Ban className="h-5 w-5 text-[#ff7b82] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold text-white">
                  {disablePermanent ? 'Remove Unauthorized Content' : 'Emergency Disable Content'}
                </h3>
                <p className="text-[#B4B4BD] mt-1">
                  <strong>{disableMovie.title}</strong> will immediately be moved to draft and
                  blocked from public listings, detail pages, and video playback. Audit records are
                  preserved.
                </p>
              </div>
            </div>
            <label className="block space-y-1">
              <span className="text-[#A1A1B5]">Reason</span>
              <textarea
                rows={3}
                maxLength={400}
                value={disableReason}
                onChange={(e) => setDisableReason(e.target.value)}
                placeholder="State copyright complaint ID or authorization issue…"
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
              />
            </label>
            <label className="inline-flex items-center gap-2 text-[#D4D4E4] cursor-pointer">
              <input
                type="checkbox"
                checked={disablePermanent}
                onChange={(e) => setDisablePermanent(e.target.checked)}
                className="accent-[#E50914]"
              />
              Mark rights status as <strong>Removed</strong> (otherwise <strong>Disputed</strong>)
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisableMovie(null)}
                className="rounded-lg bg-white/10 px-4 py-2 font-semibold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rBusy}
                onClick={() => void handleConfirmDisable()}
                className="rounded-lg bg-[#E50914] hover:bg-[#F4111D] disabled:opacity-60 px-4 py-2 font-semibold text-white"
              >
                {rBusy ? 'Processing…' : disablePermanent ? 'Remove Content' : 'Disable Content'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESTORE VERIFIED CONTENT MODAL */}
      {restoreMovie && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#11111A] border border-emerald-500/35 p-6 space-y-4 text-xs">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold text-white">Restore After Verification</h3>
                <p className="text-[#B4B4BD] mt-1">
                  Record authorization proof before making <strong>{restoreMovie.title}</strong>{' '}
                  publicly available again.
                </p>
              </div>
            </div>
            <label className="block space-y-1">
              <span className="text-[#A1A1B5]">Verified Rights Status</span>
              <select
                value={restoreStatus}
                onChange={(e) => setRestoreStatus(e.target.value as 'Licensed' | 'Authorized')}
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
              >
                <option value="Licensed">Licensed</option>
                <option value="Authorized">Authorized</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[#A1A1B5]">Authorization Evidence *</span>
              <textarea
                rows={2}
                required
                maxLength={1000}
                value={restoreEvidence}
                onChange={(e) => setRestoreEvidence(e.target.value)}
                placeholder="License ID, distributor permission, or verification reference…"
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#A1A1B5]">Notes (optional)</span>
              <input
                value={restoreNote}
                onChange={(e) => setRestoreNote(e.target.value)}
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white"
              />
            </label>
            <label className="inline-flex items-center gap-2 text-[#D4D4E4] cursor-pointer">
              <input
                type="checkbox"
                checked={restorePublish}
                onChange={(e) => setRestorePublish(e.target.checked)}
                className="accent-emerald-500"
              />
              Publish immediately to public catalog
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRestoreMovie(null)}
                className="rounded-lg bg-white/10 px-4 py-2 font-semibold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rBusy || !restoreEvidence.trim()}
                onClick={() => void handleConfirmRestore()}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2 font-semibold text-white"
              >
                {rBusy ? 'Restoring…' : 'Restore Content'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
