import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, Check, Download, MessageCircle, Play, Share2, Star, Tv } from 'lucide-react';
import { fetchEpisodesBySeries, fetchSeasonsBySeries, fetchSeriesById } from '../services/firestore';
import { useMyList, useToggleMyList } from '../hooks/useCatalog';
import { useAuth } from '../contexts/AuthContext';
import { useDownloads } from '../contexts/DownloadContext';
import { useShare } from '../contexts/ShareContext';
import { useToast } from '../contexts/ToastContext';
import { openWhatsAppShare } from '../utils/share';
import { PosterArtwork } from '../components/common/PosterArtwork';
import { CopyrightNotice } from '../components/common/CopyrightNotice';

export function SeriesDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { enqueueDownload } = useDownloads();
  const { openShare } = useShare();
  const { showToast } = useToast();
  const { data: myList = [] } = useMyList();
  const toggleList = useToggleMyList();

  const { data: series, isLoading } = useQuery({
    queryKey: ['series', id],
    queryFn: () => fetchSeriesById(id),
    enabled: Boolean(id),
  });
  const { data: seasons = [] } = useQuery({
    queryKey: ['seasons', id],
    queryFn: () => fetchSeasonsBySeries(id),
    enabled: Boolean(id),
  });
  const { data: episodes = [] } = useQuery({
    queryKey: ['episodes', id],
    queryFn: () => fetchEpisodesBySeries(id, false),
    enabled: Boolean(id),
  });

  const [selectedSeasonNum, setSelectedSeasonNum] = useState<number>(1);
  const activeSeasonNum = seasons.some((s) => s.seasonNumber === selectedSeasonNum)
    ? selectedSeasonNum
    : seasons[0]?.seasonNumber || 1;

  const filteredEpisodes = useMemo(
    () => episodes.filter((ep) => ep.seasonNumber === activeSeasonNum),
    [episodes, activeSeasonNum]
  );

  const isSaved = useMemo(() => myList.some((i) => i.itemId === id), [myList, id]);

  if (isLoading) {
    return (
      <div className="min-h-screen pt-24 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 animate-pulse">
        <div className="h-[360px] rounded-2xl bg-[#11111A]" />
      </div>
    );
  }

  if (!series) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-6 pt-20 text-center">
        <div>
          <Tv className="h-10 w-10 text-[#707089] mx-auto mb-3" />
          <h1 className="font-display text-2xl font-bold text-white">Series not found</h1>
          <Link to="/series" className="mt-4 inline-block rounded-lg bg-[#8B5CF6] px-5 py-2.5 text-sm font-semibold text-white">
            Browse Series
          </Link>
        </div>
      </div>
    );
  }

  const firstEp = episodes[0];

  return (
    <div className="min-h-screen bg-[#09090F] pb-16">
      <section className="relative w-full min-h-[460px] flex items-end overflow-hidden pt-20">
        <div className="absolute inset-0">
          <PosterArtwork
            src={series.bannerUrl || series.posterUrl}
            alt={series.title}
            title={series.title}
            accentColor={series.accentColor}
            variant="landscape"
          />
          <div className="absolute inset-0 hero-scrim-left" />
          <div className="absolute inset-0 hero-scrim-bottom" />
        </div>

        <div className="relative z-10 max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-10 py-12 flex flex-col md:flex-row gap-8 md:items-end">
          <div className="w-[160px] sm:w-[200px] aspect-[2/3] rounded-xl overflow-hidden border border-white/15 shadow-2xl shrink-0">
            <PosterArtwork src={series.posterUrl} alt={series.title} title={series.title} accentColor={series.accentColor} />
          </div>

          <div className="max-w-2xl">
            <p className="text-xs text-[#C4B5FD] mb-2">{series.genres.join(' · ')}</p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold text-white">{series.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#D4D4E4] tabular-nums">
              <span>{series.year}</span>
              <span aria-hidden="true" className="text-white/30">·</span>
              <span>{series.language}</span>
              <span aria-hidden="true" className="text-white/30">·</span>
              <span>{seasons.length || series.seasonCount} {seasons.length === 1 ? 'Season' : 'Seasons'}</span>
              {typeof series.rating === 'number' && series.rating > 0 && (
                <>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span className="inline-flex items-center gap-1 text-white font-medium">
                    <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                    {series.rating.toFixed(1)}
                  </span>
                </>
              )}
            </div>
            <p className="mt-4 text-sm sm:text-base text-[#C2C2D4] leading-relaxed">{series.description}</p>

            <div className="mt-6 flex flex-wrap gap-3">
              {firstEp && (
                <Link
                  to={`/watch/episode/${firstEp.id}`}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-6 py-3 text-sm font-semibold text-white"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Watch S{firstEp.seasonNumber} E{firstEp.episodeNumber}
                </Link>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    navigate('/login');
                    return;
                  }
                  toggleList.mutate(
                    {
                      itemId: series.id,
                      itemType: 'series',
                      title: series.title,
                      posterUrl: series.posterUrl,
                      year: series.year,
                      language: series.language,
                      rating: series.rating,
                      isSaved,
                    },
                    {
                      onSuccess: (res) => showToast(res.saved ? 'Added to My List' : 'Removed from My List', series.title, 'success'),
                    }
                  );
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-white/10 hover:bg-white/18 border border-white/10 px-5 py-3 text-sm font-semibold text-white"
              >
                {isSaved ? <Check className="h-4 w-4 text-[#8B5CF6]" /> : <Bookmark className="h-4 w-4" />}
                {isSaved ? 'In My List' : 'My List'}
              </button>
              <button
                type="button"
                onClick={() =>
                  openShare({
                    id: series.id,
                    kind: 'series',
                    title: series.title,
                    year: series.year,
                    language: series.language,
                    posterUrl: series.posterUrl || series.bannerUrl,
                  })
                }
                className="inline-flex items-center gap-2 rounded-lg bg-white/10 hover:bg-white/18 border border-white/10 px-4 py-3 text-sm font-semibold text-white"
              >
                <Share2 className="h-4 w-4" />
                Share
              </button>
              <button
                type="button"
                onClick={() =>
                  openWhatsAppShare({
                    id: series.id,
                    kind: 'series',
                    title: series.title,
                    year: series.year,
                    language: series.language,
                    posterUrl: series.posterUrl || series.bannerUrl,
                  })
                }
                className="inline-flex items-center gap-2 rounded-lg bg-[#16A34A]/20 hover:bg-[#16A34A]/30 border border-[#22C55E]/35 px-4 py-3 text-sm font-semibold text-[#86EFAC]"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10">
        {seasons.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mb-6">
            {seasons.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedSeasonNum(s.seasonNumber)}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                  s.seasonNumber === activeSeasonNum
                    ? 'bg-[#8B5CF6] text-white'
                    : 'bg-[#11111A] border border-white/[0.08] text-[#A1A1B5] hover:text-white'
                }`}
              >
                {s.title}
              </button>
            ))}
          </div>
        )}

        {filteredEpisodes.length === 0 ? (
          <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] py-12 text-center text-sm text-[#8D8DA6]">
            No published episodes in this season yet.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredEpisodes.map((ep) => {
              const dlSource = (ep.downloadSources || []).find((s) => s.authorized && s.url);
              return (
                <div
                  key={ep.id}
                  className="group flex flex-col sm:flex-row gap-4 rounded-2xl bg-[#11111A] border border-white/[0.06] hover:border-white/15 p-3.5 transition-colors"
                >
                  <Link
                    to={`/watch/episode/${ep.id}`}
                    className="relative w-full sm:w-[220px] aspect-video rounded-xl overflow-hidden shrink-0 bg-[#171724]"
                  >
                    <PosterArtwork
                      src={ep.thumbnailUrl || series.bannerUrl}
                      alt={ep.title}
                      title={`E${ep.episodeNumber}`}
                      variant="landscape"
                    />
                    <div className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <div className="h-10 w-10 rounded-full bg-[#E50914] flex items-center justify-center">
                        <Play className="h-4 w-4 text-white fill-current ml-0.5" />
                      </div>
                    </div>
                  </Link>

                  <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <Link to={`/watch/episode/${ep.id}`} className="font-display text-base font-semibold text-white hover:text-[#C4B5FD] truncate">
                          {ep.episodeNumber}. {ep.title}
                        </Link>
                        {ep.duration && (
                          <span className="text-xs text-[#8D8DA6] tabular-nums shrink-0">{ep.duration}</span>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs sm:text-sm text-[#A1A1B5] line-clamp-2 leading-relaxed">
                        {ep.description || 'Episode synopsis coming soon.'}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center gap-2.5">
                      <Link
                        to={`/watch/episode/${ep.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-[#E50914] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" /> Watch Episode
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          openShare({
                            id: series.id,
                            kind: 'series',
                            title: series.title,
                            year: series.year,
                            language: series.language,
                            posterUrl: ep.thumbnailUrl || series.posterUrl || series.bannerUrl,
                            episodeLabel: `S${ep.seasonNumber} E${ep.episodeNumber}: ${ep.title}`,
                            episodeId: ep.id,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] px-3 py-1.5 text-xs font-medium text-white transition-colors"
                      >
                        <Share2 className="h-3.5 w-3.5" /> Share
                      </button>
                      {ep.downloadAllowed && dlSource && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!user) {
                              navigate('/login');
                              return;
                            }
                            enqueueDownload({
                              itemId: ep.id,
                              title: `${series.title} S${ep.seasonNumber}E${ep.episodeNumber} - ${ep.title}`,
                              thumbnailUrl: ep.thumbnailUrl || series.posterUrl,
                              quality: dlSource.quality,
                              sourceUrl: dlSource.url,
                              fileSizeBytes: dlSource.fileSizeBytes,
                            });
                            navigate('/downloads');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 px-3 py-1.5 text-xs font-medium text-[#C4B5FD] transition-colors"
                        >
                          <Download className="h-3.5 w-3.5" /> Download ({dlSource.quality})
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div className="mt-10">
          <CopyrightNotice variant="compact" />
        </div>
      </section>
    </div>
  );
}
