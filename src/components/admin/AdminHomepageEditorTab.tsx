import { useState } from 'react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { storage } from '../../lib/firebase';
import { deleteBannerById, saveBanner } from '../../services/firestore';
import {
  deleteHomepageSection,
  logSuperAdminAction,
  reorderHomepageSections,
  saveHomepageSection,
  seedDefaultHomepageSections,
} from '../../services/admin';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { ConfirmDialog } from '../common/ConfirmDialog';
import type { Banner, HomepageSection, HomepageSectionType, Movie, Series } from '../../types';

interface AdminHomepageEditorTabProps {
  sections: HomepageSection[];
  banners: Banner[];
  movies: Movie[];
  series: Series[];
  onRefresh: () => void;
}

const SECTION_TYPES: Array<{ value: HomepageSectionType; label: string }> = [
  { value: 'trending', label: 'Trending Movies' },
  { value: 'top10', label: 'Top 10 Movies' },
  { value: 'new_releases', label: 'New Releases' },
  { value: 'recommended', label: 'Recommended Movies' },
  { value: 'popular_series', label: 'Popular Web Series' },
  { value: 'most_watched', label: 'Most Watched' },
  { value: 'recent', label: 'Recently Added' },
  { value: 'continue_watching', label: 'Continue Watching' },
  { value: 'genre', label: 'Genre Section' },
  { value: 'region', label: 'Region Collection' },
  { value: 'custom', label: 'Custom Hand-Picked Row' },
];

