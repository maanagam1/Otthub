export const DEFAULT_APPROVED_EMBED_DOMAINS: string[] = [
  'www.youtube-nocookie.com',
  'www.youtube.com',
  'player.vimeo.com',
  'commondatastorage.googleapis.com',
  'archive.org',
  'storage.googleapis.com',
  'firebasestorage.googleapis.com',
  'interactive-examples.mdn.mozilla.net',
  'hdplay4u.tv',
];

/**
 * Safely extracts an HTTPS video/embed URL from either a direct URL string
 * or a pasted HTML <iframe> embed snippet (never executes or injects raw HTML).
 */
export function extractEmbedUrlFromInput(raw: string): { url: string; fromIframe: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return { url: '', fromIframe: false };

  if (/<iframe\b/i.test(trimmed)) {
    const match = trimmed.match(/<iframe\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const extracted = (match?.[1] || match?.[2] || match?.[3] || '').trim();
    return { url: extracted, fromIframe: true };
  }

  return { url: trimmed, fromIframe: false };
}

export function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(id);
}

export function sanitizeId(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_\-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 96);
}

export function isSafeAssetOrHttpsUrl(raw?: string): boolean {
  if (!raw || raw.trim() === '') return true;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/src/assets/images/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidHttpsUrl(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.includes('<') || trimmed.includes('>') || trimmed.toLowerCase().includes('javascript:')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function extractDomain(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return null;
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isApprovedEmbedUrl(raw: string, approvedDomains: string[] = DEFAULT_APPROVED_EMBED_DOMAINS): {
  ok: boolean;
  reason?: string;
  domain?: string;
} {
  if (!raw || raw.trim() === '') {
    return { ok: false, reason: 'No streaming URL provided.' };
  }
  if (!isValidHttpsUrl(raw)) {
    return { ok: false, reason: 'Only valid HTTPS URLs are permitted. Raw HTML, scripts, and HTTP URLs are blocked.' };
  }
  const host = extractDomain(raw);
  if (!host) {
    return { ok: false, reason: 'Unable to parse streaming host domain.' };
  }
  const normalizedList = approvedDomains.map((d) => d.trim().toLowerCase()).filter(Boolean);
  const matched = normalizedList.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
  if (!matched) {
    return {
      ok: false,
      domain: host,
      reason: `Domain "${host}" is not on the approved embed allowlist. Add it under Admin → Platform Settings if authorized.`,
    };
  }
  return { ok: true, domain: host };
}

export function isApprovedDirectMediaUrl(raw: string): boolean {
  if (!isValidHttpsUrl(raw)) return false;
  const lowered = raw.trim().toLowerCase();
  // Reject obvious iframe/page watch links as direct media unless explicitly a file/storage endpoint
  if (lowered.includes('youtube.com/watch') || lowered.includes('youtube.com/embed') || lowered.includes('vimeo.com/video')) {
    return false;
  }
  return true;
}

export function sanitizeFileName(title: string, quality: string, url: string): string {
  const cleanTitle = title
    .replace(/[^a-zA-Z0-9\s\-_]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 60) || 'ott_hub_media';
  const extMatch = url.split('?')[0].match(/\.(mp4|webm|m4v|mkv|mov)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'mp4';
  return `${cleanTitle}_${quality}.${ext}`;
}
