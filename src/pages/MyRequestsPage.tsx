import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowBigUp,
  Film,
  MessageSquareText,
  Plus,
  ThumbsUp,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  useCommunityRequests,
  useMyMovieRequests,
  useUserVotedRequestIds,
} from '../hooks/useCatalog';
import { cancelPendingRequest, toggleRequestVote } from '../services/requests';
import { formatFirestoreErrorMessage } from '../lib/firebase';
import { formatTimestamp } from '../utils/format';
import { PosterArtwork } from '../components/common/PosterArtwork';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { RequestProgressTrack, RequestStatusBadge } from '../components/requests/RequestStatusBadge';
import type { CommunityRequest, MovieRequest } from '../types';

export function MyRequestsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const { data: myRequests = [], isLoading: loadingMine } = useMyMovieRequests();
  const { data: communityRequests = [], isLoading: loadingCommunity } = useCommunityRequests();
  const { data: votedIds = [] } = useUserVotedRequestIds();

  const [tab, setTab] = useState<'mine' | 'community'>('mine');
  const [sortCommunity, setSortCommunity] = useState<'popular' | 'newest'>('popular');
  const [selectedRequest, setSelectedRequest] = useState<MovieRequest | null>(null);
  const [cancellingTarget, setCancellingTarget] = useState<MovieRequest | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [votingId, setVotingId] = useState<string | null>(null);

  const votedSet = useMemo(() => new Set(votedIds), [votedIds]);
  const liveVoteMap = useMemo(() => {
    const map = new Map<string, number>();
    communityRequests.forEach((c) => map.set(c.requestId, c.voteCount || 0));
    return map;
  }, [communityRequests]);

  const sortedCommunity = useMemo<CommunityRequest[]>(() => {
    const copy = [...communityRequests];
    if (sortCommunity === 'popular') {
      return copy.sort((a, b) => (b.voteCount || 0) - (a.voteCount || 0));
    }
    return copy.sort((a, b) => {
      const at = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      const bt = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      return bt - at;
    });
  }, [communityRequests, sortCommunity]);

  const handleConfirmCancel = async () => {
    if (!cancellingTarget || !user) return;
    setCancelling(true);
    try {
      await cancelPendingRequest(cancellingTarget.requestId, user.uid, cancellingTarget.title);
      void queryClient.invalidateQueries({ queryKey: ['myMovieRequests', user.uid] });
      void queryClient.invalidateQueries({ queryKey: ['communityRequests'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      showToast('Request cancelled', `"${cancellingTarget.title}" was cancelled.`, 'info');
      setCancellingTarget(null);
      if (selectedRequest?.requestId === cancellingTarget.requestId) {
        setSelectedRequest(null);
      }
    } catch (err) {
      showToast('Could not cancel', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setCancelling(false);
    }
  };

  const handleToggleVote = async (requestId: string) => {
    if (!user) return;
    setVotingId(requestId);
    try {
      const res = await toggleRequestVote(requestId, user.uid);
      void queryClient.invalidateQueries({ queryKey: ['communityRequests'] });
      void queryClient.invalidateQueries({ queryKey: ['requestVotes', user.uid] });
      showToast(res.voted ? 'Vote added' : 'Vote removed', undefined, 'success');
    } catch (err) {
      showToast('Voting failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setVotingId(null);
    }
  };

  return (
    <div className="min-h-screen max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">My Requests</h1>
          <p className="mt-1.5 text-sm text-[#A1A1B5]">
            Track your movie and web series requests or upvote community demand.
          </p>
        </div>

        <Link
          to="/request"
          className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-4 py-2.5 text-xs font-semibold text-white self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Request a Movie
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 border-b border-white/[0.06] pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('mine')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'mine' ? 'bg-[#8B5CF6] text-white' : 'bg-[#171724] text-[#A1A1B5] hover:text-white'
            }`}
          >
            My Requests ({myRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('community')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'community' ? 'bg-[#8B5CF6] text-white' : 'bg-[#171724] text-[#A1A1B5] hover:text-white'
            }`}
          >
            <ThumbsUp className="h-3.5 w-3.5" />
            Community Votes ({communityRequests.length})
          </button>
        </div>

        {tab === 'community' && (
          <select
            value={sortCommunity}
            onChange={(e) => setSortCommunity(e.target.value as 'popular' | 'newest')}
            className="rounded-lg bg-[#171724] border border-white/10 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#8B5CF6]"
          >
            <option value="popular">Sort: Most Voted</option>
            <option value="newest">Sort: Newest</option>
          </select>
        )}
      </div>

      {tab === 'mine' ? (
        loadingMine ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-36 rounded-2xl bg-[#11111A] animate-pulse" />
            ))}
          </div>
        ) : myRequests.length === 0 ? (
          <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] py-16 px-6 text-center">
            <Film className="h-10 w-10 text-[#707089] mx-auto mb-3" />
            <h2 className="font-display text-lg font-semibold text-white">No requests submitted yet</h2>
            <p className="mt-1.5 text-sm text-[#A1A1B5]">
              Request your favorite movies or web series and track admin updates here.
            </p>
            <Link
              to="/request"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2.5 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Request a Movie
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {myRequests.map((req) => {
              const votes = liveVoteMap.has(req.requestId) ? liveVoteMap.get(req.requestId)! : req.voteCount || 0;
              return (
                <article
                  key={req.requestId}
                  className="rounded-2xl bg-[#11111A] border border-white/[0.06] hover:border-white/15 transition-colors p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:gap-5"
                >
                  <div className="w-24 sm:w-28 aspect-[2/3] rounded-xl overflow-hidden bg-[#171724] shrink-0">
                    <PosterArtwork
                      src={req.posterURL}
                      alt={req.title}
                      title={req.title}
                      subtitle={req.language}
                      accentColor={req.contentType === 'movie' ? '#8B5CF6' : '#E50914'}
                    />
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[11px] font-medium text-[#8D8DA6] mb-1">
                            <span className="inline-flex items-center gap-1 uppercase tracking-wide">
                              {req.contentType === 'movie' ? <Film className="h-3 w-3" /> : <Tv className="h-3 w-3" />}
                              {req.contentType === 'movie' ? 'Movie' : 'Web Series'}
                            </span>
                            <span>·</span>
                            <span className="tabular-nums">{req.releaseYear}</span>
                            <span>·</span>
                            <span>{req.language}</span>
                            {req.genre && (
                              <>
                                <span>·</span>
                                <span>{req.genre}</span>
                              </>
                            )}
                          </div>
                          <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                            {req.title}
                          </h2>
                          <p className="text-xs text-[#707089] mt-0.5">
                            Requested on {formatTimestamp(req.createdAt)} · <span className="tabular-nums">{votes}</span> vote{votes === 1 ? '' : 's'}
                          </p>
                        </div>

                        <RequestStatusBadge status={req.status} />
                      </div>

                      <div className="mt-3.5 max-w-lg">
                        <RequestProgressTrack status={req.status} />
                      </div>

                      {req.adminResponse && (
                        <div className="mt-3 rounded-lg bg-[#8B5CF6]/10 border border-[#8B5CF6]/25 px-3.5 py-2 text-xs text-[#DDD6FE] flex items-start gap-2">
                          <MessageSquareText className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#C4B5FD]" />
                          <p className="leading-relaxed">
                            <span className="font-semibold text-white">Admin Response:</span> {req.adminResponse}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedRequest(req)}
                        className="rounded-lg bg-white/[0.06] hover:bg-white/[0.1] px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        View Details
                      </button>

                      {req.status === 'Added to OTT HUB' && req.linkedContentId && (
                        <Link
                          to={`/${req.contentType === 'movie' ? 'movies' : 'series'}/${req.linkedContentId}`}
                          className="rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 px-3.5 py-1.5 text-xs font-semibold text-emerald-300"
                        >
                          Watch Now
                        </Link>
                      )}

                      {req.status === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => setCancellingTarget(req)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914]/10 hover:bg-[#E50914]/20 border border-[#E50914]/25 px-3.5 py-1.5 text-xs font-semibold text-[#FCA5A5]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Cancel Request
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : loadingCommunity ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-[#11111A] animate-pulse" />
          ))}
        </div>
      ) : sortedCommunity.length === 0 ? (
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] py-16 text-center">
          <ThumbsUp className="h-10 w-10 text-[#707089] mx-auto mb-3" />
          <p className="text-sm text-[#A1A1B5]">No active community requests yet. Be the first to request a title!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedCommunity.map((req) => {
            const hasVoted = votedSet.has(req.requestId);
            const isClosed = req.status === 'Rejected' || req.status === 'Cancelled';
            const busy = votingId === req.requestId;
            return (
              <div
                key={req.requestId}
                className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-4 flex gap-3.5"
              >
                <div className="w-20 aspect-[2/3] rounded-lg overflow-hidden bg-[#171724] shrink-0">
                  <PosterArtwork
                    src={req.posterURL}
                    alt={req.title}
                    title={req.title}
                    accentColor={req.contentType === 'movie' ? '#8B5CF6' : '#E50914'}
                  />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#8D8DA6] font-medium">
                      {req.contentType === 'movie' ? 'Movie' : 'Web Series'} · {req.releaseYear}
                    </p>
                    <h3 className="font-display text-base font-bold text-white truncate mt-0.5">{req.title}</h3>
                    <p className="text-xs text-[#A1A1B5]">{req.language}{req.genre ? ` · ${req.genre}` : ''}</p>
                    <div className="mt-2">
                      <RequestStatusBadge status={req.status} />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {req.status === 'Added to OTT HUB' && req.linkedContentId ? (
                      <Link
                        to={`/${req.contentType === 'movie' ? 'movies' : 'series'}/${req.linkedContentId}`}
                        className="text-xs font-semibold text-emerald-400 hover:underline"
                      >
                        Watch Now →
                      </Link>
                    ) : (
                      <span className="text-xs text-[#8D8DA6] tabular-nums">
                        {req.voteCount || 0} vote{(req.voteCount || 0) === 1 ? '' : 's'}
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={busy || isClosed}
                      onClick={() => void handleToggleVote(req.requestId)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all disabled:opacity-45 ${
                        hasVoted
                          ? 'bg-[#E50914] border-[#E50914] text-white'
                          : 'bg-[#171724] border-white/10 text-[#D4D4E4] hover:border-[#8B5CF6] hover:text-white'
                      }`}
                    >
                      <ArrowBigUp className={`h-4 w-4 ${hasVoted ? 'fill-current' : ''}`} />
                      {hasVoted ? 'Voted' : 'Upvote'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Details Modal */}
      <AnimatePresence>
        {selectedRequest && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedRequest(null)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="relative w-full max-w-xl rounded-2xl bg-[#11111A] border border-white/10 p-6 max-h-[90vh] overflow-y-auto"
            >
              <button
                type="button"
                onClick={() => setSelectedRequest(null)}
                aria-label="Close"
                className="absolute top-4 right-4 p-1.5 rounded-lg text-[#8D8DA6] hover:text-white hover:bg-white/[0.06]"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="flex flex-col sm:flex-row gap-4 pr-6">
                <div className="w-28 aspect-[2/3] rounded-xl overflow-hidden bg-[#171724] shrink-0">
                  <PosterArtwork
                    src={selectedRequest.posterURL}
                    alt={selectedRequest.title}
                    title={selectedRequest.title}
                  />
                </div>
                <div className="space-y-2 min-w-0">
                  <RequestStatusBadge status={selectedRequest.status} />
                  <h2 className="font-display text-2xl font-bold text-white">{selectedRequest.title}</h2>
                  <p className="text-xs text-[#A1A1B5]">
                    {selectedRequest.contentType === 'movie' ? 'Movie' : 'Web Series'} · {selectedRequest.releaseYear} · {selectedRequest.language}
                    {selectedRequest.genre ? ` · ${selectedRequest.genre}` : ''}
                  </p>
                  <p className="text-xs text-[#707089]">
                    Requested {formatTimestamp(selectedRequest.createdAt)}
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <RequestProgressTrack status={selectedRequest.status} />

                {selectedRequest.description && (
                  <div>
                    <p className="text-xs font-semibold text-[#8D8DA6] mb-1">Description</p>
                    <p className="text-sm text-[#D4D4E4] leading-relaxed">{selectedRequest.description}</p>
                  </div>
                )}

                {selectedRequest.additionalNotes && (
                  <div>
                    <p className="text-xs font-semibold text-[#8D8DA6] mb-1">Your Notes</p>
                    <p className="text-sm text-[#A1A1B5]">{selectedRequest.additionalNotes}</p>
                  </div>
                )}

                {selectedRequest.adminResponse && (
                  <div className="rounded-xl bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 p-3.5">
                    <p className="text-xs font-semibold text-[#C4B5FD] mb-1">Admin Response</p>
                    <p className="text-sm text-white">{selectedRequest.adminResponse}</p>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(cancellingTarget)}
        title="Cancel Pending Request?"
        description={`Are you sure you want to cancel your request for "${cancellingTarget?.title}"?`}
        confirmLabel="Cancel Request"
        destructive
        busy={cancelling}
        onConfirm={() => void handleConfirmCancel()}
        onCancel={() => !cancelling && setCancellingTarget(null)}
      />
    </div>
  );
}
