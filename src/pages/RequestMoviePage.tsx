import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  CheckCircle2,
  Film,
  ImagePlus,
  Loader2,
  Send,
  Trash2,
  Tv,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { formatFirestoreErrorMessage } from '../lib/firebase';
import { movieRequestSchema } from '../lib/validation';
import { createRequestId, submitMovieRequest } from '../services/requests';
import { deleteStorageAssetSafely, uploadRequestPoster } from '../services/storage';
import { ImageCropperModal } from '../components/common/ImageCropperModal';
import { PosterArtwork } from '../components/common/PosterArtwork';
import type { MediaKind } from '../types';

const LANGUAGES = [
  'Hindi',
  'English',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Kannada',
  'Punjabi',
  'Marathi',
  'Bengali',
  'Korean',
  'Japanese',
  'Spanish',
  'Other',
];

const GENRES = [
  '',
  'Action',
  'Thriller',
  'Drama',
  'Comedy',
  'Romantic',
  'Horror',
  'Science Fiction',
  'Crime',
  'Mystery',
  'Fantasy',
  'Documentary',
  'Animation',
  'Biography',
];

export function RequestMoviePage() {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const currentYear = new Date().getFullYear();
  const [contentType, setContentType] = useState<MediaKind>('movie');
  const [title, setTitle] = useState('');
  const [releaseYear, setReleaseYear] = useState(String(currentYear));
  const [language, setLanguage] = useState('Hindi');
  const [genre, setGenre] = useState('');
  const [description, setDescription] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');

  // Optional poster state
  const [posterBlob, setPosterBlob] = useState<Blob | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const [cropperOpen, setCropperOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedTitle, setSubmittedTitle] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (posterPreviewUrl) URL.revokeObjectURL(posterPreviewUrl);
    };
  }, [posterPreviewUrl]);

  const handlePosterConfirmed = (blob: Blob, previewUrl: string) => {
    if (posterPreviewUrl) URL.revokeObjectURL(posterPreviewUrl);
    setPosterBlob(blob);
    setPosterPreviewUrl(previewUrl);
    setCropperOpen(false);
  };

  const handleRemovePoster = () => {
    if (posterPreviewUrl) URL.revokeObjectURL(posterPreviewUrl);
    setPosterBlob(null);
    setPosterPreviewUrl(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);

    const parsed = movieRequestSchema.safeParse({
      contentType,
      title,
      releaseYear,
      language,
      genre,
      description,
      additionalNotes,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Please check the required fields.');
      return;
    }

    setSubmitting(true);
    setUploadProgress(null);

    const requestId = createRequestId(parsed.data.title);
    let uploadedPosterURL = '';
    let uploadedStoragePath = '';

    try {
      // Optional poster upload — NEVER blocks submission when absent
      if (posterBlob) {
        setUploadProgress(0);
        const uploaded = await uploadRequestPoster(user.uid, requestId, posterBlob, (pct) => {
          setUploadProgress(pct);
        });
        uploadedPosterURL = uploaded.downloadURL;
        uploadedStoragePath = uploaded.storagePath;
      }

      await submitMovieRequest({
        requestId,
        userId: user.uid,
        userName: profile?.fullName || profile?.displayName || user.displayName || 'Viewer',
        userPhotoURL: profile?.photoURL || user.photoURL || '',
        contentType: parsed.data.contentType,
        title: parsed.data.title,
        releaseYear: parsed.data.releaseYear,
        language: parsed.data.language,
        genre: parsed.data.genre || '',
        description: parsed.data.description || '',
        posterURL: uploadedPosterURL,
        posterStoragePath: uploadedStoragePath,
        additionalNotes: parsed.data.additionalNotes || '',
      });

      void queryClient.invalidateQueries({ queryKey: ['myMovieRequests', user.uid] });
      void queryClient.invalidateQueries({ queryKey: ['communityRequests'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });

      setSubmittedTitle(parsed.data.title);
      showToast('Request submitted', `"${parsed.data.title}" has been sent to OTT HUB.`, 'success');
    } catch (err) {
      // Safely clean up orphaned poster upload if Firestore submission failed
      if (uploadedStoragePath) {
        await deleteStorageAssetSafely(uploadedStoragePath);
      }
      const msg = formatFirestoreErrorMessage(err);
      setFormError(msg);
      showToast('Request failed', msg, 'error');
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  };

  if (submittedTitle) {
    return (
      <div className="min-h-screen max-w-2xl mx-auto px-4 sm:px-6 pt-28 pb-24">
        <div className="rounded-2xl bg-[#11111A] border border-emerald-500/30 p-8 text-center">
          <div className="h-14 w-14 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="h-7 w-7 text-emerald-400" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Request Submitted!</h1>
          <p className="mt-2 text-sm text-[#A1A1B5] max-w-md mx-auto">
            Your request for <span className="text-white font-semibold">{submittedTitle}</span> has been recorded. You will receive notifications whenever its review status changes.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/my-requests"
              className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2.5 text-xs font-semibold text-white transition-colors"
            >
              View My Requests
            </Link>
            <button
              type="button"
              onClick={() => {
                setSubmittedTitle(null);
                setTitle('');
                setDescription('');
                setAdditionalNotes('');
                setGenre('');
                handleRemovePoster();
              }}
              className="rounded-lg bg-white/[0.06] hover:bg-white/[0.1] px-5 py-2.5 text-xs font-semibold text-white transition-colors"
            >
              Request Another Title
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Request a Movie</h1>
          <p className="mt-1.5 text-sm text-[#A1A1B5]">
            Can’t find a movie or web series? Submit a request and track its status in real time.
          </p>
        </div>
        <Link
          to="/my-requests"
          className="inline-flex items-center justify-center rounded-lg bg-[#171724] hover:bg-[#1E1E2E] border border-white/10 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap self-start sm:self-auto"
        >
          My Requests & Votes
        </Link>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6">
        {/* Main Form Fields */}
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 sm:p-7 space-y-5">
          {/* Content Type Toggle */}
          <div>
            <label className="block text-xs font-medium text-[#A1A1B5] mb-2">Content Type *</label>
            <div className="grid grid-cols-2 gap-3">
              {[
                { id: 'movie' as const, label: 'Movie', icon: Film },
                { id: 'series' as const, label: 'Web Series', icon: Tv },
              ].map(({ id, label, icon: Icon }) => {
                const active = contentType === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setContentType(id)}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-3 px-4 text-sm font-semibold transition-all ${
                      active
                        ? 'bg-[#8B5CF6]/20 border-[#8B5CF6] text-white shadow-[0_0_20px_rgba(139,92,246,0.2)]'
                        : 'bg-[#171724] border-white/10 text-[#A1A1B5] hover:text-white hover:border-white/20'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-[#C4B5FD]' : ''}`} />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="req-title" className="block text-xs font-medium text-[#A1A1B5] mb-1.5">
              {contentType === 'movie' ? 'Movie Name *' : 'Web Series Name *'}
            </label>
            <input
              id="req-title"
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={contentType === 'movie' ? 'e.g. Interstellar' : 'e.g. Dark'}
              className="w-full rounded-lg bg-[#171724] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-[#707089] focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="req-year" className="block text-xs font-medium text-[#A1A1B5] mb-1.5">
                Release Year *
              </label>
              <input
                id="req-year"
                type="number"
                required
                min={1900}
                max={2100}
                value={releaseYear}
                onChange={(e) => setReleaseYear(e.target.value)}
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3.5 py-2.5 text-sm text-white tabular-nums focus:outline-none focus:border-[#8B5CF6]"
              />
            </div>

            <div>
              <label htmlFor="req-lang" className="block text-xs font-medium text-[#A1A1B5] mb-1.5">
                Preferred Language *
              </label>
              <select
                id="req-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="req-genre" className="block text-xs font-medium text-[#A1A1B5] mb-1.5">
                Genre <span className="text-[#707089]">(Optional)</span>
              </label>
              <select
                id="req-genre"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
              >
                <option value="">Select genre (optional)</option>
                {GENRES.filter(Boolean).map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="req-desc" className="block text-xs font-medium text-[#A1A1B5] mb-1.5">
              Description <span className="text-[#707089]">(Optional)</span>
            </label>
            <textarea
              id="req-desc"
              rows={3}
              maxLength={1500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief plot or why you'd like this title added..."
              className="w-full rounded-lg bg-[#171724] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-[#707089] focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>

          <div>
            <label htmlFor="req-notes" className="block text-xs font-medium text-[#A1A1B5] mb-1.5">
              Additional Notes <span className="text-[#707089]">(Optional)</span>
            </label>
            <textarea
              id="req-notes"
              rows={2}
              maxLength={600}
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              placeholder="Dubbed audio preference, season numbers, director name, etc."
              className="w-full rounded-lg bg-[#171724] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-[#707089] focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>

          {uploadProgress !== null && (
            <div className="rounded-xl bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#DDD6FE]">
                <span>Uploading optional poster...</span>
                <span className="tabular-nums font-semibold">{uploadProgress}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#8B5CF6] to-[#E50914] transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {formError && (
            <div className="rounded-xl bg-[#E50914]/15 border border-[#E50914]/35 px-4 py-3 text-xs text-[#FCA5A5]">
              {formError}
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-6 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {submitting
                ? uploadProgress !== null
                  ? `Uploading ${uploadProgress}%...`
                  : 'Submitting...'
                : 'Submit Request'}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => navigate(-1)}
              className="rounded-lg bg-white/[0.06] hover:bg-white/[0.1] px-4 py-2.5 text-sm font-medium text-[#D4D4E4] disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>

        {/* Optional Poster Column */}
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 flex flex-col gap-4 h-fit">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Movie Poster <span className="text-xs font-normal text-[#8D8DA6]">(Optional)</span>
            </h2>
            <p className="text-xs text-[#8D8DA6] mt-1">
              Upload or capture a poster, or submit without one—a default OTT HUB cover will be shown automatically.
            </p>
          </div>

          <div className="aspect-[2/3] w-full rounded-xl overflow-hidden border border-white/10 bg-[#09090F]">
            {posterPreviewUrl ? (
              <img src={posterPreviewUrl} alt="Poster preview" className="w-full h-full object-cover" />
            ) : (
              <PosterArtwork
                alt="Default placeholder"
                title={title.trim() || 'Your Request'}
                subtitle={`${releaseYear || currentYear} · ${language}`}
                accentColor={contentType === 'movie' ? '#8B5CF6' : '#E50914'}
              />
            )}
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setCropperOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/30 border border-[#8B5CF6]/40 px-4 py-2.5 text-xs font-semibold text-[#DDD6FE] transition-colors disabled:opacity-50"
            >
              {posterPreviewUrl ? <Camera className="h-4 w-4" /> : <ImagePlus className="h-4 w-4" />}
              {posterPreviewUrl ? 'Replace / Re-crop Poster' : 'Upload or Capture Poster'}
            </button>

            {posterPreviewUrl && (
              <button
                type="button"
                disabled={submitting}
                onClick={handleRemovePoster}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-white/[0.05] hover:bg-[#E50914]/15 border border-white/10 px-4 py-2 text-xs font-medium text-[#FCA5A5] transition-colors disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove Poster
              </button>
            )}
          </div>
          <p className="text-[11px] text-[#707089] text-center">
            JPG, JPEG, PNG, WEBP · Max 5 MB · Auto-resized
          </p>
        </div>
      </form>

      <ImageCropperModal
        open={cropperOpen}
        shape="poster"
        title="Upload & Crop Poster"
        subtitle="Frame your optional poster in a 2:3 cinematic ratio."
        confirmLabel="Use Poster"
        onClose={() => setCropperOpen(false)}
        onConfirm={handlePosterConfirmed}
      />
    </div>
  );
}
