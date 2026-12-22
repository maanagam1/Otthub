import { useEffect, useState } from 'react';
import { Clock, RotateCcw, Save, CheckCircle2, AlertCircle, Trash2 } from 'lucide-react';
import {
  PREVIEW_DURATION_PRESETS_MIN,
  deleteContentPreviewOverride,
  formatDurationLabel,
  saveContentPreviewOverride,
  saveFreePreviewSettings,
} from '../../services/monetization';
import { contentPreviewOverrideSchema, freePreviewSettingsSchema } from '../../lib/validation';
import type { ContentPreviewOverride, Episode, FreePreviewSettings, Movie } from '../../types';

interface Props {
  settings: FreePreviewSettings;
  overrides: ContentPreviewOverride[];
  movies: Movie[];
  episodes: Episode[];
  actor: { uid: string; email?: string; role?: string };
  onRefresh: () => void;
}

export function AdminTimerSettingsTab({
  settings,
  overrides,
  movies,
  episodes,
  actor,
  onRefresh,
}: Props) {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [durationMinutes, setDurationMinutes] = useState(settings.defaultDurationMinutes);
  const [unit, setUnit] = useState<'minutes' | 'hours'>('minutes');
  const [customInput, setCustomInput] = useState(String(settings.defaultDurationMinutes));

  const [ovType, setOvType] = useState<'movie' | 'episode'>('movie');
  const [ovContentId, setOvContentId] = useState('');
  const [ovEnabled, setOvEnabled] = useState(true);
  const [ovMinutes, setOvMinutes] = useState(15);

  const [savingGlobal, setSavingGlobal] = useState(false);
  const [savingOv, setSavingOv] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setEnabled(settings.enabled);
    setDurationMinutes(settings.defaultDurationMinutes);
    setCustomInput(
      unit === 'hours'
        ? String(Math.max(1, Math.round((settings.defaultDurationMinutes / 60) * 10) / 10))
        : String(settings.defaultDurationMinutes)
    );
  }, [settings.enabled, settings.defaultDurationMinutes]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSaveGlobal = async () => {
    setMsg(null);
    const parsedMins =
      unit === 'hours' ? Math.round(Number(customInput) * 60) : Math.round(Number(customInput));
    const check = freePreviewSettingsSchema.safeParse({
      enabled,
      defaultDurationMinutes: parsedMins,
    });
    if (!check.success) {
      setMsg({ type: 'err', text: check.error.issues[0]?.message || 'Enter a valid duration (1m–24h).' });
      return;
    }
    setSavingGlobal(true);
    try {
      await saveFreePreviewSettings({
        enabled: check.data.enabled,
        defaultDurationMinutes: check.data.defaultDurationMinutes,
        actor,
      });
      setDurationMinutes(check.data.defaultDurationMinutes);
      setMsg({ type: 'ok', text: `Global Free Preview saved (${formatDurationLabel(check.data.defaultDurationMinutes)}). Existing user usage is preserved.` });
      onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save timer settings.' });
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleSaveOverride = async () => {
    setMsg(null);
    const selectedTitle =
      ovType === 'movie'
        ? movies.find((m) => m.id === ovContentId)?.title || ''
        : episodes.find((e) => e.id === ovContentId)?.title || '';

    const check = contentPreviewOverrideSchema.safeParse({
      contentId: ovContentId,
      contentType: ovType,
      contentTitle: selectedTitle,
      enabled: ovEnabled,
      durationMinutes: Number(ovMinutes),
    });
    if (!check.success) {
      setMsg({ type: 'err', text: check.error.issues[0]?.message || 'Select content and valid duration (1m–24h).' });
      return;
    }

    setSavingOv(true);
    try {
      await saveContentPreviewOverride({
        contentId: check.data.contentId,
        contentType: check.data.contentType,
        contentTitle: check.data.contentTitle,
        enabled: check.data.enabled,
        durationMinutes: check.data.durationMinutes,
        actor,
      });
      setMsg({ type: 'ok', text: `Saved individual override for ${selectedTitle || ovContentId}.` });
      onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save override.' });
    } finally {
      setSavingOv(false);
    }
  };

  const handleResetOverride = async (ov: ContentPreviewOverride) => {
    setMsg(null);
    try {
      await deleteContentPreviewOverride(ov.contentType, ov.contentId, actor);
      setMsg({ type: 'ok', text: `${ov.contentTitle || ov.contentId} reset to global default.` });
      onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to reset override.' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
          <Clock className="h-5 w-5 text-[#E50914]" /> Dynamic Free Preview Timer
        </h2>
        <p className="text-xs text-[#9A9AB2] mt-0.5">
          Configure global and per-title viewing limits (1 minute to 24 hours). Priority: Individual Override &gt; Global Default.
        </p>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2 ${
            msg.type === 'ok'
              ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
              : 'bg-[#E50914]/15 border-[#E50914]/35 text-[#FCA5A5]'
          }`}
        >
          {msg.type === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Global Settings Card */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.08] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">Global Free Preview Default</h3>
            <p className="text-xs text-[#9A9AB2]">Currently published: {enabled ? formatDurationLabel(durationMinutes) : 'Disabled (Unlimited)'}</p>
          </div>
          <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-white cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#E50914]"
            />
            Enable Free Preview Timer
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[#D4D4E4]">Quick Presets</p>
          <div className="flex flex-wrap gap-2">
            {PREVIEW_DURATION_PRESETS_MIN.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setUnit('minutes');
                  setCustomInput(String(m));
                  setDurationMinutes(m);
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  Number(customInput) === m && unit === 'minutes'
                    ? 'bg-[#E50914] border-[#E50914] text-white'
                    : 'bg-[#0B0B13] border-white/10 text-[#C4C4D8] hover:border-white/25'
                }`}
              >
                {m} min
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Custom Duration</span>
            <input
              type="number"
              min="1"
              max={unit === 'hours' ? 24 : 1440}
              step={unit === 'hours' ? '0.5' : '1'}
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none tabular-nums"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Unit</span>
            <select
              value={unit}
              onChange={(e) => {
                const next = e.target.value as 'minutes' | 'hours';
                setUnit(next);
                setCustomInput(next === 'hours' ? String(Math.max(1, Math.round(Number(customInput) / 60))) : String(Math.min(1440, Math.max(1, Math.round(Number(customInput) * 60)))));
              }}
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none"
            >
              <option value="minutes">Minutes (1 – 1440)</option>
              <option value="hours">Hours (1 – 24)</option>
            </select>
          </label>

          <button
            type="button"
            disabled={savingGlobal}
            onClick={() => void handleSaveGlobal()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#E50914] hover:bg-[#F4111D] disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white"
          >
            <Save className="h-4 w-4" />
            {savingGlobal ? 'Saving…' : 'Save & Publish Settings'}
          </button>
        </div>

        <p className="text-[11px] text-[#8D8DA6]">
          Note: Changing the global duration keeps existing user preview usage intact. Cross-origin iframe timers measure elapsed session time.
        </p>
      </div>

      {/* Individual Overrides Card */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.08] p-6 space-y-5">
        <h3 className="text-base font-semibold text-white">Individual Movie / Episode Override</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Type</span>
            <select
              value={ovType}
              onChange={(e) => {
                setOvType(e.target.value as 'movie' | 'episode');
                setOvContentId('');
              }}
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3 py-2.5 text-xs text-white outline-none"
            >
              <option value="movie">Movie</option>
              <option value="episode">Episode</option>
            </select>
          </label>

          <label className="block space-y-1.5 lg:col-span-2">
            <span className="text-xs font-medium text-[#D4D4E4]">Select {ovType === 'movie' ? 'Movie' : 'Episode'}</span>
            <select
              value={ovContentId}
              onChange={(e) => setOvContentId(e.target.value)}
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3 py-2.5 text-xs text-white outline-none"
            >
              <option value="">Choose content…</option>
              {ovType === 'movie'
                ? movies.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} ({m.year})
                    </option>
                  ))
                : episodes.map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      S{ep.seasonNumber}E{ep.episodeNumber} · {ep.title}
                    </option>
                  ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Minutes (1–1440)</span>
            <input
              type="number"
              min="1"
              max="1440"
              value={ovMinutes}
              onChange={(e) => setOvMinutes(Number(e.target.value))}
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3 py-2.5 text-xs text-white outline-none tabular-nums"
            />
          </label>

          <button
            type="button"
            disabled={savingOv || !ovContentId}
            onClick={() => void handleSaveOverride()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-white"
          >
            <Save className="h-3.5 w-3.5" />
            Save Override
          </button>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#C4C4D8] cursor-pointer">
          <input
            type="checkbox"
            checked={ovEnabled}
            onChange={(e) => setOvEnabled(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#8B5CF6]"
          />
          Timer enabled for this title (uncheck to allow unlimited free preview for this title only)
        </label>

        {/* Active overrides list */}
        <div className="pt-3 border-t border-white/[0.06]">
          <p className="text-xs font-semibold text-white mb-2.5">Active Overrides ({overrides.length})</p>
          {overrides.length === 0 ? (
            <p className="text-xs text-[#8D8DA6]">No individual overrides configured. All titles use the global default.</p>
          ) : (
            <div className="space-y-2">
              {overrides.map((ov) => (
                <div
                  key={ov.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0B0B13] border border-white/[0.06] px-4 py-3 text-xs"
                >
                  <div>
                    <span className="font-semibold text-white">{ov.contentTitle || ov.contentId}</span>
                    <span className="ml-2 uppercase text-[10px] px-2 py-0.5 rounded bg-white/10 text-[#C4C4D8]">
                      {ov.contentType}
                    </span>
                    <span className="ml-2 text-[#9A9AB2]">
                      {ov.enabled ? formatDurationLabel(ov.durationMinutes) : 'Unlimited (Disabled)'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleResetOverride(ov)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/5 hover:bg-white/10 px-3 py-1.5 text-[11px] font-medium text-[#FCA5A5]"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset to Global
                    <Trash2 className="h-3 w-3 hidden" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
