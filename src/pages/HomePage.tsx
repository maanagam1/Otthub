import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Film, Info, Play, Star } from 'lucide-react';
import {
  useBanners,
  useMovies,
  useMyList,
  usePlatformSettings,
  useSeries,
  useWatchProgress,
} from '../hooks/useCatalog';
import { PosterGridSection } from '../components/cards/PosterGridSection';
import { MediaCard, type MediaCardItem } from '../components/cards/MediaCard';
import {
  CatalogFilterBar,
  type CatalogFilterState,
} from '../components/catalog/CatalogFilterBar';
import { HeroSkeleton, GridSkeleton } from '../components/common/Skeletons';
import { PosterArtwork } from '../components/common/PosterArtwork';
import { GENERATED_ASSETS } from '../services/firestore';
import { useAuth } from '../contexts/AuthContext';
import {
  isSouthIndianMovie,
  matchesLanguageFilter,
  movieToCard,
  seriesToCard,
} from '../utils/media';

const DEFAULT_FILTERS: CatalogFilterState = {
  category: 'All',
  genre: 'All',
  year: 'All',
  language: 'All',
  ageRating: 'All',
  sortBy: 'latest',
};

export function HomePage() {
  const { isAdmin } = useAuth();
  const { data: movies = [], isLoading: loadingMovies } = useMovies();
  const { data: seriesList = [], isLoading: loadingSeries } = useSeries();
  const { data: banners = [] } = useBanners();
  const { data: myList = [] } = useMyList();
  const { data: progressList = [] } = useWatchProgress();
  const { data: settings } = usePlatformSettings();

  const [heroIdx, setHeroIdx] = useState(0);
  const [filters, setFilters] = useState<CatalogFilterState>(DEFAULT_FILTERS);

  const savedIds = useMemo(() => new Set(myList.map((i) => i.itemId)), [myList]);

  const heroSlides = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'movie' | 'series';
      title: string;
      description: string;
      ctaLabel?: string;
      bannerUrl: string;
      posterUrl: string;
      year?: number;
      language?: string;
      genre?: string;
      rating?: number;
      duration?: string;
    }> = [];

    for (const b of banners) {
      if (b.targetType === 'movie') {
        const match = movies.find((m) => m.id === b.targetId);
        if (match) {
          items.push({
            id: match.id,
            kind: 'movie',
            title: b.title || match.title,
            description: b.subtitle || match.description,
            ctaLabel: b.ctaLabel,
            bannerUrl: b.imageUrl || match.bannerUrl || match.posterUrl || GENERATED_ASSETS.heroEclipse,
            posterUrl: match.posterUrl || match.bannerUrl || '',
            year: match.year,
            language: match.language,
            genre: match.genres.join(' · '),
            rating: match.rating,
            duration: match.duration,
          });
        }
      } else {
        const match = seriesList.find((s) => s.id === b.targetId);
        if (match) {
          items.push({
            id: match.id,
            kind: 'series',
            title: b.title || match.title,
            description: b.subtitle || match.description,
            ctaLabel: b.ctaLabel,
            bannerUrl: b.imageUrl || match.bannerUrl || match.posterUrl || GENERATED_ASSETS.heroEclipse,
            posterUrl: match.posterUrl || match.bannerUrl || '',
            year: match.year,
            language: match.language,
            genre: match.genres.join(' · '),
            rating: match.rating,
          });
        }
      }
    }

    if (items.length === 0) {
      const featured = movies.filter((m) => m.featured);
      const source = featured.length > 0 ? featured : movies.slice(0, 3);
      for (const m of source) {
        items.push({
          id: m.id,
          kind: 'movie',
          title: m.title,
          description: m.description,
          bannerUrl: m.bannerUrl || m.posterUrl || GENERATED_ASSETS.heroEclipse,
          posterUrl: m.posterUrl || '',
          year: m.year,
          language: m.language,
          genre: m.genres.join(' · '),
          rating: m.rating,
          duration: m.duration,
        });
      }
    }

    return items;
  }, [banners, movies, seriesList]);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % heroSlides.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [heroSlides.length]);

  const activeHero = heroSlides[heroIdx % Math.max(1, heroSlides.length)];

  // Dynamic filter options built strictly from real Firestore records
  const filterOptions = useMemo(() => {
    const genreSet = new Set<string>();
    const yearSet = new Set<number>();
    const langSet = new Set<string>();
    const ageSet = new Set<string>();

    for (const m of movies) {
      m.genres.forEach((g) => g && genreSet.add(g));
      if (m.year) yearSet.add(m.year);
      if (m.language) langSet.add(m.language);
      m.audioLanguages?.forEach((l) => l && langSet.add(l));
      const cert = (m.maturityRating || m.contentRating || '').trim();
      if (cert) ageSet.add(cert);
    }
    for (const s of seriesList) {
      s.genres.forEach((g) => g && genreSet.add(g));
      if (s.year) yearSet.add(s.year);
      if (s.language) langSet.add(s.language);
      const cert = (s.maturityRating || '').trim();
      if (cert) ageSet.add(cert);
    }

    return {
      genres: Array.from(genreSet).sort(),
      years: Array.from(yearSet).sort((a, b) => b - a),
      languages: Array.from(langSet).sort(),
      ageRatings: Array.from(ageSet).sort(),
    };
  }, [movies, seriesList]);

  const isFiltering =
    filters.category !== 'All' ||
    filters.genre !== 'All' ||
    filters.year !== 'All' ||
    filters.language !== 'All' ||
    filters.ageRating !== 'All' ||
    filters.sortBy !== 'latest';

  // Filtered view when user selects any category pill or attribute filter
  const filteredItems = useMemo<MediaCardItem[]>(() => {
    if (!isFiltering) return [];
    const results: Array<{ card: MediaCardItem; year: number; views: number }> = [];

    const includeMovies = filters.category !== 'Web Series';
    const includeSeries = filters.category !== 'Movies';
    const categoryIsLang = ['Hindi', 'English', 'Punjabi', 'Tamil', 'Telugu'].includes(filters.category);

    if (includeMovies) {
      for (const m of movies) {
        if (categoryIsLang && !matchesLanguageFilter(m, filters.category)) continue;
        if (filters.genre !== 'All' && !m.genres.some((g) => g.toLowerCase() === filters.genre.toLowerCase())) continue;
        if (filters.year !== 'All' && String(m.year) !== filters.year) continue;
        if (!matchesLanguageFilter(m, filters.language)) continue;
        const cert = (m.maturityRating || m.contentRating || '').trim();
        if (filters.ageRating !== 'All' && cert !== filters.ageRating) continue;
        results.push({ card: movieToCard(m), year: m.year || 0, views: m.views || 0 });
      }
    }

    if (includeSeries) {
      for (const s of seriesList) {
        if (categoryIsLang && !matchesLanguageFilter(s, filters.category)) continue;
        if (filters.genre !== 'All' && !s.genres.some((g) => g.toLowerCase() === filters.genre.toLowerCase())) continue;
        if (filters.year !== 'All' && String(s.year) !== filters.year) continue;
        if (!matchesLanguageFilter(s, filters.language)) continue;
        const cert = (s.maturityRating || '').trim();
        if (filters.ageRating !== 'All' && cert !== filters.ageRating) continue;
        results.push({ card: seriesToCard(s), year: s.year || 0, views: s.views || 0 });
      }
    }

    if (filters.sortBy === 'popular') {
      results.sort((a, b) => b.views - a.views || b.year - a.year);
    } else {
      results.sort((a, b) => b.year - a.year || b.views - a.views);
    }

    return results.map((r) => r.card);
  }, [isFiltering, filters, movies, seriesList]);

  // All requested dashboard sections derived strictly from real Firestore records
  const dashboardSections = useMemo(() => {
    const continueCards: MediaCardItem[] = progressList.map((p) => {
      const matchMovie = p.itemType === 'movie' ? movies.find((m) => m.id === p.itemId) : undefined;
      const matchSeries = p.itemType === 'episode' && p.seriesId ? seriesList.find((s) => s.id === p.seriesId) : undefined;
      const base = matchMovie ? movieToCard(matchMovie) : matchSeries ? seriesToCard(matchSeries) : null;
      return {
        id: p.itemType === 'episode' && p.seriesId ? p.seriesId : p.itemId,
        kind: p.itemType === 'episode' ? 'series' : 'movie',
        title: p.title,
        subtitle: p.subtitle,
        posterUrl: p.posterUrl || base?.posterUrl,
        bannerUrl: p.posterUrl || base?.bannerUrl,
        year: base?.year,
        duration: base?.duration,
        seasonLabel: base?.seasonLabel,
        ageRating: base?.ageRating,
        language: base?.language,
        languageCodes: base?.languageCodes,
        progressPercent: p.progressPercent,
      };
    });

    const trendingMovies = movies.filter((m) => m.trending).map(movieToCard);
    const latestMovies = [...movies].sort((a, b) => b.year - a.year).map(movieToCard);
    const popularMovies = [...movies]
      .sort((a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)) || (b.views || 0) - (a.views || 0))
      .map(movieToCard);
    const hindiMovies = movies.filter((m) => matchesLanguageFilter(m, 'Hindi')).map(movieToCard);
    const englishMovies = movies.filter((m) => matchesLanguageFilter(m, 'English')).map(movieToCard);
    const southMovies = movies.filter(isSouthIndianMovie).map(movieToCard);
    const punjabiMovies = movies.filter((m) => matchesLanguageFilter(m, 'Punjabi')).map(movieToCard);
    const webSeries = seriesList.map(seriesToCard);
    const recommendedMovies = [...movies]
      .sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.views || 0) - (a.views || 0))
      .map(movieToCard);
    const topRatedMovies = [...movies]
      .filter((m) => typeof m.rating === 'number' && m.rating > 0)
      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
      .map(movieToCard);

    return [
      { title: 'Continue Watching', items: continueCards, layout: 'landscape' as const, href: '/history', limit: 8 },
      { title: 'Trending Movies', items: trendingMovies, href: '/trending', limit: 10 },
      { title: 'Latest Movies', items: latestMovies, href: '/movies', limit: 10 },
      { title: 'Popular Movies', items: popularMovies, href: '/movies', limit: 10 },
      { title: 'Hindi Movies', items: hindiMovies, href: '/categories?q=Hindi', limit: 10 },
      { title: 'English Movies', items: englishMovies, href: '/categories?q=English', limit: 10 },
      { title: 'South Indian Movies', items: southMovies, href: '/categories?q=South+Indian', limit: 10 },
      { title: 'Punjabi Movies', items: punjabiMovies, href: '/categories?q=Punjabi', limit: 10 },
      { title: 'Web Series', items: webSeries, href: '/series', limit: 10 },
      { title: 'Recommended Movies', items: recommendedMovies, href: '/movies', limit: 10 },
      { title: 'Top Rated Movies', items: topRatedMovies, href: '/movies', limit: 10 },
    ];
  }, [movies, seriesList, progressList]);

  const isLoading = loadingMovies && loadingSeries;
  const isCatalogEmpty = !isLoading && movies.length === 0 && seriesList.length === 0;

  return (
    <div className="min-h-screen bg-[#080A10] pb-16">
      {/* Hero Banner */}
      {isLoading ? (
        <HeroSkeleton />
      ) : activeHero ? (
        <section className="relative w-full h-[64vh] min-h-[440px] max-h-[660px] overflow-hidden">
          <div className="absolute inset-0">
            <PosterArtwork
              src={activeHero.bannerUrl}
              alt={activeHero.title}
              title={activeHero.title}
              variant="landscape"
              className="object-cover object-center"
            />
            <div className="absolute inset-0 hero-scrim-left" />
            <div className="absolute inset-0 hero-scrim-bottom" />
          </div>

          <div className="relative z-10 max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-10 flex items-end pb-10 md:pb-14">
            <div className="w-full flex items-end justify-between gap-10">
              <div className="max-w-2xl">
                <p className="text-xs font-medium tracking-[0.14em] uppercase text-[#C4B5FD] mb-2.5">
                  Featured Premiere
                </p>
                <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold text-white leading-[1.06] tracking-tight text-balance">
                  {activeHero.title}
                </h1>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#D4D8E5] tabular-nums">
                  {activeHero.year && <span>{activeHero.year}</span>}
                  {activeHero.language && (
                    <>
                      <span aria-hidden="true" className="text-white/30">·</span>
                      <span>{activeHero.language}</span>
                    </>
                  )}
                  {activeHero.duration && (
                    <>
                      <span aria-hidden="true" className="text-white/30">·</span>
                      <span>{activeHero.duration}</span>
                    </>
                  )}
                  {activeHero.genre && (
                    <>
                      <span aria-hidden="true" className="text-white/30">·</span>
                      <span>{activeHero.genre}</span>
                    </>
                  )}
                  {typeof activeHero.rating === 'number' && activeHero.rating > 0 && (
                    <>
                      <span aria-hidden="true" className="text-white/30">·</span>
                      <span className="inline-flex items-center gap-1 text-white font-medium">
                        <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                        {activeHero.rating.toFixed(1)}
                      </span>
                    </>
                  )}
                </div>

                {activeHero.description && (
                  <p className="mt-3 text-sm sm:text-base text-[#C2C7D6] leading-relaxed line-clamp-2 sm:line-clamp-3 max-w-xl">
                    {activeHero.description}
                  </p>
                )}

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    to={activeHero.kind === 'movie' ? `/watch/movie/${activeHero.id}` : `/series/${activeHero.id}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#E50914] hover:bg-[#F4111D] px-6 py-3 text-sm font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {activeHero.ctaLabel || 'Watch Now'}
                  </Link>
                  <Link
                    to={activeHero.kind === 'movie' ? `/movies/${activeHero.id}` : `/series/${activeHero.id}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/18 backdrop-blur-md border border-white/12 px-6 py-3 text-sm font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <Info className="h-4 w-4" />
                    More Details
                  </Link>
                </div>
              </div>

              {/* Desktop Poster Frame */}
              {activeHero.posterUrl && (
                <div className="hidden lg:block w-[210px] xl:w-[240px] aspect-[2/3] rounded-[18px] overflow-hidden border border-white/15 shadow-2xl shrink-0">
                  <PosterArtwork
                    src={activeHero.posterUrl}
                    alt={`${activeHero.title} poster`}
                    title={activeHero.title}
                  />
                </div>
              )}
            </div>
          </div>

          {heroSlides.length > 1 && (
            <div className="absolute bottom-4 right-6 lg:right-10 z-20 flex items-center gap-2">
              {heroSlides.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setHeroIdx(i)}
                  aria-label={`Show banner ${i + 1}: ${s.title}`}
                  className={`h-1.5 rounded-full transition-all ${
                    i === heroIdx % heroSlides.length ? 'w-7 bg-[#E50914]' : 'w-2 bg-white/30 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="relative w-full h-[60vh] min-h-[420px] max-h-[600px] overflow-hidden">
          <div className="absolute inset-0">
            <img
              src={GENERATED_ASSETS.heroEclipse}
              alt="OTT HUB cinema showcase"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 hero-scrim-left" />
            <div className="absolute inset-0 hero-scrim-bottom" />
          </div>
          <div className="relative z-10 max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-10 flex items-end pb-12">
            <div className="max-w-xl">
              <p className="text-xs font-medium tracking-[0.14em] uppercase text-[#C4B5FD] mb-2.5">
                {settings?.tagline || 'Your Entertainment. Your Universe.'}
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-bold text-white leading-[1.06] text-balance">
                Cinema, Curated for Every Screen
              </h1>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to={isAdmin ? '/admin' : '/login'}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] px-6 py-3 text-sm font-semibold text-white transition-colors"
                >
                  {isAdmin ? 'Open Admin Studio' : 'Continue with Google'}
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Optional Platform Announcement */}
      {settings?.announcement && (
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 mt-3">
          <div className="rounded-xl bg-[#8B5CF6]/10 border border-[#8B5CF6]/25 px-4 py-3 text-xs sm:text-sm text-[#E4DCFF]">
            {settings.announcement}
          </div>
        </div>
      )}

      {/* Category & Real-Data Attribute Filter Bar */}
      {!isCatalogEmpty && (
        <div className="pt-5 pb-2">
          <CatalogFilterBar
            filters={filters}
            onChange={setFilters}
            genres={filterOptions.genres}
            years={filterOptions.years}
            languages={filterOptions.languages}
            ageRatings={filterOptions.ageRatings}
            isFiltering={isFiltering}
            resultCount={filteredItems.length}
            onReset={() => setFilters(DEFAULT_FILTERS)}
          />
        </div>
      )}

      {/* Main Cinematic Poster Grid */}
      <div className="pt-2">
        {isLoading ? (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6">
            <GridSkeleton count={10} />
          </div>
        ) : isCatalogEmpty ? (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14">
            <div className="rounded-2xl bg-[#0F131C] border border-white/[0.08] p-10 text-center max-w-2xl mx-auto">
              <div className="mx-auto mb-4 h-12 w-12 rounded-xl bg-[#8B5CF6]/15 flex items-center justify-center">
                <Film className="h-6 w-6 text-[#8B5CF6]" />
              </div>
              <h2 className="font-display text-2xl font-bold text-white">No published titles yet</h2>
              <p className="mt-2 text-sm text-[#9CA3AF] leading-relaxed">
                {isAdmin
                  ? 'Add movies and web series or load the starter catalog from your Admin Studio.'
                  : 'New movies and web series are coming soon. Check back shortly!'}
              </p>
              {isAdmin && (
                <Link
                  to="/admin"
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
                >
                  Go to Admin Studio
                </Link>
              )}
            </div>
          </div>
        ) : isFiltering ? (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-5">
            {filteredItems.length === 0 ? (
              <div className="rounded-2xl bg-[#0F131C] border border-white/[0.08] py-16 px-6 text-center">
                <Film className="h-10 w-10 text-[#71788E] mx-auto mb-3" />
                <p className="text-base font-semibold text-white">No titles match your selected filters</p>
                <p className="mt-1 text-xs text-[#9CA3AF]">Try changing your category, genre, year, or language filter.</p>
                <button
                  type="button"
                  onClick={() => setFilters(DEFAULT_FILTERS)}
                  className="mt-4 rounded-xl bg-[#E50914] hover:bg-[#F4111D] px-5 py-2.5 text-xs font-semibold text-white"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 sm:gap-5 lg:gap-6">
                {filteredItems.map((item) => (
                  <MediaCard
                    key={`filter_${item.kind}_${item.id}`}
                    item={item}
                    isSaved={savedIds.has(item.id)}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          dashboardSections.map((sec) => (
            <PosterGridSection
              key={sec.title}
              title={sec.title}
              items={sec.items}
              savedIds={savedIds}
              viewAllHref={sec.href}
              layout={sec.layout}
              limit={sec.limit}
            />
          ))
        )}
      </div>
    </div>
  );
}
