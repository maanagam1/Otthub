import { Link } from 'react-router-dom';
import { Film, Tv } from 'lucide-react';
import { PosterArtwork } from '../common/PosterArtwork';
import type { SharedContentPreview } from '../../types';

interface SharedMovieMessageCardProps {
  content: SharedContentPreview;
  isMine: boolean;
}

export function SharedMovieMessageCard({ content, isMine }: SharedMovieMessageCardProps) {
  const href = content.kind === 'series' ? `/series/${content.id}` : `/movies/${content.id}`;
  const isSeries = content.kind === 'series';

  return (
    <div
      className={`rounded-xl overflow-hidden border max-w-[260px] ${
        isMine
          ? 'bg-black/25 border-white/20'
          : 'bg-[#080A10]/90 border-white/10'
      }`}
    >
      <div className="flex gap-3 p-2.5">
        <div className="w-16 aspect-[2/3] rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#141824]">
          <PosterArtwork
            src={content.posterUrl}
            alt={content.title}
            title={content.title}
          />
        </div>
        <div className="min-w-0 flex-1 flex flex-col justify-between py-0.5">
          <div>
            <span className="inline-flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#FCA5A5]">
              {isSeries ? <Tv className="h-3 w-3" /> : <Film className="h-3 w-3" />}
              {isSeries ? 'Web Series' : 'Movie'}
            </span>
            <h4 className="mt-1.5 font-display text-sm font-bold text-white leading-snug line-clamp-2">
              {content.title}
            </h4>
            <p className="mt-0.5 text-[11px] text-[#9CA3AF] truncate">
              {[content.year ? String(content.year) : '', content.language]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <Link
            to={href}
            className="mt-2 inline-flex items-center justify-center rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-3 py-1.5 text-[11px] font-bold text-white transition-colors whitespace-nowrap"
          >
            {isSeries ? 'View Series' : 'View Movie'}
          </Link>
        </div>
      </div>
    </div>
  );
}
