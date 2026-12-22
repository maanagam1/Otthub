import { useState } from 'react';
import {
  CheckCircle2,
  Plus,
  Radio,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  deleteStreamingSource,
  logSuperAdminAction,
  saveExtendedPlatformSettings,
  saveStreamingSource,
  updateStreamingSourceHealth,
} from '../../services/admin';
import { extractEmbedUrlFromInput, isApprovedEmbedUrl } from '../../lib/security';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { formatTimestamp } from '../../utils/format';
import type {
  AnalyticsEvent,
  DownloadQuality,
  Episode,
  ManagedStreamingSource,
  Movie,
  PlatformSettings,
} from '../../types';

interface AdminStreamingSourcesTabProps {
  sources: ManagedStreamingSource[];
  movies: Movie[];
  episodes: Episode[];
  settings?: PlatformSettings;
  playbackErrors: AnalyticsEvent[];
  onRefresh: () => void;
}

export function AdminStreamingSourcesTab({
  sources,
  movies,
  episodes,
  settings,
  playbackErrors,
  onRefresh,
}: AdminStreamingSourcesTabProps) {
  const { user, adminRole } = useAuth();
  const { showToast } = useToast();

  const approvedDomains = settings?.approvedEmbedDomains || [];
  const [domainsText, setDomainsText] = useState(approvedDomains.join('\n'));

  const [name, setName] = useState('');
  const [contentType, setContentType] = useState<'movie' | 'episode'>('movie');
  const [contentId, setContentId] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [quality, setQuality] = useState<DownloadQuality>('1080p');
  const [language, setLanguage] = useState('Hindi');
  const [priority, setPriority] = useState('1');
  const [preferred, setPreferred] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSaveDomains = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const next = Array.from(
        new Set(
          domainsText
            .split('\n')
            .map((d) => d.trim().toLowerCase())
            .filter(Boolean)
        )
      );
      await saveExtendedPlatformSettings(
        {
          siteName: settings?.siteName || 'OTT HUB',
          approvedEmbedDomains: next,
          maxSimultaneousDownloads: settings?.maxSimultaneousDownloads || 2,
        },
        user.uid
      );
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'ADMIN',
        action: 'Updated Embed Domain Allowlist',
        targetType: 'settings',
        details: `${next.length} approved domains`,
      });
      onRefresh();
      showToast('Allowlist updated', `${next.length} authorized HTTPS domains saved.`, 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim() || !contentId) return;
    const { url, fromIframe } = extractEmbedUrlFromInput(urlInput);
    const check = isApprovedEmbedUrl(url, approvedDomains);
    if (!check.ok) {
      showToast('Blocked by allowlist', check.reason || 'URL domain is not authorized.', 'error');
      return;
    }
    const isDirect = /\.(mp4|webm|m4v)(\?|$)/i.test(url) && !fromIframe;
    const targetTitle =
      contentType === 'movie'
        ? movies.find((m) => m.id === contentId)?.title || contentId
        : episodes.find((ep) => ep.id === contentId)?.title || contentId;

    setBusy(true);
    try {
      await saveStreamingSource({
        name: name.trim(),
        contentType,
        contentId,
        contentTitle: targetTitle,
        sourceType: isDirect ? 'html5' : 'iframe',
        url,
        quality,
        language: language.trim() || 'Hindi',
        priority: Math.max(1, Math.min(100, Number(priority) || 1)),
        preferred,
        enabled: true,
        healthStatus: 'unchecked',
      });
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'ADMIN',
        action: 'Added Streaming Source',
        targetType: 'streamingSource',
        details: `${name.trim()} (${targetTitle})`,
      });
      setName('');
      setUrlInput('');
      onRefresh();
      showToast('Streaming source added', name.trim(), 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleEnabled = async (src: ManagedStreamingSource) => {
    try {
      const { id, createdAt: _c, updatedAt: _u, ...rest } = src;
      await saveStreamingSource({ ...rest, enabled: !src.enabled }, id);
      onRefresh();
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    }
  };

  const handleCheckHealth = async (src: ManagedStreamingSource) => {
    const check = isApprovedEmbedUrl(src.url, approvedDomains);
    if (!check.ok) {
      await updateStreamingSourceHealth(src.id, 'error', check.reason || 'Domain blocked');
      onRefresh();
      showToast('Source validation failed', check.reason, 'error');
      return;
    }
    try {
      await updateStreamingSourceHealth(src.id, 'healthy', '');
      onRefresh();
      showToast('Policy check passed', `${check.domain} is HTTPS & allowlisted.`, 'success');
    } catch (err) {
      showToast('Check failed', formatFirestoreErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-5">
        <form onSubmit={(e) => void handleAddSource(e)} className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 space-y-3">
          <h3 className="font-display text-base font-semibold text-white">Add Authorized Streaming Source</h3>
          <div className="grid sm:grid-cols-3 gap-3">
            <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Source label (e.g. Primary HD)" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
            <select value={contentType} onChange={(e) => { setContentType(e.target.value as 'movie' | 'episode'); setContentId(''); }} className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
              <option value="movie">Movie</option>
              <option value="episode">Episode</option>
            </select>
            <select value={contentId} onChange={(e) => setContentId(e.target.value)} required className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
              <option value="">Select title...</option>
              {contentType === 'movie'
                ? movies.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)
                : episodes.map((ep) => <option key={ep.id} value={ep.id}>S{ep.seasonNumber}E{ep.episodeNumber} · {ep.title}</option>)}
            </select>
          </div>
          <textarea rows={2} value={urlInput} onChange={(e) => setUrlInput(e.target.value)} required placeholder="Authorized HTTPS stream URL or <iframe> embed snippet" className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs font-mono text-white" />
          <div className="grid sm:grid-cols-4 gap-3 items-center">
            <select value={quality} onChange={(e) => setQuality(e.target.value as DownloadQuality)} className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
              {(['360p', '480p', '720p', '1080p', 'Original'] as DownloadQuality[]).map((q) => (
                <option key={q} value={q}>{q}</option>
              ))}
            </select>
            <input value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="Language" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
            <input type="number" min="1" max="100" value={priority} onChange={(e) => setPriority(e.target.value)} placeholder="Priority" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
            <label className="inline-flex items-center gap-2 text-xs text-[#D4D4E4]">
              <input type="checkbox" checked={preferred} onChange={(e) => setPreferred(e.target.checked)} className="accent-[#8B5CF6]" /> Preferred
            </label>
          </div>
          <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-4 py-2 text-xs font-semibold text-white">
            <Plus className="h-3.5 w-3.5" /> Add Source
          </button>
        </form>

        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#8B5CF6]" />
            <h3 className="font-display text-base font-semibold text-white">Approved HTTPS Allowlist</h3>
          </div>
          <textarea
            rows={5}
            value={domainsText}
            onChange={(e) => setDomainsText(e.target.value)}
            placeholder="One hostname per line"
            className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs font-mono text-white"
          />
          <button type="button" disabled={busy} onClick={() => void handleSaveDomains()} className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white">
            Save Allowlist
          </button>
          <p className="text-[11px] text-[#707089]">
            Only authorized HTTPS sources are allowed. No DRM bypass or protected media extraction is performed.
          </p>
        </div>
      </div>

      {/* Sources Table */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/[0.03] text-[#8D8DA6] border-b border-white/[0.06]">
              <tr>
                <th className="py-3 px-4 font-medium">Source</th>
                <th className="py-3 px-4 font-medium">Title</th>
                <th className="py-3 px-4 font-medium">Type / Quality</th>
                <th className="py-3 px-4 font-medium">Priority</th>
                <th className="py-3 px-4 font-medium">Health</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {sources.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-[#8D8DA6]">No centralized streaming sources added yet. Existing movie/episode embeds continue working seamlessly.</td></tr>
              ) : (
                sources.map((s) => (
                  <tr key={s.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-white flex items-center gap-1.5">
                        <Radio className="h-3.5 w-3.5 text-[#8B5CF6]" /> {s.name}
                        {s.preferred && <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#8B5CF6]/20 text-[#DDD6FE]">Preferred</span>}
                      </p>
                      <p className="text-[11px] font-mono text-[#707089] truncate max-w-[260px]">{s.url}</p>
                    </td>
                    <td className="py-3 px-4 text-[#D4D4E4]">{s.contentTitle || s.contentId}</td>
                    <td className="py-3 px-4 text-[#A1A1B5]">{s.sourceType} · {s.quality || 'HD'} · {s.language || '—'}</td>
                    <td className="py-3 px-4 text-white tabular-nums">#{s.priority}</td>
                    <td className="py-3 px-4">
                      {s.healthStatus === 'healthy' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> Validated</span>
                      ) : s.healthStatus === 'error' ? (
                        <span className="inline-flex items-center gap-1 text-[#FCA5A5]"><XCircle className="h-3.5 w-3.5" /> Error</span>
                      ) : (
                        <span className="text-[#8D8DA6]">Unchecked</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => void handleCheckHealth(s)} className="rounded bg-white/5 hover:bg-white/10 px-2.5 py-1 text-white">Verify</button>
                        <button type="button" onClick={() => void handleToggleEnabled(s)} className={`rounded px-2.5 py-1 font-semibold ${s.enabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-[#8D8DA6]'}`}>
                          {s.enabled ? 'Enabled' : 'Disabled'}
                        </button>
                        <button type="button" onClick={() => void deleteStreamingSource(s.id).then(onRefresh)} className="p-1.5 rounded bg-white/5 hover:bg-[#E50914]/20 text-[#FCA5A5]">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Playback Errors Feed */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5">
        <h3 className="font-display text-sm font-semibold text-white mb-3">Reported Playback Errors</h3>
        {playbackErrors.length === 0 ? (
          <p className="text-xs text-[#8D8DA6]">No playback errors logged in analytics events.</p>
        ) : (
          <div className="space-y-2 text-xs">
            {playbackErrors.slice(0, 8).map((ev) => (
              <div key={ev.id} className="flex items-center justify-between gap-3 rounded-lg bg-[#171724] px-3 py-2">
                <span className="text-[#FCA5A5] truncate">{ev.contentTitle || ev.contentId || 'Playback'} — {ev.details || ev.eventType}</span>
                <span className="text-[#707089] shrink-0">{formatTimestamp(ev.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
