import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  ChatMessage,
  ChatModerationLog,
  ChatSettings,
  Conversation,
  PublicProfile,
  ShareableContent,
  UserBlock,
  UserNotificationSettings,
  UserPresence,
  UserReport,
  UserReportCategory,
  UserReportStatus,
} from '../types';

export const DEFAULT_CHAT_SETTINGS: ChatSettings = {
  enabled: true,
  maxMessageLength: 1000,
  cooldownSeconds: 1,
  maxMessagesPerMinute: 30,
  allowMovieSharing: true,
};

export const DEFAULT_NOTIFICATION_SETTINGS: Omit<UserNotificationSettings, 'userId'> = {
  chatMessages: true,
  movieShares: true,
  soundEnabled: true,
};

export function getConversationId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}--${uidB}` : `${uidB}--${uidA}`;
}

export function getBlockId(blockerUid: string, blockedUid: string): string {
  return `${blockerUid}--${blockedUid}`;
}

export function sanitizeUsername(raw: string, fallbackUid: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24);
  if (cleaned.length >= 2) return cleaned;
  return `user_${fallbackUid.slice(0, 6).toLowerCase()}`;
}

export function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (ts instanceof Date) return ts.getTime();
  if (typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof (ts as { seconds?: number }).seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}

function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

function isSafeHttpsUrl(val?: string): string {
  if (!val) return '';
  const trimmed = val.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('/src/assets/images/')) {
    return trimmed.slice(0, 500);
  }
  return '';
}

// ==================================================
// PUBLIC PROFILES (ZERO PII — NO EMAIL/PHONE)
// ==================================================

export async function syncPublicProfile(params: {
  uid: string;
  displayName: string;
  username?: string;
  photoURL?: string;
  bio?: string;
}): Promise<void> {
  const ref = doc(db, 'publicProfiles', params.uid);
  const cleanDisplay = (params.displayName || 'Viewer').trim().slice(0, 80) || 'Viewer';
  const cleanUsername = sanitizeUsername(params.username || cleanDisplay, params.uid);
  const safePhoto = isSafeHttpsUrl(params.photoURL);
  const cleanBio = (params.bio || '').trim().slice(0, 300);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: params.uid,
        username: cleanUsername,
        usernameLower: cleanUsername.toLowerCase(),
        displayName: cleanDisplay,
        displayNameLower: cleanDisplay.toLowerCase(),
        photoURL: safePhoto,
        bio: cleanBio,
        status: 'active',
        chatDisabled: false,
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data() as PublicProfile;
      // Preserve admin-set status/chatDisabled; only update owner-controlled fields
      const finalUsername = params.username
        ? sanitizeUsername(params.username, params.uid)
        : existing.username || cleanUsername;
      await updateDoc(ref, {
        username: finalUsername,
        usernameLower: finalUsername.toLowerCase(),
        displayName: cleanDisplay,
        displayNameLower: cleanDisplay.toLowerCase(),
        photoURL: safePhoto,
        bio: cleanBio,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    // Non-blocking fallback log — never break auth sign-in if offline/quota hit
    console.warn('Public profile sync skipped:', err instanceof Error ? err.message : err);
  }
}

export async function searchPublicUsers(
  term: string,
  excludeUid?: string,
  maxResults = 25
): Promise<PublicProfile[]> {
  const clean = term.trim().toLowerCase();
  try {
    const baseRef = collection(db, 'publicProfiles');
    const resultsMap = new Map<string, PublicProfile>();

    if (clean.length === 0) {
      const q = query(baseRef, where('status', '==', 'active'), limit(maxResults));
      const snap = await getDocs(q);
      snap.forEach((d) => {
        const p = d.data() as PublicProfile;
        if (p.uid !== excludeUid) resultsMap.set(p.uid, p);
      });
      return Array.from(resultsMap.values()).sort((a, b) =>
        a.displayName.localeCompare(b.displayName)
      );
    }

    const end = `${clean}\uf8ff`;
    const [byUsername, byDisplay] = await Promise.all([
      getDocs(
        query(
          baseRef,
          where('status', '==', 'active'),
          where('usernameLower', '>=', clean),
          where('usernameLower', '<=', end),
          limit(maxResults)
        )
      ).catch(() => null),
      getDocs(
        query(
          baseRef,
          where('status', '==', 'active'),
          where('displayNameLower', '>=', clean),
          where('displayNameLower', '<=', end),
          limit(maxResults)
        )
      ).catch(() => null),
    ]);

    byUsername?.forEach((d) => {
      const p = d.data() as PublicProfile;
      if (p.uid !== excludeUid) resultsMap.set(p.uid, p);
    });
    byDisplay?.forEach((d) => {
      const p = d.data() as PublicProfile;
      if (p.uid !== excludeUid) resultsMap.set(p.uid, p);
    });

    // If prefix queries found nothing (e.g. searching middle of name), fetch a bounded page and match locally
    if (resultsMap.size === 0) {
      const fallback = await getDocs(
        query(baseRef, where('status', '==', 'active'), limit(40))
      );
      fallback.forEach((d) => {
        const p = d.data() as PublicProfile;
        if (p.uid === excludeUid) return;
        if (
          p.usernameLower.includes(clean) ||
          p.displayNameLower.includes(clean)
        ) {
          resultsMap.set(p.uid, p);
        }
      });
    }

    return Array.from(resultsMap.values()).slice(0, maxResults);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'publicProfiles');
  }
}

export async function fetchPublicProfile(uid: string): Promise<PublicProfile | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', uid));
    return snap.exists() ? (snap.data() as PublicProfile) : null;
  } catch {
    return null;
  }
}

// ==================================================
// CONVERSATIONS & REAL-TIME MESSAGES
// ==================================================

export function subscribeUserConversations(
  uid: string,
  onData: (conversations: Conversation[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'conversations'),
    where('participantIds', 'array-contains', uid),
    orderBy('lastMessageAt', 'desc'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Conversation)
        .filter((conv) => {
          const deletedTs = toMillis(conv.deletedBy?.[uid]);
          const lastMsgTs = toMillis(conv.lastMessageAt);
          // Re-show conversation if a newer message arrives after user deleted it for themselves
          return !deletedTs || lastMsgTs > deletedTs;
        });
      onData(list);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.LIST, 'conversations');
    }
  );
}

export function subscribeConversationMessages(
  conversationId: string,
  clearedAtMs: number,
  onData: (messages: ChatMessage[], lastDoc: QueryDocumentSnapshot<DocumentData> | null) => void,
  onError?: (err: Error) => void,
  pageSize = 50
): () => void {
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(pageSize)
  );
  return onSnapshot(
    q,
    (snap) => {
      const ordered = snap.docs
        .map((d) => d.data() as ChatMessage)
        .reverse()
        .filter((msg) => {
          if (!clearedAtMs) return true;
          const msgMs = toMillis(msg.createdAt);
          // Pending local writes have msgMs === 0; keep them visible
          return msgMs === 0 || msgMs > clearedAtMs;
        });
      const oldest = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      onData(ordered, oldest);
    },
    (err) => {
      onError?.(err);
      console.error('Messages listener error:', err.message);
    }
  );
}

export async function fetchOlderMessages(
  conversationId: string,
  cursorDoc: QueryDocumentSnapshot<DocumentData>,
  clearedAtMs = 0,
  pageSize = 30
): Promise<{ messages: ChatMessage[]; lastDoc: QueryDocumentSnapshot<DocumentData> | null }> {
  try {
    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      orderBy('createdAt', 'desc'),
      startAfter(cursorDoc),
      limit(pageSize)
    );
    const snap = await getDocs(q);
    const msgs = snap.docs
      .map((d) => d.data() as ChatMessage)
      .reverse()
      .filter((msg) => !clearedAtMs || toMillis(msg.createdAt) > clearedAtMs);
    return {
      messages: msgs,
      lastDoc: snap.docs.length === pageSize ? snap.docs[snap.docs.length - 1] : null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `conversations/${conversationId}/messages`);
  }
}

export async function sendChatMessage(params: {
  sender: { uid: string; displayName: string; username: string; photoURL?: string };
  receiver: PublicProfile;
  text: string;
  sharedContent?: ShareableContent;
  chatSettings?: ChatSettings;
}): Promise<{ conversationId: string; messageId: string }> {
  const { sender, receiver, sharedContent } = params;
  const maxLen = params.chatSettings?.maxMessageLength || DEFAULT_CHAT_SETTINGS.maxMessageLength;
  const cooldownSec = params.chatSettings?.cooldownSeconds ?? DEFAULT_CHAT_SETTINGS.cooldownSeconds;
  const maxPerMin = params.chatSettings?.maxMessagesPerMinute || DEFAULT_CHAT_SETTINGS.maxMessagesPerMinute;

  if (sender.uid === receiver.uid) {
    throw new Error('You cannot message yourself.');
  }
  if (params.chatSettings && !params.chatSettings.enabled) {
    throw new Error('User chat is currently disabled by the administrator.');
  }
  if (sharedContent && params.chatSettings && !params.chatSettings.allowMovieSharing) {
    throw new Error('Movie sharing in chat is currently disabled.');
  }

  const trimmedText = params.text.trim().slice(0, maxLen);
  if (!sharedContent && !trimmedText) {
    throw new Error('Please enter a message.');
  }

  // Client-side preflight block check (rules enforce this authoritatively on server too)
  const blocked = await checkBlockedStatus(sender.uid, receiver.uid);
  if (blocked.iBlockedThem) {
    throw new Error('You have blocked this user. Unblock them to send messages.');
  }
  if (blocked.theyBlockedMe) {
    throw new Error('You cannot send messages to this user.');
  }

  const conversationId = getConversationId(sender.uid, receiver.uid);
  const messageId = generateId('msg');
  const convRef = doc(db, 'conversations', conversationId);
  const msgRef = doc(db, 'conversations', conversationId, 'messages', messageId);
  const rateRef = doc(db, 'chatRateLimits', sender.uid);

  const [convSnap, rateSnap] = await Promise.all([getDoc(convRef), getDoc(rateRef)]);

  // Compute server-validated rate limit payload
  const nowClientMs = Date.now();
  let nextRatePayload: Record<string, unknown>;
  if (!rateSnap.exists()) {
    nextRatePayload = {
      userId: sender.uid,
      windowStart: serverTimestamp(),
      countInWindow: 1,
      lastMessageAt: serverTimestamp(),
    };
  } else {
    const rData = rateSnap.data();
    const lastMs = toMillis(rData.lastMessageAt);
    const windowMs = toMillis(rData.windowStart);
    const currentCount = Number(rData.countInWindow || 0);

    if (cooldownSec > 0 && nowClientMs - lastMs < cooldownSec * 1000) {
      throw new Error(`Please wait ${cooldownSec}s before sending another message.`);
    }

    if (nowClientMs - windowMs >= 60_000) {
      nextRatePayload = {
        userId: sender.uid,
        windowStart: serverTimestamp(),
        countInWindow: 1,
        lastMessageAt: serverTimestamp(),
      };
    } else {
      if (currentCount >= maxPerMin) {
        throw new Error(`Rate limit reached (${maxPerMin} messages/min). Please slow down.`);
      }
      nextRatePayload = {
        userId: sender.uid,
        windowStart: rData.windowStart,
        countInWindow: currentCount + 1,
        lastMessageAt: serverTimestamp(),
      };
    }
  }

  const sortedIds = sender.uid < receiver.uid ? [sender.uid, receiver.uid] : [receiver.uid, sender.uid];
  const senderInfo = {
    displayName: (sender.displayName || 'Viewer').slice(0, 80),
    username: sanitizeUsername(sender.username || sender.displayName, sender.uid),
    photoURL: isSafeHttpsUrl(sender.photoURL),
  };
  const receiverInfo = {
    displayName: (receiver.displayName || 'Viewer').slice(0, 80),
    username: sanitizeUsername(receiver.username || receiver.displayName, receiver.uid),
    photoURL: isSafeHttpsUrl(receiver.photoURL),
  };

  const previewText = sharedContent
    ? trimmedText || `Shared a ${sharedContent.kind === 'series' ? 'web series' : 'movie'}: ${sharedContent.title}`
    : trimmedText;

  const messageType = sharedContent ? sharedContent.kind : 'text';

  const msgPayload: Record<string, unknown> = {
    messageId,
    conversationId,
    senderId: sender.uid,
    receiverId: receiver.uid,
    messageType,
    text: (sharedContent ? trimmedText : trimmedText).slice(0, maxLen),
    createdAt: serverTimestamp(),
  };

  if (sharedContent) {
    // Share ONLY authorized catalog metadata — never private iframe/video URLs
    const safePreview: Record<string, unknown> = {
      id: sharedContent.id,
      kind: sharedContent.kind,
      title: sharedContent.title.slice(0, 160),
    };
    if (sharedContent.year && sharedContent.year >= 1900 && sharedContent.year <= 2100) {
      safePreview.year = Math.round(sharedContent.year);
    }
    if (sharedContent.language) {
      safePreview.language = sharedContent.language.slice(0, 60);
    }
    const safePoster = isSafeHttpsUrl(sharedContent.posterUrl);
    if (safePoster) safePreview.posterUrl = safePoster;

    msgPayload.sharedContentId = sharedContent.id;
    msgPayload.sharedContentType = sharedContent.kind;
    msgPayload.sharedContent = safePreview;
  }

  const batch = writeBatch(db);

  if (!convSnap.exists()) {
    batch.set(convRef, {
      conversationId,
      participantIds: sortedIds,
      participants: {
        [sender.uid]: senderInfo,
        [receiver.uid]: receiverInfo,
      },
      lastMessage: previewText.slice(0, 500),
      lastMessageType: messageType,
      lastSenderId: sender.uid,
      lastMessageAt: serverTimestamp(),
      unreadCount: {
        [sender.uid]: 0,
        [receiver.uid]: 1,
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    const existingConv = convSnap.data() as Conversation;
    const prevUnread = Number(existingConv.unreadCount?.[receiver.uid] || 0);
    const nextDeletedBy = { ...(existingConv.deletedBy || {}) };
    delete nextDeletedBy[sender.uid];
    delete nextDeletedBy[receiver.uid];
    const nextTyping = { ...(existingConv.typing || {}) };
    delete nextTyping[sender.uid];

    batch.update(convRef, {
      participants: {
        [sender.uid]: senderInfo,
        [receiver.uid]: receiverInfo,
      },
      lastMessage: previewText.slice(0, 500),
      lastMessageType: messageType,
      lastSenderId: sender.uid,
      lastMessageAt: serverTimestamp(),
      unreadCount: {
        [sender.uid]: 0,
        [receiver.uid]: prevUnread + 1,
      },
      deletedBy: nextDeletedBy,
      typing: nextTyping,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(rateRef, nextRatePayload);
  batch.set(msgRef, msgPayload);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${conversationId}/messages/${messageId}`);
  }

  // Coalesced notification doc avoids duplicate spam notifications for consecutive messages
  try {
    const notifId = `chat_${receiver.uid}_${sender.uid}`;
    const notifRef = doc(db, 'notifications', notifId);
    const title = sharedContent
      ? `${senderInfo.displayName} shared a ${sharedContent.kind === 'series' ? 'series' : 'movie'}`
      : `New message from ${senderInfo.displayName}`;
    await setDoc(notifRef, {
      userId: receiver.uid,
      title: title.slice(0, 140),
      message: previewText.slice(0, 600),
      type: 'chat',
      targetUrl: `/chat?c=${conversationId}`,
      actorPhotoURL: senderInfo.photoURL,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-critical — chat message itself already succeeded atomically
  }

  return { conversationId, messageId };
}

export async function markConversationSeen(
  conversation: Conversation,
  currentUid: string,
  messages: ChatMessage[]
): Promise<void> {
  const convId = conversation.conversationId;
  const unreadForMe = Number(conversation.unreadCount?.[currentUid] || 0);
  const unseenIncoming = messages.filter(
    (m) => m.receiverId === currentUid && !m.seenAt
  );

  if (unreadForMe === 0 && unseenIncoming.length === 0) return;

  try {
    const batch = writeBatch(db);
    if (unreadForMe > 0) {
      const nextUnread = { ...(conversation.unreadCount || {}), [currentUid]: 0 };
      batch.update(doc(db, 'conversations', convId), {
        unreadCount: nextUnread,
        updatedAt: serverTimestamp(),
      });
    }
    unseenIncoming.slice(-25).forEach((m) => {
      batch.update(doc(db, 'conversations', convId, 'messages', m.messageId), {
        deliveredAt: m.deliveredAt || serverTimestamp(),
        seenAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch {
    // Ignore transient concurrent read-receipt conflicts
  }
}

export async function pingTyping(
  conversation: Conversation,
  currentUid: string,
  isTyping: boolean
): Promise<void> {
  try {
    const convRef = doc(db, 'conversations', conversation.conversationId);
    if (isTyping) {
      await updateDoc(convRef, {
        [`typing.${currentUid}`]: Timestamp.now(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(convRef, {
        [`typing.${currentUid}`]: deleteField(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Best-effort ephemeral typing indicator
  }
}

export async function clearChatHistoryForSelf(
  conversation: Conversation,
  currentUid: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversation.conversationId), {
      [`clearedAt.${currentUid}`]: serverTimestamp(),
      unreadCount: { ...(conversation.unreadCount || {}), [currentUid]: 0 },
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversation.conversationId}`);
  }
}

export async function deleteConversationForSelf(
  conversation: Conversation,
  currentUid: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversation.conversationId), {
      [`deletedBy.${currentUid}`]: serverTimestamp(),
      [`clearedAt.${currentUid}`]: serverTimestamp(),
      unreadCount: { ...(conversation.unreadCount || {}), [currentUid]: 0 },
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversation.conversationId}`);
  }
}

// ==================================================
// USER BLOCKS
// ==================================================

export async function checkBlockedStatus(
  myUid: string,
  otherUid: string
): Promise<{ iBlockedThem: boolean; theyBlockedMe: boolean }> {
  if (!myUid || !otherUid || myUid === otherUid) {
    return { iBlockedThem: false, theyBlockedMe: false };
  }
  const [mine, theirs] = await Promise.all([
    getDoc(doc(db, 'userBlocks', getBlockId(myUid, otherUid))).catch(() => null),
    getDoc(doc(db, 'userBlocks', getBlockId(otherUid, myUid))).catch(() => null),
  ]);
  return {
    iBlockedThem: Boolean(mine?.exists()),
    theyBlockedMe: Boolean(theirs?.exists()),
  };
}

export async function blockUser(
  blockerUid: string,
  target: PublicProfile
): Promise<void> {
  const blockId = getBlockId(blockerUid, target.uid);
  try {
    await setDoc(doc(db, 'userBlocks', blockId), {
      blockId,
      blockerUid,
      blockedUid: target.uid,
      blockedDisplayName: target.displayName.slice(0, 80),
      blockedUsername: target.username.slice(0, 40),
      blockedPhotoURL: isSafeHttpsUrl(target.photoURL),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `userBlocks/${blockId}`);
  }
}

export async function unblockUser(blockerUid: string, blockedUid: string): Promise<void> {
  const blockId = getBlockId(blockerUid, blockedUid);
  try {
    await deleteDoc(doc(db, 'userBlocks', blockId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `userBlocks/${blockId}`);
  }
}

export async function fetchBlockedUsers(blockerUid: string): Promise<UserBlock[]> {
  try {
    const q = query(
      collection(db, 'userBlocks'),
      where('blockerUid', '==', blockerUid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserBlock);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'userBlocks');
  }
}

// ==================================================
// USER REPORTS (AUTHORIZED MODERATION WORKFLOW)
// ==================================================

export async function submitUserReport(params: {
  reporterUid: string;
  reportedUserId: string;
  reportedDisplayName?: string;
  conversationId?: string;
  messageId?: string;
  reportedMessageSnippet?: string;
  category: UserReportCategory;
  reason: string;
}): Promise<string> {
  const reportId = generateId('rpt');
  const payload: Record<string, unknown> = {
    reportId,
    reporterUid: params.reporterUid,
    reportedUserId: params.reportedUserId,
    category: params.category,
    reason: params.reason.trim().slice(0, 800),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.reportedDisplayName) payload.reportedDisplayName = params.reportedDisplayName.slice(0, 80);
  if (params.conversationId) payload.conversationId = params.conversationId.slice(0, 260);
  if (params.messageId) payload.messageId = params.messageId.slice(0, 128);
  if (params.reportedMessageSnippet) payload.reportedMessageSnippet = params.reportedMessageSnippet.slice(0, 600);

  try {
    await setDoc(doc(db, 'userReports', reportId), payload);
    return reportId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `userReports/${reportId}`);
  }
}

export async function fetchUserReportsAdmin(): Promise<UserReport[]> {
  try {
    const q = query(
      collection(db, 'userReports'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserReport);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'userReports');
  }
}

export async function updateUserReportAdmin(params: {
  reportId: string;
  status: UserReportStatus;
  adminNote: string;
  actor: { uid: string; email: string; role: string };
  reportedUserId?: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'userReports', params.reportId), {
      status: params.status,
      adminNote: params.adminNote.trim().slice(0, 600),
      resolvedBy: params.actor.uid,
      resolvedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logChatModerationAction({
      actor: params.actor,
      action: `Report Marked ${params.status}`,
      targetId: params.reportId,
      targetUserId: params.reportedUserId,
      reason: params.adminNote.trim().slice(0, 300),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `userReports/${params.reportId}`);
  }
}

// ==================================================
// PRESENCE & PRIVACY SETTINGS
// ==================================================

export async function updateMyPresence(params: {
  userId: string;
  online: boolean;
  showOnlineStatus?: boolean;
  showLastSeen?: boolean;
}): Promise<void> {
  const ref = doc(db, 'userPresence', params.userId);
  try {
    const snap = await getDoc(ref);
    const existing = snap.exists() ? (snap.data() as UserPresence) : null;
    const showOnline = params.showOnlineStatus ?? existing?.showOnlineStatus ?? true;
    const showLast = params.showLastSeen ?? existing?.showLastSeen ?? true;

    await setDoc(ref, {
      userId: params.userId,
      online: showOnline ? params.online : false,
      lastSeen: serverTimestamp(),
      showOnlineStatus: showOnline,
      showLastSeen: showLast,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Best-effort presence update
  }
}

export function subscribeUserPresence(
  userId: string,
  onData: (presence: UserPresence | null) => void
): () => void {
  if (!userId) return () => undefined;
  return onSnapshot(
    doc(db, 'userPresence', userId),
    (snap) => onData(snap.exists() ? (snap.data() as UserPresence) : null),
    () => onData(null)
  );
}

export async function fetchNotificationSettings(uid: string): Promise<UserNotificationSettings> {
  try {
    const snap = await getDoc(doc(db, 'userNotificationSettings', uid));
    if (snap.exists()) return snap.data() as UserNotificationSettings;
  } catch {
    // Return defaults
  }
  return { userId: uid, ...DEFAULT_NOTIFICATION_SETTINGS };
}

export async function saveNotificationSettings(
  uid: string,
  settings: Pick<UserNotificationSettings, 'chatMessages' | 'movieShares' | 'soundEnabled'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'userNotificationSettings', uid), {
      userId: uid,
      chatMessages: settings.chatMessages,
      movieShares: settings.movieShares,
      soundEnabled: settings.soundEnabled,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `userNotificationSettings/${uid}`);
  }
}

// ==================================================
// ADMIN CHAT SETTINGS, SUSPENSIONS & AUDIT LOGS
// ==================================================

export async function fetchChatSettings(): Promise<ChatSettings> {
  try {
    const snap = await getDoc(doc(db, 'chatSettings', 'global'));
    if (snap.exists()) return snap.data() as ChatSettings;
  } catch {
    // Use defaults
  }
  return DEFAULT_CHAT_SETTINGS;
}

export async function saveChatSettings(
  settings: Omit<ChatSettings, 'updatedAt' | 'updatedBy'>,
  actor: { uid: string; email: string; role: string }
): Promise<void> {
  try {
    await setDoc(doc(db, 'chatSettings', 'global'), {
      enabled: Boolean(settings.enabled),
      maxMessageLength: Math.min(2000, Math.max(100, Math.round(settings.maxMessageLength))),
      cooldownSeconds: Math.min(60, Math.max(0, Math.round(settings.cooldownSeconds))),
      maxMessagesPerMinute: Math.min(120, Math.max(5, Math.round(settings.maxMessagesPerMinute))),
      allowMovieSharing: Boolean(settings.allowMovieSharing),
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
    await logChatModerationAction({
      actor,
      action: 'Updated Chat Settings',
      targetId: 'global',
      details: `enabled=${settings.enabled}, maxLen=${settings.maxMessageLength}, cooldown=${settings.cooldownSeconds}s, rate=${settings.maxMessagesPerMinute}/min, share=${settings.allowMovieSharing}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'chatSettings/global');
  }
}

export async function setUserChatSuspension(params: {
  targetUserId: string;
  suspend: boolean;
  reason: string;
  actor: { uid: string; email: string; role: string };
}): Promise<void> {
  try {
    const pubRef = doc(db, 'publicProfiles', params.targetUserId);
    const pubSnap = await getDoc(pubRef);
    if (pubSnap.exists()) {
      await updateDoc(pubRef, {
        status: params.suspend ? 'suspended' : 'active',
        chatDisabled: params.suspend,
        updatedAt: serverTimestamp(),
      });
    }
    const userRef = doc(db, 'users', params.targetUserId);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      await updateDoc(userRef, {
        chatDisabled: params.suspend,
        statusReason: params.reason.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    }
    await logChatModerationAction({
      actor: params.actor,
      action: params.suspend ? 'Suspended User from Chat' : 'Restored User Chat Access',
      targetUserId: params.targetUserId,
      reason: params.reason.trim().slice(0, 300),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `publicProfiles/${params.targetUserId}`);
  }
}

export async function logChatModerationAction(params: {
  actor: { uid: string; email: string; role: string };
  action: string;
  targetUserId?: string;
  targetId?: string;
  reason?: string;
  details?: string;
}): Promise<void> {
  const logId = generateId('cml');
  try {
    await setDoc(doc(db, 'chatModerationLogs', logId), {
      actorUid: params.actor.uid,
      actorEmail: params.actor.email.slice(0, 180),
      actorRole: params.actor.role.slice(0, 40),
      action: params.action.slice(0, 120),
      targetUserId: (params.targetUserId || '').slice(0, 128),
      targetId: (params.targetId || '').slice(0, 128),
      reason: (params.reason || '').slice(0, 300),
      details: (params.details || '').slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Do not crash caller if audit log write hits quota
  }
}

export async function fetchChatModerationLogsAdmin(): Promise<ChatModerationLog[]> {
  try {
    const q = query(
      collection(db, 'chatModerationLogs'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatModerationLog, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'chatModerationLogs');
  }
}
