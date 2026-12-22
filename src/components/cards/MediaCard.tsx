import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, Check, Play, Share2, Star } from 'lucide-react';
import type { MediaKind } from '../../types';
import { PosterArtwork } from '../common/PosterArtwork';
import { useAuth } from '../../contexts/AuthContext';
import { useShare } from '../../contexts/ShareContext';
import { useToast } from '../../contexts/ToastContext';
import { useToggleMyList } from '../../hooks/useCatalog';
import { getAgeRatingBadgeClass } from '../../utils/media';

export interface MediaCardItem {
  id: string;
  kind: MediaKind;
  title: string;
  posterUrl?: string;
  bannerUrl?: string;
  accentColor?: string;
  year?: number;
  duration?: string;
  seasonLabel?: string;
  ageRating?: string;
  language?: string;
  languageCodes?: string[];
  rating?: number;
  genre?: string;
  progressPercent?: number;
  subtitle?: string;
}

interface MediaCardProps {
  item: MediaCardItem;
  isSaved?: boolean;
  layout?: 'poster' | 'landscape';
}

export function MediaCard({ item, isSaved = false, layout = 'poster' }: MediaCardProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { openShare } = useShare();
  const { showToast } = useToast();
  const toggleList = useToggleMyList();

  const detailHref = item.kind === 'movie' ? `/movies/${item.id}` : `/series/${item.id}`;
  const watchHref = item.kind === 'movie' ? `/watch/movie/${item.id}` : `/series/${item.id}`;

  const handleShare = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    openShare({
      id: item.id,
      kind: item.kind,
      title: item.title,
      year: item.year,
      language: item.language,
      posterUrl: item.posterUrl || item.bannerUrl,
    });
  };

  const handleToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      showToast('Sign in required', 'Sign in to save titles to My List.', 'info');
      navigate('/login');
      return;
    }
    toggleList.mutate(
      {
        itemId: item.id,
        itemType: item.kind,
        title: item.title,
        posterUrl: item.posterUrl,
        year: item.year,
        language: item.language,
        rating: item.rating,
        isSaved,
      },
      {
        onSuccess: (res) => {
          showToast(
            res.saved ? 'Added to My List' : 'Removed from My List',
            item.title,
            'success'
          );
        },
        onError: (err) => {
          showToast('Action failed', err instanceof Error ? err.message : 'Try again.', 'error');
        },
      }
    );
  };

  const aspectClass = layout === 'landscape' ? 'aspect-video' : 'aspect-[2/3]';
  const imgSrc =
    layout === 'landscape'
      ? item.bannerUrl || item.posterUrl
      : item.posterUrl || item.bannerUrl;

  const hasBottomBadges =
    layout === 'poster' &&
    Boolean(item.seasonLabel || (item.languageCodes && item.languageCodes.length > 0));

  // Metadata line strictly from real database fields
  const metaParts: string[] = [];
  if (item.year) metaParts.push(String(item.year));
  if (item.kind === 'movie' && item.duration) {
    metaParts.push(item.duration);
  } else if (item.kind === 'series' && item.seasonLabel) {
    metaParts.push(item.seasonLabel);
  } else if (layout === 'landscape' && item.subtitle) {
    metaParts.push(item.subtitle);
  }

  return (
    <Link
      to={detailHref}
      className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-[18px] active:scale-[0.98] transition-transform duration-150"
    >
      {/* Poster Container */}
      <div
        className={`relative ${aspectClass} w-full overflow-hidden rounded-[18px] bg-[#0F131C] border border-white/[0.08] shadow-[0_8px_28px_rgba(0,0,0,0.45)] transition-all duration-200 ease-out group-hover:border-white/20 group-hover:shadow-[0_14px_38px_rgba(0,0,0,0.65)]`}
      >
        <PosterArtwork
          src={imgSrc}
          alt={item.title}
          title={item.title}
          subtitle={item.subtitle || item.language}
          accentColor={item.accentColor}
          variant={layout === 'landscape' ? 'landscape' : 'poster'}
          className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />

        {/* Subtle bottom contrast gradient for overlay badge legibility */}
        {hasBottomBadges && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#080A10]/90 via-[#080A10]/40 to-transparent"
          />
        )}

        {/* TOP RIGHT: Age Rating Badge (only if configured in database) */}
        {item.ageRating && (
          <span
            className={`absolute top-2.5 right-2.5 z-10 rounded-md border px-2 py-0.5 text-[10px] sm:text-[11px] font-bold tracking-wide backdrop-blur-md shadow-sm ${getAgeRatingBadgeClass(
              item.ageRating
            )}`}
          >
            {item.ageRating}
          </span>
        )}

        {/* BOTTOM LEFT: Season & Language Badges (real fields only) */}
        {hasBottomBadges && (
          <div className="absolute bottom-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-center gap-1.5 transition-opacity duration-200 group-hover:opacity-0">
            {item.seasonLabel && (
              <span className="rounded-md bg-[#E50914]/92 border border-white/15 px-2 py-0.5 text-[10px] sm:text-[11px] font-bold tracking-wide text-white shadow-sm">
                {item.seasonLabel}
              </span>
            )}
            {item.languageCodes?.map((code) => (
              <span
                key={code}
                className="rounded-md bg-[#080A10]/82 border border-white/20 px-1.5 py-0.5 text-[10px] sm:text-[11px] font-semibold tracking-wider text-white/95 backdrop-blur-md shadow-sm"
              >
                {code}
              </span>
            ))}
          </div>
        )}

        {/* Desktop Hover Overlay: Quick Watch, Watchlist & Rating */}
        <div className="hidden sm:flex absolute inset-0 z-20 bg-gradient-to-t from-[#080A10]/95 via-[#080A10]/35 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex-col justify-end p-3.5 gap-2.5">
          {(item.genre || (typeof item.rating === 'number' && item.rating > 0)) && (
            <div className="flex items-center justify-between gap-2 text-xs text-[#D4D8E5]">
              <span className="truncate font-medium">{item.genre || ''}</span>
              {typeof item.rating === 'number' && item.rating > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-white shrink-0 tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                  {item.rating.toFixed(1)}
                </span>
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                navigate(watchHref);
              }}
              aria-label={`Watch ${item.title}`}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E50914] hover:bg-[#F4111D] py-2.5 px-3 text-xs font-bold text-white transition-colors whitespace-nowrap shadow-lg"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Watch
            </button>
            <button
              type="button"
              onClick={handleToggle}
              disabled={toggleList.isPending}
              aria-label={isSaved ? `Remove ${item.title} from Watchlist` : `Add ${item.title} to Watchlist`}
              title={isSaved ? 'In Watchlist' : 'Add to Watchlist'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white transition-colors shrink-0"
            >
              {isSaved ? <Check className="h-4 w-4 text-[#A78BFA]" /> : <Bookmark className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleShare}
              aria-label={`Share ${item.title}`}
              title="Share"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white transition-colors shrink-0"
            >
              <Share2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mobile Watchlist & Share Tap Buttons (top-left so they never overlap top-right age badge) */}
        <div className="sm:hidden absolute top-2 left-2 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggle}
            disabled={toggleList.isPending}
            aria-label={isSaved ? `Remove ${item.title} from Watchlist` : `Add ${item.title} to Watchlist`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#080A10]/70 border border-white/15 backdrop-blur-md text-white active:scale-90 transition-transform"
          >
            {isSaved ? <Check className="h-3.5 w-3.5 text-[#A78BFA]" /> : <Bookmark className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleShare}
            aria-label={`Share ${item.title}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#080A10]/70 border border-white/15 backdrop-blur-md text-white active:scale-90 transition-transform"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Continue Watching Progress Bar */}
        {typeof item.progressPercent === 'number' && item.progressPercent > 0 && (
          <div className="absolute bottom-0 left-0 right-0 z-30 h-1 bg-white/20">
            <div
              className="h-full bg-[#E50914] transition-all"
              style={{ width: `${Math.min(100, Math.max(2, item.progressPercent))}%` }}
            />
          </div>
        )}
      </div>

      {/* Information Under Poster */}
      <div className="mt-3 px-0.5 space-y-0.5">
        <h3 className="font-display text-[17px] sm:text-[18px] lg:text-[19px] font-bold text-white leading-snug truncate group-hover:text-[#F5F5FF] transition-colors">
          {item.title}
        </h3>
        {metaParts.length > 0 && (
          <p className="text-[14px] sm:text-[15px] text-[#9CA3AF] leading-snug truncate tabular-nums">
            {metaParts.join(' · ')}
          </p>
        )}
      </div>
    </Link>
  );
}
