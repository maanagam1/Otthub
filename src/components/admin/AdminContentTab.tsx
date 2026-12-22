import { useMemo, useState } from 'react';
import {
  Ban,
  CheckSquare,
  Copy,
  Database,
  Edit3,
  Eye,
  Film,
  FolderKanban,
  Loader2,
  Plus,
  Search,
  Square,
  Star,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import {
  deleteCategoryById,
  deleteMovieById,
  saveCategory,
  saveMovie,
} from '../../services/firestore';
import {
  bulkDeleteMovies,
  bulkUpdateMoviesStatus,
  logSuperAdminAction,
} from '../../services/admin';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { formatViews, slugify } from '../../utils/format';
import { PosterArtwork } from '../common/PosterArtwork';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { emergencyDisableMovie, getRightsBadgeMeta } from '../../services/legal';
import { SeriesManager } from './SeriesManager';
import type { Category, Movie, Series } from '../../types';

interface AdminContentTabProps {
  movies: Movie[];
  series: Series[];
  categories: Category[];
  approvedDomains: string[];
  onAddMovie: () => void;
  onEditMovie: (movie: Movie) => void;
  onSeedStarter: () => void;
  seeding: boolean;
  onRefresh: () => void;
}

export function AdminContentTab({
  movies,
  series,
  categories,
  approvedDomains,
  onAddMovie,
  onEditMovie,
  onSeedStarter,
  seeding,
  onRefresh,
}: AdminContentTabProps) {
  const { user, adminRole } = useAuth();
  const { showToast } = useToast();

  const [subTab, setSubTab] = useState<'movies' | 'series' | 'categories'>('movies');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [orgFilter, setOrgFilter] = useState<'all' | 'featured' | 'trending' | 'top_rated'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewMovie, setPreviewMovie] = useState<Movie | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Movie | null>(null);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  // Category state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  const filteredMovies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movies
      .filter((m) => {
        if (statusFilter !== 'all' && m.status !== statusFilter) return false;
        if (orgFilter === 'featured' && !m.featured) return false;
        if (orgFilter === 'trending' && !m.trending) return false;
        if (
          q &&
          !m.title.toLowerCase().includes(q) &&
          !m.language.toLowerCase().includes(q) &&
          !(m.genres || []).some((g) => g.toLowerCase().includes(q))
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (orgFilter === 'top_rated' ? (b.rating || 0) - (a.rating || 0) : 0));
  }, [movies, search, statusFilter, orgFilter]);

  const allChecked = filteredMovies.length > 0 && filteredMovies.every((m) => selectedIds.includes(m.id));

  const toggleAll = () => {
    if (allChecked) setSelectedIds([]);
    else setSelectedIds(filteredMovies.map((m) => m.id));
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleToggleStatus = async (m: Movie) => {
    if (!user) return;
    const next = m.status === 'published' ? 'draft' : 'published';
    try {
      const { id: _id, views: _v, createdAt: _c, updatedAt: _u, ...rest } = m;
      await saveMovie({ ...rest, status: next }, m.id);
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'ADMIN',
        action: next === 'published' ? 'Published Movie' : 'Unpublished Movie',
        targetType: 'movie',
        targetId: m.id,
        details: m.title,
      });
      onRefresh();
      showToast(next === 'published' ? 'Movie published' : 'Moved to draft', m.title, 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    }
  };

  const handleEmergencyDisable = async (m: Movie) => {
    if (!user) return;
    try {
      await emergencyDisableMovie({
        movie: m,
        reason: 'Emergency disable triggered from Movies management table.',
        actor: { uid: user.uid, email: user.email || '', role: adminRole || 'ADMIN' },
      });
      onRefresh();
      showToast('Content disabled', `"${m.title}" blocked from public listings and playback.`, 'info');
    } catch (err) {
      showToast('Disable failed', formatFirestoreErrorMessage(err), 'error');
    }
  };

  const handleDuplicate = async (m: Movie) => {
    if (!user) return;
    try {
      const { id: _id, views: _v, createdAt: _c, updatedAt: _u, ...rest } = m;
      const newId = await saveMovie({
        ...rest,
        title: `${m.title} (Copy)`,
        slug: `${m.slug || slugify(m.title)}-copy`,
        status: 'draft',
        featured: false,
      });
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'ADMIN',
        action: 'Duplicated Movie',
        targetType: 'movie',
        targetId: newId,
        details: `Copied from ${m.title}`,
      });
      onRefresh();
      showToast('Movie duplicated', 'Saved as draft copy.', 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !user) return;
    setBusy(true);
    try {
      await deleteMovieById(deleteTarget.id);
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'ADMIN',
        action: 'Deleted Movie',
        targetType: 'movie',
        targetId: deleteTarget.id,
        details: deleteTarget.title,
      });
      setSelectedIds((prev) => prev.filter((x) => x !== deleteTarget.id));
      setDeleteTarget(null);
      onRefresh();
      showToast('Movie deleted', deleteTarget.title, 'info');
    } catch (err) {
      showToast('Delete failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkStatus = async (status: 'draft' | 'published') => {
    if (!user || selectedIds.length === 0) return;
    setBusy(true);
    try {
      await bulkUpdateMoviesStatus(selectedIds, status);
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'ADMIN',
        action: status === 'published' ? 'Bulk Published Movies' : 'Bulk Drafted Movies',
        targetType: 'movie',
        details: `${selectedIds.length} movies set to ${status}`,
      });
      setSelectedIds([]);
      onRefresh();
      showToast('Bulk update complete', `${selectedIds.length} titles updated.`, 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!user || selectedIds.length === 0) return;
    setBusy(true);
    try {
      await bulkDeleteMovies(selectedIds);
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'ADMIN',
        action: 'Bulk Deleted Movies',
        targetType: 'movie',
        details: `Deleted ${selectedIds.length} movies`,
      });
      setSelectedIds([]);
      setBulkDeleteConfirm(false);
      onRefresh();
      showToast('Bulk delete complete', 'Selected movies removed.', 'info');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Sub-Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 rounded-xl bg-[#11111A] border border-white/[0.06] p-1 w-fit">
          {(
            [
              ['movies', `Movies (${movies.length})`, Film],
              ['series', `Web Series (${series.length})`, Tv],
              ['categories', `Categories (${categories.length})`, FolderKanban],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === id ? 'bg-[#E50914] text-white' : 'text-[#A1A1B5] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {movies.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedStarter}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {seeding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Database className="h-3.5 w-3.5" />}
              Load Starter Catalog
            </button>
          )}
          <button
            type="button"
            onClick={onAddMovie}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Movie
          </button>
        </div>
      </div>

      {/* Movies Sub-Tab */}
      {subTab === 'movies' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-4 flex flex-wrap gap-3 items-center justify-between">
            <div className="flex flex-wrap gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="h-4 w-4 text-[#707089] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title, genre, language..."
                  className="w-full rounded-lg bg-[#171724] border border-white/10 pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'published' | 'draft')}
                className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white"
              >
                <option value="all">All Statuses</option>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
              <select
                value={orgFilter}
                onChange={(e) => setOrgFilter(e.target.value as typeof orgFilter)}
                className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white"
              >
                <option value="all">All Collections</option>
                <option value="featured">Featured</option>
                <option value="trending">Trending</option>
                <option value="top_rated">Top Rated</option>
              </select>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#C4B5FD] font-semibold">{selectedIds.length} selected</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleBulkStatus('published')}
                  className="rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 px-2.5 py-1.5 text-emerald-300 font-semibold"
                >
                  Publish
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleBulkStatus('draft')}
                  className="rounded-lg bg-amber-500/20 hover:bg-amber-500/30 px-2.5 py-1.5 text-amber-300 font-semibold"
                >
                  Draft
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setBulkDeleteConfirm(true)}
                  className="rounded-lg bg-[#E50914]/20 hover:bg-[#E50914]/35 px-2.5 py-1.5 text-[#FCA5A5] font-semibold"
                >
                  Delete
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.03] text-[#8D8DA6] border-b border-white/[0.06]">
                  <tr>
                    <th className="py-3 px-4 w-10">
                      <button type="button" onClick={toggleAll} aria-label="Select all">
                        {allChecked ? <CheckSquare className="h-4 w-4 text-[#8B5CF6]" /> : <Square className="h-4 w-4 text-[#707089]" />}
                      </button>
                    </th>
                    <th className="py-3 px-4 font-medium">Movie</th>
                    <th className="py-3 px-4 font-medium">Year / Lang</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Scheduled</th>
                    <th className="py-3 px-4 font-medium text-right">Views</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {filteredMovies.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-[#8D8DA6]">
                        No movies match your filter. Click “Add Movie” to publish a title.
                      </td>
                    </tr>
                  ) : (
                    filteredMovies.map((m) => {
                      const checked = selectedIds.includes(m.id);
                      return (
                        <tr key={m.id} className="hover:bg-white/[0.02]">
                          <td className="py-3 px-4">
                            <button type="button" onClick={() => toggleOne(m.id)} aria-label={`Select ${m.title}`}>
                              {checked ? <CheckSquare className="h-4 w-4 text-[#8B5CF6]" /> : <Square className="h-4 w-4 text-[#5F5F78]" />}
                            </button>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-9 aspect-[2/3] rounded overflow-hidden bg-[#171724] shrink-0">
                                <PosterArtwork src={m.posterUrl} alt={m.title} title={m.title} />
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-white truncate max-w-[200px]">{m.title}</p>
                                <p className="text-[#707089] truncate max-w-[200px]">
                                  {(m.genres || []).join(', ')}
                                  {m.rating ? ` · ★ ${m.rating.toFixed(1)}` : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[#A1A1B5] tabular-nums whitespace-nowrap">
                            {m.year} · {m.language}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleToggleStatus(m)}
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                  m.status === 'published'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {m.status}
                              </button>
                              {(() => {
                                const rb = getRightsBadgeMeta(m.rightsStatus, m.availabilityStatus);
                                return (
                                  <span
                                    className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold border ${rb.className}`}
                                  >
                                    {m.rightsStatus || 'Legacy'}
                                  </span>
                                );
                              })()}
                              {m.featured && <Star className="inline h-3 w-3 text-[#F59E0B] fill-[#F59E0B]" />}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[#8D8DA6] whitespace-nowrap">
                            {m.scheduledReleaseAt || '—'}
                          </td>
                          <td className="py-3 px-4 text-right text-white tabular-nums">{formatViews(m.views)}</td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button type="button" onClick={() => setPreviewMovie(m)} title="Preview" className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-[#C4B5FD]">
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button type="button" onClick={() => onEditMovie(m)} title="Edit" className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-white">
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              {m.status === 'published' && m.availabilityStatus !== 'disabled' && (
                                <button
                                  type="button"
                                  onClick={() => void handleEmergencyDisable(m)}
                                  title="Emergency Disable Content"
                                  className="p-1.5 rounded bg-[#E50914]/15 hover:bg-[#E50914]/30 text-[#ff7b82]"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button type="button" onClick={() => void handleDuplicate(m)} title="Duplicate as draft" className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-[#A1A1B5]">
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button type="button" onClick={() => setDeleteTarget(m)} title="Delete" className="p-1.5 rounded bg-white/5 hover:bg-[#E50914]/20 text-[#FCA5A5]">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Web Series Sub-Tab */}
      {subTab === 'series' && (
        <SeriesManager seriesList={series} approvedDomains={approvedDomains} onRefresh={onRefresh} />
      )}

      {/* Categories Sub-Tab */}
      {subTab === 'categories' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!catName.trim()) return;
              void saveCategory({
                name: catName.trim(),
                slug: slugify(catName),
                description: catDesc.trim(),
                order: categories.length + 1,
              })
                .then(() => {
                  setCatName('');
                  setCatDesc('');
                  onRefresh();
                  showToast('Category added', catName, 'success');
                })
                .catch((err) => showToast('Failed', formatFirestoreErrorMessage(err), 'error'));
            }}
            className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 flex flex-wrap gap-3"
          >
            <input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Category name *" required className="flex-1 min-w-[160px] rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
            <input value={catDesc} onChange={(e) => setCatDesc(e.target.value)} placeholder="Description" className="flex-[2] min-w-[200px] rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
            <button type="submit" className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white">Add Category</button>
          </form>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {categories.map((c) => (
              <div key={c.id} className="rounded-xl bg-[#11111A] border border-white/[0.06] p-4 flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-sm text-white">{c.name}</p>
                  <p className="text-xs text-[#8D8DA6] mt-0.5">{c.description || c.slug}</p>
                </div>
                <button type="button" onClick={() => void deleteCategoryById(c.id).then(onRefresh)} className="text-[#707089] hover:text-[#FCA5A5] p-1">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewMovie && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl rounded-2xl bg-[#11111A] border border-white/10 overflow-hidden">
            <div className="relative h-48 bg-[#171724]">
              <PosterArtwork src={previewMovie.bannerUrl || previewMovie.posterUrl} alt={previewMovie.title} title={previewMovie.title} variant="landscape" className="object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#11111A] via-[#11111A]/40 to-transparent" />
              <button type="button" onClick={() => setPreviewMovie(null)} className="absolute top-3 right-3 p-1.5 rounded-lg bg-black/60 text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-bold text-white">{previewMovie.title}</h3>
                <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${previewMovie.status === 'published' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                  {previewMovie.status}
                </span>
              </div>
              <p className="text-[#A1A1B5]">
                {previewMovie.year} · {previewMovie.language}
                {previewMovie.duration ? ` · ${previewMovie.duration}` : ''}
                {previewMovie.maturityRating ? ` · ${previewMovie.maturityRating}` : ''}
              </p>
              <p className="text-[#D4D4E4] leading-relaxed">{previewMovie.description || 'No description added.'}</p>
              <p className="text-[#707089] font-mono break-all pt-1">Source: {previewMovie.embedUrl || 'None'}</p>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => { onEditMovie(previewMovie); setPreviewMovie(null); }} className="rounded-lg bg-[#8B5CF6] px-4 py-2 font-semibold text-white">
                  Edit Movie
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Movie?"
        description={`Permanently remove "${deleteTarget?.title}" from the catalog?`}
        confirmLabel="Delete Movie"
        destructive
        busy={busy}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => !busy && setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={bulkDeleteConfirm}
        title={`Delete ${selectedIds.length} Movies?`}
        description="This permanently deletes all selected movies from Cloud Firestore."
        confirmLabel="Delete Selected"
        destructive
        busy={busy}
        onConfirm={() => void handleBulkDelete()}
        onCancel={() => !busy && setBulkDeleteConfirm(false)}
      />
    </div>
  );
}
