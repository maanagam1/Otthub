import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { DEFAULT_APPROVED_EMBED_DOMAINS, isValidId, sanitizeId } from '../lib/security';
import type {
  AdminLog,
  Banner,
  Category,
  DownloadLogItem,
  Episode,
  Movie,
  MyListItem,
  NotificationItem,
  PlatformSettings,
  Season,
  Series,
  UserProfile,
  WatchHistoryItem,
  WatchProgressItem,
} from '../types';

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  siteName: 'OTT HUB',
  tagline: 'Your Entertainment. Your Universe.',
  description:
    'A cinematic streaming destination featuring movies, web series, authorized video playback, synchronized watch lists, and an integrated download manager.',
  announcement: '',
  logoUrl: '',
  approvedEmbedDomains: DEFAULT_APPROVED_EMBED_DOMAINS,
  maxSimultaneousDownloads: 2,
  homepageSections: [
    'Trending Movies',
    'Latest Releases',
    'Popular Movies',
    'Recommended Movies',
    'Bollywood',
    'Hollywood',
    'South Indian',
    'Hindi Dubbed',
    'Action',
    'Comedy',
    'Thriller',
    'Horror',
    'Romantic',
    'Science Fiction',
    'Web Series',
    'Continue Watching',
    'Recently Added',
    'Most Watched',
  ],
};

