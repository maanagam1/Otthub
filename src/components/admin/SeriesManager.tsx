import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Tv } from 'lucide-react';
import {
  deleteEpisodeById,
  deleteSeasonById,
  deleteSeriesById,
  fetchEpisodesBySeries,
  fetchSeasonsBySeries,
  saveEpisode,
  saveSeason,
  saveSeries,
  writeAdminLog,
} from '../../services/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { extractEmbedUrlFromInput, isApprovedEmbedUrl } from '../../lib/security';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import type { Series } from '../../types';

interface SeriesManagerProps {
  seriesList: Series[];
  approvedDomains: string[];
  onRefresh: () => void;
}

export function SeriesManager({ seriesList, approvedDomains, onRefresh }: SeriesManagerProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [selectedSeriesId, setSelectedSeriesId] = useState<string>(seriesList[0]?.id || '');
  const activeSeriesId = seriesList.some((s) => s.id === selectedSeriesId)
    ? selectedSeriesId
    : seriesList[0]?.id || '';

  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newLang, setNewLang] = useState('Hindi');
  const [newGenre, setNewGenre] = useState('Thriller');
  const [newYear, setNewYear] = useState('2026');

  const [seasonTitle, setSeasonTitle] = useState('');
  const [seasonNum, setSeasonNum] = useState('1');

  const [epTitle, setEpTitle] = useState('');
  const [epNum, setEpNum] = useState('1');
  const [epDuration, setEpDuration] = useState('45m');
  const [epUrl, setEpUrl] = useState('');
  const [epSeasonId, setEpSeasonId] = useState('');
  const [epDownloadAllowed, setEpDownloadAllowed] = useState(false);

  const { data: seasons = [] } = useQuery({
    queryKey: ['admin-seasons', activeSeriesId],
    queryFn: () => fetchSeasonsBySeries(activeSeriesId),
    enabled: Boolean(activeSeriesId),
  });

  const { data: episodes = [] } = useQuery({
    queryKey: ['admin-episodes', activeSeriesId],
    queryFn: () => fetchEpisodesBySeries(activeSeriesId, true),
    enabled: Boolean(activeSeriesId),
  });

  const handleCreateSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      const id = await saveSeries({
        title: newTitle.trim(),
        description: newDesc.trim() || 'Original web series.',
        year: Number(newYear) || 2026,
        language: newLang.trim() || 'Hindi',
        genres: [newGenre],
        status: 'published',
        featured: false,
        trending: true,
      });
      await writeAdminLog({
        adminUid: user!.uid,
        adminEmail: user?.email || '',
        action: 'Created Series',
        targetType: 'series',
        targetId: id,
        details: newTitle.trim(),
      });
      setNewTitle('');
      setNewDesc('');
      setSelectedSeriesId(id);
      onRefresh();
      showToast('Series created', newTitle.trim(), 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    }
  };

  const handleAddSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSeriesId || !seasonTitle.trim()) return;
    try {
      const id = await saveSeason({
        seriesId: activeSeriesId,
        seasonNumber: Number(seasonNum) || 1,
        title: seasonTitle.trim(),
        year: 2026,
      });
      setSeasonTitle('');
      setEpSeasonId(id);
      void queryClient.invalidateQueries({ queryKey: ['admin-seasons', activeSeriesId] });
      onRefresh();
      showToast('Season added', seasonTitle.trim(), 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    }
  };

  const handleAddEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    const season = seasons.find((s) => s.id === (epSeasonId || seasons[0]?.id));
    if (!activeSeriesId || !season || !epTitle.trim()) {
      showToast('Missing season', 'Create a season first before adding episodes.', 'error');
      return;
    }
    const { url: cleanEpUrl, fromIframe } = extractEmbedUrlFromInput(epUrl);
    if (epUrl.trim() && !cleanEpUrl) {
      showToast('Invalid embed code', 'Could not find a valid src="https://..." URL in the pasted iframe snippet.', 'error');
      return;
    }
    if (cleanEpUrl) {
      const check = isApprovedEmbedUrl(cleanEpUrl, approvedDomains);
      if (!check.ok) {
        showToast('Unapproved URL', check.reason, 'error');
        return;
      }
    }
    try {
      const isDirect = /\.(mp4|webm|m4v)(\?|$)/i.test(cleanEpUrl) && !fromIframe;
      await saveEpisode({
        seriesId: activeSeriesId,
        seasonId: season.id,
        seasonNumber: season.seasonNumber,
        episodeNumber: Number(epNum) || 1,
        title: epTitle.trim(),
        description: '',
        duration: epDuration.trim() || '45m',
        embedUrl: cleanEpUrl,
        streamingSources: cleanEpUrl
          ? [{ id: 'primary', label: isDirect ? 'Direct Stream' : 'Authorized Embed', type: isDirect ? 'html5' : 'iframe', url: cleanEpUrl }]
          : [],
        downloadAllowed: epDownloadAllowed,
        downloadSources: epDownloadAllowed && cleanEpUrl && isDirect
          ? [{ id: 'dl_primary', quality: '720p', url: cleanEpUrl, fileSizeBytes: 0, authorized: true }]
          : [],
        status: 'published',
      });
      setEpTitle('');
      setEpUrl('');
      setEpNum(String((Number(epNum) || 1) + 1));
      void queryClient.invalidateQueries({ queryKey: ['admin-episodes', activeSeriesId] });
      showToast('Episode added', epTitle.trim(), 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Create Series */}
      <form onSubmit={(e) => void handleCreateSeries(e)} className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 space-y-3">
        <h3 className="font-display text-base font-semibold text-white">Create Web Series</h3>
        <div className="grid sm:grid-cols-4 gap-3">
          <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Series title *" required className="sm:col-span-2 rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
          <input value={newLang} onChange={(e) => setNewLang(e.target.value)} placeholder="Language" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
          <input value={newYear} onChange={(e) => setNewYear(e.target.value)} type="number" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
        </div>
        <div className="grid sm:grid-cols-4 gap-3">
          <input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Short synopsis" className="sm:col-span-2 rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
          <select value={newGenre} onChange={(e) => setNewGenre(e.target.value)} className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
            {['Thriller', 'Action', 'Science Fiction', 'Horror', 'Romantic', 'Comedy'].map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white">
            <Plus className="h-3.5 w-3.5" /> Add Series
          </button>
        </div>
      </form>

      {/* Series List & Selected Details */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-4 space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#707089] px-2 mb-2">Series Catalog ({seriesList.length})</h3>
          {seriesList.length === 0 ? (
            <p className="text-xs text-[#8D8DA6] px-2 py-4">No series yet.</p>
          ) : (
            seriesList.map((s) => (
              <div
                key={s.id}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 cursor-pointer transition-colors ${
                  s.id === activeSeriesId ? 'bg-[#8B5CF6]/20 text-white' : 'hover:bg-white/[0.04] text-[#A1A1B5]'
                }`}
                onClick={() => setSelectedSeriesId(s.id)}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Tv className="h-4 w-4 shrink-0 text-[#8B5CF6]" />
                  <span className="text-sm font-medium truncate">{s.title}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void deleteSeriesById(s.id).then(() => {
                      onRefresh();
                      showToast('Series deleted', s.title, 'info');
                    });
                  }}
                  className="text-[#707089] hover:text-[#FCA5A5] p-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-2 space-y-5">
          {activeSeriesId && (
            <>
              <form onSubmit={(e) => void handleAddSeason(e)} className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-4 flex flex-wrap gap-2.5 items-center">
                <input value={seasonNum} onChange={(e) => setSeasonNum(e.target.value)} type="number" min="1" className="w-20 rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" placeholder="S#" />
                <input value={seasonTitle} onChange={(e) => setSeasonTitle(e.target.value)} placeholder="Season title (e.g. Season 1)" className="flex-1 min-w-[160px] rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
                <button type="submit" className="rounded-lg bg-white/10 hover:bg-white/15 px-4 py-2 text-xs font-semibold text-white">Add Season</button>
              </form>

              <form onSubmit={(e) => void handleAddEpisode(e)} className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-4 space-y-3">
                <h4 className="text-xs font-semibold text-white">Add Episode</h4>
                <div className="grid sm:grid-cols-4 gap-2.5">
                  <select value={epSeasonId || seasons[0]?.id || ''} onChange={(e) => setEpSeasonId(e.target.value)} className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
                    {seasons.length === 0 && <option value="">No seasons yet</option>}
                    {seasons.map((s) => <option key={s.id} value={s.id}>S{s.seasonNumber}: {s.title}</option>)}
                  </select>
                  <input value={epNum} onChange={(e) => setEpNum(e.target.value)} type="number" min="1" placeholder="Ep #" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
                  <input value={epDuration} onChange={(e) => setEpDuration(e.target.value)} placeholder="45m" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
                  <input value={epTitle} onChange={(e) => setEpTitle(e.target.value)} placeholder="Episode title *" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
                </div>
                <div className="flex flex-wrap gap-3 items-center">
                  <input value={epUrl} onChange={(e) => setEpUrl(e.target.value)} placeholder="HTTPS stream URL or <iframe> embed code" className="flex-1 min-w-[200px] rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#A1A1B5]">
                    <input type="checkbox" checked={epDownloadAllowed} onChange={(e) => setEpDownloadAllowed(e.target.checked)} className="accent-[#8B5CF6]" /> Downloadable
                  </label>
                  <button type="submit" className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white">Add Episode</button>
                </div>
              </form>

              <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] overflow-hidden">
                <div className="px-4 py-3 border-b border-white/[0.06] flex items-center justify-between text-xs text-[#A1A1B5]">
                  <span>Seasons ({seasons.length}) & Episodes ({episodes.length})</span>
                </div>
                <div className="divide-y divide-white/[0.05] max-h-[300px] overflow-y-auto">
                  {seasons.map((s) => (
                    <div key={s.id} className="px-4 py-2 bg-white/[0.02] flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#C4B5FD]">S{s.seasonNumber}: {s.title}</span>
                      <button type="button" onClick={() => void deleteSeasonById(s.id).then(() => queryClient.invalidateQueries({ queryKey: ['admin-seasons', activeSeriesId] }))} className="text-[#707089] hover:text-[#FCA5A5]">
                        Remove season
                      </button>
                    </div>
                  ))}
                  {episodes.map((ep) => (
                    <div key={ep.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                      <span className="text-white">S{ep.seasonNumber} E{ep.episodeNumber} · {ep.title} <span className="text-[#707089]">({ep.duration})</span></span>
                      <button type="button" onClick={() => void deleteEpisodeById(ep.id).then(() => queryClient.invalidateQueries({ queryKey: ['admin-episodes', activeSeriesId] }))} className="text-[#707089] hover:text-[#FCA5A5]">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
