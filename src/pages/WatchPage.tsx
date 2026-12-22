import { useEffect, useMemo, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Share2 } from 'lucide-react';
import {
  fetchEpisodeById,
  fetchEpisodesBySeries,
  fetchMovieById,
  fetchSeriesById,
  incrementMovieViews,
  incrementSeriesViews,
  recordWatchHistory,
  upsertWatchProgress,
} from '../services/firestore';
import { useMovies, useMyList, usePlatformSettings, useSeries, useWatchProgress } from '../hooks/useCatalog';
import { useAuth } from '../contexts/AuthContext';
import { useDownloads } from '../contexts/DownloadContext';
import { useShare } from '../contexts/ShareContext';
import { AuthorizedPlayer } from '../components/player/AuthorizedPlayer';
import { FreePreviewGuard } from '../components/player/FreePreviewGuard';
import { CopyrightNotice } from '../components/common/CopyrightNotice';
import { MediaCard, type MediaCardItem } from '../components/cards/MediaCard';
import { isMoviePubliclyStreamable } from '../services/legal';
import { movieToCard, seriesToCard } from '../utils/media';
import type { StreamingSource } from '../types';

export function WatchPage({ mode }: { mode: 'movie' | 'episode' }) {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: settings } = usePlatformSettings();
  const { data: progressList = [] } = useWatchProgress();
  const { data: allMovies = [] } = useMovies();
  const { data: allSeries = [] } = useSeries();
  const { data: myList = [] } = useMyList();
  const { enqueueDownload } = useDownloads();
  const { openShare } = useShare();
  const viewedRef = useRef<string>('');

  const { data: movie, isLoading: loadingMovie, error: movieError } = useQuery({
    queryKey: ['movie', id],
    queryFn: () => fetchMovieById(id),
    enabled: mode === 'movie' && Boolean(id),
  });

  const { data: episode, isLoading: loadingEp } = useQuery({
    queryKey: ['episode', id],
    queryFn: () => fetchEpisodeById(id),
    enabled: mode === 'episode' && Boolean(id),
  });

  const { data: parentSeries } = useQuery({
    queryKey: ['series', episode?.seriesId],
    queryFn: () => fetchSeriesById(episode!.seriesId),
    enabled: mode === 'episode' && Boolean(episode?.seriesId),
  });

  const { data: seriesEpisodes = [] } = useQuery({
    queryKey: ['episodes', episode?.seriesId],
    queryFn: () => fetchEpisodesBySeries(episode!.seriesId, false),
    enabled: mode === 'episode' && Boolean(episode?.seriesId),
  });

  const title = mode === 'movie' ? movie?.title || '' : episode ? `${parentSeries?.title || 'Series'} — S${episode.seasonNumber}E${episode.episodeNumber}: ${episode.title}` : '';
  const description = mode === 'movie' ? movie?.description : episode?.description;
  const posterUrl = mode === 'movie' ? movie?.bannerUrl || movie?.posterUrl : episode?.thumbnailUrl || parentSeries?.bannerUrl;

  const sources = useMemo<StreamingSource[]>(() => {
    const raw = mode === 'movie' ? movie : episode;
    if (!raw) return [];
    if (raw.streamingSources && raw.streamingSources.length > 0) return raw.streamingSources;
    if (raw.embedUrl) {
      const isDirect = /\.(mp4|webm|m4v)(\?|$)/i.test(raw.embedUrl);
      return [
        {
          id: 'primary',
          label: isDirect ? 'Primary Direct Stream' : 'Primary Authorized Embed',
          type: isDirect ? 'html5' : 'iframe',
          url: raw.embedUrl,
        },
      ];
    }
    return [];
  }, [mode, movie, episode]);

  const savedProgress = useMemo(
    () => progressList.find((p) => p.itemId === id),
    [progressList, id]
  );

  const movieBlocked =
    mode === 'movie' && !loadingMovie && (Boolean(movieError) || !movie || !isMoviePubliclyStreamable(movie));

  // Record view & watch history once per opened title
  useEffect(() => {
    if (!user?.uid || !id || viewedRef.current === id) return;
    if (mode === 'movie' && movie && isMoviePubliclyStreamable(movie)) {
      viewedRef.current = id;
      void incrementMovieViews(movie.id);
      void recordWatchHistory({
        userId: user.uid,
        itemId: movie.id,
        itemType: 'movie',
        title: movie.title,
        subtitle: `${movie.year} · ${movie.language}`,
        posterUrl: movie.posterUrl || movie.bannerUrl || '',
      }).then(() => queryClient.invalidateQueries({ queryKey: ['watchHistory', user.uid] }));
    } else if (mode === 'episode' && episode) {
      viewedRef.current = id;
      void incrementSeriesViews(episode.seriesId);
      void recordWatchHistory({
        userId: user.uid,
        itemId: episode.id,
        itemType: 'episode',
        seriesId: episode.seriesId,
        title: parentSeries ? `${parentSeries.title} — ${episode.title}` : episode.title,
        subtitle: `Season ${episode.seasonNumber} · Episode ${episode.episodeNumber}`,
        posterUrl: episode.thumbnailUrl || parentSeries?.posterUrl || '',
      }).then(() => queryClient.invalidateQueries({ queryKey: ['watchHistory', user.uid] }));
    }
  }, [user?.uid, id, mode, movie, episode, parentSeries, queryClient]);

  const handleProgress = (currentSec: number, durationSec: number) => {
    if (!user?.uid || !durationSec) return;
    const pct = (currentSec / durationSec) * 100;
    void upsertWatchProgress({
      userId: user.uid,
      itemId: id,
      itemType: mode,
      seriesId: mode === 'episode' ? episode?.seriesId : undefined,
      title: mode === 'movie' ? movie?.title || 'Movie' : parentSeries?.title || episode?.title || 'Episode',
      subtitle: mode === 'episode' && episode ? `S${episode.seasonNumber} E${episode.episodeNumber} · ${episode.title}` : movie?.language,
      posterUrl: posterUrl || '',
      progressSeconds: Math.round(currentSec),
      durationSeconds: Math.round(durationSec),
      progressPercent: pct,
    }).then(() => queryClient.invalidateQueries({ queryKey: ['watchProgress', user.uid] }));
  };

  const epIndex = mode === 'episode' ? seriesEpisodes.findIndex((e) => e.id === id) : -1;
  const prevEp = epIndex > 0 ? seriesEpisodes[epIndex - 1] : null;
  const nextEp = epIndex >= 0 && epIndex < seriesEpisodes.length - 1 ? seriesEpisodes[epIndex + 1] : null;

  const isLoading = mode === 'movie' ? loadingMovie : loadingEp;
  const backHref = mode === 'movie' ? `/movies/${id}` : episode ? `/series/${episode.seriesId}` : '/series';
  const dlSources = mode === 'movie' ? (movie?.downloadAllowed ? movie.downloadSources || [] : []) : episode?.downloadAllowed ? episode.downloadSources || [] : [];
  const firstDownload = dlSources.find((d) => d.authorized && d.url);

  const savedIds = useMemo(() => new Set(myList.map((i) => i.itemId)), [myList]);

  const recommendations = useMemo<MediaCardItem[]>(() => {
    const activeLang = ((mode === 'movie' ? movie?.language : parentSeries?.language) || '').toLowerCase();
    const activeGenres = new Set(
      (mode === 'movie' ? movie?.genres || [] : parentSeries?.genres || []).map((g) => g.toLowerCase())
    );
    const excludeId = mode === 'movie' ? id : episode?.seriesId || '';

    const scored: Array<{ card: MediaCardItem; score: number }> = [];

    for (const m of allMovies) {
      if (m.id === excludeId) continue;
      let score = m.views || 0;
      if (activeLang && m.language.toLowerCase() === activeLang) score += 50000;
      if (m.genres.some((g) => activeGenres.has(g.toLowerCase()))) score += 30000;
      scored.push({
        score,
        card: movieToCard(m),
      });
    }

    for (const s of allSeries) {
      if (s.id === excludeId) continue;
      let score = s.views || 0;
      if (activeLang && s.language.toLowerCase() === activeLang) score += 50000;
      if (s.genres.some((g) => activeGenres.has(g.toLowerCase()))) score += 30000;
      scored.push({
        score,
        card: seriesToCard(s),
      });
    }

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((x) => x.card);
  }, [allMovies, allSeries, mode, id, movie, episode?.seriesId, parentSeries]);

  return (
    <div className="min-h-screen bg-[#09090F] pt-20 pb-20">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <Link
            to={backHref}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#A1A1B5] hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> Back to details
          </Link>

          <div className="flex items-center gap-2">
            {(mode === 'movie' ? movie : parentSeries) && (
              <button
                type="button"
                onClick={() => {
                  if (mode === 'movie' && movie) {
                    openShare({
                      id: movie.id,
                      kind: 'movie',
                      title: movie.title,
                      year: movie.year,
                      language: movie.language,
                      posterUrl: movie.posterUrl || movie.bannerUrl,
                    });
                  } else if (mode === 'episode' && episode && parentSeries) {
                    openShare({
                      id: parentSeries.id,
                      kind: 'series',
                      title: parentSeries.title,
                      year: parentSeries.year,
                      language: parentSeries.language,
                      posterUrl: episode.thumbnailUrl || parentSeries.posterUrl || parentSeries.bannerUrl,
                      episodeLabel: `S${episode.seasonNumber} E${episode.episodeNumber}: ${episode.title}`,
                      episodeId: episode.id,
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/18 border border-white/10 px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share
              </button>
            )}

            {firstDownload && (
              <button
                type="button"
                onClick={() =>
                  enqueueDownload({
                    itemId: id,
                    title: title || 'Media',
                    thumbnailUrl: posterUrl,
                    quality: firstDownload.quality,
                    sourceUrl: firstDownload.url,
                    fileSizeBytes: firstDownload.fileSizeBytes,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 px-3.5 py-2 text-xs font-semibold text-[#C4B5FD]"
              >
                <Download className="h-3.5 w-3.5" />
                Download ({firstDownload.quality})
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="aspect-video w-full rounded-2xl bg-[#11111A] animate-pulse" />
        ) : movieBlocked ? (
          <div className="rounded-2xl border border-[#E50914]/35 bg-[#11111A] px-6 py-16 text-center space-y-4">
            <h1 className="font-display text-2xl font-bold text-white">Playback Unavailable</h1>
            <p className="text-sm text-[#A1A1B5] max-w-md mx-auto">
              This content is currently disabled, removed, or restricted pending copyright and
              rights verification.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link to="/movies" className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white">
                Browse Movies
              </Link>
              <Link to="/copyright" className="rounded-lg bg-white/10 hover:bg-white/15 px-4 py-2.5 text-sm font-medium text-white">
                Copyright Policy
              </Link>
            </div>
          </div>
        ) : (
          <>
            <FreePreviewGuard contentId={id} contentType={mode} contentTitle={title}>
              <AuthorizedPlayer
                title={title}
                sources={sources}
                approvedDomains={settings?.approvedEmbedDomains || []}
                posterUrl={posterUrl}
                initialTimeSeconds={savedProgress?.progressSeconds || 0}
                onProgress={handleProgress}
              />
            </FreePreviewGuard>

            <div className="mt-6 flex flex-col md:flex-row md:items-start justify-between gap-6">
              <div className="max-w-3xl">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{title || 'Playback'}</h1>
                {description && (
                  <p className="mt-2.5 text-sm text-[#A1A1B5] leading-relaxed">{description}</p>
                )}
              </div>

              {mode === 'episode' && (prevEp || nextEp) && (
                <div className="flex items-center gap-2.5 shrink-0">
                  {prevEp && (
                    <Link
                      to={`/watch/episode/${prevEp.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#141420] hover:bg-[#1E1E2E] border border-white/10 px-4 py-2 text-xs font-semibold text-white"
                    >
                      <ChevronLeft className="h-4 w-4" /> Prev Episode
                    </Link>
                  )}
                  {nextEp && (
                    <Link
                      to={`/watch/episode/${nextEp.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-4 py-2 text-xs font-semibold text-white"
                    >
                      Next Episode <ChevronRight className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6">
              <CopyrightNotice variant="compact" />
            </div>

            {mode === 'episode' && seriesEpisodes.length > 1 && (
              <section className="mt-10 pt-8 border-t border-white/[0.06]">
                <h2 className="font-display text-lg sm:text-xl font-semibold text-white mb-4">
                  Episodes in {parentSeries?.title || 'this Series'}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {seriesEpisodes.map((ep) => {
                    const isCurrent = ep.id === id;
                    return (
                      <Link
                        key={ep.id}
                        to={`/watch/episode/${ep.id}`}
                        className={`rounded-xl border p-3.5 transition-colors flex items-center justify-between gap-3 ${
                          isCurrent
                            ? 'bg-[#8B5CF6]/15 border-[#8B5CF6]/50 text-white'
                            : 'bg-[#11111A] border-white/[0.06] hover:border-white/15 text-[#D4D4E4]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs text-[#8D8DA6] tabular-nums">
                            S{ep.seasonNumber} E{ep.episodeNumber}
                            {ep.duration ? ` · ${ep.duration}` : ''}
                          </p>
                          <p className="text-sm font-medium truncate mt-0.5">{ep.title}</p>
                        </div>
                        {isCurrent && (
                          <span className="text-[11px] font-medium text-[#C4B5FD] shrink-0">Playing</span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {recommendations.length > 0 && (
              <section className="mt-10 pt-8 border-t border-white/[0.06]">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
                    Recommended for You
                  </h2>
                  <Link
                    to="/movies"
                    className="text-xs font-medium text-[#A1A1B5] hover:text-white transition-colors"
                  >
                    Browse all
                  </Link>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-4">
                  {recommendations.map((item) => (
                    <MediaCard
                      key={`${item.kind}_${item.id}`}
                      item={item}
                      isSaved={savedIds.has(item.id)}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