function makeDocId(prefix: string, title?: string): string {
  const slug = title ? sanitizeId(title).slice(0, 36) : '';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${slug ? `${slug}_` : ''}${rand}`;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) clean[key] = val;
  }
  return clean;
}

// ---------------- PLATFORM SETTINGS ----------------
export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'main'));
    if (snap.exists()) {
      const data = snap.data() as PlatformSettings;
      return {
        ...DEFAULT_PLATFORM_SETTINGS,
        ...data,
        approvedEmbedDomains:
          Array.isArray(data.approvedEmbedDomains) && data.approvedEmbedDomains.length > 0
            ? data.approvedEmbedDomains
            : DEFAULT_APPROVED_EMBED_DOMAINS,
      };
    }
    return DEFAULT_PLATFORM_SETTINGS;
  } catch {
    return DEFAULT_PLATFORM_SETTINGS;
  }
}

export async function savePlatformSettings(
  settings: Omit<PlatformSettings, 'updatedAt' | 'updatedBy'>,
  adminUid: string
): Promise<void> {
  try {
    await setDoc(
      doc(db, 'platformSettings', 'main'),
      stripUndefined({
        siteName: settings.siteName.slice(0, 80),
        tagline: (settings.tagline || '').slice(0, 160),
        description: (settings.description || '').slice(0, 600),
        announcement: (settings.announcement || '').slice(0, 400),
        logoUrl: (settings.logoUrl || '').slice(0, 500),
        approvedEmbedDomains: settings.approvedEmbedDomains.slice(0, 50),
        maxSimultaneousDownloads: Math.min(10, Math.max(1, settings.maxSimultaneousDownloads)),
        homepageSections: (settings.homepageSections || DEFAULT_PLATFORM_SETTINGS.homepageSections || []).slice(0, 30),
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformSettings/main');
  }
}

// ---------------- MOVIES ----------------
export async function fetchPublishedMovies(max = 60): Promise<Movie[]> {
  try {
    const q = query(
      collection(db, 'movies'),
      where('status', '==', 'published'),
      limit(max)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Movie, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'movies');
  }
}

export async function fetchAllMoviesAdmin(max = 100): Promise<Movie[]> {
  try {
    const q = query(collection(db, 'movies'), limit(max));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Movie, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'movies');
  }
}

export async function fetchMovieById(id: string): Promise<Movie | null> {
  if (!isValidId(id)) return null;
  try {
    const snap = await getDoc(doc(db, 'movies', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Movie, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `movies/${id}`);
  }
}

export async function saveMovie(data: Omit<Movie, 'id' | 'createdAt' | 'updatedAt' | 'views'>, existingId?: string): Promise<string> {
  const id = existingId && isValidId(existingId) ? existingId : makeDocId('mov', data.title);
  const path = `movies/${id}`;
  try {
    const ref = doc(db, 'movies', id);
    if (existingId) {
      const existingSnap = await getDoc(ref);
      const currentData = existingSnap.exists() ? (existingSnap.data() as Movie) : null;
      await updateDoc(
        ref,
        stripUndefined({
          ...data,
          slug: data.slug || sanitizeId(data.title),
          views: currentData?.views ?? 0,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await setDoc(
        ref,
        stripUndefined({
          ...data,
          slug: data.slug || sanitizeId(data.title),
          views: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteMovieById(id: string): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await deleteDoc(doc(db, 'movies', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `movies/${id}`);
  }
}

export async function incrementMovieViews(id: string): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await updateDoc(doc(db, 'movies', id), { views: increment(1) });
  } catch {
    // Best effort view increment — never block playback
  }
}

// ---------------- SERIES, SEASONS & EPISODES ----------------
export async function fetchPublishedSeries(max = 40): Promise<Series[]> {
  try {
    const q = query(collection(db, 'series'), where('status', '==', 'published'), limit(max));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Series, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'series');
  }
}

export async function fetchAllSeriesAdmin(max = 80): Promise<Series[]> {
  try {
    const q = query(collection(db, 'series'), limit(max));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Series, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'series');
  }
}

export async function fetchSeriesById(id: string): Promise<Series | null> {
  if (!isValidId(id)) return null;
  try {
    const snap = await getDoc(doc(db, 'series', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Series, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `series/${id}`);
  }
}

export async function saveSeries(data: Omit<Series, 'id' | 'createdAt' | 'updatedAt' | 'views' | 'seasonCount'>, existingId?: string): Promise<string> {
  const id = existingId && isValidId(existingId) ? existingId : makeDocId('ser', data.title);
  try {
    const ref = doc(db, 'series', id);
    if (existingId) {
      await updateDoc(ref, stripUndefined({ ...data, updatedAt: serverTimestamp() }));
    } else {
      await setDoc(
        ref,
        stripUndefined({
          ...data,
          views: 0,
          seasonCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `series/${id}`);
  }
}

export async function deleteSeriesById(id: string): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await deleteDoc(doc(db, 'series', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `series/${id}`);
  }
}

export async function incrementSeriesViews(id: string): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await updateDoc(doc(db, 'series', id), { views: increment(1) });
  } catch {
    // Best effort
  }
}

export async function fetchSeasonsBySeries(seriesId: string): Promise<Season[]> {
  if (!isValidId(seriesId)) return [];
  try {
    const q = query(collection(db, 'seasons'), where('seriesId', '==', seriesId), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Season, 'id'>) }))
      .sort((a, b) => a.seasonNumber - b.seasonNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'seasons');
  }
}

export async function saveSeason(data: Omit<Season, 'id' | 'createdAt'>, existingId?: string): Promise<string> {
  const id = existingId && isValidId(existingId) ? existingId : makeDocId('ssn', `${data.seriesId}_s${data.seasonNumber}`);
  try {
    const ref = doc(db, 'seasons', id);
    if (existingId) {
      await updateDoc(ref, stripUndefined({ ...data }));
    } else {
      await setDoc(ref, stripUndefined({ ...data, createdAt: serverTimestamp() }));
      await updateDoc(doc(db, 'series', data.seriesId), {
        seasonCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `seasons/${id}`);
  }
}

export async function deleteSeasonById(id: string): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await deleteDoc(doc(db, 'seasons', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `seasons/${id}`);
  }
}

export async function fetchEpisodesBySeries(seriesId: string, includeDrafts = false): Promise<Episode[]> {
  if (!isValidId(seriesId)) return [];
  try {
    const q = includeDrafts
      ? query(collection(db, 'episodes'), where('seriesId', '==', seriesId), limit(150))
      : query(
          collection(db, 'episodes'),
          where('seriesId', '==', seriesId),
          where('status', '==', 'published'),
          limit(150)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Episode, 'id'>) }))
      .sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'episodes');
  }
}

export async function fetchAllEpisodesAdmin(max = 200): Promise<Episode[]> {
  try {
    const snap = await getDocs(query(collection(db, 'episodes'), limit(max)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Episode, 'id'>) }))
      .sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'episodes');
  }
}

export async function fetchEpisodeById(id: string): Promise<Episode | null> {
  if (!isValidId(id)) return null;
  try {
    const snap = await getDoc(doc(db, 'episodes', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Episode, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `episodes/${id}`);
  }
}

export async function saveEpisode(data: Omit<Episode, 'id' | 'createdAt'>, existingId?: string): Promise<string> {
  const id = existingId && isValidId(existingId) ? existingId : makeDocId('ep', `s${data.seasonNumber}e${data.episodeNumber}`);
  try {
    const ref = doc(db, 'episodes', id);
    if (existingId) {
      await updateDoc(ref, stripUndefined({ ...data }));
    } else {
      await setDoc(ref, stripUndefined({ ...data, createdAt: serverTimestamp() }));
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `episodes/${id}`);
  }
}

export async function deleteEpisodeById(id: string): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await deleteDoc(doc(db, 'episodes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `episodes/${id}`);
  }
}

// ---------------- CATEGORIES ----------------
export async function fetchCategories(): Promise<Category[]> {
  try {
    const snap = await getDocs(query(collection(db, 'categories'), limit(50)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }
}

export async function saveCategory(data: Omit<Category, 'id' | 'createdAt'>, existingId?: string): Promise<string> {
  const id = existingId && isValidId(existingId) ? existingId : makeDocId('cat', data.slug || data.name);
  try {
    const ref = doc(db, 'categories', id);
    if (existingId) {
      await updateDoc(ref, stripUndefined({ ...data }));
    } else {
      await setDoc(ref, stripUndefined({ ...data, createdAt: serverTimestamp() }));
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `categories/${id}`);
  }
}

export async function deleteCategoryById(id: string): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${id}`);
  }
}

