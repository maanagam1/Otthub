import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowBigUp,
  Film,
  Plus,
  Search,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import {
  deleteMovieRequestAdmin,
  fetchAllMovieRequestsAdmin,
  updateMovieRequestAdmin,
} from '../../services/requests';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { formatTimestamp } from '../../utils/format';
import { PosterArtwork } from '../common/PosterArtwork';
import { UserAvatar } from '../common/UserAvatar';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { RequestStatusBadge } from '../requests/RequestStatusBadge';
import type { Movie, MovieRequest, RequestStatus, Series } from '../../types';

const STATUS_OPTIONS: RequestStatus[] = [
  'Pending',
  'Under Review',
  'Approved',
  'Rejected',
  'Added to OTT HUB',
  'Cancelled',
];

interface AdminRequestsTabProps {
  movies: Movie[];
  series: Series[];
  onCreateMovieFromRequest?: (req: MovieRequest) => void;
}

export function AdminRequestsTab({ movies, series, onCreateMovieFromRequest }: AdminRequestsTabProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['admin-requests'],
    queryFn: () => fetchAllMovieRequestsAdmin(200),
  });

  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | RequestStatus>('All');
  const [langFilter, setLangFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'date' | 'popularity'>('date');

  const [selected, setSelected] = useState<MovieRequest | null>(null);
  const [draftStatus, setDraftStatus] = useState<RequestStatus>('Pending');
  const [draftResponse, setDraftResponse] = useState('');
  const [draftLinkedId, setDraftLinkedId] = useState('');
  const [notifyUser, setNotifyUser] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deletingTarget, setDeletingTarget] = useState<MovieRequest | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [zoomPoster, setZoomPoster] = useState<string | null>(null);

  const languages = useMemo(() => {
    const set = new Set<string>();
    requests.forEach((r) => {
      if (r.language) set.add(r.language);
    });
    return Array.from(set).sort();
  }, [requests]);

  const stats = useMemo(() => {
    return {
      total: requests.length,
      pending: requests.filter((r) => r.status === 'Pending').length,
      underReview: requests.filter((r) => r.status === 'Under Review').length,
      approved: requests.filter((r) => r.status === 'Approved').length,
      rejected: requests.filter((r) => r.status === 'Rejected').length,
      added: requests.filter((r) => r.status === 'Added to OTT HUB').length,
    };
  }, [requests]);

  const topRequestedData = useMemo(() => {
    return [...requests]
      .filter((r) => r.status !== 'Cancelled')
      .sort((a, b) => (b.voteCount || 0) - (a.voteCount || 0))
      .slice(0, 6)
      .map((r) => ({
        name: r.title.length > 14 ? `${r.title.slice(0, 14)}…` : r.title,
        votes: r.voteCount || 0,
      }));
  }, [requests]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return requests
      .filter((r) => {
        if (statusFilter !== 'All' && r.status !== statusFilter) return false;
        if (langFilter !== 'All' && r.language !== langFilter) return false;
        if (q && !r.title.toLowerCase().includes(q) && !(r.userName || '').toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'popularity') return (b.voteCount || 0) - (a.voteCount || 0);
        const at = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        const bt = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        return bt - at;
      });
  }, [requests, searchText, statusFilter, langFilter, sortBy]);

  const openEditor = (req: MovieRequest) => {
    setSelected(req);
    setDraftStatus(req.status);
    setDraftResponse(req.adminResponse || '');
    setDraftLinkedId(req.linkedContentId || '');
    setNotifyUser(true);
  };

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-requests'] });
    void queryClient.invalidateQueries({ queryKey: ['communityRequests'] });
    void queryClient.invalidateQueries({ queryKey: ['myMovieRequests'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-logs'] });
  };

  const handleSave = async () => {
    if (!selected || !user) return;
    setSaving(true);
    try {
      await updateMovieRequestAdmin({
        request: selected,
        status: draftStatus,
        adminResponse: draftResponse,
        linkedContentId: draftLinkedId,
        adminUid: user.uid,
        adminEmail: user.email || '',
        notifyUser,
      });
      refresh();
      showToast('Request updated', `${selected.title} → ${draftStatus}`, 'success');
      setSelected(null);
    } catch (err) {
      showToast('Update failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingTarget || !user) return;
    setDeleting(true);
    try {
      await deleteMovieRequestAdmin(deletingTarget, user.uid, user.email || '');
      refresh();
      showToast('Request deleted', deletingTarget.title, 'info');
      setDeletingTarget(null);
      if (selected?.requestId === deletingTarget.requestId) setSelected(null);
    } catch (err) {
      showToast('Delete failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const linkableCatalog = selected?.contentType === 'series' ? series : movies;

  return (
    <div className="space-y-6">
      {/* Analytics KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: 'Total Requests', value: stats.total, color: 'text-white' },
          { label: 'Pending', value: stats.pending, color: 'text-amber-300' },
          { label: 'Under Review', value: stats.underReview, color: 'text-sky-300' },
          { label: 'Approved', value: stats.approved, color: 'text-[#C4B5FD]' },
          { label: 'Rejected', value: stats.rejected, color: 'text-[#FCA5A5]' },
          { label: 'Added to OTT HUB', value: stats.added, color: 'text-emerald-300' },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl bg-[#11111A] border border-white/[0.06] p-4">
            <p className="text-[11px] text-[#8D8DA6]">{kpi.label}</p>
            <p className={`mt-1 font-display text-2xl font-bold tabular-nums ${kpi.color}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Most Requested Chart */}
      {topRequestedData.some((d) => d.votes > 0) && (
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5">
          <h3 className="font-display text-base font-semibold text-white mb-3">Most Requested Titles (by Community Votes)</h3>
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topRequestedData}>
                <XAxis dataKey="name" tick={{ fill: '#8D8DA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#8D8DA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: '#171724', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="votes" fill="#E50914" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-[#707089] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search by movie/series or user name..."
            className="w-full rounded-lg bg-[#171724] border border-white/10 pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-[#8B5CF6]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'All' | RequestStatus)}
          className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white"
        >
          <option value="All">All Statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={langFilter}
          onChange={(e) => setLangFilter(e.target.value)}
          className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white"
        >
          <option value="All">All Languages</option>
          {languages.map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'date' | 'popularity')}
          className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white"
        >
          <option value="date">Sort: Request Date</option>
          <option value="popularity">Sort: Popularity (Votes)</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/[0.03] text-[#8D8DA6] border-b border-white/[0.06]">
              <tr>
                <th className="py-3 px-4 font-medium">Requested Title</th>
                <th className="py-3 px-4 font-medium">Requested By</th>
                <th className="py-3 px-4 font-medium">Language</th>
                <th className="py-3 px-4 font-medium">Votes</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {isLoading ? (
                <tr><td colSpan={7} className="py-12 text-center text-[#8D8DA6]">Loading movie requests...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="py-12 text-center text-[#8D8DA6]">No matching requests found.</td></tr>
              ) : (
                filtered.map((req) => (
                  <tr key={req.requestId} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => req.posterURL && setZoomPoster(req.posterURL)}
                          className="w-10 aspect-[2/3] rounded overflow-hidden bg-[#171724] shrink-0"
                        >
                          <PosterArtwork src={req.posterURL} alt={req.title} title={req.title} />
                        </button>
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate max-w-[200px]">{req.title}</p>
                          <p className="text-[#8D8DA6] flex items-center gap-1">
                            {req.contentType === 'movie' ? <Film className="h-3 w-3" /> : <Tv className="h-3 w-3" />}
                            {req.contentType === 'movie' ? 'Movie' : 'Series'} · {req.releaseYear}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <UserAvatar src={req.userPhotoURL} name={req.userName || 'User'} size="xs" />
                        <span className="text-[#D4D4E4] truncate max-w-[130px]">{req.userName || 'Viewer'}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#A1A1B5]">{req.language}</td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 text-white font-semibold tabular-nums">
                        <ArrowBigUp className="h-3.5 w-3.5 text-[#E50914]" />
                        {req.voteCount || 0}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <RequestStatusBadge status={req.status} />
                    </td>
                    <td className="py-3 px-4 text-[#8D8DA6] whitespace-nowrap">{formatTimestamp(req.createdAt)}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditor(req)}
                          className="rounded-lg bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/35 px-3 py-1.5 font-semibold text-[#DDD6FE]"
                        >
                          Manage
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTarget(req)}
                          aria-label="Delete request"
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-[#E50914]/20 text-[#FCA5A5]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manage Request Modal */}
      <AnimatePresence>
        {selected && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !saving && setSelected(null)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="relative w-full max-w-2xl rounded-2xl bg-[#11111A] border border-white/10 p-6 max-h-[92vh] overflow-y-auto space-y-5"
            >
              <button
                type="button"
                disabled={saving}
                onClick={() => setSelected(null)}
                aria-label="Close"
                className="absolute top-4 right-4 p-1.5 rounded-lg text-[#8D8DA6] hover:text-white hover:bg-white/[0.06]"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="flex flex-col sm:flex-row gap-4 pr-8">
                <button
                  type="button"
                  onClick={() => selected.posterURL && setZoomPoster(selected.posterURL)}
                  className="w-28 aspect-[2/3] rounded-xl overflow-hidden bg-[#171724] shrink-0"
                >
                  <PosterArtwork src={selected.posterURL} alt={selected.title} title={selected.title} />
                </button>
                <div className="space-y-1.5 min-w-0">
                  <RequestStatusBadge status={selected.status} />
                  <h3 className="font-display text-2xl font-bold text-white">{selected.title}</h3>
                  <p className="text-xs text-[#A1A1B5]">
                    {selected.contentType === 'movie' ? 'Movie' : 'Web Series'} · {selected.releaseYear} · {selected.language}
                    {selected.genre ? ` · ${selected.genre}` : ''}
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <UserAvatar src={selected.userPhotoURL} name={selected.userName || 'User'} size="xs" />
                    <span className="text-xs text-[#D4D4E4]">{selected.userName || 'Viewer'}</span>
                    <span className="text-[11px] text-[#707089] font-mono">({selected.userId.slice(0, 10)}…)</span>
                  </div>
                  <p className="text-xs text-[#8D8DA6] tabular-nums">
                    Community Votes: <span className="text-white font-semibold">{selected.voteCount || 0}</span>
                  </p>
                </div>
              </div>

              {(selected.description || selected.additionalNotes) && (
                <div className="rounded-xl bg-[#171724] border border-white/[0.06] p-3.5 space-y-2 text-xs">
                  {selected.description && (
                    <div>
                      <p className="text-[#8D8DA6] font-semibold">Description</p>
                      <p className="text-[#D4D4E4] mt-0.5 leading-relaxed">{selected.description}</p>
                    </div>
                  )}
                  {selected.additionalNotes && (
                    <div>
                      <p className="text-[#8D8DA6] font-semibold">User Notes</p>
                      <p className="text-[#A1A1B5] mt-0.5">{selected.additionalNotes}</p>
                    </div>
                  )}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#A1A1B5] mb-1.5">Update Status</label>
                  <select
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value as RequestStatus)}
                    className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-[#A1A1B5] mb-1.5">
                    Link to Existing {selected.contentType === 'movie' ? 'Movie' : 'Series'} (Optional)
                  </label>
                  <select
                    value={draftLinkedId}
                    onChange={(e) => setDraftLinkedId(e.target.value)}
                    className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
                  >
                    <option value="">None linked</option>
                    {linkableCatalog.map((item) => (
                      <option key={item.id} value={item.id}>{item.title} ({item.year})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#A1A1B5] mb-1.5">Admin Response (Visible to Requester)</label>
                <textarea
                  rows={3}
                  maxLength={800}
                  value={draftResponse}
                  onChange={(e) => setDraftResponse(e.target.value)}
                  placeholder="Share status details, ETA, or reason..."
                  className="w-full rounded-lg bg-[#171724] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#D4D4E4] cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyUser}
                  onChange={(e) => setNotifyUser(e.target.checked)}
                  className="h-4 w-4 accent-[#8B5CF6]"
                />
                Send an automatic status notification to the requester
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDraftStatus('Under Review')}
                    className="rounded-lg bg-sky-500/15 hover:bg-sky-500/25 px-3 py-1.5 text-xs font-semibold text-sky-300"
                  >
                    Under Review
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftStatus('Approved')}
                    className="rounded-lg bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/30 px-3 py-1.5 text-xs font-semibold text-[#DDD6FE]"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftStatus('Rejected')}
                    className="rounded-lg bg-[#E50914]/15 hover:bg-[#E50914]/25 px-3 py-1.5 text-xs font-semibold text-[#FCA5A5]"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftStatus('Added to OTT HUB')}
                    className="rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-1.5 text-xs font-semibold text-emerald-300"
                  >
                    Mark Added
                  </button>
                  {onCreateMovieFromRequest && selected.contentType === 'movie' && selected.status !== 'Cancelled' && (
                    <button
                      type="button"
                      onClick={() => {
                        onCreateMovieFromRequest(selected);
                        setSelected(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create Movie
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Decision'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Poster Zoom Modal */}
      <AnimatePresence>
        {zoomPoster && (
          <div
            onClick={() => setZoomPoster(null)}
            className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-sm flex items-center justify-center p-6 cursor-zoom-out"
          >
            <img src={zoomPoster} alt="Requested poster" className="max-h-[85vh] max-w-full rounded-xl shadow-2xl" />
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title="Delete Movie Request?"
        description={`Permanently delete "${deletingTarget?.title}" and any uploaded poster? This action cannot be undone.`}
        confirmLabel="Delete Request"
        destructive
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => !deleting && setDeletingTarget(null)}
      />
    </div>
  );
}