export function AdminHomepageEditorTab({
  sections,
  banners,
  movies,
  series,
  onRefresh,
}: AdminHomepageEditorTabProps) {
  const { user, adminRole } = useAuth();
  const { showToast } = useToast();

  const [view, setView] = useState<'sections' | 'banners'>('sections');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  // Section form
  const [editingSec, setEditingSec] = useState<HomepageSection | null>(null);
  const [secTitle, setSecTitle] = useState('');
  const [secType, setSecType] = useState<HomepageSectionType>('custom');
  const [secFilter, setSecFilter] = useState('');
  const [secStatus, setSecStatus] = useState<'draft' | 'published'>('published');
  const [secEnabled, setSecEnabled] = useState(true);
  const [secScheduled, setSecScheduled] = useState('');
  const [secItemIds, setSecItemIds] = useState<string[]>([]);
  const [deleteSecTarget, setDeleteSecTarget] = useState<HomepageSection | null>(null);

  // Banner form
  const [bnrTitle, setBnrTitle] = useState('');
  const [bnrSubtitle, setBnrSubtitle] = useState('');
  const [bnrCta, setBnrCta] = useState('Watch Now');
  const [bnrImg, setBnrImg] = useState('');
  const [bnrType, setBnrType] = useState<'movie' | 'series'>('movie');
  const [bnrTargetId, setBnrTargetId] = useState('');
  const [bnrScheduled, setBnrScheduled] = useState('');
  const [bnrStatus, setBnrStatus] = useState<'draft' | 'published'>('published');
  const [uploadingBanner, setUploadingBanner] = useState(false);

  const resetSecForm = () => {
    setEditingSec(null);
    setSecTitle('');
    setSecType('custom');
    setSecFilter('');
    setSecStatus('published');
    setSecEnabled(true);
    setSecScheduled('');
    setSecItemIds([]);
  };

  const openEditSection = (sec: HomepageSection) => {
    setEditingSec(sec);
    setSecTitle(sec.title);
    setSecType(sec.sectionType);
    setSecFilter(sec.filterValue || '');
    setSecStatus(sec.status);
    setSecEnabled(sec.enabled);
    setSecScheduled(sec.scheduledAt || '');
    setSecItemIds(sec.itemIds || []);
  };

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !secTitle.trim()) return;
    setBusy(true);
    try {
      await saveHomepageSection(
        {
          title: secTitle.trim(),
          sectionType: secType,
          filterValue: secFilter.trim(),
          itemIds: secType === 'custom' ? secItemIds : [],
          layout: secType === 'continue_watching' ? 'landscape' : 'poster',
          order: editingSec ? editingSec.order : sections.length + 1,
          enabled: secEnabled,
          status: secStatus,
          scheduledAt: secScheduled,
        },
        editingSec?.id
      );
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'ADMIN',
        action: editingSec ? 'Updated Homepage Section' : 'Created Homepage Section',
        targetType: 'homepageSection',
        details: `${secTitle.trim()} (${secStatus})`,
      });
      resetSecForm();
      onRefresh();
      showToast(editingSec ? 'Section updated' : 'Section added', secTitle.trim(), 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const moveSection = async (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= sections.length || fromIdx === toIdx) return;
    const next = [...sections];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setBusy(true);
    try {
      await reorderHomepageSections(next);
      onRefresh();
      showToast('Homepage order updated', 'Live order saved to Firestore.', 'success');
    } catch (err) {
      showToast('Reorder failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleSectionEnabled = async (sec: HomepageSection) => {
    try {
      const { id, createdAt: _c, updatedAt: _u, ...rest } = sec;
      await saveHomepageSection({ ...rest, enabled: !sec.enabled }, id);
      onRefresh();
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    }
  };

  const toggleSectionPublish = async (sec: HomepageSection) => {
    const nextStatus = sec.status === 'published' ? 'draft' : 'published';
    try {
      const { id, createdAt: _c, updatedAt: _u, ...rest } = sec;
      await saveHomepageSection({ ...rest, status: nextStatus }, id);
      onRefresh();
      showToast(`Section set to ${nextStatus}`, sec.title, 'info');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    }
  };

  const handleLoadDefaults = async () => {
    setBusy(true);
    try {
      const count = await seedDefaultHomepageSections();
      onRefresh();
      showToast('Starter layout ready', `Created ${count} editable homepage sections.`, 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleBannerUpload = async (file: File) => {
    setUploadingBanner(true);
    try {
      const storageRef = ref(storage, `banners/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      setBnrImg(url);
      showToast('Banner uploaded', 'Image ready to publish.', 'success');
    } catch {
      showToast('Upload failed', 'Verify Storage rules or paste an HTTPS banner URL.', 'error');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !bnrTitle.trim() || !bnrTargetId.trim()) return;
    setBusy(true);
    try {
      await saveBanner({
        title: bnrTitle.trim(),
        subtitle: bnrSubtitle.trim(),
        ctaLabel: bnrCta.trim() || 'Watch Now',
        imageUrl: bnrImg.trim(),
        targetType: bnrType,
        targetId: bnrTargetId,
        scheduledAt: bnrScheduled,
        order: banners.length + 1,
        status: bnrStatus,
      });
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'ADMIN',
        action: 'Published Hero Banner',
        targetType: 'banner',
        details: bnrTitle.trim(),
      });
      setBnrTitle('');
      setBnrSubtitle('');
      setBnrImg('');
      setBnrScheduled('');
      onRefresh();
      showToast('Banner saved', bnrTitle.trim(), 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl bg-[#11111A] border border-white/[0.06] p-1">
          <button
            type="button"
            onClick={() => setView('sections')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
              view === 'sections' ? 'bg-[#E50914] text-white' : 'text-[#A1A1B5] hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" /> Homepage Sections ({sections.length})
          </button>
          <button
            type="button"
            onClick={() => setView('banners')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
              view === 'banners' ? 'bg-[#E50914] text-white' : 'text-[#A1A1B5] hover:text-white'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" /> Hero Banners ({banners.length})
          </button>
        </div>

        <div className="flex gap-2">
          {view === 'sections' && sections.length === 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleLoadDefaults()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Sparkles className="h-3.5 w-3.5" /> Load Default Sections
            </button>
          )}
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Eye className="h-3.5 w-3.5" /> Preview Live Home
          </a>
        </div>
      </div>

      {view === 'sections' && (
        <div className="grid lg:grid-cols-[1.2fr_1fr] gap-6">
          {/* Draggable list */}
          <div className="space-y-2.5">
            <p className="text-xs text-[#8D8DA6]">
              Drag rows (or use arrows) to reorder the homepage. Only enabled & published sections appear live; otherwise the homepage falls back to your default rows.
            </p>
            {sections.length === 0 ? (
              <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-10 text-center text-xs text-[#8D8DA6]">
                No custom homepage sections yet. Click “Load Default Sections” or create a new row.
              </div>
            ) : (
              sections.map((sec, idx) => (
                <div
                  key={sec.id}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIdx !== null && dragIdx !== idx) {
                      void moveSection(dragIdx, idx);
                    }
                    setDragIdx(null);
                  }}
                  className={`rounded-xl bg-[#11111A] border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                    dragIdx === idx ? 'border-[#8B5CF6]' : 'border-white/[0.06] hover:border-white/[0.14]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <GripVertical className="h-4 w-4 text-[#5F5F78] cursor-grab shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{sec.title}</p>
                      <p className="text-[11px] text-[#8D8DA6]">
                        {sec.sectionType}
                        {sec.filterValue ? ` · ${sec.filterValue}` : ''}
                        {sec.scheduledAt ? ` · Scheduled ${sec.scheduledAt}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button type="button" onClick={() => void toggleSectionPublish(sec)} className={`px-2 py-1 rounded text-[11px] font-semibold ${sec.status === 'published' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>
                      {sec.status}
                    </button>
                    <button type="button" onClick={() => void toggleSectionEnabled(sec)} title={sec.enabled ? 'Disable' : 'Enable'} className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-[#A1A1B5]">
                      {sec.enabled ? <Eye className="h-3.5 w-3.5 text-emerald-300" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    <button type="button" disabled={idx === 0} onClick={() => void moveSection(idx, idx - 1)} className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-white disabled:opacity-30">
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" disabled={idx === sections.length - 1} onClick={() => void moveSection(idx, idx + 1)} className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-white disabled:opacity-30">
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => openEditSection(sec)} className="px-2 py-1 rounded bg-[#8B5CF6]/20 text-[#DDD6FE] text-[11px] font-semibold">
                      Edit
                    </button>
                    <button type="button" onClick={() => setDeleteSecTarget(sec)} className="p-1.5 rounded bg-white/5 hover:bg-[#E50914]/20 text-[#FCA5A5]">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Add/Edit Section Form */}
          <form onSubmit={(e) => void handleSaveSection(e)} className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 space-y-3.5 h-fit">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-white">
                {editingSec ? 'Edit Section' : 'Add Homepage Section'}
              </h3>
              {editingSec && (
                <button type="button" onClick={resetSecForm} className="text-xs text-[#8D8DA6] hover:text-white">
                  Cancel edit
                </button>
              )}
            </div>
            <input value={secTitle} onChange={(e) => setSecTitle(e.target.value)} required placeholder="Section Title (e.g. Weekend Thrillers)" className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
            <div className="grid grid-cols-2 gap-3">
              <select value={secType} onChange={(e) => setSecType(e.target.value as HomepageSectionType)} className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
                {SECTION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
              <select value={secStatus} onChange={(e) => setSecStatus(e.target.value as 'draft' | 'published')} className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>
            {(secType === 'genre' || secType === 'region') && (
              <input value={secFilter} onChange={(e) => setSecFilter(e.target.value)} placeholder={secType === 'genre' ? 'Genre name (e.g. Action)' : 'Region (e.g. Bollywood)'} className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
            )}
            {secType === 'custom' && (
              <div className="space-y-1.5">
                <p className="text-[11px] text-[#A1A1B5]">Select Titles ({secItemIds.length} chosen)</p>
                <div className="max-h-40 overflow-y-auto rounded-lg bg-[#171724] border border-white/10 p-2 space-y-1">
                  {[...movies, ...series].map((item) => {
                    const checked = secItemIds.includes(item.id);
                    return (
                      <label key={item.id} className="flex items-center gap-2 text-xs text-[#D4D4E4] cursor-pointer px-1 py-0.5 hover:bg-white/[0.04] rounded">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSecItemIds((prev) =>
                              prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                            )
                          }
                          className="accent-[#8B5CF6]"
                        />
                        <span className="truncate">{item.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 items-center">
              <input type="date" value={secScheduled} onChange={(e) => setSecScheduled(e.target.value)} className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
              <label className="inline-flex items-center gap-2 text-xs text-[#D4D4E4] cursor-pointer">
                <input type="checkbox" checked={secEnabled} onChange={(e) => setSecEnabled(e.target.checked)} className="accent-[#8B5CF6]" />
                Enabled
              </label>
            </div>
            <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#F4111D] py-2.5 text-xs font-semibold text-white disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" /> {editingSec ? 'Save Section' : 'Add Section'}
            </button>
          </form>
        </div>
      )}

      {view === 'banners' && (
        <div className="space-y-5">
          <form onSubmit={(e) => void handleSaveBanner(e)} className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 space-y-3">
            <h3 className="font-display text-base font-semibold text-white">Add Featured Hero Banner</h3>
            <div className="grid sm:grid-cols-3 gap-3">
              <input value={bnrTitle} onChange={(e) => setBnrTitle(e.target.value)} placeholder="Banner title *" required className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
              <select value={bnrType} onChange={(e) => setBnrType(e.target.value as 'movie' | 'series')} className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
                <option value="movie">Movie</option>
                <option value="series">Series</option>
              </select>
              <select value={bnrTargetId} onChange={(e) => setBnrTargetId(e.target.value)} required className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
                <option value="">Select Target Title...</option>
                {(bnrType === 'movie' ? movies : series).map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            </div>
            <input value={bnrSubtitle} onChange={(e) => setBnrSubtitle(e.target.value)} placeholder="Banner tagline / description" className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
            <div className="grid sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2 flex gap-2">
                <input value={bnrImg} onChange={(e) => setBnrImg(e.target.value)} placeholder="Banner image HTTPS URL" className="flex-1 min-w-0 rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
                <label className="shrink-0 cursor-pointer rounded-lg bg-white/10 hover:bg-white/15 px-3 py-2 inline-flex items-center">
                  {uploadingBanner ? <Loader2 className="h-4 w-4 animate-spin text-white" /> : <Upload className="h-4 w-4 text-white" />}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleBannerUpload(f); }} />
                </label>
              </div>
              <input value={bnrCta} onChange={(e) => setBnrCta(e.target.value)} placeholder="CTA text" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
              <div className="flex gap-2">
                <input type="date" value={bnrScheduled} onChange={(e) => setBnrScheduled(e.target.value)} className="flex-1 min-w-0 rounded-lg bg-[#171724] border border-white/10 px-2 py-2 text-xs text-white" />
                <select value={bnrStatus} onChange={(e) => setBnrStatus(e.target.value as 'draft' | 'published')} className="rounded-lg bg-[#171724] border border-white/10 px-2 py-2 text-xs text-white">
                  <option value="published">Live</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
            </div>
            <button type="submit" disabled={busy} className="rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-5 py-2 text-xs font-semibold text-white">
              Save Hero Banner
            </button>
          </form>

          <div className="grid md:grid-cols-2 gap-3.5">
            {banners.map((b) => (
              <div key={b.id} className="rounded-xl bg-[#11111A] border border-white/[0.06] overflow-hidden flex items-center justify-between gap-3 p-3">
                <div className="flex items-center gap-3 min-w-0">
                  {b.imageUrl && <img src={b.imageUrl} alt={b.title} className="w-20 h-12 rounded-lg object-cover shrink-0 bg-[#171724]" />}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{b.title}</p>
                    <p className="text-[11px] text-[#8D8DA6]">{b.targetType} · {b.status}{b.ctaLabel ? ` · "${b.ctaLabel}"` : ''}</p>
                  </div>
                </div>
                <button type="button" onClick={() => void deleteBannerById(b.id).then(onRefresh)} className="text-[#707089] hover:text-[#FCA5A5] p-1.5">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteSecTarget)}
        title="Delete Homepage Section?"
        description={`Remove "${deleteSecTarget?.title}" from the homepage layout?`}
        confirmLabel="Delete Section"
        destructive
        onConfirm={() => {
          if (!deleteSecTarget) return;
          void deleteHomepageSection(deleteSecTarget.id).then(() => {
            setDeleteSecTarget(null);
            onRefresh();
            showToast('Section removed', deleteSecTarget.title, 'info');
          });
        }}
        onCancel={() => setDeleteSecTarget(null)}
      />
    </div>
  );
}