// ---------------- BANNERS ----------------
export async function fetchPublishedBanners(): Promise<Banner[]> {
  try {
    const q = query(collection(db, 'banners'), where('status', '==', 'published'), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Banner, 'id'>) }))
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'banners');
  }
}

export async function fetchAllBannersAdmin(): Promise<Banner[]> {
  try {
    const snap = await getDocs(query(collection(db, 'banners'), limit(30)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Banner, 'id'>) }))
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'banners');
  }
}

export async function saveBanner(data: Omit<Banner, 'id' | 'createdAt'>, existingId?: string): Promise<string> {
  const id = existingId && isValidId(existingId) ? existingId : makeDocId('bnr', data.title);
  try {
    const ref = doc(db, 'banners', id);
    if (existingId) {
      await updateDoc(ref, stripUndefined({ ...data }));
    } else {
      await setDoc(ref, stripUndefined({ ...data, createdAt: serverTimestamp() }));
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `banners/${id}`);
  }
}

export async function deleteBannerById(id: string): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await deleteDoc(doc(db, 'banners', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `banners/${id}`);
  }
}

// ---------------- MY LIST ----------------
export async function fetchMyList(userId: string): Promise<MyListItem[]> {
  if (!isValidId(userId)) return [];
  try {
    const q = query(collection(db, 'myList'), where('userId', '==', userId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MyListItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'myList');
  }
}

export async function addToMyList(item: Omit<MyListItem, 'id' | 'addedAt'>): Promise<string> {
  const docId = `${item.userId}_${item.itemId}`;
  try {
    await setDoc(
      doc(db, 'myList', docId),
      stripUndefined({
        ...item,
        addedAt: serverTimestamp(),
      })
    );
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `myList/${docId}`);
  }
}

export async function removeFromMyList(userId: string, itemId: string): Promise<void> {
  const docId = `${userId}_${itemId}`;
  try {
    await deleteDoc(doc(db, 'myList', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `myList/${docId}`);
  }
}

// ---------------- WATCH HISTORY & PROGRESS ----------------
export async function fetchWatchHistory(userId: string): Promise<WatchHistoryItem[]> {
  if (!isValidId(userId)) return [];
  try {
    const q = query(collection(db, 'watchHistory'), where('userId', '==', userId), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<WatchHistoryItem, 'id'>) }))
      .sort((a, b) => {
        const at = (a.watchedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        const bt = (b.watchedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        return bt - at;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'watchHistory');
  }
}

export async function recordWatchHistory(entry: Omit<WatchHistoryItem, 'id' | 'watchedAt'>): Promise<void> {
  const docId = `${entry.userId}_${entry.itemId}`;
  try {
    await setDoc(
      doc(db, 'watchHistory', docId),
      stripUndefined({
        ...entry,
        watchedAt: serverTimestamp(),
      })
    );
  } catch {
    // Non-blocking playback log
  }
}

export async function removeWatchHistoryItem(id: string): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await deleteDoc(doc(db, 'watchHistory', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `watchHistory/${id}`);
  }
}

export async function fetchWatchProgress(userId: string): Promise<WatchProgressItem[]> {
  if (!isValidId(userId)) return [];
  try {
    const q = query(collection(db, 'watchProgress'), where('userId', '==', userId), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<WatchProgressItem, 'id'>) }))
      .sort((a, b) => {
        const at = (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        const bt = (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        return bt - at;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'watchProgress');
  }
}

export async function upsertWatchProgress(entry: Omit<WatchProgressItem, 'id' | 'updatedAt'>): Promise<void> {
  const docId = `${entry.userId}_${entry.itemId}`;
  try {
    await setDoc(
      doc(db, 'watchProgress', docId),
      stripUndefined({
        ...entry,
        progressPercent: Math.min(100, Math.max(0, Math.round(entry.progressPercent))),
        updatedAt: serverTimestamp(),
      })
    );
  } catch {
    // Non-blocking progress update
  }
}

// ---------------- NOTIFICATIONS ----------------
export async function fetchNotifications(userId?: string): Promise<NotificationItem[]> {
  try {
    const broadcastQ = query(collection(db, 'notifications'), where('userId', '==', 'all'), limit(20));
    const broadcastSnap = await getDocs(broadcastQ);
    const items: NotificationItem[] = broadcastSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<NotificationItem, 'id'>),
    }));
    if (userId && isValidId(userId)) {
      const userQ = query(collection(db, 'notifications'), where('userId', '==', userId), limit(20));
      const userSnap = await getDocs(userQ);
      userSnap.docs.forEach((d) => {
        items.push({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) });
      });
    }
    return items.sort((a, b) => {
      const at = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      const bt = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      return bt - at;
    });
  } catch {
    return [];
  }
}

