import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { isValidId, sanitizeId } from '../lib/security';
import { deleteStorageAssetSafely } from './storage';
import type {
  CommunityRequest,
  MediaKind,
  MovieRequest,
  RequestStatus,
} from '../types';

export function normalizeRequestTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 160);
}

export function createRequestId(title: string): string {
  const slug = sanitizeId(title).slice(0, 32);
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-4);
  return `req_${slug ? `${slug}_` : ''}${ts}${rand}`;
}

function getMillis(value: unknown): number {
  if (typeof value === 'object' && value !== null && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

// ---------------- USER REQUESTS ----------------
export async function checkDuplicateActiveRequest(
  userId: string,
  title: string,
  contentType: MediaKind
): Promise<boolean> {
  if (!isValidId(userId)) return false;
  const normalized = normalizeRequestTitle(title);
  if (!normalized) return false;
  try {
    const q = query(
      collection(db, 'movieRequests'),
      where('userId', '==', userId),
      where('normalizedTitle', '==', normalized),
      where('contentType', '==', contentType),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.some((d) => {
      const status = (d.data() as MovieRequest).status;
      return status !== 'Cancelled' && status !== 'Rejected';
    });
  } catch {
    return false;
  }
}

export async function fetchMyMovieRequests(userId: string): Promise<MovieRequest[]> {
  if (!isValidId(userId)) return [];
  try {
    const q = query(
      collection(db, 'movieRequests'),
      where('userId', '==', userId),
      limit(80)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as MovieRequest), requestId: d.id }))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'movieRequests');
  }
}

