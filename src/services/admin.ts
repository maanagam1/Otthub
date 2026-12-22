import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { isValidId, sanitizeId } from '../lib/security';
import { ADMIN_ROLE_META } from '../lib/permissions';
import type {
  AccountStatus,
  AdminLog,
  AdminRoleRecord,
  AdminRoleType,
  AnalyticsEvent,
  BackupRecord,
  ContentReport,
  DownloadLogItem,
  HomepageSection,
  ManagedStreamingSource,
  PlatformSettings,
  ReviewItem,
  WatchProgressItem,
} from '../types';

function makeId(prefix: string, seed = ''): string {
  const slug = seed ? sanitizeId(seed).slice(0, 28) : '';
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

export function getMillis(value: unknown): number {
  if (
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

// ---------------- AUDIT LOGGING ----------------
export async function logSuperAdminAction(entry: Omit<AdminLog, 'id' | 'createdAt'>): Promise<void> {
  const id = makeId('log', entry.action);
  try {
    await setDoc(
      doc(db, 'adminLogs', id),
      stripUndefined({
        adminUid: entry.adminUid,
        adminEmail: (entry.adminEmail || '').slice(0, 180),
        actorRole: (entry.actorRole || 'ADMIN').slice(0, 40),
        action: entry.action.slice(0, 120),
        targetType: entry.targetType.slice(0, 60),
        targetId: (entry.targetId || '').slice(0, 128),
        details: (entry.details || '').slice(0, 600),
        result: entry.result || 'success',
        createdAt: serverTimestamp(),
      })
    );
  } catch {
    // Never block operational UI if audit log write fails due to limited role
  }
}

// ---------------- MULTI-ADMIN ROLES ----------------
export async function fetchAdminRoles(): Promise<AdminRoleRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'adminRoles'), limit(100)));
    return snap.docs.map((d) => ({ ...(d.data() as AdminRoleRecord), uid: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'adminRoles');
  }
}

