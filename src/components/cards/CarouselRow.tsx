import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MediaCard, type MediaCardItem } from './MediaCard';

interface CarouselRowProps {
  title: string;
  items: MediaCardItem[];
  savedIds: Set<string>;
  viewAllHref?: string;
  layout?: 'poster' | 'landscape';
}

export function CarouselRow({
  title,
  items,
  savedIds,
  viewAllHref,
  layout = 'poster',
}: CarouselRowProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  if (items.length === 0) return null;

  const scroll = (dir: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = Math.max(320, el.clientWidth * 0.78);
    el.scrollBy({ left: dir === 'left' ? -distance : distance, behavior: 'smooth' });
  };

  const widthClass =
    layout === 'landscape'
      ? 'w-[260px] sm:w-[300px] lg:w-[320px] shrink-0'
      : 'w-[152px] sm:w-[178px] lg:w-[196px] shrink-0';

  return (
    <section className="relative py-4 md:py-5">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="flex items-end justify-between gap-4 mb-3.5">
          <h2 className="font-display text-lg sm:text-xl font-semibold text-white tracking-tight">
            {title}
          </h2>
          <div className="flex items-center gap-2 shrink-0">
            {viewAllHref && (
              <Link
                to={viewAllHref}
                className="text-xs font-medium text-[#A1A1B5] hover:text-white transition-colors whitespace-nowrap mr-1"
              >
                Explore all
              </Link>
            )}
            <button
              type="button"
              onClick={() => scroll('left')}
              aria-label={`Scroll ${title} left`}
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#141420] hover:bg-[#1E1E2E] border border-white/[0.06] text-[#A1A1B5] hover:text-white transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scroll('right')}
              aria-label={`Scroll ${title} right`}
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#141420] hover:bg-[#1E1E2E] border border-white/[0.06] text-[#A1A1B5] hover:text-white transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar pb-2 scroll-smooth snap-x snap-mandatory"
        >
          {items.map((item) => (
            <div key={`${title}_${item.id}`} className={`${widthClass} snap-start`}>
              <MediaCard item={item} isSaved={savedIds.has(item.id)} layout={layout} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
