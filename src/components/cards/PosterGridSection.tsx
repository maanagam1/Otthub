import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { MediaCard, type MediaCardItem } from './MediaCard';

interface PosterGridSectionProps {
  title: string;
  items: MediaCardItem[];
  savedIds: Set<string>;
  viewAllHref?: string;
  layout?: 'poster' | 'landscape';
  limit?: number;
}

export function PosterGridSection({
  title,
  items,
  savedIds,
  viewAllHref,
  layout = 'poster',
  limit = 10,
}: PosterGridSectionProps) {
  if (items.length === 0) return null;

  const visibleItems = limit > 0 ? items.slice(0, limit) : items;
  const gridClass =
    layout === 'landscape'
      ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5'
      : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 sm:gap-5 lg:gap-6';

  return (
    <section className="py-5 md:py-7">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="flex items-end justify-between gap-4 mb-4 sm:mb-5">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
            {title}
          </h2>
          {viewAllHref && (
            <Link
              to={viewAllHref}
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#A1A1B5] hover:text-[#E50914] transition-colors whitespace-nowrap shrink-0"
            >
              See All
              <ChevronRight className="h-4 w-4" />
            </Link>
          )}
        </div>

        <div className={gridClass}>
          {visibleItems.map((item) => (
            <MediaCard
              key={`${title}_${item.kind}_${item.id}`}
              item={item}
              isSaved={savedIds.has(item.id)}
              layout={layout}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
