import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  EyeOff,
  Flag,
  RotateCcw,
  Search,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  logSuperAdminAction,
  moderateReview,
  resolveReport,
} from '../../services/admin';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { formatTimestamp } from '../../utils/format';
import type { ContentReport, ReviewItem } from '../../types';

interface AdminReviewsTabProps {
  reviews: ReviewItem[];
  reports: ContentReport[];
  onRefresh: () => void;
}

export function AdminReviewsTab({ reviews, reports, onRefresh }: AdminReviewsTabProps) {
  const { user, adminRole } = useAuth();
  const { showToast } = useToast();

  const [subTab, setSubTab] = useState<'reviews' | 'reports'>('reviews');
  const [search, setSearch] = useState('');
  const [reportFilter, setReportFilter] = useState<'all' | 'pending' | 'resolved' | 'rejected'>('all');
  const [busy, setBusy] = useState(false);

  const filteredReviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter(
      (r) =>
        !q ||
        (r.contentTitle || '').toLowerCase().includes(q) ||
        (r.userName || '').toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q)
    );
  }, [reviews, search]);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (reportFilter !== 'all' && r.status !== reportFilter) return false;
      if (q && !(r.targetLabel || '').toLowerCase().includes(q) && !r.reason.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [reports, reportFilter, search]);

  const handleModerate = async (review: ReviewItem, next: 'visible' | 'hidden' | 'removed') => {
    if (!user) return;
    setBusy(true);
    try {
      await moderateReview(
        review.id,
        next,
        next === 'visible' ? 'Restored by moderator' : `Moderated (${next})`,
        user.uid
      );
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'MODERATOR',
        action: `Review ${next}`,
        targetType: 'review',
        targetId: review.id,
        details: `${review.contentTitle || review.contentId} — rating preserved`,
      });
      onRefresh();
      showToast(`Review ${next}`, 'Genuine user rating was preserved unchanged.', 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveReport = async (report: ContentReport, next: 'resolved' | 'rejected') => {
    if (!user) return;
    setBusy(true);
    try {
      await resolveReport(report.id, next, `Marked ${next} by ${user.email || 'moderator'}`, user.uid);
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'MODERATOR',
        action: `Report ${next}`,
        targetType: 'contentReport',
        targetId: report.id,
        details: `${report.category}: ${report.reason.slice(0, 80)}`,
      });
      onRefresh();
      showToast(`Report ${next}`, report.category, 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl bg-[#11111A] border border-white/[0.06] p-1">
          <button
            type="button"
            onClick={() => setSubTab('reviews')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
              subTab === 'reviews' ? 'bg-[#E50914] text-white' : 'text-[#A1A1B5] hover:text-white'
            }`}
          >
            <Star className="h-3.5 w-3.5" /> Reviews ({reviews.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('reports')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
              subTab === 'reports' ? 'bg-[#E50914] text-white' : 'text-[#A1A1B5] hover:text-white'
            }`}
          >
            <Flag className="h-3.5 w-3.5" /> Reports ({reports.filter((r) => r.status === 'pending').length} pending)
          </button>
        </div>

        <div className="flex gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#707089] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className="rounded-lg bg-[#11111A] border border-white/10 pl-8 pr-3 py-1.5 text-xs text-white"
            />
          </div>
          {subTab === 'reports' && (
            <select
              value={reportFilter}
              onChange={(e) => setReportFilter(e.target.value as typeof reportFilter)}
              className="rounded-lg bg-[#11111A] border border-white/10 px-3 py-1.5 text-xs text-white"
            >
              <option value="all">All</option>
              <option value="pending">Pending</option>
              <option value="resolved">Resolved</option>
              <option value="rejected">Rejected</option>
            </select>
          )}
        </div>
      </div>

      {subTab === 'reviews' ? (
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] divide-y divide-white/[0.05]">
          {filteredReviews.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#8D8DA6]">No user reviews submitted yet.</p>
          ) : (
            filteredReviews.map((r) => (
              <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 text-xs">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">{r.userName || 'Viewer'}</span>
                    <span className="text-[#707089]">on {r.contentTitle || r.contentId}</span>
                    <span className="inline-flex items-center gap-0.5 text-[#F59E0B] font-semibold">
                      <Star className="h-3 w-3 fill-current" /> {r.rating}/5
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize ${r.moderationStatus === 'visible' ? 'bg-emerald-500/15 text-emerald-300' : r.moderationStatus === 'hidden' ? 'bg-amber-500/15 text-amber-300' : 'bg-[#E50914]/15 text-[#FCA5A5]'}`}>
                      {r.moderationStatus}
                    </span>
                  </div>
                  <p className="text-[#D4D4E4] leading-relaxed">{r.comment}</p>
                  <p className="text-[11px] text-[#707089]">{formatTimestamp(r.createdAt)}{r.moderationNote ? ` · ${r.moderationNote}` : ''}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {r.moderationStatus !== 'visible' && (
                    <button type="button" disabled={busy} onClick={() => void handleModerate(r, 'visible')} className="inline-flex items-center gap-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1.5 text-emerald-300">
                      <RotateCcw className="h-3.5 w-3.5" /> Restore
                    </button>
                  )}
                  {r.moderationStatus !== 'hidden' && (
                    <button type="button" disabled={busy} onClick={() => void handleModerate(r, 'hidden')} className="inline-flex items-center gap-1 rounded bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1.5 text-amber-300">
                      <EyeOff className="h-3.5 w-3.5" /> Hide
                    </button>
                  )}
                  {r.moderationStatus !== 'removed' && (
                    <button type="button" disabled={busy} onClick={() => void handleModerate(r, 'removed')} className="inline-flex items-center gap-1 rounded bg-[#E50914]/15 hover:bg-[#E50914]/25 px-2.5 py-1.5 text-[#FCA5A5]">
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] divide-y divide-white/[0.05]">
          {filteredReports.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#8D8DA6]">No moderation reports found.</p>
          ) : (
            filteredReports.map((rep) => (
              <div key={rep.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 text-xs">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="uppercase text-[10px] font-semibold px-2 py-0.5 rounded bg-[#E50914]/15 text-[#FCA5A5]">{rep.category}</span>
                    <span className="font-semibold text-white">{rep.targetLabel || `${rep.targetType} ${rep.targetId}`}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize ${rep.status === 'pending' ? 'bg-amber-500/15 text-amber-300' : rep.status === 'resolved' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-[#A1A1B5]'}`}>
                      {rep.status}
                    </span>
                  </div>
                  <p className="text-[#D4D4E4]">{rep.reason}</p>
                  <p className="text-[11px] text-[#707089]">Reported by {rep.reporterEmail || rep.reporterUid} · {formatTimestamp(rep.createdAt)}</p>
                </div>
                {rep.status === 'pending' && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button type="button" disabled={busy} onClick={() => void handleResolveReport(rep, 'resolved')} className="inline-flex items-center gap-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1.5 text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Resolve
                    </button>
                    <button type="button" disabled={busy} onClick={() => void handleResolveReport(rep, 'rejected')} className="inline-flex items-center gap-1 rounded bg-white/10 hover:bg-white/15 px-2.5 py-1.5 text-[#D4D4E4]">
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
