import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  ExternalLink,
  Info,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Wifi,
  XCircle,
} from 'lucide-react';
import { useDownloads } from '../contexts/DownloadContext';
import { formatBytes, formatEta, formatSpeed } from '../utils/format';
import { PosterArtwork } from '../components/common/PosterArtwork';
import type { DownloadStatus } from '../types';

type FilterTab = 'all' | DownloadStatus;

const TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'downloading', label: 'Downloading' },
  { id: 'completed', label: 'Completed' },
  { id: 'paused', label: 'Paused' },
  { id: 'failed', label: 'Failed' },
  { id: 'cancelled', label: 'Cancelled' },
];

export function DownloadsPage() {
  const {
    tasks,
    maxConcurrent,
    setMaxConcurrent,
    wifiOnly,
    setWifiOnly,
    pauseDownload,
    resumeDownload,
    cancelDownload,
    retryDownload,
    deleteDownload,
  } = useDownloads();

  const [tab, setTab] = useState<FilterTab>('all');

  const filtered = useMemo(
    () => (tab === 'all' ? tasks : tasks.filter((t) => t.status === tab)),
    [tasks, tab]
  );

  return (
    <div className="min-h-screen max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Download Manager</h1>
          <p className="mt-1 text-sm text-[#A1A1B5]">
            Manage authorized direct-media downloads saved via your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[#A1A1B5] bg-[#11111A] border border-white/10 rounded-lg px-3 py-2">
            <span>Max Parallel</span>
            <select
              value={maxConcurrent}
              onChange={(e) => setMaxConcurrent(Number(e.target.value))}
              className="bg-transparent text-white font-semibold focus:outline-none"
            >
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n} className="bg-[#11111A]">{n}</option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => setWifiOnly(!wifiOnly)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              wifiOnly
                ? 'bg-[#8B5CF6]/15 border-[#8B5CF6]/40 text-[#C4B5FD]'
                : 'bg-[#11111A] border-white/10 text-[#A1A1B5] hover:text-white'
            }`}
          >
            <Wifi className="h-3.5 w-3.5" />
            Wi-Fi Only: {wifiOnly ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {/* Honest Browser Download Capability Notice */}
      <div className="mb-6 rounded-xl bg-[#11111A] border border-white/[0.08] px-4 py-3 flex items-start gap-3 text-xs text-[#A1A1B5] leading-relaxed">
        <Info className="h-4 w-4 text-[#8B5CF6] shrink-0 mt-0.5" />
        <span>
          Only explicitly authorized direct media URLs can be downloaded. Browser downloads do not support persistent OS-level background queues or universal byte-range pause/resume; restarting a paused stream re-buffers from the start. Native Android background downloading will be powered by WorkManager / DownloadManager.
        </span>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {TABS.map((t) => {
          const count = t.id === 'all' ? tasks.length : tasks.filter((x) => x.status === t.id).length;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors tabular-nums ${
                tab === t.id
                  ? 'bg-[#8B5CF6] text-white'
                  : 'bg-[#11111A] border border-white/[0.06] text-[#A1A1B5] hover:text-white'
              }`}
            >
              {t.label} · {count}
            </button>
          );
        })}
      </div>

      {/* Task List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] py-16 px-6 text-center">
          <Download className="h-10 w-10 text-[#707089] mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-white">No downloads in this view</h2>
          <p className="mt-1.5 text-sm text-[#A1A1B5]">
            Open any movie or episode with authorized downloads enabled to add it here.
          </p>
          <Link
            to="/movies"
            className="mt-5 inline-block rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2.5 text-xs font-semibold text-white"
          >
            Browse Movies
          </Link>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((task) => (
            <div
              key={task.id}
              className="flex flex-col sm:flex-row gap-4 rounded-2xl bg-[#11111A] border border-white/[0.06] p-4"
            >
              <div className="w-24 sm:w-28 aspect-[2/3] sm:aspect-video rounded-xl overflow-hidden shrink-0 bg-[#171724]">
                <PosterArtwork src={task.thumbnailUrl} alt={task.title} title={task.title} variant="landscape" />
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-semibold text-white truncate">{task.title}</h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#8D8DA6] tabular-nums">
                      <span>{task.quality}</span>
                      <span aria-hidden="true">·</span>
                      <span>{task.totalBytes > 0 ? formatBytes(task.totalBytes) : 'Size pending'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize text-[#C4B5FD]">{task.status}</span>
                    </div>
                  </div>
                  <span className="text-sm font-mono font-semibold text-white tabular-nums shrink-0">
                    {Math.round(task.progress)}%
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      task.status === 'completed'
                        ? 'bg-emerald-500'
                        : task.status === 'failed' || task.status === 'cancelled'
                        ? 'bg-[#E50914]'
                        : 'bg-[#8B5CF6]'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, task.progress))}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A1A1B5] tabular-nums">
                  <div className="flex flex-wrap items-center gap-3">
                    {task.status === 'downloading' && (
                      <>
                        <span>{formatSpeed(task.speedBps)}</span>
                        <span>ETA: {formatEta(task.etaSeconds)}</span>
                      </>
                    )}
                    {task.error && <span className="text-[#FCA5A5]">{task.error}</span>}
                    {task.status === 'completed' && <span className="text-emerald-400">Saved as {task.fileName}</span>}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {task.status === 'downloading' && (
                      <button
                        type="button"
                        onClick={() => pauseDownload(task.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/15 px-2.5 py-1.5 text-white"
                        aria-label="Pause download"
                      >
                        <Pause className="h-3.5 w-3.5" /> Pause
                      </button>
                    )}
                    {task.status === 'paused' && (
                      <button
                        type="button"
                        onClick={() => resumeDownload(task.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-2.5 py-1.5 text-white"
                        aria-label="Resume download"
                      >
                        <Play className="h-3.5 w-3.5" /> Resume
                      </button>
                    )}
                    {(task.status === 'downloading' || task.status === 'paused') && (
                      <button
                        type="button"
                        onClick={() => cancelDownload(task.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-[#E50914]/20 px-2.5 py-1.5 text-[#FCA5A5]"
                        aria-label="Cancel download"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancel
                      </button>
                    )}
                    {(task.status === 'failed' || task.status === 'cancelled') && (
                      <button
                        type="button"
                        onClick={() => retryDownload(task.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-2.5 py-1.5 text-white"
                        aria-label="Retry download"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Retry
                      </button>
                    )}
                    {task.sourceUrl && (
                      <a
                        href={task.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-[#C4B5FD]"
                        aria-label="Open direct authorized file"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteDownload(task.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/5 hover:bg-[#E50914]/20 px-2.5 py-1.5 text-[#8D8DA6] hover:text-[#FCA5A5]"
                      aria-label="Delete download entry"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