export async function upsertAdminRole(
  record: Omit<AdminRoleRecord, 'createdAt' | 'updatedAt' | 'permissions'>,
  actorUid: string,
  isUpdate: boolean
): Promise<void> {
  if (!isValidId(record.uid)) throw new Error('Invalid Firebase UID.');
  const permissions = ADMIN_ROLE_META[record.role]?.permissions || [];
  const ref = doc(db, 'adminRoles', record.uid);
  try {
    if (isUpdate) {
      await updateDoc(ref, {
        email: record.email.trim().slice(0, 180),
        displayName: record.displayName.trim().slice(0, 80),
        role: record.role,
        permissions,
        status: record.status,
        assignedBy: actorUid,
        notes: (record.notes || '').trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: record.uid.trim(),
        email: record.email.trim().slice(0, 180),
        displayName: record.displayName.trim().slice(0, 80),
        role: record.role,
        permissions,
        status: record.status,
        assignedBy: actorUid,
        notes: (record.notes || '').trim().slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `adminRoles/${record.uid}`);
  }
}

export async function deleteAdminRole(uid: string): Promise<void> {
  if (!isValidId(uid)) return;
  try {
    await deleteDoc(doc(db, 'adminRoles', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `adminRoles/${uid}`);
  }
}

// ---------------- EXTENDED USER MANAGEMENT ----------------
export async function updateUserAccountStatus(
  userId: string,
  status: AccountStatus,
  reason = ''
): Promise<void> {
  if (!isValidId(userId)) return;
  try {
    await updateDoc(doc(db, 'users', userId), {
      status,
      statusReason: reason.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
  }
}

export async function deleteUserProfileDoc(userId: string): Promise<void> {
  if (!isValidId(userId)) return;
  try {
    await deleteDoc(doc(db, 'users', userId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${userId}`);
  }
}

// ---------------- VISUAL HOMEPAGE SECTIONS ----------------
export async function fetchPublishedHomepageSections(): Promise<HomepageSection[]> {
  try {
    const q = query(
      collection(db, 'homepageSections'),
      where('status', '==', 'published'),
      where('enabled', '==', true),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<HomepageSection, 'id'>) }))
      .sort((a, b) => a.order - b.order);
  } catch {
    return [];
  }
}

export async function fetchAllHomepageSectionsAdmin(): Promise<HomepageSection[]> {
  try {
    const snap = await getDocs(query(collection(db, 'homepageSections'), limit(50)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<HomepageSection, 'id'>) }))
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'homepageSections');
  }
}

export async function saveHomepageSection(
  data: Omit<HomepageSection, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId && isValidId(existingId) ? existingId : makeId('sec', data.title);
  const ref = doc(db, 'homepageSections', id);
  try {
    if (existingId) {
      await updateDoc(ref, stripUndefined({ ...data, updatedAt: serverTimestamp() }));
    } else {
      await setDoc(ref, stripUndefined({ ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `homepageSections/${id}`);
  }
}

export async function reorderHomepageSections(sections: HomepageSection[]): Promise<void> {
  const batch = writeBatch(db);
  sections.forEach((sec, idx) => {
    batch.update(doc(db, 'homepageSections', sec.id), {
      order: idx + 1,
      updatedAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'homepageSections');
  }
}

export async function deleteHomepageSection(id: string): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await deleteDoc(doc(db, 'homepageSections', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `homepageSections/${id}`);
  }
}

export async function seedDefaultHomepageSections(): Promise<number> {
  const defaults: Array<Omit<HomepageSection, 'id' | 'createdAt' | 'updatedAt'>> = [
    { title: 'Continue Watching', sectionType: 'continue_watching', layout: 'landscape', viewAllHref: '/history', order: 1, enabled: true, status: 'published' },
    { title: 'Trending Movies', sectionType: 'trending', viewAllHref: '/trending', order: 2, enabled: true, status: 'published' },
    { title: 'Top 10 Movies', sectionType: 'top10', viewAllHref: '/trending', order: 3, enabled: true, status: 'published' },
    { title: 'New Releases', sectionType: 'new_releases', viewAllHref: '/movies', order: 4, enabled: true, status: 'published' },
    { title: 'Recommended Movies', sectionType: 'recommended', viewAllHref: '/movies', order: 5, enabled: true, status: 'published' },
    { title: 'Popular Web Series', sectionType: 'popular_series', viewAllHref: '/series', order: 6, enabled: true, status: 'published' },
    { title: 'Bollywood', sectionType: 'region', filterValue: 'Bollywood', viewAllHref: '/categories?q=Bollywood', order: 7, enabled: true, status: 'published' },
    { title: 'Hollywood', sectionType: 'region', filterValue: 'Hollywood', viewAllHref: '/categories?q=Hollywood', order: 8, enabled: true, status: 'published' },
    { title: 'Action', sectionType: 'genre', filterValue: 'Action', viewAllHref: '/categories?q=Action', order: 9, enabled: true, status: 'published' },
    { title: 'Recently Added', sectionType: 'recent', viewAllHref: '/movies', order: 10, enabled: true, status: 'published' },
    { title: 'Most Watched', sectionType: 'most_watched', viewAllHref: '/trending', order: 11, enabled: true, status: 'published' },
  ];
  const batch = writeBatch(db);
  defaults.forEach((sec, idx) => {
    const id = `sec_default_${idx + 1}`;
    batch.set(doc(db, 'homepageSections', id), {
      ...sec,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  await batch.commit();
  return defaults.length;
}

// ---------------- STREAMING SOURCES ----------------
export async function fetchAllStreamingSourcesAdmin(): Promise<ManagedStreamingSource[]> {
  try {
    const snap = await getDocs(query(collection(db, 'streamingSources'), limit(200)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ManagedStreamingSource, 'id'>) }))
      .sort((a, b) => a.priority - b.priority || getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'streamingSources');
  }
}

export async function saveStreamingSource(
  data: Omit<ManagedStreamingSource, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId && isValidId(existingId) ? existingId : makeId('src', data.name);
  const ref = doc(db, 'streamingSources', id);
  try {
    if (existingId) {
      await updateDoc(ref, stripUndefined({ ...data, updatedAt: serverTimestamp() }));
    } else {
      await setDoc(ref, stripUndefined({ ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `streamingSources/${id}`);
  }
}

export async function updateStreamingSourceHealth(
  id: string,
  healthStatus: 'healthy' | 'warning' | 'error' | 'unchecked',
  lastError = ''
): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await updateDoc(doc(db, 'streamingSources', id), {
      healthStatus,
      lastError: lastError.slice(0, 300),
      lastVerifiedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `streamingSources/${id}`);
  }
}

export async function deleteStreamingSource(id: string): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await deleteDoc(doc(db, 'streamingSources', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `streamingSources/${id}`);
  }
}

// ---------------- REVIEWS & REPORTS ----------------
export async function fetchAllReviewsAdmin(): Promise<ReviewItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'reviews'), limit(200)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ReviewItem, 'id'>) }))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

export async function moderateReview(
  id: string,
  moderationStatus: 'visible' | 'hidden' | 'removed',
  moderationNote: string,
  moderatorUid: string
): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await updateDoc(doc(db, 'reviews', id), {
      moderationStatus,
      moderationNote: moderationNote.trim().slice(0, 400),
      moderatedBy: moderatorUid,
      moderatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reviews/${id}`);
  }
}

export async function fetchAllReportsAdmin(): Promise<ContentReport[]> {
  try {
    const snap = await getDocs(query(collection(db, 'contentReports'), limit(200)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ContentReport, 'id'>) }))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'contentReports');
  }
}

export async function resolveReport(
  id: string,
  status: 'pending' | 'resolved' | 'rejected',
  resolutionNote: string,
  resolvedBy: string
): Promise<void> {
  if (!isValidId(id)) return;
  try {
    await updateDoc(doc(db, 'contentReports', id), {
      status,
      resolutionNote: resolutionNote.trim().slice(0, 500),
      resolvedBy,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `contentReports/${id}`);
  }
}

// ---------------- ANALYTICS & TELEMETRY ----------------
export async function recordAnalyticsEvent(event: Omit<AnalyticsEvent, 'id' | 'createdAt'>): Promise<void> {
  const id = makeId('evt', event.eventType);
  try {
    await setDoc(doc(db, 'analyticsEvents', id), stripUndefined({ ...event, createdAt: serverTimestamp() }));
  } catch {
    // Best effort non-blocking analytics event
  }
}

export async function fetchAnalyticsEventsAdmin(max = 300): Promise<AnalyticsEvent[]> {
  try {
    const snap = await getDocs(query(collection(db, 'analyticsEvents'), limit(max)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AnalyticsEvent, 'id'>) }))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch {
    return [];
  }
}

export async function fetchAllWatchProgressAdmin(max = 300): Promise<WatchProgressItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'watchProgress'), limit(max)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WatchProgressItem, 'id'>) }));
  } catch {
    return [];
  }
}