export async function createNotification(data: Omit<NotificationItem, 'id' | 'createdAt'>): Promise<string> {
  const id = makeDocId('ntf', data.title);
  try {
    await setDoc(doc(db, 'notifications', id), stripUndefined({ ...data, createdAt: serverTimestamp() }));
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
  }
}

// ---------------- ADMIN USERS & AUDIT LOGS ----------------
export async function fetchAllUsersAdmin(max = 100): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(max)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserStatusAdmin(userId: string, status: 'active' | 'blocked'): Promise<void> {
  if (!isValidId(userId)) return;
  try {
    await updateDoc(doc(db, 'users', userId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
  }
}

export async function writeAdminLog(entry: Omit<AdminLog, 'id' | 'createdAt'>): Promise<void> {
  const id = makeDocId('log', entry.action);
  try {
    await setDoc(doc(db, 'adminLogs', id), stripUndefined({ ...entry, createdAt: serverTimestamp() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `adminLogs/${id}`);
  }
}

export async function fetchAdminLogs(max = 50): Promise<AdminLog[]> {
  try {
    const snap = await getDocs(query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc'), limit(max)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminLog, 'id'>) }));
  } catch {
    try {
      const snap = await getDocs(query(collection(db, 'adminLogs'), limit(max)));
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<AdminLog, 'id'>) }))
        .sort((a, b) => {
          const at = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          const bt = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          return bt - at;
        });
    } catch {
      return [];
    }
  }
}

// ---------------- DOWNLOAD LOGS ----------------
export async function fetchDownloadLogs(userId: string): Promise<DownloadLogItem[]> {
  if (!isValidId(userId)) return [];
  try {
    const q = query(collection(db, 'downloadLogs'), where('userId', '==', userId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DownloadLogItem, 'id'>) }));
  } catch {
    return [];
  }
}

export async function upsertDownloadLog(item: Omit<DownloadLogItem, 'id' | 'updatedAt'>, docId: string): Promise<void> {
  if (!isValidId(docId)) return;
  try {
    await setDoc(
      doc(db, 'downloadLogs', docId),
      stripUndefined({
        ...item,
        updatedAt: serverTimestamp(),
      })
    );
  } catch {
    // Non-blocking sync
  }
}

export async function deleteDownloadLog(docId: string): Promise<void> {
  if (!isValidId(docId)) return;
  try {
    await deleteDoc(doc(db, 'downloadLogs', docId));
  } catch {
    // Non-blocking
  }
}

// ---------------- EXPLICIT ADMIN STARTER CATALOG SEED ----------------
export const GENERATED_ASSETS = {
  heroEclipse: '/src/assets/images/hero_eclipse_horizon_1797681143218.jpg',
  posterMumbai: '/src/assets/images/poster_mumbai_nocturne_1797681143070.jpg',
  posterDeccan: '/src/assets/images/poster_deccan_storm_1797681143540.jpg',
  posterOrbit: '/src/assets/images/poster_orbit_zero_1797681143957.jpg',
  posterMonsoon: '/src/assets/images/poster_monsoon_letters_1797681145390.jpg',
  posterGlass: '/src/assets/images/poster_glass_house_1797681145758.jpg',
};

