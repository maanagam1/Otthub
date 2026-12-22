import type { MediaCardItem } from '../components/cards/MediaCard';
import type { Movie, Series } from '../types';

const LANGUAGE_CODE_MAP: Record<string, string> = {
  hindi: 'HI',
  english: 'EN',
  tamil: 'TA',
  telugu: 'TE',
  punjabi: 'PA',
  malayalam: 'ML',
  kannada: 'KN',
  bengali: 'BN',
  marathi: 'MR',
  gujarati: 'GU',
  bhojpuri: 'BH',
  urdu: 'UR',
  korean: 'KO',
  japanese: 'JA',
  spanish: 'ES',
  french: 'FR',
  german: 'DE',
  chinese: 'ZH',
  mandarin: 'ZH',
};

export function getLanguageCode(language?: string): string {
  const clean = (language || '').trim();
  if (!clean) return '';
  const mapped = LANGUAGE_CODE_MAP[clean.toLowerCase()];
  if (mapped) return mapped;
  return clean.slice(0, 2).toUpperCase();
}

export function getLanguageCodes(primary?: string, extras?: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (val?: string) => {
    const code = getLanguageCode(val);
    if (code && !seen.has(code)) {
      seen.add(code);
      out.push(code);
    }
  };
  push(primary);
  if (Array.isArray(extras)) {
    for (const lang of extras) push(lang);
  }
  return out.slice(0, 4);
}

export function getSeasonLabel(seasonCount?: number): string | undefined {
  if (typeof seasonCount !== 'number' || !Number.isFinite(seasonCount) || seasonCount <= 0) {
    return undefined;
  }
  const n = Math.floor(seasonCount);
  const pad = (v: number) => String(v).padStart(2, '0');
  if (n === 1) return 'S01';
  return `S01-S${pad(n)}`;
}

export function getAgeRatingBadgeClass(raw?: string): string {
  const val = (raw || '').trim().toUpperCase();
  if (val === 'A' || val.includes('18+') || val === 'R' || val === 'NC-17') {
    return 'bg-[#7F1D1D]/90 border-[#EF4444]/60 text-[#FECACA]';
  }
  if (val.includes('16') || val.includes('TV-MA')) {
    return 'bg-[#7C2D12]/90 border-[#F97316]/55 text-[#FED7AA]';
  }
  if (val.includes('13') || val.includes('PG-13') || val.startsWith('UA')) {
    return 'bg-[#312E81]/90 border-[#8B5CF6]/55 text-[#DDD6FE]';
  }
  if (val === 'U' || val === 'G' || val.includes('ALL')) {
    return 'bg-[#064E3B]/90 border-[#10B981]/55 text-[#A7F3D0]';
  }
  return 'bg-[#080A10]/85 border-white/25 text-white';
}

export function movieToCard(m: Movie): MediaCardItem {
  const ageRating = (m.maturityRating || m.contentRating || '').trim() || undefined;
  return {
    id: m.id,
    kind: 'movie',
    title: m.title,
    posterUrl: m.posterUrl,
    bannerUrl: m.bannerUrl,
    accentColor: m.accentColor,
    year: m.year,
    duration: m.duration || undefined,
    language: m.language,
    languageCodes: getLanguageCodes(m.language, m.audioLanguages),
    ageRating,
    rating: m.rating,
    genre: m.genres[0],
  };
}

export function seriesToCard(s: Series): MediaCardItem {
  const ageRating = (s.maturityRating || '').trim() || undefined;
  return {
    id: s.id,
    kind: 'series',
    title: s.title,
    posterUrl: s.posterUrl,
    bannerUrl: s.bannerUrl,
    accentColor: s.accentColor,
    year: s.year,
    language: s.language,
    languageCodes: getLanguageCodes(s.language),
    seasonLabel: getSeasonLabel(s.seasonCount),
    ageRating,
    rating: s.rating,
    genre: s.genres[0],
  };
}

export function matchesLanguageFilter(
  item: { language?: string; audioLanguages?: string[] },
  filterLang: string
): boolean {
  const target = filterLang.trim().toLowerCase();
  if (!target || target === 'all') return true;
  if ((item.language || '').toLowerCase() === target) return true;
  if ((item.language || '').toLowerCase().includes(target)) return true;
  if (Array.isArray(item.audioLanguages)) {
    return item.audioLanguages.some((l) => l.toLowerCase() === target || l.toLowerCase().includes(target));
  }
  return false;
}

export function isSouthIndianMovie(m: Movie): boolean {
  const southLangs = ['tamil', 'telugu', 'malayalam', 'kannada'];
  if ((m.region || '').toLowerCase().includes('south')) return true;
  if (southLangs.some((l) => (m.language || '').toLowerCase().includes(l))) return true;
  return false;
}
