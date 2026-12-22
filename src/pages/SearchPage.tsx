import { useEffect, useMemo, useState } from 'react';
import { Clock, Search, X } from 'lucide-react';
import { useMovies, useMyList, useSeries } from '../hooks/useCatalog';
import { MediaCard, type MediaCardItem } from '../components/cards/MediaCard';

const RECENT_KEY = 'ott_hub_recent_searches';

export function SearchPage() {
  const { data: movies = [] } = useMovies();
  const { data: series = [] } = useSeries();
  const { data: myList = [] } = useMyList();
  const savedIds = useMemo(() => new Set(myList.map((i) => i.itemId)), [myList]);

  const [queryText, setQueryText] = useState('');
  const [contentType, setContentType] = useState<'all' | 'movie' | 'series'>('all');
  const [genre, setGenre] = useState('All');
  const [language, setLanguage] = useState('All');
  const [year, setYear] = useState('All');
  const [minRating, setMinRating] = useState(0);
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, 6)));
    } catch {
      // Ignore storage error
    }
  }, [recent]);

  const addRecent = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecent((prev) => [clean, ...prev.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, 6));
  };

  const allGenres = useMemo(
    () => ['All', ...Array.from(new Set([...movies.flatMap((m) => m.genres), ...series.flatMap((s) => s.genres)])).sort()],
    [movies, series]
  );
  const allLanguages = useMemo(
    () => ['All', ...Array.from(new Set([...movies.map((m) => m.language), ...series.map((s) => s.language)])).sort()],
    [movies, series]
  );
  const allYears = useMemo(
    () => ['All', ...Array.from(new Set([...movies.map((m) => String(m.year)), ...series.map((s) => String(s.year))])).sort((a, b) => Number(b) - Number(a))],
    [movies, series]
  );

  const results = useMemo<MediaCardItem[]>(() => {
    const q = queryText.trim().toLowerCase();
    const out: MediaCardItem[] = [];

    if (contentType === 'all' || contentType === 'movie') {
      for (const m of movies) {
        if (genre !== 'All' && !m.genres.includes(genre)) continue;
        if (language !== 'All' && m.language !== language) continue;
        if (year !== 'All' && String(m.year) !== year) continue;
        if (minRating > 0 && (m.rating || 0) < minRating) continue;
        if (q) {
          const hay = [m.title, m.director || '', m.language, m.region || '', ...m.genres, ...(m.cast || [])]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) continue;
        }
        out.push({
          id: m.id,
          kind: 'movie',
          title: m.title,
          posterUrl: m.posterUrl,
          accentColor: m.accentColor,
          year: m.year,
          language: m.language,
          rating: m.rating,
        });
      }
    }

    if (contentType === 'all' || contentType === 'series') {
      for (const s of series) {
        if (genre !== 'All' && !s.genres.includes(genre)) continue;
        if (language !== 'All' && s.language !== language) continue;
        if (year !== 'All' && String(s.year) !== year) continue;
        if (minRating > 0 && (s.rating || 0) < minRating) continue;
        if (q) {
          const hay = [s.title, s.director || '', s.language, s.region || '', ...s.genres, ...(s.cast || [])]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) continue;
        }
        out.push({
          id: s.id,
          kind: 'series',
          title: s.title,
          posterUrl: s.posterUrl,
          accentColor: s.accentColor,
          year: s.year,
          language: s.language,
          rating: s.rating,
        });
      }
    }

    return out;
  }, [movies, series, queryText, contentType, genre, language, year, minRating]);

  const suggestions = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const titles = [...movies.map((m) => m.title), ...series.map((s) => s.title)];
    return titles.filter((t) => t.toLowerCase().includes(q)).slice(0, 5);
  }, [queryText, movies, series]);

  return (
    <div className="min-h-screen max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-20">
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mb-5">Search</h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          addRecent(queryText);
        }}
        className="relative max-w-3xl"
      >
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[#707089]" />
        <input
          type="text"
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Search movies, series, actors, directors, genres, or languages..."
          className="w-full rounded-xl bg-[#11111A] border border-white/10 pl-12 pr-12 py-3.5 text-sm sm:text-base text-white placeholder:text-[#656580] focus:outline-none focus:border-[#8B5CF6]"
        />
        {queryText && (
          <button
            type="button"
            onClick={() => setQueryText('')}
            aria-label="Clear search"
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8D8DA6] hover:text-white p-1"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </form>

      {/* Suggestions */}
      {suggestions.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {suggestions.map((sug) => (
            <button
              key={sug}
              type="button"
              onClick={() => {
                setQueryText(sug);
                addRecent(sug);
              }}
              className="text-xs rounded-lg bg-white/[0.05] hover:bg-white/10 px-3 py-1.5 text-[#D4D4E4]"
            >
              {sug}
            </button>
          ))}
        </div>
      )}

      {/* Recent Searches */}
      {!queryText && recent.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs text-[#707089]">
            <Clock className="h-3.5 w-3.5" /> Recent:
          </span>
          {recent.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setQueryText(r)}
              className="rounded-lg bg-[#11111A] border border-white/[0.08] px-3 py-1 text-xs text-[#A1A1B5] hover:text-white"
            >
              {r}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setRecent([])}
            className="text-xs text-[#707089] hover:text-white ml-1"
          >
            Clear
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="mt-6 flex flex-wrap items-center gap-2.5 pb-6 border-b border-white/[0.06]">
        <select value={contentType} onChange={(e) => setContentType(e.target.value as 'all' | 'movie' | 'series')} className="rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none">
          <option value="all">All Types</option>
          <option value="movie">Movies Only</option>
          <option value="series">Series Only</option>
        </select>
        <select value={genre} onChange={(e) => setGenre(e.target.value)} className="rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none">
          {allGenres.map((g) => <option key={g} value={g}>{g === 'All' ? 'All Genres' : g}</option>)}
        </select>
        <select value={language} onChange={(e) => setLanguage(e.target.value)} className="rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none">
          {allLanguages.map((l) => <option key={l} value={l}>{l === 'All' ? 'All Languages' : l}</option>)}
        </select>
        <select value={year} onChange={(e) => setYear(e.target.value)} className="rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none">
          {allYears.map((y) => <option key={y} value={y}>{y === 'All' ? 'Any Year' : y}</option>)}
        </select>
        <select value={minRating} onChange={(e) => setMinRating(Number(e.target.value))} className="rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none">
          <option value={0}>Any Rating</option>
          <option value={7}>7.0+ Rating</option>
          <option value={8}>8.0+ Rating</option>
          <option value={8.5}>8.5+ Rating</option>
        </select>

        <span className="ml-auto text-xs text-[#8D8DA6] tabular-nums">{results.length} results</span>
      </div>

      {results.length === 0 ? (
        <div className="mt-10 rounded-2xl bg-[#11111A] border border-white/[0.06] py-16 text-center px-6">
          <Search className="h-10 w-10 text-[#707089] mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-white">No results found</h2>
          <p className="mt-1 text-sm text-[#A1A1B5]">
            Try searching a different title, actor, director, or relaxing your filters.
          </p>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
          {results.map((item) => (
            <MediaCard key={`${item.kind}_${item.id}`} item={item} isSaved={savedIds.has(item.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