export async function fetchAllDownloadLogsAdmin(max = 300): Promise<DownloadLogItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'downloadLogs'), limit(max)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DownloadLogItem, 'id'>) }));
  } catch {
    return [];
  }
}

export async function fetchAllNotificationsAdmin(max = 100): Promise<Array<{ id: string; userId: string; title: string; message: string; type: string; audience?: string; status?: string; scheduledFor?: string; imageUrl?: string; targetUrl?: string; createdAt?: unknown }>> {
  try {
    const snap = await getDocs(query(collection(db, 'notifications'), limit(max)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as { userId: string; title: string; message: string; type: string; audience?: string; status?: string; scheduledFor?: string; imageUrl?: string; targetUrl?: string; createdAt?: unknown }) }))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch {
    return [];
  }
}

// ---------------- BACKUP RECORDS ----------------
export async function fetchBackupRecords(): Promise<BackupRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'backupRecords'), limit(50)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<BackupRecord, 'id'>) }))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch {
    return [];
  }
}

export async function createBackupRecord(
  record: Omit<BackupRecord, 'id' | 'createdAt'>
): Promise<string> {
  const id = makeId('bkp', record.scope);
  try {
    await setDoc(doc(db, 'backupRecords', id), stripUndefined({ ...record, createdAt: serverTimestamp() }));
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `backupRecords/${id}`);
  }
}

// ---------------- EXTENDED SETTINGS ----------------
export async function saveExtendedPlatformSettings(
  settings: Partial<PlatformSettings> & { siteName: string; approvedEmbedDomains: string[]; maxSimultaneousDownloads: number },
  adminUid: string
): Promise<void> {
  try {
    await setDoc(
      doc(db, 'platformSettings', 'main'),
      stripUndefined({
        ...settings,
        siteName: settings.siteName.slice(0, 80),
        tagline: (settings.tagline || '').slice(0, 160),
        description: (settings.description || '').slice(0, 600),
        announcement: (settings.announcement || '').slice(0, 400),
        logoUrl: (settings.logoUrl || '').slice(0, 500),
        faviconUrl: (settings.faviconUrl || '').slice(0, 500),
        contactEmail: (settings.contactEmail || '').slice(0, 180),
        supportEmail: settings.supportEmail !== undefined ? settings.supportEmail.slice(0, 180) : undefined,
        copyrightEmail: settings.copyrightEmail !== undefined ? settings.copyrightEmail.slice(0, 180) : undefined,
        businessContactInfo:
          settings.businessContactInfo !== undefined ? settings.businessContactInfo.slice(0, 600) : undefined,
        websiteUrl: settings.websiteUrl !== undefined ? settings.websiteUrl.slice(0, 500) : undefined,
        maintenanceMessage: (settings.maintenanceMessage || '').slice(0, 500),
        defaultLanguage: (settings.defaultLanguage || 'English').slice(0, 40),
        themeAccent: (settings.themeAccent || '#E50914').slice(0, 24),
        approvedEmbedDomains: settings.approvedEmbedDomains.slice(0, 50),
        maxSimultaneousDownloads: Math.min(10, Math.max(1, settings.maxSimultaneousDownloads)),
        backupScheduleNotes: (settings.backupScheduleNotes || '').slice(0, 600),
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformSettings/main');
  }
}

// ---------------- BULK MOVIE ACTIONS ----------------
export async function bulkUpdateMoviesStatus(
  movieIds: string[],
  status: 'draft' | 'published'
): Promise<void> {
  const batch = writeBatch(db);
  movieIds.filter(isValidId).slice(0, 50).forEach((id) => {
    batch.update(doc(db, 'movies', id), { status, updatedAt: serverTimestamp() });
  });
  await batch.commit();
}

export async function bulkDeleteMovies(movieIds: string[]): Promise<void> {
  const batch = writeBatch(db);
  movieIds.filter(isValidId).slice(0, 50).forEach((id) => {
    batch.delete(doc(db, 'movies', id));
  });
  await batch.commit();
}

export function getRoleDisplay(role?: AdminRoleType | string): string {
  if (!role) return 'Admin';
  return ADMIN_ROLE_META[role as AdminRoleType]?.label || role;
}
