import type { ShareableContent } from '../types';

/**
 * Builds the canonical public OTT HUB details page URL.
 * Never includes private iframe URLs, video streams, or download links.
 */
export function getContentShareUrl(content: ShareableContent): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://otthub.ai.studio';
  if (content.kind === 'series') {
    if (content.episodeId) {
      return `${origin}/series/${encodeURIComponent(content.id)}?ep=${encodeURIComponent(content.episodeId)}`;
    }
    return `${origin}/series/${encodeURIComponent(content.id)}`;
  }
  return `${origin}/movies/${encodeURIComponent(content.id)}`;
}

/**
 * Generates a clean, professional sharing message from actual catalog metadata.
 */
export function buildWhatsAppShareMessage(content: ShareableContent): string {
  const url = getContentShareUrl(content);
  const noun = content.kind === 'series' ? 'web series' : 'movie';
  const label = content.kind === 'series' ? 'Series' : 'Movie';

  const lines: string[] = [
    `🎬 Check out this ${noun} on OTT HUB!`,
    '',
    `${label}: ${content.title}`,
  ];
  if (content.episodeLabel) lines.push(`Episode: ${content.episodeLabel}`);
  if (content.year) lines.push(`Year: ${content.year}`);
  if (content.language) lines.push(`Language: ${content.language}`);
  lines.push('');
  lines.push(`Watch here: ${url}`);

  return lines.join('\n');
}

/**
 * Generates the official cross-platform WhatsApp share URL (works on Android, iOS & Desktop).
 */
export function getWhatsAppShareUrl(content: ShareableContent): string {
  const text = buildWhatsAppShareMessage(content);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function openWhatsAppShare(content: ShareableContent): void {
  const url = getWhatsAppShareUrl(content);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function nativeShareContent(content: ShareableContent): Promise<'shared' | 'unsupported' | 'cancelled'> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }
  try {
    await navigator.share({
      title: `${content.title} — OTT HUB`,
      text: buildWhatsAppShareMessage(content),
      url: getContentShareUrl(content),
    });
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}
