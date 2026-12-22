import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, Check, Download, Eye, Film, MessageCircle, Play, Share2, ShieldCheck, Star, X } from 'lucide-react';
import { fetchMovieById } from '../services/firestore';
import { useMovies, useMyList, usePlatformSettings, useToggleMyList } from '../hooks/useCatalog';
import { useAuth } from '../contexts/AuthContext';
import { useDownloads } from '../contexts/DownloadContext';
import { useShare } from '../contexts/ShareContext';
import { useToast } from '../contexts/ToastContext';
import { openWhatsAppShare } from '../utils/share';
import { PosterArtwork } from '../components/common/PosterArtwork';
import { CarouselRow } from '../components/cards/CarouselRow';
import { AuthorizedPlayer } from '../components/player/AuthorizedPlayer';
import { CopyrightNotice } from '../components/common/CopyrightNotice';
import { isMoviePubliclyStreamable } from '../services/legal';
import { formatBytes, formatViews } from '../utils/format';

export function MovieDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { enqueueDownload } = useDownloads();
  const { openShare } = useShare();
  const { showToast } = useToast();
  const { data: movies = [] } = useMovies();
  const { data: myList = [] } = useMyList();
  const { data: settings } = usePlatformSettings();
  const toggleList = useToggleMyList();

  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [showTrailerModal, setShowTrailerModal] = useState(false);

  const { data: movie, isLoading, error } = useQuery({
    queryKey: ['movie', id],
    queryFn: () => fetchMovieById(id),
    enabled: Boolean(id),
  });

  const savedIds = useMemo(() => new Set(myList.map((i) => i.itemId)), [myList]);
  const isSaved = savedIds.has(id);

  const related = useMemo(() => {
    if (!movie) return [];
    return movies
      .filter(
        (m) =>
          m.id !== movie.id &&
          (m.genres.some((g) => movie.genres.includes(g)) || m.language === movie.language)
      )
      .slice(0, 10)
      .map((m) => ({
        id: m.id,
        kind: 'movie' as const,
        title: m.title,
        posterUrl: m.posterUrl,
        accentColor: m.accentColor,
        year: m.year,
        language: m.language,
        rating: m.rating,
      }));
  }, [movies, movie]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#09090F] pt-24 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 animate-pulse">
        <div className="h-[360px] w-full rounded-2xl bg-[#11111A]" />
      </div>
    );
  }

  if (error || !movie || !isMoviePubliclyStreamable(movie)) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-6 pt-20">
        <div className="text-center max-w-md space-y-4">
          <Film className="h-10 w-10 text-[#707089] mx-auto" />
          <h1 className="font-display text-2xl font-bold text-white">Content Unavailable</h1>
          <p className="text-sm text-[#A1A1B5]">
            This title is currently unavailable, unpublished, or restricted pending copyright or
            rights verification.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link to="/movies" className="inline-block rounded-lg bg-[#8B5CF6] px-5 py-2.5 text-sm font-semibold text-white">
              Browse Movies
            </Link>
            <Link to="/copyright" className="inline-block rounded-lg bg-white/10 hover:bg-white/15 px-4 py-2.5 text-sm font-medium text-white">
              Copyright Policy
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const authorizedDownloads = (movie.downloadSources || []).filter((s) => s.authorized && s.url);
  const canDownload = movie.downloadAllowed && authorizedDownloads.length > 0;

  const handleToggleList = () => {
    if (!user) {
      showToast('Sign in required', 'Sign in to add movies to My List.', 'info');
      navigate('/login');
      return;
    }
    toggleList.mutate(
      {
        itemId: movie.id,
        itemType: 'movie',
        title: movie.title,
        posterUrl: movie.posterUrl,
        year: movie.year,
        language: movie.language,
        rating: movie.rating,
        isSaved,
      },
      {
        onSuccess: (res) => showToast(res.saved ? 'Saved to My List' : 'Removed from My List', movie.title, 'success'),
        onError: (err) => showToast('Failed to update list', err instanceof Error ? err.message : 'Try again.', 'error'),
      }
    );
  };

  return (
    <div className="min-h-screen bg-[#09090F] pb-16">
      {/* Backdrop Banner */}
      <section className="relative w-full min-h-[520px] lg:min-h-[600px] flex items-end overflow-hidden pt-20">
        <div className="absolute inset-0">
          <PosterArtwork
            src={movie.bannerUrl || movie.posterUrl}
            alt={movie.title}
            title={movie.title}
            accentColor={movie.accentColor}
            variant="landscape"
          />
          <div className="absolute inset-0 hero-scrim-left" />
          <div className="absolute inset-0 hero-scrim-bottom" />
        </div>

        <div className="relative z-10 max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-10 py-12 flex flex-col md:flex-row gap-8 md:items-end">
          <div className="w-[170px] sm:w-[210px] aspect-[2/3] rounded-xl overflow-hidden border border-white/15 shadow-2xl shrink-0">
            <PosterArtwork
              src={movie.posterUrl}
              alt={`${movie.title} poster`}
              title={movie.title}
              accentColor={movie.accentColor}
            />
          </div>

          <div className="flex-1 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#C4B5FD] mb-2">
              {movie.genres.join(' · ')}
              {movie.region && (
                <>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span>{movie.region}</span>
                </>
              )}
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold text-white leading-tight">
              {movie.title}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs sm:text-sm text-[#D4D4E4] tabular-nums">
              <span>{movie.year}</span>
              {movie.duration && (
                <>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span>{movie.duration}</span>
                </>
              )}
              <span aria-hidden="true" className="text-white/30">·</span>
              <span>{movie.language}</span>
              {movie.maturityRating && (
                <>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span>{movie.maturityRating}</span>
                </>
              )}
              {typeof movie.rating === 'number' && movie.rating > 0 && (
                <>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span className="inline-flex items-center gap-1 text-white font-medium">
                    <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                    {movie.rating.toFixed(1)}
                  </span>
                </>
              )}
              <span aria-hidden="true" className="text-white/30">·</span>
              <span className="inline-flex items-center gap-1 text-[#A1A1B5]">
                <Eye className="h-3.5 w-3.5" />
                {formatViews(movie.views)} views
              </span>
            </div>

            <p className="mt-4 text-sm sm:text-base text-[#C2C2D4] leading-relaxed">
              {movie.description}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to={`/watch/movie/${movie.id}`}
                className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-6 py-3 text-sm font-semibold text-white transition-colors"
              >
                <Play className="h-4 w-4 fill-current" />
                Watch Now
              </Link>

              {canDownload && (
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      showToast('Sign in required', 'Sign in to download authorized media.', 'info');
                      navigate('/login');
                      return;
                    }
                    setShowDownloadModal(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-3 text-sm font-semibold text-white transition-colors"
                >
                  <Download className="h-4 w-4" />
                  Download
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleList}
                className="inline-flex items-center gap-2 rounded-lg bg-white/10 hover:bg-white/18 border border-white/10 px-5 py-3 text-sm font-semibold text-white transition-colors"
              >
                {isSaved ? <Check className="h-4 w-4 text-[#8B5CF6]" /> : <Bookmark className="h-4 w-4" />}
                {isSaved ? 'In My List' : 'My List'}
              </button>

              <button
                type="button"
                onClick={() =>
                  openShare({
                    id: movie.id,
                    kind: 'movie',
                    title: movie.title,
                    year: movie.year,
                    language: movie.language,
                    posterUrl: movie.posterUrl || movie.bannerUrl,
                  })
                }
                className="inline-flex items-center gap-2 rounded-lg bg-white/10 hover:bg-white/18 border border-white/10 px-4 py-3 text-sm font-semibold text-white transition-colors"
              >
                <Share2 className="h-4 w-4" />
                Share
              </button>

              <button
                type="button"
                onClick={() =>
                  openWhatsAppShare({
                    id: movie.id,
                    kind: 'movie',
                    title: movie.title,
                    year: movie.year,
                    language: movie.language,
                    posterUrl: movie.posterUrl || movie.bannerUrl,
                  })
                }
                className="inline-flex items-center gap-2 rounded-lg bg-[#16A34A]/20 hover:bg-[#16A34A]/30 border border-[#22C55E]/35 px-4 py-3 text-sm font-semibold text-[#86EFAC] transition-colors"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </button>

              {movie.trailerUrl && (
                <button
                  type="button"
                  onClick={() => setShowTrailerModal(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-transparent hover:bg-white/10 border border-white/15 px-4 py-3 text-sm font-medium text-white transition-colors"
                >
                  Trailer
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Details Grid */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
            {movie.director && (
              <div>
                <h2 className="text-xs font-medium uppercase tracking-wider text-[#707089]">Director</h2>
                <p className="mt-1.5 text-sm text-white">{movie.director}</p>
              </div>
            )}
            <div>
              <h2 className="text-xs font-medium uppercase tracking-wider text-[#707089]">Availability</h2>
              <p className="mt-1.5 text-sm text-white inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                {movie.availabilityLabel || (canDownload ? 'Stream & Authorized Download' : 'Streaming Only')}
              </p>
            </div>
            {movie.cast && movie.cast.length > 0 && (
              <div className="sm:col-span-2">
                <h2 className="text-xs font-medium uppercase tracking-wider text-[#707089]">Cast</h2>
                <p className="mt-1.5 text-sm text-[#D4D4E4] leading-relaxed">
                  {movie.cast.join(' · ')}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-6">
          <h2 className="font-display text-base font-semibold text-white mb-3">Download Availability</h2>
          {canDownload ? (
            <div className="space-y-2.5">
              <p className="text-xs text-[#A1A1B5] leading-relaxed">
                Authorized direct media editions supplied by the content provider:
              </p>
              <div className="divide-y divide-white/[0.06]">
                {authorizedDownloads.map((src) => (
                  <div key={src.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="text-white font-medium">{src.quality}</span>
                    <span className="text-[#8D8DA6] tabular-nums">
                      {src.fileSizeBytes > 0 ? formatBytes(src.fileSizeBytes) : 'Direct MP4'}
                    </span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    navigate('/login');
                    return;
                  }
                  setShowDownloadModal(true);
                }}
                className="w-full mt-2 rounded-lg bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 py-2 text-xs font-semibold text-[#C4B5FD] transition-colors"
              >
                Choose Quality & Download
              </button>
            </div>
          ) : (
            <p className="text-xs text-[#8D8DA6] leading-relaxed">
              This title is streaming-only. Downloads are enabled solely when the rights holder supplies an authorized direct media file.
            </p>
          )}
        </div>
      </section>

      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pb-8">
        <CopyrightNotice variant="compact" />
      </section>

      {related.length > 0 && (
        <CarouselRow title="Related Movies" items={related} savedIds={savedIds} />
      )}

      {/* Download Quality Modal */}
      {showDownloadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#11111A] border border-white/10 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-white">Select Download Quality</h3>
              <button type="button" onClick={() => setShowDownloadModal(false)} className="text-[#8D8DA6] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-[#A1A1B5] mb-4">
              Only authorized qualities provided for <strong className="text-white">{movie.title}</strong> are listed.
            </p>
            <div className="space-y-2.5">
              {authorizedDownloads.map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => {
                    enqueueDownload({
                      itemId: movie.id,
                      title: movie.title,
                      thumbnailUrl: movie.posterUrl || movie.bannerUrl,
                      quality: src.quality,
                      sourceUrl: src.url,
                      fileSizeBytes: src.fileSizeBytes,
                    });
                    setShowDownloadModal(false);
                    navigate('/downloads');
                  }}
                  className="w-full flex items-center justify-between rounded-xl bg-[#171724] hover:bg-[#1E1E2E] border border-white/[0.08] px-4 py-3 text-left transition-colors"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">{src.quality}</p>
                    <p className="text-xs text-[#8D8DA6]">{src.label || 'Authorized Direct Stream'}</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[#C4B5FD] tabular-nums">
                    <span>{src.fileSizeBytes > 0 ? formatBytes(src.fileSizeBytes) : 'MP4'}</span>
                    <Download className="h-4 w-4" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Trailer Modal */}
      {showTrailerModal && movie.trailerUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-4xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-lg font-semibold text-white">{movie.title} — Trailer</h3>
              <button type="button" onClick={() => setShowTrailerModal(false)} className="text-white/70 hover:text-white p-1">
                <X className="h-5 w-5" />
              </button>
            </div>
            <AuthorizedPlayer
              title={`${movie.title} Trailer`}
              sources={[
                {
                  id: 'trailer',
                  label: 'Official Trailer',
                  type: movie.trailerUrl.match(/\.(mp4|webm|m4v)(\?|$)/i) ? 'html5' : 'iframe',
                  url: movie.trailerUrl,
                },
              ]}
              approvedDomains={settings?.approvedEmbedDomains || []}
              posterUrl={movie.bannerUrl || movie.posterUrl}
            />
          </div>
        </div>
      )}
    </div>
  );
}
