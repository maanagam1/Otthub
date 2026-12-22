import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Film, Flame, Tv } from 'lucide-react';
import { useCategories, useMovies, useMyList, useSeries } from '../hooks/useCatalog';
import { MediaCard, type MediaCardItem } from '../components/cards/MediaCard';
import {
  CatalogFilterBar,
  type CatalogFilterState,
} from '../components/catalog/CatalogFilterBar';
import { GridSkeleton } from '../components/common/Skeletons';
import { useAuth } from '../contexts/AuthContext';
import { isSouthIndianMovie, matchesLanguageFilter, movieToCard, seriesToCard } from '../utils/media';

const POSTER_GRID_CLASS =
  'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 sm:gap-5 lg:gap-6';

export function MoviesPage() {
  const { data: movies = [], isLoading } = useMovies();
  const { data: myList = [] } = useMyList();
  const [filters, setFilters] = useState<CatalogFilterState>({
    category: 'Movies',
    genre: 'All',
    year: 'All',
    language: 'All',
    ageRating: 'All',
    sortBy: 'latest',
  });

  const savedIds = useMemo(() => new Set(myList.map((i) => i.itemId)), [myList]);

  const options = useMemo(() => {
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
    return {
      genres: Array.from(genreSet).sort(),
      years: Array.from(yearSet).sort((a, b) => b - a),
      languages: Array.from(langSet).sort(),
      ageRatings: Array.from(ageSet).sort(),
    };
  }, [movies]);

  const filtered = useMemo(() => {
    const categoryIsLang = ['Hindi', 'English', 'Punjabi', 'Tamil', 'Telugu'].includes(filters.category);
    let list = movies.filter((m) => {
      if (categoryIsLang && !matchesLanguageFilter(m, filters.category)) return false;
      if (filters.genre !== 'All' && !m.genres.some((g) => g.toLowerCase() === filters.genre.toLowerCase())) return false;
      if (filters.year !== 'All' && String(m.year) !== filters.year) return false;
      if (!matchesLanguageFilter(m, filters.language)) return false;
      const cert = (m.maturityRating || m.contentRating || '').trim();
      if (filters.ageRating !== 'All' && cert !== filters.ageRating) return false;
      return true;
    });
    if (filters.sortBy === 'popular') {
      list = [...list].sort((a, b) => (b.views || 0) - (a.views || 0) || b.year - a.year);
    } else {
      list = [...list].sort((a, b) => b.year - a.year || (b.views || 0) - (a.views || 0));
    }
    return list;
  }, [movies, filters]);

  const hasCustomFilter =
    filters.genre !== 'All' ||
    filters.year !== 'All' ||
    filters.language !== 'All' ||
    filters.ageRating !== 'All' ||
    filters.category !== 'Movies';

  return (
    <div className="min-h-screen bg-[#080A10] pt-24 pb-20">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 mb-5">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Movies</h1>
        <p className="mt-1 text-sm text-[#9CA3AF] tabular-nums">
          {filtered.length} {filtered.length === 1 ? 'title' : 'titles'} available
        </p>
      </div>

      <div className="mb-6">
        <CatalogFilterBar
          filters={filters}
          onChange={setFilters}
          genres={options.genres}
          years={options.years}
          languages={options.languages}
          ageRatings={options.ageRatings}
          isFiltering={hasCustomFilter}
          resultCount={filtered.length}
          onReset={() =>
            setFilters({
              category: 'Movies',
              genre: 'All',
              year: 'All',
              language: 'All',
              ageRating: 'All',
              sortBy: 'latest',
            })
          }
        />
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {isLoading ? (
          <GridSkeleton />
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-[#0F131C] border border-white/[0.08] py-16 px-6 text-center">
            <Film className="h-10 w-10 text-[#71788E] mx-auto mb-3" />
            <p className="text-base font-semibold text-white">No movies match your filters</p>
            <button
              type="button"
              onClick={() =>
                setFilters({
                  category: 'Movies',
                  genre: 'All',
                  year: 'All',
                  language: 'All',
                  ageRating: 'All',
                  sortBy: 'latest',
                })
              }
              className="mt-4 rounded-xl bg-[#E50914] hover:bg-[#F4111D] px-5 py-2.5 text-xs font-semibold text-white"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className={POSTER_GRID_CLASS}>
            {filtered.map((m) => (
              <MediaCard key={m.id} item={movieToCard(m)} isSaved={savedIds.has(m.id)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function SeriesListPage() {
  const { isAdmin } = useAuth();
  const { data: series = [], isLoading } = useSeries();
  const { data: myList = [] } = useMyList();
  const savedIds = useMemo(() => new Set(myList.map((i) => i.itemId)), [myList]);

  return (
    <div className="min-h-screen bg-[#080A10] max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-20">
      <div className="mb-8">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Web Series</h1>
        <p className="mt-1 text-sm text-[#9CA3AF]">
          Original episodic dramas, sci-fi anthologies, and thrillers.
        </p>
      </div>

      {isLoading ? (
        <GridSkeleton count={6} />
      ) : series.length === 0 ? (
        <div className="rounded-2xl bg-[#0F131C] border border-white/[0.08] py-16 px-6 text-center">
          <Tv className="h-10 w-10 text-[#71788E] mx-auto mb-3" />
          <p className="text-base font-medium text-white">No web series published yet</p>
          {isAdmin && (
            <Link to="/admin" className="mt-4 inline-block rounded-xl bg-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white">
              Manage Series in Admin
            </Link>
          )}
        </div>
      ) : (
        <div className={POSTER_GRID_CLASS}>
          {series.map((s) => (
            <MediaCard key={s.id} item={seriesToCard(s)} isSaved={savedIds.has(s.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

export function CategoriesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selected = searchParams.get('q') || 'All';
  const { data: categories = [] } = useCategories();
  const { data: movies = [], isLoading: loadingM } = useMovies();
  const { data: series = [], isLoading: loadingS } = useSeries();
  const { data: myList = [] } = useMyList();
  const savedIds = useMemo(() => new Set(myList.map((i) => i.itemId)), [myList]);

  const fallbackNames = [
    'Hindi',
    'English',
    'Punjabi',
    'Tamil',
    'Telugu',
    'South Indian',
    'Bollywood',
    'Hollywood',
    'Action',
    'Thriller',
    'Romantic',
    'Comedy',
  ];
  const tabs = categories.length > 0 ? Array.from(new Set([...fallbackNames, ...categories.map((c) => c.name)])) : fallbackNames;

  const combined = useMemo<MediaCardItem[]>(() => {
    const allMovies = movies.map(movieToCard);
    const allSeries = series.map(seriesToCard);
    if (selected === 'All') return [...allMovies, ...allSeries];
    const key = selected.toLowerCase();

    const filteredM = movies
      .filter((m) => {
        if (key === 'south indian') return isSouthIndianMovie(m);
        return (
          m.genres.some((g) => g.toLowerCase() === key) ||
          (m.region || '').toLowerCase() === key ||
          matchesLanguageFilter(m, selected)
        );
      })
      .map(movieToCard);

    const filteredS = series
      .filter((s) => {
        return (
          s.genres.some((g) => g.toLowerCase() === key) ||
          (s.region || '').toLowerCase() === key ||
          matchesLanguageFilter(s, selected)
        );
      })
      .map(seriesToCard);

    return [...filteredM, ...filteredS];
  }, [movies, series, selected]);

  return (
    <div className="min-h-screen bg-[#080A10] max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-20">
      <div className="mb-6">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Categories</h1>
        <p className="mt-1 text-sm text-[#9CA3AF]">Browse movies and web series by language, genre, or region.</p>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 mb-6">
        {['All', ...tabs].map((name) => {
          const active = selected.toLowerCase() === name.toLowerCase();
          return (
            <button
              key={name}
              type="button"
              onClick={() => setSearchParams(name === 'All' ? {} : { q: name })}
              className={`min-h-[40px] rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#E50914] text-white'
                  : 'bg-[#10131C] border border-white/[0.08] text-[#B8BCCB] hover:text-white hover:bg-[#161B28]'
              }`}
            >
              {name}
            </button>
          );
        })}
      </div>

      {loadingM && loadingS ? (
        <GridSkeleton />
      ) : combined.length === 0 ? (
        <div className="rounded-2xl bg-[#0F131C] border border-white/[0.08] py-16 text-center">
          <p className="text-sm text-[#9CA3AF]">No titles found in “{selected}” yet.</p>
        </div>
      ) : (
        <div className={POSTER_GRID_CLASS}>
          {combined.map((item) => (
            <MediaCard key={`${item.kind}_${item.id}`} item={item} isSaved={savedIds.has(item.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

export function TrendingPage() {
  const { data: movies = [], isLoading: lm } = useMovies();
  const { data: series = [], isLoading: ls } = useSeries();
  const { data: myList = [] } = useMyList();
  const savedIds = useMemo(() => new Set(myList.map((i) => i.itemId)), [myList]);

  const ranked = useMemo(() => {
    const items = [
      ...movies.map((m) => ({ card: movieToCard(m), views: m.views || 0, trending: Boolean(m.trending) })),
      ...series.map((s) => ({ card: seriesToCard(s), views: s.views || 0, trending: Boolean(s.trending) })),
    ];
    return items.sort((a, b) => Number(b.trending) - Number(a.trending) || b.views - a.views);
  }, [movies, series]);

  return (
    <div className="min-h-screen bg-[#080A10] max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-20">
      <div className="mb-8 flex items-center gap-3">
        <div className="h-10 w-10 rounded-xl bg-[#E50914]/15 flex items-center justify-center">
          <Flame className="h-5 w-5 text-[#E50914]" />
        </div>
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Trending Now</h1>
          <p className="text-sm text-[#9CA3AF]">Most-watched and featured releases ranked by real viewer activity.</p>
        </div>
      </div>

      {lm && ls ? (
        <GridSkeleton />
      ) : ranked.length === 0 ? (
        <div className="rounded-2xl bg-[#0F131C] border border-white/[0.08] py-16 text-center">
          <p className="text-sm text-[#9CA3AF]">Trending titles will appear once content is published.</p>
        </div>
      ) : (
        <div className={POSTER_GRID_CLASS}>
          {ranked.map(({ card }, idx) => (
            <div key={`${card.kind}_${card.id}`} className="relative">
              <div className="absolute top-2.5 left-2.5 z-20 h-7 w-7 rounded-lg bg-[#080A10]/90 border border-white/20 flex items-center justify-center text-xs font-mono font-bold text-white tabular-nums backdrop-blur-md">
                {idx + 1}
              </div>
              <MediaCard item={card} isSaved={savedIds.has(card.id)} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