export async function seedStarterCatalog(adminUid: string, adminEmail: string): Promise<{ movies: number; series: number }> {
  const batch = writeBatch(db);

  const starterCategories = [
    { id: 'cat_action', name: 'Action', slug: 'action', description: 'High-stakes thrillers, epics, and kinetic cinema.', accentColor: '#E50914', order: 1 },
    { id: 'cat_scifi', name: 'Science Fiction', slug: 'science-fiction', description: 'Future worlds, orbital suspense, and bold speculation.', accentColor: '#8B5CF6', order: 2 },
    { id: 'cat_thriller', name: 'Thriller', slug: 'thriller', description: 'Taut mysteries, noir investigations, and mind games.', accentColor: '#6366F1', order: 3 },
    { id: 'cat_romance', name: 'Romantic', slug: 'romantic', description: 'Timeless love stories and intimate dramas.', accentColor: '#EC4899', order: 4 },
    { id: 'cat_horror', name: 'Horror', slug: 'horror', description: 'Atmospheric dread and psychological chills.', accentColor: '#DC2626', order: 5 },
    { id: 'cat_comedy', name: 'Comedy', slug: 'comedy', description: 'Sharp wit, satire, and feel-good ensemble stories.', accentColor: '#F59E0B', order: 6 },
    { id: 'cat_bollywood', name: 'Bollywood', slug: 'bollywood', description: 'Hindi theatrical releases and original dramas.', accentColor: '#A855F7', order: 7 },
    { id: 'cat_hollywood', name: 'Hollywood', slug: 'hollywood', description: 'Global studio features and prestige cinema.', accentColor: '#3B82F6', order: 8 },
    { id: 'cat_south', name: 'South Indian', slug: 'south-indian', description: 'Epic Tamil, Telugu, Malayalam, and Kannada cinema.', accentColor: '#EF4444', order: 9 },
    { id: 'cat_dubbed', name: 'Hindi Dubbed', slug: 'hindi-dubbed', description: 'International and regional favorites in Hindi.', accentColor: '#14B8A6', order: 10 },
  ];

  for (const cat of starterCategories) {
    batch.set(doc(db, 'categories', cat.id), { ...cat, createdAt: serverTimestamp() });
  }

  const starterMovies: Array<{ id: string } & Omit<Movie, 'id' | 'createdAt' | 'updatedAt'>> = [
    {
      id: 'mov_eclipse_horizon',
      title: 'Eclipse Horizon',
      slug: 'eclipse-horizon',
      description: 'In 2089, a hydro-architect guarding a drowned megacity intercepts an orbital signal beneath a ringed eclipse—forcing her to choose between saving the surface towers or unlocking the flooded archive below.',
      year: 2026,
      duration: '2h 18m',
      language: 'English',
      region: 'Hollywood',
      rating: 8.7,
      maturityRating: 'PG-13',
      genres: ['Science Fiction', 'Thriller', 'Action'],
      cast: ['Elena Vance', 'Marcus Chen', 'Priya Rao', 'Daniel Okafor'],
      director: 'Julian Moreau',
      posterUrl: GENERATED_ASSETS.posterOrbit,
      bannerUrl: GENERATED_ASSETS.heroEclipse,
      accentColor: '#8B5CF6',
      trailerUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
      embedUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
      streamingSources: [
        { id: 'src_tos_hd', label: 'Primary Direct Stream (1080p)', type: 'html5', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4', quality: '1080p', provider: 'Open Cinema Archive' },
        { id: 'src_sintel_alt', label: 'Backup Authorized Mirror (720p)', type: 'html5', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4', quality: '720p', provider: 'Open Cinema Archive' },
      ],
      downloadAllowed: true,
      downloadSources: [
        { id: 'dl_tos_480', quality: '480p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4', fileSizeBytes: 2498508, label: 'Compact Sample MP4', authorized: true },
        { id: 'dl_tos_720', quality: '720p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4', fileSizeBytes: 2299653, label: 'Standard Sample MP4', authorized: true },
        { id: 'dl_tos_1080', quality: '1080p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4', fileSizeBytes: 185900000, label: 'Full Open-License Feature', authorized: true },
      ],
      availabilityLabel: 'Authorized Open-License Stream & Download',
      status: 'published',
      featured: true,
      trending: true,
      popular: true,
      views: 12450,
    },
    {
      id: 'mov_mumbai_nocturne',
      title: 'Mumbai Nocturne',
      slug: 'mumbai-nocturne',
      description: 'Across three monsoon nights beneath the elevated rails of South Mumbai, a weary inspector unravels a string of vanished freight manifests linking a dockside syndicate to city hall.',
      year: 2026,
      duration: '2h 06m',
      language: 'Hindi',
      region: 'Bollywood',
      rating: 8.4,
      maturityRating: 'UA 16+',
      genres: ['Thriller', 'Action'],
      cast: ['Rohan Deshmukh', 'Ananya Verma', 'Kabir Sethi', 'Meera Kulkarni'],
      director: 'Vikramaditya Nair',
      posterUrl: GENERATED_ASSETS.posterMumbai,
      bannerUrl: GENERATED_ASSETS.posterMumbai,
      accentColor: '#E50914',
      trailerUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
      embedUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
      streamingSources: [
        { id: 'src_ed_hd', label: 'Primary Direct Stream (720p)', type: 'html5', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4', quality: '720p', provider: 'Open Cinema Archive' },
      ],
      downloadAllowed: true,
      downloadSources: [
        { id: 'dl_ed_480', quality: '480p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4', fileSizeBytes: 12900000, label: 'Mobile Edition MP4', authorized: true },
        { id: 'dl_ed_720', quality: '720p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4', fileSizeBytes: 42000000, label: 'HD Edition MP4', authorized: true },
      ],
      availabilityLabel: 'Authorized Hindi Original',
      status: 'published',
      featured: false,
      trending: true,
      popular: true,
      views: 9820,
    },
    {
      id: 'mov_deccan_storm',
      title: 'Deccan Storm',
      slug: 'deccan-storm',
      description: 'When a ruthless armada lays siege to a coastal fortress, an exiled commander must rally seven fractured sea clans before the equinox gale shatters their only passage home.',
      year: 2025,
      duration: '2h 34m',
      language: 'Telugu',
      region: 'South Indian',
      rating: 8.9,
      maturityRating: 'UA 16+',
      genres: ['Action', 'Thriller'],
      cast: ['Karthik Reddy', 'Shruti Menon', 'Arjun Rao', 'Surya Prakash'],
      director: 'Harsha Vardhan',
      posterUrl: GENERATED_ASSETS.posterDeccan,
      bannerUrl: GENERATED_ASSETS.posterDeccan,
      accentColor: '#DC2626',
      embedUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
      streamingSources: [
        { id: 'src_sin_1080', label: 'Primary Telugu / Hindi Dub Stream', type: 'html5', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4', quality: '1080p', provider: 'Open Cinema Archive' },
      ],
      downloadAllowed: true,
      downloadSources: [
        { id: 'dl_sin_720', quality: '720p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4', fileSizeBytes: 2800000, label: 'Quick Preview MP4', authorized: true },
        { id: 'dl_sin_1080', quality: '1080p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4', fileSizeBytes: 129000000, label: 'Full HD Feature', authorized: true },
      ],
      availabilityLabel: 'Telugu & Hindi Dubbed Available',
      status: 'published',
      featured: false,
      trending: true,
      popular: true,
      views: 15110,
    },
    {
      id: 'mov_orbit_zero',
      title: 'Orbit Zero',
      slug: 'orbit-zero',
      description: 'Six astronauts aboard a decaying ring station wake from cryo-sleep to discover their planet’s comms array vanished three centuries ago—and one airlock was opened from the outside.',
      year: 2026,
      duration: '1h 58m',
      language: 'English',
      region: 'Hollywood',
      rating: 8.2,
      maturityRating: 'PG-13',
      genres: ['Science Fiction', 'Thriller'],
      cast: ['Claire Bennett', 'Devon Brooks', 'Sora Takahashi'],
      director: 'Nadia Kowalski',
      posterUrl: GENERATED_ASSETS.posterOrbit,
      bannerUrl: GENERATED_ASSETS.heroEclipse,
      accentColor: '#6366F1',
      embedUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
      streamingSources: [
        { id: 'src_orb_hd', label: 'Direct Stream (1080p)', type: 'html5', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4', quality: '1080p' },
      ],
      downloadAllowed: false,
      downloadSources: [],
      availabilityLabel: 'Streaming Only (Download Restricted)',
      status: 'published',
      featured: false,
      trending: false,
      popular: true,
      views: 7430,
    },
    {
      id: 'mov_monsoon_letters',
      title: 'Monsoon Letters',
      slug: 'monsoon-letters',
      description: 'Two strangers stranded at a misty Shimla railway platform uncover a tin box of unmailed 1974 postcards—and retrace each address across a rain-drenched summer.',
      year: 2025,
      duration: '1h 52m',
      language: 'Hindi',
      region: 'Bollywood',
      rating: 8.1,
      maturityRating: 'U/A',
      genres: ['Romantic', 'Comedy'],
      cast: ['Aarav Kapoor', 'Tara Malhotra', 'Neeraj Joshi'],
      director: 'Ritu Sen',
      posterUrl: GENERATED_ASSETS.posterMonsoon,
      bannerUrl: GENERATED_ASSETS.posterMonsoon,
      accentColor: '#EC4899',
      embedUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
      streamingSources: [
        { id: 'src_bbb_hd', label: 'Direct Stream (720p)', type: 'html5', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4', quality: '720p' },
      ],
      downloadAllowed: true,
      downloadSources: [
        { id: 'dl_bbb_480', quality: '480p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4', fileSizeBytes: 2299653, label: 'Sample Download', authorized: true },
      ],
      availabilityLabel: 'Stream & Download Authorized',
      status: 'published',
      featured: false,
      trending: true,
      popular: false,
      views: 6810,
    },
    {
      id: 'mov_glass_house',
      title: 'The Glass House',
      slug: 'the-glass-house',
      description: 'An architectural restorer hired to catalogue a brutalist forest villa notices every mirror reflects a room that doesn’t exist on the blueprints—and someone keeps turning on the crimson hall light.',
      year: 2026,
      duration: '1h 49m',
      language: 'English',
      region: 'Hindi Dubbed',
      rating: 7.9,
      maturityRating: 'A',
      genres: ['Horror', 'Thriller'],
      cast: ['Hannah Lindqvist', 'Omar Farooq', 'Grace Patel'],
      director: 'Tomasz Zielinski',
      posterUrl: GENERATED_ASSETS.posterGlass,
      bannerUrl: GENERATED_ASSETS.posterGlass,
      accentColor: '#B91C1C',
      embedUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
      streamingSources: [
        { id: 'src_gh_hd', label: 'Direct Stream (720p)', type: 'html5', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4', quality: '720p' },
      ],
      downloadAllowed: false,
      downloadSources: [],
      availabilityLabel: 'Streaming Only · Hindi & English Audio',
      status: 'published',
      featured: false,
      trending: false,
      popular: true,
      views: 5940,
    },
    {
      id: 'mov_last_train_goa',
      title: 'Last Train to Goa',
      slug: 'last-train-to-goa',
      description: 'Three broke college roommates accidentally board the wrong overnight sleeper with a wedding cake, a borrowed saxophone, and one furious uncle trailing them on a scooter.',
      year: 2025,
      duration: '2h 01m',
      language: 'Hindi',
      region: 'Bollywood',
      rating: 7.7,
      maturityRating: 'U/A',
      genres: ['Comedy', 'Romantic'],
      cast: ['Siddharth Rao', 'Ishita Roy', 'Nikhil Jain'],
      director: 'Kunal Bhatia',
      posterUrl: '',
      bannerUrl: '',
      accentColor: '#F59E0B',
      embedUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
      streamingSources: [
        { id: 'src_ltg_hd', label: 'Primary Stream (720p)', type: 'html5', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4', quality: '720p' },
      ],
      downloadAllowed: true,
      downloadSources: [
        { id: 'dl_ltg_360', quality: '360p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4', fileSizeBytes: 2498508, label: 'Data Saver MP4', authorized: true },
      ],
      availabilityLabel: 'Stream & Download Authorized',
      status: 'published',
      featured: false,
      trending: false,
      popular: false,
      views: 4320,
    },
    {
      id: 'mov_shadow_protocol',
      title: 'Shadow Protocol',
      slug: 'shadow-protocol',
      description: 'After a satellite blackout blinds every intelligence network across South Asia, a retired signal analyst traces the rogue relay to a hidden observatory in the Western Ghats.',
      year: 2026,
      duration: '2h 12m',
      language: 'Hindi',
      region: 'Hindi Dubbed',
      rating: 8.3,
      maturityRating: 'UA 16+',
      genres: ['Action', 'Science Fiction', 'Thriller'],
      cast: ['Vijay Verma', 'Maya Pillai', 'David Miller'],
      director: 'Sandeep Krishnan',
      posterUrl: '',
      bannerUrl: '',
      accentColor: '#14B8A6',
      embedUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
      streamingSources: [
        { id: 'src_sp_hd', label: 'Direct Stream (1080p)', type: 'html5', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4', quality: '1080p' },
      ],
      downloadAllowed: false,
      downloadSources: [],
      availabilityLabel: 'Hindi Dubbed · Streaming Only',
      status: 'published',
      featured: false,
      trending: true,
      popular: false,
      views: 8190,
    },
  ];

  for (const m of starterMovies) {
    const { id, ...rest } = m;
    batch.set(doc(db, 'movies', id), {
      ...rest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const starterSeries: Array<{ id: string } & Omit<Series, 'id' | 'createdAt' | 'updatedAt'>> = [
    {
      id: 'ser_midnight_bureau',
      title: 'The Midnight Bureau',
      description: 'Inside a secret archive beneath Delhi Central, a team of archivists and detectives reconstruct unsolved cold cases using intercepted radio reels from the 1990s.',
      year: 2026,
      language: 'Hindi',
      region: 'Bollywood',
      rating: 8.8,
      maturityRating: 'UA 16+',
      genres: ['Thriller', 'Science Fiction'],
      cast: ['Raghav Mehra', 'Dia Sengupta', 'Arvind Swamy'],
      director: 'Anirudh Bose',
      posterUrl: GENERATED_ASSETS.posterMumbai,
      bannerUrl: GENERATED_ASSETS.heroEclipse,
      accentColor: '#8B5CF6',
      status: 'published',
      featured: true,
      trending: true,
      views: 11200,
      seasonCount: 1,
    },
    {
      id: 'ser_red_harbor',
      title: 'Red Harbor',
      description: 'On a foggy coastal island where the lighthouse stops turning every winter solstice, a newly assigned coast guard captain confronts a pact the town swore never to reopen.',
      year: 2025,
      language: 'English',
      region: 'Hollywood',
      rating: 8.5,
      maturityRating: 'A',
      genres: ['Horror', 'Thriller'],
      cast: ['Lina Berg', 'Ethan Shaw', 'Nora Vance'],
      director: 'Henrik Solberg',
      posterUrl: GENERATED_ASSETS.posterGlass,
      bannerUrl: GENERATED_ASSETS.posterGlass,
      accentColor: '#E50914',
      status: 'published',
      featured: false,
      trending: true,
      views: 7650,
      seasonCount: 1,
    },
  ];

  for (const s of starterSeries) {
    const { id, ...rest } = s;
    batch.set(doc(db, 'series', id), {
      ...rest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'seasons', 'ssn_mb_1'), {
    seriesId: 'ser_midnight_bureau',
    seasonNumber: 1,
    title: 'Season 1: Frequency Zero',
    description: 'Four interconnected case files broadcast only between midnight and 2:00 AM.',
    year: 2026,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'seasons', 'ssn_rh_1'), {
    seriesId: 'ser_red_harbor',
    seasonNumber: 1,
    title: 'Season 1: Low Tide',
    description: 'A winter storm isolates Red Harbor for nine nights.',
    year: 2025,
    createdAt: serverTimestamp(),
  });

  const starterEpisodes: Array<{ id: string } & Omit<Episode, 'id' | 'createdAt'>> = [
    {
      id: 'ep_mb_1_1',
      seriesId: 'ser_midnight_bureau',
      seasonId: 'ssn_mb_1',
      seasonNumber: 1,
      episodeNumber: 1,
      title: 'Static on Channel 4',
      description: 'An uncatalogued cassette surfaces in Vault 9 with a timestamp dated tomorrow.',
      duration: '46m',
      thumbnailUrl: GENERATED_ASSETS.heroEclipse,
      embedUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
      streamingSources: [{ id: 'src_mb1', label: 'Primary Stream (1080p)', type: 'html5', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4', quality: '1080p' }],
      downloadAllowed: true,
      downloadSources: [{ id: 'dl_mb1', quality: '480p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4', fileSizeBytes: 2498508, authorized: true }],
      status: 'published',
    },
    {
      id: 'ep_mb_1_2',
      seriesId: 'ser_midnight_bureau',
      seasonId: 'ssn_mb_1',
      seasonNumber: 1,
      episodeNumber: 2,
      title: 'The Rainy Overpass',
      description: 'Voice prints lead the team beneath Old Delhi’s forgotten signal tower.',
      duration: '49m',
      thumbnailUrl: GENERATED_ASSETS.posterMumbai,
      embedUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
      streamingSources: [{ id: 'src_mb2', label: 'Primary Stream (720p)', type: 'html5', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4', quality: '720p' }],
      downloadAllowed: true,
      downloadSources: [{ id: 'dl_mb2', quality: '720p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4', fileSizeBytes: 2299653, authorized: true }],
      status: 'published',
    },
    {
      id: 'ep_mb_1_3',
      seriesId: 'ser_midnight_bureau',
      seasonId: 'ssn_mb_1',
      seasonNumber: 1,
      episodeNumber: 3,
      title: 'Echoes Above',
      description: 'An encrypted orbital relay proves the broadcast never started on Earth.',
      duration: '52m',
      thumbnailUrl: GENERATED_ASSETS.posterOrbit,
      embedUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
      streamingSources: [{ id: 'src_mb3', label: 'Primary Stream (1080p)', type: 'html5', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4', quality: '1080p' }],
      downloadAllowed: false,
      downloadSources: [],
      status: 'published',
    },
    {
      id: 'ep_rh_1_1',
      seriesId: 'ser_red_harbor',
      seasonId: 'ssn_rh_1',
      seasonNumber: 1,
      episodeNumber: 1,
      title: 'Beacon Dark',
      description: 'Captain Berg arrives as the ferry cancels service until spring.',
      duration: '44m',
      thumbnailUrl: GENERATED_ASSETS.posterGlass,
      embedUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
      streamingSources: [{ id: 'src_rh1', label: 'Primary Stream (720p)', type: 'html5', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4', quality: '720p' }],
      downloadAllowed: false,
      downloadSources: [],
      status: 'published',
    },
  ];

  for (const ep of starterEpisodes) {
    const { id, ...rest } = ep;
    batch.set(doc(db, 'episodes', id), { ...rest, createdAt: serverTimestamp() });
  }

  batch.set(doc(db, 'banners', 'bnr_eclipse'), {
    title: 'Eclipse Horizon',
    subtitle: 'A flooded megacity, an impossible orbital signal, and one last window beneath the rings.',
    imageUrl: GENERATED_ASSETS.heroEclipse,
    targetType: 'movie',
    targetId: 'mov_eclipse_horizon',
    order: 1,
    status: 'published',
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'banners', 'bnr_deccan'), {
    title: 'Deccan Storm',
    subtitle: 'Seven fractured sea clans. One coastal fortress. Brace for the equinox gale.',
    imageUrl: GENERATED_ASSETS.posterDeccan,
    targetType: 'movie',
    targetId: 'mov_deccan_storm',
    order: 2,
    status: 'published',
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', 'ntf_welcome'), {
    userId: 'all',
    title: 'Welcome to OTT HUB',
    message: 'New open-license premieres and web series are now live across Movies and Series.',
    type: 'announcement',
    targetUrl: '/trending',
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', 'ntf_release_eclipse'), {
    userId: 'all',
    title: 'New Premiere: Eclipse Horizon',
    message: 'Now streaming in 1080p with authorized offline downloads enabled.',
    type: 'release',
    targetUrl: '/movies/mov_eclipse_horizon',
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'platformSettings', 'main'), {
    ...DEFAULT_PLATFORM_SETTINGS,
    updatedBy: adminUid,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'meta', 'seed_v1'), {
    seededBy: adminUid,
    seededAt: serverTimestamp(),
  });

  batch.set(doc(db, 'adminLogs', makeDocId('log', 'seed')), {
    adminUid,
    adminEmail,
    action: 'Seeded Starter Catalog',
    targetType: 'platform',
    targetId: 'seed_v1',
    details: 'Populated 8 movies, 2 web series, 2 seasons, 4 episodes, 10 categories, and 2 hero banners.',
    createdAt: serverTimestamp(),
  });

  await batch.commit();
  return { movies: starterMovies.length, series: starterSeries.length };
}
