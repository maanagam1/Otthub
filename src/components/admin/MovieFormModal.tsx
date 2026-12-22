import React, { useMemo, useState } from 'react';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { CheckCircle2, ChevronDown, ChevronUp, Loader2, Plus, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { storage } from '../../lib/firebase';
import { movieSchema } from '../../lib/validation';
import { extractEmbedUrlFromInput, isApprovedEmbedUrl, isValidHttpsUrl } from '../../lib/security';
import { slugify } from '../../utils/format';
import type {
  ContentAvailabilityStatus,
  ContentRightsStatus,
  DownloadQuality,
  DownloadSource,
  Movie,
  StreamingSource,
} from '../../types';

interface MovieFormModalProps {
  initial?: Movie | null;
  prefill?: Partial<Movie> | null;
  approvedDomains: string[];
  onApproveDomain?: (domain: string) => Promise<void>;
  onClose: () => void;
  onSave: (data: Omit<Movie, 'id' | 'createdAt' | 'updatedAt' | 'views'>, existingId?: string) => Promise<void>;
}

export function MovieFormModal({
  initial,
  prefill,
  approvedDomains,
  onApproveDomain,
  onClose,
  onSave,
}: MovieFormModalProps) {
  const seed = initial || prefill;
  const [title, setTitle] = useState(seed?.title || '');
  const [year, setYear] = useState(String(seed?.year || 2026));
  const [language, setLanguage] = useState(seed?.language || 'Hindi');
  const [posterUrl, setPosterUrl] = useState(seed?.posterUrl || '');
  const [bannerUrl, setBannerUrl] = useState(seed?.bannerUrl || '');
  const [videoInput, setVideoInput] = useState(seed?.embedUrl || '');
  const [status, setStatus] = useState<'draft' | 'published'>(seed?.status || 'draft');
  const [featured, setFeatured] = useState(Boolean(seed?.featured));
  const [trending, setTrending] = useState(Boolean(seed?.trending));
  const [popular, setPopular] = useState(Boolean(seed?.popular));
  const [downloadAllowed, setDownloadAllowed] = useState(Boolean(seed?.downloadAllowed));
  // Rights & Source verification (default new titles to Unverified so they stay blocked until authorized)
  const [contentSource, setContentSource] = useState(seed?.contentSource || '');
  const [originalSourceUrl, setOriginalSourceUrl] = useState(seed?.originalSourceUrl || '');
  const [rightsStatus, setRightsStatus] = useState<ContentRightsStatus | ''>(
    initial ? initial.rightsStatus || '' : 'Unverified'
  );
  const [authorizationEvidence, setAuthorizationEvidence] = useState(seed?.authorizationEvidence || '');
  const [rightsNotes, setRightsNotes] = useState(seed?.rightsNotes || '');
  const [availabilityStatus, setAvailabilityStatus] = useState<ContentAvailabilityStatus>(
    seed?.availabilityStatus || 'active'
  );
  const [downloadSources, setDownloadSources] = useState<DownloadSource[]>(seed?.downloadSources || []);

  // Optional extended details (collapsed by default to preserve quick-add workflow)
  const [showMore, setShowMore] = useState(false);
  const [originalTitle, setOriginalTitle] = useState(seed?.originalTitle || '');
  const [slug, setSlug] = useState(seed?.slug || '');
  const [shortDescription, setShortDescription] = useState(seed?.shortDescription || '');
  const [description, setDescription] = useState(seed?.description || '');
  const [duration, setDuration] = useState(seed?.duration || '');
  const [director, setDirector] = useState(seed?.director || '');
  const [castText, setCastText] = useState((seed?.cast || []).join(', '));
  const [genresText, setGenresText] = useState((seed?.genres || []).join(', '));
  const [audioLangsText, setAudioLangsText] = useState((seed?.audioLanguages || []).join(', '));
  const [subtitleLangsText, setSubtitleLangsText] = useState((seed?.subtitleLanguages || []).join(', '));
  const [region, setRegion] = useState(seed?.region || '');
  const [rating, setRating] = useState(seed?.rating !== undefined ? String(seed.rating) : '');
  const [maturityRating, setMaturityRating] = useState(seed?.maturityRating || '');
  const [contentRating, setContentRating] = useState(seed?.contentRating || '');
  const [trailerUrl, setTrailerUrl] = useState(seed?.trailerUrl || '');
  const [availabilityLabel, setAvailabilityLabel] = useState(seed?.availabilityLabel || '');
  const [scheduledReleaseAt, setScheduledReleaseAt] = useState(seed?.scheduledReleaseAt || '');

  const [uploading, setUploading] = useState<'poster' | 'banner' | null>(null);
  const [approvingDomain, setApprovingDomain] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const extracted = useMemo(() => extractEmbedUrlFromInput(videoInput), [videoInput]);
  const embedCheck = useMemo(
    () => (extracted.url ? isApprovedEmbedUrl(extracted.url, approvedDomains) : null),
    [extracted.url, approvedDomains]
  );

  const handleFileUpload = async (file: File, target: 'poster' | 'banner') => {
    setUploading(target);
    setError('');
    try {
      const storageRef = ref(storage, `${target}s/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      if (target === 'poster') setPosterUrl(url);
      else setBannerUrl(url);
    } catch {
      setError('Storage upload failed. Verify Firebase Storage rules or paste an HTTPS artwork URL.');
    } finally {
      setUploading(null);
    }
  };

  const addDownloadRow = () => {
    setDownloadSources((prev) => [
      ...prev,
      { id: `dl_${Date.now()}`, quality: '720p', url: '', fileSizeBytes: 0, authorized: true },
    ]);
  };

  const handleApproveNewDomain = async () => {
    if (!embedCheck?.domain || !onApproveDomain) return;
    setApprovingDomain(true);
    setError('');
    try {
      await onApproveDomain(embedCheck.domain);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve domain.');
    } finally {
      setApprovingDomain(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmbedUrl = extracted.url;

    if (videoInput.trim() && !cleanEmbedUrl) {
      setError('Could not find a valid src="https://..." URL inside the pasted embed code.');
      return;
    }

    if (cleanEmbedUrl && !isValidHttpsUrl(cleanEmbedUrl)) {
      setError('Video URL must be a valid HTTPS link.');
      return;
    }

    if (cleanEmbedUrl) {
      const check = isApprovedEmbedUrl(cleanEmbedUrl, approvedDomains);
      if (!check.ok) {
        setError(check.reason || 'Streaming URL domain is not approved.');
        return;
      }
    }

    const splitCsv = (val: string) =>
      val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    const parsedGenres = splitCsv(genresText);
    const parsedRating = rating.trim() ? Number(rating) : undefined;

    const isRestrictedRights =
      rightsStatus === 'Unverified' || rightsStatus === 'Disputed' || rightsStatus === 'Removed';
    const effectiveAvailability: ContentAvailabilityStatus = isRestrictedRights
      ? 'disabled'
      : availabilityStatus;
    const effectiveStatus: 'draft' | 'published' =
      isRestrictedRights || effectiveAvailability === 'disabled' ? 'draft' : status;

    const parsed = movieSchema.safeParse({
      title,
      originalTitle: originalTitle.trim() || undefined,
      slug: slug.trim() || slugify(title),
      description: description.trim(),
      shortDescription: shortDescription.trim() || undefined,
      year: Number(year),
      duration: duration.trim(),
      language,
      audioLanguages: splitCsv(audioLangsText),
      subtitleLanguages: splitCsv(subtitleLangsText),
      region: region.trim(),
      rating: typeof parsedRating === 'number' && Number.isFinite(parsedRating) ? parsedRating : undefined,
      maturityRating: maturityRating.trim(),
      contentRating: contentRating.trim() || undefined,
      genres: parsedGenres.length > 0 ? parsedGenres : ['General'],
      cast: splitCsv(castText),
      director: director.trim(),
      posterUrl,
      bannerUrl,
      trailerUrl: trailerUrl.trim(),
      embedUrl: cleanEmbedUrl,
      contentSource: contentSource.trim() || undefined,
      originalSourceUrl: originalSourceUrl.trim() || '',
      rightsStatus: rightsStatus || undefined,
      authorizationEvidence: authorizationEvidence.trim() || undefined,
      rightsNotes: rightsNotes.trim() || undefined,
      availabilityStatus: rightsStatus ? effectiveAvailability : seed?.availabilityStatus,
      availabilityLabel: availabilityLabel.trim(),
      scheduledReleaseAt: scheduledReleaseAt.trim() || undefined,
      downloadAllowed,
      status: effectiveStatus,
      featured,
      trending,
      popular,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please check the movie details.');
      return;
    }

    const isDirectVideo = /\.(mp4|webm|m4v)(\?|$)/i.test(cleanEmbedUrl) && !extracted.fromIframe;
    const streamingSources: StreamingSource[] = cleanEmbedUrl
      ? [
          {
            id: 'primary',
            label: isDirectVideo ? 'Primary Direct Stream (HD)' : 'Primary Authorized Embed',
            type: isDirectVideo ? 'html5' : 'iframe',
            url: cleanEmbedUrl,
            quality: '1080p',
          },
        ]
      : [];

    setSaving(true);
    try {
      await onSave(
        {
          ...parsed.data,
          embedUrl: cleanEmbedUrl,
          streamingSources,
          downloadSources: downloadAllowed
            ? downloadSources.filter((s) => s.url.trim().startsWith('https://'))
            : [],
        },
        initial?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save movie.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-2xl my-8 rounded-2xl bg-[#11111A] border border-white/10 shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">
            {initial ? 'Edit Movie' : 'Add New Movie'}
          </h2>
          <button type="button" onClick={onClose} className="text-[#8D8DA6] hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-4 text-sm">
          {error && (
            <div className="rounded-lg bg-[#E50914]/15 border border-[#E50914]/30 px-4 py-2.5 text-xs text-[#FCA5A5]">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs text-[#A1A1B5] mb-1">Title *</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="Enter movie title"
              className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[#A1A1B5] mb-1">Year</label>
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white focus:outline-none focus:border-[#8B5CF6]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#A1A1B5] mb-1">Language</label>
              <input
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white focus:outline-none focus:border-[#8B5CF6]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#A1A1B5] mb-1">Publish Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'draft' | 'published')}
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white focus:outline-none focus:border-[#8B5CF6]"
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#A1A1B5] mb-1">Poster URL (HTTPS)</label>
              <div className="flex gap-2">
                <input
                  value={posterUrl}
                  onChange={(e) => setPosterUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 min-w-0 rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white focus:outline-none focus:border-[#8B5CF6]"
                />
                <label className="shrink-0 cursor-pointer rounded-lg bg-white/10 hover:bg-white/15 px-3 py-2 inline-flex items-center justify-center">
                  {uploading === 'poster' ? <Loader2 className="h-4 w-4 animate-spin text-white" /> : <Upload className="h-4 w-4 text-white" />}
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFileUpload(f, 'poster'); }} />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#A1A1B5] mb-1">Banner URL (HTTPS)</label>
              <div className="flex gap-2">
                <input
                  value={bannerUrl}
                  onChange={(e) => setBannerUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 min-w-0 rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white focus:outline-none focus:border-[#8B5CF6]"
                />
                <label className="shrink-0 cursor-pointer rounded-lg bg-white/10 hover:bg-white/15 px-3 py-2 inline-flex items-center justify-center">
                  {uploading === 'banner' ? <Loader2 className="h-4 w-4 animate-spin text-white" /> : <Upload className="h-4 w-4 text-white" />}
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFileUpload(f, 'banner'); }} />
                </label>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#A1A1B5] mb-1">
              Video URL or Iframe Embed Code (HTTPS)
            </label>
            <textarea
              rows={3}
              value={videoInput}
              onChange={(e) => setVideoInput(e.target.value)}
              placeholder={'Paste a direct HTTPS URL or full <iframe> embed snippet, e.g.\n<div ...><iframe src="https://hdplay4u.tv/tt27988879" ...></iframe></div>'}
              className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs font-mono text-white placeholder:text-[#5F5F78] focus:outline-none focus:border-[#8B5CF6]"
            />
            {extracted.url && (
              <div className="mt-2 rounded-lg bg-[#171724] border border-white/[0.08] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0 flex items-center gap-2">
                  {embedCheck?.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  )}
                  <span className="text-[#C4B5FD] truncate">
                    {extracted.fromIframe ? 'Extracted iframe URL: ' : 'Stream URL: '}
                    <span className="text-white font-mono">{extracted.url}</span>
                  </span>
                </div>
                {embedCheck && !embedCheck.ok && embedCheck.domain && onApproveDomain && (
                  <button
                    type="button"
                    disabled={approvingDomain}
                    onClick={() => void handleApproveNewDomain()}
                    className="shrink-0 rounded-md bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/30 border border-[#8B5CF6]/40 px-2.5 py-1 text-[11px] font-semibold text-[#DDD6FE] disabled:opacity-60"
                  >
                    {approvingDomain ? 'Approving…' : `Approve ${embedCheck.domain}`}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-5 pt-1 text-xs text-[#D4D4E4]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} className="accent-[#8B5CF6]" /> Featured Hero
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={trending} onChange={(e) => setTrending(e.target.checked)} className="accent-[#8B5CF6]" /> Trending
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={popular} onChange={(e) => setPopular(e.target.checked)} className="accent-[#8B5CF6]" /> Popular
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={downloadAllowed} onChange={(e) => setDownloadAllowed(e.target.checked)} className="accent-[#8B5CF6]" /> Allow Authorized Downloads
            </label>
          </div>

          {downloadAllowed && (
            <div className="rounded-xl bg-[#171724] border border-white/[0.06] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Authorized Download Sources</span>
                <button type="button" onClick={addDownloadRow} className="inline-flex items-center gap-1 text-xs text-[#C4B5FD] hover:text-white">
                  <Plus className="h-3.5 w-3.5" /> Add Quality
                </button>
              </div>
              {downloadSources.map((src, i) => (
                <div key={src.id} className="grid sm:grid-cols-12 gap-2 items-center">
                  <select
                    value={src.quality}
                    onChange={(e) => setDownloadSources((prev) => prev.map((x, idx) => idx === i ? { ...x, quality: e.target.value as DownloadQuality } : x))}
                    className="sm:col-span-2 rounded-lg bg-[#11111A] border border-white/10 px-2 py-1.5 text-xs text-white"
                  >
                    {(['360p', '480p', '720p', '1080p', 'Original'] as DownloadQuality[]).map((q) => (
                      <option key={q} value={q}>{q}</option>
                    ))}
                  </select>
                  <input
                    value={src.url}
                    onChange={(e) => setDownloadSources((prev) => prev.map((x, idx) => idx === i ? { ...x, url: e.target.value } : x))}
                    placeholder="https://...direct-file.mp4"
                    className="sm:col-span-7 rounded-lg bg-[#11111A] border border-white/10 px-3 py-1.5 text-xs text-white"
                  />
                  <input
                    type="number"
                    value={src.fileSizeBytes || ''}
                    onChange={(e) => setDownloadSources((prev) => prev.map((x, idx) => idx === i ? { ...x, fileSizeBytes: Number(e.target.value) || 0 } : x))}
                    placeholder="Bytes"
                    className="sm:col-span-2 rounded-lg bg-[#11111A] border border-white/10 px-2 py-1.5 text-xs text-white"
                  />
                  <button type="button" onClick={() => setDownloadSources((prev) => prev.filter((_, idx) => idx !== i))} className="sm:col-span-1 flex justify-center text-[#8D8DA6] hover:text-[#FCA5A5]">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {/* Content Rights & Source Verification */}
          <div className="rounded-xl bg-[#171724] border border-violet-500/25 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-white flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-violet-400" />
                Content Rights & Source Verification
              </span>
              {(rightsStatus === 'Unverified' || rightsStatus === 'Disputed' || rightsStatus === 'Removed' || availabilityStatus === 'disabled') && (
                <span className="text-[10px] font-semibold text-amber-300">
                  Saved as Draft (Blocked Publicly)
                </span>
              )}
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[#A1A1B5] mb-1">Content Source</label>
                <input
                  value={contentSource}
                  onChange={(e) => setContentSource(e.target.value)}
                  placeholder="Studio / Distributor / Official Partner"
                  className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[#A1A1B5] mb-1">Original Source URL (HTTPS)</label>
                <input
                  type="url"
                  value={originalSourceUrl}
                  onChange={(e) => setOriginalSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[#A1A1B5] mb-1">Rights Status</label>
                <select
                  value={rightsStatus}
                  onChange={(e) => setRightsStatus(e.target.value as ContentRightsStatus | '')}
                  className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white"
                >
                  {initial && !initial.rightsStatus && (
                    <option value="">Legacy (Not Yet Reviewed)</option>
                  )}
                  <option value="Licensed">Licensed (Public Allowed)</option>
                  <option value="Authorized">Authorized (Public Allowed)</option>
                  <option value="Unverified">Unverified (Unpublished / Blocked)</option>
                  <option value="Disputed">Disputed (Unpublished / Blocked)</option>
                  <option value="Removed">Removed (Unpublished / Blocked)</option>
                </select>
              </div>
              <div>
                <label className="block text-[#A1A1B5] mb-1">Availability</label>
                <select
                  value={availabilityStatus}
                  onChange={(e) => setAvailabilityStatus(e.target.value as ContentAvailabilityStatus)}
                  disabled={rightsStatus === 'Unverified' || rightsStatus === 'Disputed' || rightsStatus === 'Removed'}
                  className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white disabled:opacity-50"
                >
                  <option value="active">Active</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[#A1A1B5] mb-1">Authorization / License Evidence</label>
              <input
                value={authorizationEvidence}
                onChange={(e) => setAuthorizationEvidence(e.target.value)}
                maxLength={1000}
                placeholder="Agreement reference ID, studio email confirmation, or official license link"
                className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#A1A1B5] mb-1">Rights Notes (Internal)</label>
              <input
                value={rightsNotes}
                onChange={(e) => setRightsNotes(e.target.value)}
                maxLength={1000}
                placeholder="Optional legal or licensing verification notes"
                className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white"
              />
            </div>
            <p className="text-[11px] text-[#8D8DA6]">
              Titles marked Unverified, Disputed, or Removed remain unpublished and unavailable for
              public streaming until verified as Licensed or Authorized.
            </p>
          </div>

          {/* Collapsible More Details (Optional) */}
          <div className="rounded-xl bg-[#171724]/70 border border-white/[0.06] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-[#C4B5FD] hover:bg-white/[0.03]"
            >
              <span>More Details (Optional)</span>
              {showMore ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showMore && (
              <div className="p-4 pt-2 border-t border-white/[0.05] space-y-3 text-xs">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">Original Title</label>
                    <input value={originalTitle} onChange={(e) => setOriginalTitle(e.target.value)} className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">URL Slug</label>
                    <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="auto-generated-from-title" className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                </div>
                <div>
                  <label className="block text-[#8D8DA6] mb-1">Short Description</label>
                  <input value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} maxLength={400} className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-[#8D8DA6] mb-1">Full Description</label>
                  <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                </div>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">Duration</label>
                    <input value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="2h 15m" className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">Rating (0–10)</label>
                    <input type="number" step="0.1" min="0" max="10" value={rating} onChange={(e) => setRating(e.target.value)} className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">Region Collection</label>
                    <input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="Bollywood, Hollywood..." className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                </div>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">Maturity Rating</label>
                    <input value={maturityRating} onChange={(e) => setMaturityRating(e.target.value)} placeholder="UA 16+" className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">Content Rating</label>
                    <input value={contentRating} onChange={(e) => setContentRating(e.target.value)} placeholder="PG-13 / A" className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">Scheduled Release</label>
                    <input type="datetime-local" value={scheduledReleaseAt} onChange={(e) => setScheduledReleaseAt(e.target.value)} className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">Genres (comma separated)</label>
                    <input value={genresText} onChange={(e) => setGenresText(e.target.value)} placeholder="Action, Thriller" className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">Director</label>
                    <input value={director} onChange={(e) => setDirector(e.target.value)} className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                </div>
                <div>
                  <label className="block text-[#8D8DA6] mb-1">Cast (comma separated)</label>
                  <input value={castText} onChange={(e) => setCastText(e.target.value)} className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">Audio Languages (comma separated)</label>
                    <input value={audioLangsText} onChange={(e) => setAudioLangsText(e.target.value)} placeholder="Hindi, English" className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">Subtitle Languages (comma separated)</label>
                    <input value={subtitleLangsText} onChange={(e) => setSubtitleLangsText(e.target.value)} placeholder="English, Hindi" className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">Trailer URL (HTTPS)</label>
                    <input value={trailerUrl} onChange={(e) => setTrailerUrl(e.target.value)} placeholder="https://..." className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-[#8D8DA6] mb-1">Availability Label</label>
                    <input value={availabilityLabel} onChange={(e) => setAvailabilityLabel(e.target.value)} placeholder="Authorized HD Stream" className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-white/[0.06] flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg bg-white/10 hover:bg-white/15 px-4 py-2 text-xs font-semibold text-white">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2 text-xs font-semibold text-white disabled:opacity-60">
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {initial ? 'Save Changes' : 'Create Movie'}
          </button>
        </div>
      </form>
    </div>
  );
}
