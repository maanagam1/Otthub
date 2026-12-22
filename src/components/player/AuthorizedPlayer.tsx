import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ExternalLink, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import type { StreamingSource } from '../../types';
import { isApprovedEmbedUrl } from '../../lib/security';

interface AuthorizedPlayerProps {
  title: string;
  sources: StreamingSource[];
  approvedDomains: string[];
  posterUrl?: string;
  initialTimeSeconds?: number;
  onProgress?: (currentSeconds: number, durationSeconds: number) => void;
}

export function AuthorizedPlayer({
  title,
  sources,
  approvedDomains,
  posterUrl,
  initialTimeSeconds = 0,
  onProgress,
}: AuthorizedPlayerProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastReportRef = useRef<number>(0);

  const activeSource = sources[selectedIndex] || sources[0];

  useEffect(() => {
    setLoading(true);
    setErrorMsg(null);
  }, [activeSource?.url]);

  const validation = activeSource
    ? isApprovedEmbedUrl(activeSource.url, approvedDomains)
    : { ok: false, reason: 'No authorized streaming source has been configured for this title yet.' };

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el || !onProgress || !el.duration) return;
    const now = Date.now();
    if (now - lastReportRef.current >= 8000) {
      lastReportRef.current = now;
      onProgress(el.currentTime, el.duration);
    }
  };

  const handleLoadedMetadata = () => {
    setLoading(false);
    const el = videoRef.current;
    if (el && initialTimeSeconds > 5 && el.duration && initialTimeSeconds < el.duration - 10) {
      el.currentTime = initialTimeSeconds;
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black border border-white/10 shadow-2xl">
        {!validation.ok ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#0F0F18]">
            <AlertTriangle className="h-10 w-10 text-[#E50914] mb-3" />
            <h3 className="font-display text-lg font-semibold text-white">Playback Source Unavailable</h3>
            <p className="mt-1.5 max-w-md text-xs sm:text-sm text-[#A1A1B5] leading-relaxed">
              {validation.reason}
            </p>
          </div>
        ) : errorMsg ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#0F0F18]">
            <AlertTriangle className="h-10 w-10 text-[#E50914] mb-3" />
            <h3 className="font-display text-lg font-semibold text-white">Unable to play this source</h3>
            <p className="mt-1.5 max-w-md text-xs sm:text-sm text-[#A1A1B5]">{errorMsg}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setLoading(true);
                  if (videoRef.current) videoRef.current.load();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry Stream
              </button>
              <a
                href={activeSource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 px-4 py-2 text-xs font-semibold text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open Provider Link
              </a>
            </div>
          </div>
        ) : activeSource.type === 'iframe' ? (
          <>
            {loading && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#09090F]">
                <Loader2 className="h-8 w-8 text-[#8B5CF6] animate-spin" />
              </div>
            )}
            <iframe
              key={activeSource.url}
              src={activeSource.url}
              title={title}
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write"
              allowFullScreen
              loading="lazy"
              referrerPolicy="origin-when-cross-origin"
              onLoad={() => setLoading(false)}
              onError={() => {
                setLoading(false);
                setErrorMsg('The provider blocked framing or failed to respond.');
              }}
              className="h-full w-full border-0"
            />
          </>
        ) : (
          <>
            {loading && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/50">
                <Loader2 className="h-8 w-8 text-[#8B5CF6] animate-spin" />
              </div>
            )}
            <video
              ref={videoRef}
              key={activeSource.url}
              src={activeSource.url}
              poster={posterUrl}
              controls
              playsInline
              preload="metadata"
              onLoadedMetadata={handleLoadedMetadata}
              onCanPlay={() => setLoading(false)}
              onWaiting={() => setLoading(true)}
              onPlaying={() => setLoading(false)}
              onTimeUpdate={handleTimeUpdate}
              onError={() => {
                setLoading(false);
                setErrorMsg('This video stream could not be decoded or reached. Try switching sources below.');
              }}
              className="h-full w-full bg-black"
            />
          </>
        )}
      </div>

      {/* Multi-Source Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#11111A] border border-white/[0.06] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#8D8DA6] mr-1">Streaming Source:</span>
          {sources.length > 0 ? (
            sources.map((src, idx) => (
              <button
                key={src.id || idx}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  idx === selectedIndex
                    ? 'bg-[#8B5CF6] text-white'
                    : 'bg-white/[0.05] text-[#A1A1B5] hover:bg-white/10 hover:text-white'
                }`}
              >
                {src.label}
              </button>
            ))
          ) : (
            <span className="text-xs text-[#707089]">No sources configured</span>
          )}
        </div>

        {validation.ok && validation.domain && (
          <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400/90 shrink-0">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Verified HTTPS · {validation.domain}</span>
          </div>
        )}
      </div>
    </div>
  );
}