export async function fetchCommunityRequests(max = 100): Promise<CommunityRequest[]> {
  try {
    const snap = await getDocs(query(collection(db, 'communityRequests'), limit(max)));
    return snap.docs
      .map((d) => ({ ...(d.data() as CommunityRequest), requestId: d.id }))
      .filter((r) => r.status !== 'Cancelled')
      .sort((a, b) => (b.voteCount || 0) - (a.voteCount || 0) || getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch {
    return [];
  }
}

export async function fetchUserVotedRequestIds(userId: string): Promise<string[]> {
  if (!isValidId(userId)) return [];
  try {
    const q = query(
      collection(db, 'requestVotes'),
      where('userId', '==', userId),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => String(d.data().requestId || '')).filter(Boolean);
  } catch {
    return [];
  }
}

export async function submitMovieRequest(params: {
  requestId: string;
  userId: string;
  userName: string;
  userPhotoURL?: string;
  contentType: MediaKind;
  title: string;
  releaseYear: number;
  language: string;
  genre?: string;
  description?: string;
  posterURL?: string;
  posterStoragePath?: string;
  additionalNotes?: string;
}): Promise<string> {
  const { requestId } = params;
  const normalizedTitle = normalizeRequestTitle(params.title);

  // Prevent duplicate active request from the same user
  const isDuplicate = await checkDuplicateActiveRequest(params.userId, params.title, params.contentType);
  if (isDuplicate) {
    throw new Error(`You already have an active request for "${params.title.trim()}" (${params.contentType === 'movie' ? 'Movie' : 'Web Series'}).`);
  }

  const batch = writeBatch(db);
  const reqRef = doc(db, 'movieRequests', requestId);
  const commRef = doc(db, 'communityRequests', requestId);
  const notifId = `ntf_req_${requestId.slice(4, 24)}_${Math.random().toString(36).slice(2, 6)}`;
  const notifRef = doc(db, 'notifications', notifId);

  const privateDoc = {
    requestId,
    userId: params.userId,
    userName: (params.userName || 'Viewer').slice(0, 80),
    userPhotoURL: (params.userPhotoURL || '').slice(0, 500),
    contentType: params.contentType,
    title: params.title.trim().slice(0, 160),
    normalizedTitle,
    releaseYear: params.releaseYear,
    language: params.language.trim().slice(0, 60),
    genre: (params.genre || '').trim().slice(0, 80),
    description: (params.description || '').trim().slice(0, 1500),
    posterURL: (params.posterURL || '').slice(0, 500),
    posterStoragePath: (params.posterStoragePath || '').slice(0, 260),
    additionalNotes: (params.additionalNotes || '').trim().slice(0, 600),
    status: 'Pending' as RequestStatus,
    adminResponse: '',
    linkedContentId: '',
    voteCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const publicProjection = {
    requestId,
    contentType: params.contentType,
    title: params.title.trim().slice(0, 160),
    normalizedTitle,
    releaseYear: params.releaseYear,
    language: params.language.trim().slice(0, 60),
    genre: (params.genre || '').trim().slice(0, 80),
    posterURL: (params.posterURL || '').slice(0, 500),
    status: 'Pending' as RequestStatus,
    linkedContentId: '',
    voteCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(reqRef, privateDoc);
  batch.set(commRef, publicProjection);
  batch.set(notifRef, {
    userId: params.userId,
    title: 'Request Submitted',
    message: `Your request for "${privateDoc.title}" (${privateDoc.releaseYear}) has been received and is pending review.`,
    type: 'request',
    targetUrl: '/my-requests',
    actorPhotoURL: privateDoc.userPhotoURL,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return requestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `movieRequests/${requestId}`);
  }
}

export async function cancelPendingRequest(
  requestId: string,
  userId: string,
  title: string
): Promise<void> {
  if (!isValidId(requestId) || !isValidId(userId)) return;
  const batch = writeBatch(db);
  batch.update(doc(db, 'movieRequests', requestId), {
    status: 'Cancelled',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'communityRequests', requestId), {
    status: 'Cancelled',
    updatedAt: serverTimestamp(),
  });
  const notifId = `ntf_can_${requestId.slice(4, 24)}_${Math.random().toString(36).slice(2, 6)}`;
  batch.set(doc(db, 'notifications', notifId), {
    userId,
    title: 'Request Cancelled',
    message: `You cancelled your pending request for "${title}".`,
    type: 'request',
    targetUrl: '/my-requests',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `movieRequests/${requestId}`);
  }
}

/**
 * Atomic community upvote toggle enforced by Firestore transaction & security rules.
 * Guarantees exactly one vote per authenticated user per request.
 */
export async function toggleRequestVote(
  requestId: string,
  userId: string
): Promise<{ voted: boolean; voteCount: number }> {
  if (!isValidId(requestId) || !isValidId(userId)) {
    throw new Error('Invalid request or user identifier.');
  }
  const voteId = `${requestId}_${userId}`;
  const commRef = doc(db, 'communityRequests', requestId);
  const voteRef = doc(db, 'requestVotes', voteId);

  try {
    return await runTransaction(db, async (tx) => {
      const [commSnap, voteSnap] = await Promise.all([tx.get(commRef), tx.get(voteRef)]);
      if (!commSnap.exists()) {
        throw new Error('This request is no longer available.');
      }
      const data = commSnap.data() as CommunityRequest;
      const currentCount = typeof data.voteCount === 'number' ? data.voteCount : 0;

      if (voteSnap.exists()) {
        const nextCount = Math.max(0, currentCount - 1);
        tx.delete(voteRef);
        tx.update(commRef, { voteCount: nextCount });
        return { voted: false, voteCount: nextCount };
      } else {
        if (data.status === 'Cancelled' || data.status === 'Rejected') {
          throw new Error('Voting is closed for this request.');
        }
        const nextCount = currentCount + 1;
        tx.set(voteRef, {
          voteId,
          requestId,
          userId,
          createdAt: serverTimestamp(),
        });
        tx.update(commRef, { voteCount: nextCount });
        return { voted: true, voteCount: nextCount };
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `requestVotes/${voteId}`);
  }
}

// ---------------- ADMIN REQUEST MANAGEMENT ----------------
export async function fetchAllMovieRequestsAdmin(max = 200): Promise<MovieRequest[]> {
  try {
    const [reqSnap, commSnap] = await Promise.all([
      getDocs(query(collection(db, 'movieRequests'), limit(max))),
      getDocs(query(collection(db, 'communityRequests'), limit(max))),
    ]);
    const voteMap = new Map<string, number>();
    commSnap.docs.forEach((d) => {
      voteMap.set(d.id, Number(d.data().voteCount || 0));
    });
    return reqSnap.docs
      .map((d) => {
        const data = d.data() as MovieRequest;
        return {
          ...data,
          requestId: d.id,
          voteCount: voteMap.has(d.id) ? voteMap.get(d.id)! : data.voteCount || 0,
        };
      })
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'movieRequests');
  }
}

export async function updateMovieRequestAdmin(params: {
  request: MovieRequest;
  status: RequestStatus;
  adminResponse: string;
  linkedContentId?: string;
  adminUid: string;
  adminEmail: string;
  notifyUser: boolean;
}): Promise<void> {
  const { request, status, adminResponse, linkedContentId = '', adminUid, adminEmail, notifyUser } = params;
  const batch = writeBatch(db);

  batch.update(doc(db, 'movieRequests', request.requestId), {
    status,
    adminResponse: adminResponse.trim().slice(0, 800),
    linkedContentId: linkedContentId.trim().slice(0, 128),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'communityRequests', request.requestId), {
    status,
    linkedContentId: linkedContentId.trim().slice(0, 128),
    updatedAt: serverTimestamp(),
  });

  const logId = `log_req_${request.requestId.slice(4, 18)}_${Math.random().toString(36).slice(2, 6)}`;
  batch.set(doc(db, 'adminLogs', logId), {
    adminUid,
    adminEmail,
    action: `Request Status: ${status}`,
    targetType: 'movieRequest',
    targetId: request.requestId,
    details: `${request.title} → ${status}${adminResponse ? ` (${adminResponse.slice(0, 80)})` : ''}`,
    createdAt: serverTimestamp(),
  });

  if (notifyUser) {
    const statusHeadline: Record<RequestStatus, string> = {
      Pending: 'Request Pending Review',
      'Under Review': 'Request Under Review',
      Approved: 'Request Approved!',
      Rejected: 'Request Update',
      'Added to OTT HUB': 'Now Streaming on OTT HUB!',
      Cancelled: 'Request Cancelled',
    };
    const defaultMsg: Record<RequestStatus, string> = {
      Pending: `"${request.title}" is pending review by our team.`,
      'Under Review': `Our team is currently reviewing your request for "${request.title}".`,
      Approved: `Good news! Your request for "${request.title}" has been approved.`,
      Rejected: `Your request for "${request.title}" could not be added at this time.`,
      'Added to OTT HUB': `"${request.title}" is now live on OTT HUB! Start watching now.`,
      Cancelled: `Your request for "${request.title}" was cancelled.`,
    };
    const targetUrl =
      status === 'Added to OTT HUB' && linkedContentId
        ? `/${request.contentType === 'movie' ? 'movies' : 'series'}/${linkedContentId}`
        : '/my-requests';
    const notifId = `ntf_adm_${request.requestId.slice(4, 18)}_${Math.random().toString(36).slice(2, 6)}`;
    batch.set(doc(db, 'notifications', notifId), {
      userId: request.userId,
      title: statusHeadline[status],
      message: adminResponse.trim() ? `${defaultMsg[status]} Note: ${adminResponse.trim().slice(0, 240)}` : defaultMsg[status],
      type: 'request',
      targetUrl,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `movieRequests/${request.requestId}`);
  }
}

export async function deleteMovieRequestAdmin(
  request: MovieRequest,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'movieRequests', request.requestId));
  batch.delete(doc(db, 'communityRequests', request.requestId));
  const logId = `log_delreq_${request.requestId.slice(4, 16)}_${Math.random().toString(36).slice(2, 6)}`;
  batch.set(doc(db, 'adminLogs', logId), {
    adminUid,
    adminEmail,
    action: 'Deleted Request',
    targetType: 'movieRequest',
    targetId: request.requestId,
    details: `${request.title} (${request.contentType})`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    if (request.posterStoragePath) {
      await deleteStorageAssetSafely(request.posterStoragePath);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `movieRequests/${request.requestId}`);
  }
}

// ---------------- NOTIFICATION READ TRACKING ----------------
export async function fetchReadNotificationIds(userId: string): Promise<string[]> {
  if (!isValidId(userId)) return [];
  try {
    const q = query(collection(db, 'notificationReads'), where('userId', '==', userId), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => String(d.data().notificationId || '')).filter(Boolean);
  } catch {
    return [];
  }
}

export async function markNotificationRead(userId: string, notificationId: string): Promise<void> {
  if (!isValidId(userId) || !isValidId(notificationId)) return;
  const entryId = `${userId}_${notificationId}`;
  try {
    await setDoc(doc(db, 'notificationReads', entryId), {
      userId,
      notificationId,
      readAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking read marker
  }
}

export async function markAllNotificationsRead(userId: string, notificationIds: string[]): Promise<void> {
  if (!isValidId(userId) || notificationIds.length === 0) return;
  const uniqueIds = Array.from(new Set(notificationIds.filter((id) => isValidId(id)))).slice(0, 100);
  const batch = writeBatch(db);
  uniqueIds.forEach((notificationId) => {
    const entryId = `${userId}_${notificationId}`;
    batch.set(doc(db, 'notificationReads', entryId), {
      userId,
      notificationId,
      readAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
  } catch {
    // Non-blocking read marker
  }
}

export async function deleteNotificationAdmin(notificationId: string): Promise<void> {
  if (!isValidId(notificationId)) return;
  await deleteDoc(doc(db, 'notifications', notificationId));
}
