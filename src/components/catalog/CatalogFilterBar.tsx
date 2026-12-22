import { RotateCcw, SlidersHorizontal } from 'lucide-react';

export const CATEGORY_TABS = [
  'All',
  'Movies',
  'Web Series',
  'Hindi',
  'English',
  'Punjabi',
  'Tamil',
  'Telugu',
] as const;

export type CategoryTab = (typeof CATEGORY_TABS)[number];

export interface CatalogFilterState {
  category: CategoryTab;
  genre: string;
  year: string;
  language: string;
  ageRating: string;
  sortBy: 'latest' | 'popular';
}

interface CatalogFilterBarProps {
  filters: CatalogFilterState;
  onChange: (next: CatalogFilterState) => void;
  genres: string[];
  years: number[];
  languages: string[];
  ageRatings: string[];
  resultCount?: number;
  isFiltering?: boolean;
  onReset?: () => void;
}

export function CatalogFilterBar({
  filters,
  onChange,
  genres,
  years,
  languages,
  ageRatings,
  resultCount,
  isFiltering = false,
  onReset,
}: CatalogFilterBarProps) {
  const update = <K extends keyof CatalogFilterState>(key: K, value: CatalogFilterState[K]) => {
    onChange({ ...filters, [key]: value });
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-3.5">
      {/* Horizontal Category Bar */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {CATEGORY_TABS.map((tab) => {
          const active = filters.category === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => update('category', tab)}
              className={`min-h-[40px] rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer active:scale-[0.97] ${
                active
                  ? 'bg-[#E50914] text-white shadow-lg shadow-[#E50914]/25'
                  : 'bg-[#10131C] border border-white/[0.08] text-[#B8BCCB] hover:text-white hover:bg-[#161B28]'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {/* Attribute Filters Row */}
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8D93A8] mr-1">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#8B5CF6]" />
          Filters
        </span>

        <select
          value={filters.genre}
          onChange={(e) => update('genre', e.target.value)}
          aria-label="Filter by genre"
          className="min-h-[38px] rounded-lg bg-[#10131C] border border-white/[0.09] px-3 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-[#8B5CF6]"
        >
          <option value="All">All Genres</option>
          {genres.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        <select
          value={filters.year}
          onChange={(e) => update('year', e.target.value)}
          aria-label="Filter by release year"
          className="min-h-[38px] rounded-lg bg-[#10131C] border border-white/[0.09] px-3 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-[#8B5CF6] tabular-nums"
        >
          <option value="All">All Years</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </select>

        <select
          value={filters.language}
          onChange={(e) => update('language', e.target.value)}
          aria-label="Filter by language"
          className="min-h-[38px] rounded-lg bg-[#10131C] border border-white/[0.09] px-3 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-[#8B5CF6]"
        >
          <option value="All">All Languages</option>
          {languages.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>

        <select
          value={filters.ageRating}
          onChange={(e) => update('ageRating', e.target.value)}
          aria-label="Filter by age rating"
          className="min-h-[38px] rounded-lg bg-[#10131C] border border-white/[0.09] px-3 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-[#8B5CF6]"
        >
          <option value="All">All Ratings</option>
          {ageRatings.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        {/* Latest / Popular segmented toggle */}
        <div className="inline-flex items-center rounded-lg bg-[#10131C] border border-white/[0.09] p-0.5">
          <button
            type="button"
            onClick={() => update('sortBy', 'latest')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              filters.sortBy === 'latest'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            Latest
          </button>
          <button
            type="button"
            onClick={() => update('sortBy', 'popular')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              filters.sortBy === 'popular'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            Popular
          </button>
        </div>

        {isFiltering && onReset && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-3 py-2 text-xs font-semibold text-[#FCA5A5] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        )}

        {isFiltering && typeof resultCount === 'number' && (
          <span className="ml-auto text-xs text-[#9CA3AF] tabular-nums">
            {resultCount} {resultCount === 1 ? 'result' : 'results'}
          </span>
        )}
      </div>
    </div>
  );
}
