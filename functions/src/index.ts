import * as admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';

admin.initializeApp();

// Matches the explicit Firestore Enterprise database ID used by OTT HUB
const DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || 'ai-studio-340cbdfc-f213-47d3-bd94-e3f37e47a091';
const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'rkmaan121@gmail.com';
const db = getFirestore(DATABASE_ID);

const DAY_MS = 24 * 60 * 60 * 1000;

async function assertAdmin(request: { auth?: { uid: string; token?: { email?: string; email_verified?: boolean } } }): Promise<{ uid: string; email: string; role: string }> {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign-in required.');
  }
  const { uid, token } = request.auth;
  if (token?.email_verified && token.email?.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
    return { uid, email: token.email, role: 'SUPER_ADMIN' };
  }
  const roleSnap = await db.doc(`adminRoles/${uid}`).get();
  if (roleSnap.exists) {
    const data = roleSnap.data();
    if (data?.status === 'active' && (data.role === 'SUPER_ADMIN' || data.role === 'ADMIN')) {
      return { uid, email: token?.email || '', role: data.role };
    }
  }
  const legacySnap = await db.doc(`admins/${uid}`).get();
  if (legacySnap.exists) {
    return { uid, email: token?.email || '', role: 'ADMIN' };
  }
  throw new HttpsError('permission-denied', 'Authorized monetization admin role required.');
}

async function resolveAllowedSeconds(contentType: 'movie' | 'episode', contentId: string): Promise<{ enabled: boolean; allowedSeconds: number }> {
  const [overrideSnap, globalSnap] = await Promise.all([
    db.doc(`contentPreviewOverrides/${contentType}_${contentId}`).get(),
    db.doc('monetizationSettings/freePreview').get(),
  ]);

  if (overrideSnap.exists) {
    const ov = overrideSnap.data()!;
    return {
      enabled: ov.enabled !== false,
      allowedSeconds: Math.min(86400, Math.max(60, Number(ov.durationMinutes || 15) * 60)),
    };
  }
  if (globalSnap.exists) {
    const g = globalSnap.data()!;
    return {
      enabled: g.enabled !== false,
      allowedSeconds: Math.min(86400, Math.max(60, Number(g.defaultDurationMinutes || 15) * 60)),
    };
  }
  return { enabled: true, allowedSeconds: 15 * 60 };
}

async function hasActiveMembership(uid: string): Promise<boolean> {
  const snap = await db.doc(`memberships/${uid}`).get();
  if (!snap.exists) return false;
  const m = snap.data()!;
  if (m.status !== 'active') return false;
  const expMs = m.expiryDate?.toMillis?.() ?? 0;
  return expMs > Date.now();
}

export const getFreePreviewStatus = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign-in required.');
  const { contentId, contentType } = request.data as { contentId: string; contentType: 'movie' | 'episode' };
  if (!contentId || (contentType !== 'movie' && contentType !== 'episode')) {
    throw new HttpsError('invalid-argument', 'Valid contentId and contentType are required.');
  }

  const uid = request.auth.uid;
  const isPremium = await hasActiveMembership(uid);
  if (isPremium) {
    return { isPremium: true, previewEnabled: false, allowedSeconds: 0, consumedSeconds: 0, remainingSeconds: 0, completed: false };
  }

  const policy = await resolveAllowedSeconds(contentType, contentId);
  const usageSnap = await db.doc(`freePreviewUsage/${uid}_${contentId}`).get();
  if (!usageSnap.exists) {
    return {
      isPremium: false,
      previewEnabled: policy.enabled,
      allowedSeconds: policy.allowedSeconds,
      consumedSeconds: 0,
      remainingSeconds: policy.allowedSeconds,
      completed: false,
    };
  }
  const u = usageSnap.data()!;
  const consumed = Number(u.consumedDurationSeconds || 0);
  const allowed = Number(u.allowedDurationSeconds || policy.allowedSeconds);
  const remaining = Math.max(0, allowed - consumed);
  return {
    isPremium: false,
    previewEnabled: policy.enabled,
    allowedSeconds: allowed,
    consumedSeconds: consumed,
    remainingSeconds: remaining,
    completed: Boolean(u.completed || remaining <= 0),
  };
});

export const startFreePreview = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign-in required.');
  const { contentId, contentType, sessionId } = request.data as {
    contentId: string;
    contentType: 'movie' | 'episode';
    sessionId: string;
  };
  if (!contentId || !sessionId || (contentType !== 'movie' && contentType !== 'episode')) {
    throw new HttpsError('invalid-argument', 'Missing required preview parameters.');
  }

  const uid = request.auth.uid;
  if (await hasActiveMembership(uid)) {
    return { isPremium: true, allowedSeconds: 0, consumedSeconds: 0, remainingSeconds: 0, completed: false };
  }

  const policy = await resolveAllowedSeconds(contentType, contentId);
  const ref = db.doc(`freePreviewUsage/${uid}_${contentId}`);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = admin.firestore.Timestamp.now();

    if (!snap.exists) {
      tx.set(ref, {
        id: `${uid}_${contentId}`,
        userId: uid,
        contentId,
        contentType,
        allowedDurationSeconds: policy.allowedSeconds,
        consumedDurationSeconds: 0,
        remainingDurationSeconds: policy.allowedSeconds,
        completed: false,
        activeSessionId: sessionId,
        sessionStartedAt: now,
        lastHeartbeatAt: now,
        updatedAt: now,
      });
      return {
        isPremium: false,
        allowedSeconds: policy.allowedSeconds,
        consumedSeconds: 0,
        remainingSeconds: policy.allowedSeconds,
        completed: false,
      };
    }

    const existing = snap.data()!;
    const consumed = Number(existing.consumedDurationSeconds || 0);
    // Preserve previous usage; apply updated allowed duration only if not already completed
    const allowed = existing.completed ? Number(existing.allowedDurationSeconds || policy.allowedSeconds) : policy.allowedSeconds;
    const remaining = Math.max(0, allowed - consumed);
    const completed = Boolean(existing.completed || remaining <= 0);

    tx.update(ref, {
      allowedDurationSeconds: allowed,
      remainingDurationSeconds: remaining,
      completed,
      activeSessionId: completed ? '' : sessionId,
      sessionStartedAt: now,
      lastHeartbeatAt: now,
      updatedAt: now,
    });

    return {
      isPremium: false,
      allowedSeconds: allowed,
      consumedSeconds: consumed,
      remainingSeconds: remaining,
      completed,
    };
  });
});

export const heartbeatFreePreview = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign-in required.');
  const { contentId, sessionId } = request.data as { contentId: string; sessionId: string };
  if (!contentId || !sessionId) throw new HttpsError('invalid-argument', 'Missing contentId or sessionId.');

  const uid = request.auth.uid;
  if (await hasActiveMembership(uid)) {
    return { isPremium: true, remainingSeconds: 0, completed: false };
  }

  const ref = db.doc(`freePreviewUsage/${uid}_${contentId}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'Preview session not started.');
    const data = snap.data()!;

    // Prevent concurrent sessions from multiplying elapsed time
    if (data.activeSessionId && data.activeSessionId !== sessionId) {
      return {
        isPremium: false,
        allowedSeconds: Number(data.allowedDurationSeconds || 0),
        consumedSeconds: Number(data.consumedDurationSeconds || 0),
        remainingSeconds: Number(data.remainingDurationSeconds || 0),
        completed: Boolean(data.completed),
        superseded: true,
      };
    }

    const nowMs = Date.now();
    const lastMs = data.lastHeartbeatAt?.toMillis?.() ?? nowMs;
    // Ignore duplicate heartbeats faster than 4 seconds; clamp max step to 90s
    const elapsedSec = Math.max(0, Math.min(90, Math.floor((nowMs - lastMs) / 1000)));
    if (elapsedSec < 4 && !data.completed) {
      return {
        isPremium: false,
        allowedSeconds: Number(data.allowedDurationSeconds || 0),
        consumedSeconds: Number(data.consumedDurationSeconds || 0),
        remainingSeconds: Number(data.remainingDurationSeconds || 0),
        completed: false,
      };
    }

    const allowed = Number(data.allowedDurationSeconds || 900);
    const nextConsumed = Number(data.consumedDurationSeconds || 0) + elapsedSec;
    const nextRemaining = Math.max(0, allowed - nextConsumed);
    const completed = Boolean(data.completed || nextRemaining <= 0);
    const now = admin.firestore.Timestamp.now();

    tx.update(ref, {
      consumedDurationSeconds: nextConsumed,
      remainingDurationSeconds: nextRemaining,
      completed,
      lastHeartbeatAt: now,
      updatedAt: now,
    });

    return {
      isPremium: false,
      allowedSeconds: allowed,
      consumedSeconds: nextConsumed,
      remainingSeconds: nextRemaining,
      completed,
    };
  });
});

export const stopFreePreview = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign-in required.');
  const { contentId, sessionId } = request.data as { contentId: string; sessionId: string };
  if (!contentId) return { ok: true };

  const uid = request.auth.uid;
  const ref = db.doc(`freePreviewUsage/${uid}_${contentId}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    const data = snap.data()!;
    if (sessionId && data.activeSessionId && data.activeSessionId !== sessionId) return;
    const nowMs = Date.now();
    const lastMs = data.lastHeartbeatAt?.toMillis?.() ?? nowMs;
    const elapsedSec = Math.max(0, Math.min(90, Math.floor((nowMs - lastMs) / 1000)));
    const allowed = Number(data.allowedDurationSeconds || 900);
    const nextConsumed = Number(data.consumedDurationSeconds || 0) + elapsedSec;
    const nextRemaining = Math.max(0, allowed - nextConsumed);
    const now = admin.firestore.Timestamp.now();
    tx.update(ref, {
      consumedDurationSeconds: nextConsumed,
      remainingDurationSeconds: nextRemaining,
      completed: Boolean(data.completed || nextRemaining <= 0),
      activeSessionId: '',
      lastHeartbeatAt: now,
      updatedAt: now,
    });
  });
  return { ok: true };
});

export const updateFreePreviewSettings = onCall(async (request) => {
  const actor = await assertAdmin(request);
  const { enabled, defaultDurationMinutes } = request.data as { enabled: boolean; defaultDurationMinutes: number };
  const mins = Math.round(Number(defaultDurationMinutes));
  if (typeof enabled !== 'boolean' || !Number.isFinite(mins) || mins < 1 || mins > 1440) {
    throw new HttpsError('invalid-argument', 'Duration must be between 1 and 1440 minutes.');
  }
  const now = admin.firestore.Timestamp.now();
  await db.doc('monetizationSettings/freePreview').set({
    enabled,
    defaultDurationMinutes: mins,
    applyToExistingUsage: 'keep_usage',
    updatedAt: now,
    updatedBy: actor.uid,
  });
  await db.collection('monetizationLogs').add({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'Updated Free Preview Timer',
    targetId: 'freePreview',
    details: `enabled=${enabled}, defaultDurationMinutes=${mins}`,
    createdAt: now,
  });
  return { ok: true };
});

export const approvePaymentRequest = onCall(async (request) => {
  const actor = await assertAdmin(request);
  const { paymentRequestId, adminNote = '' } = request.data as { paymentRequestId: string; adminNote?: string };
  if (!paymentRequestId) throw new HttpsError('invalid-argument', 'paymentRequestId is required.');

  return db.runTransaction(async (tx) => {
    const reqRef = db.doc(`paymentRequests/${paymentRequestId}`);
    const reqSnap = await tx.get(reqRef);
    if (!reqSnap.exists) throw new HttpsError('not-found', 'Payment request not found.');
    const pr = reqSnap.data()!;
    if (pr.status === 'Approved') throw new HttpsError('failed-precondition', 'Payment request already approved.');

    const txLockRef = db.doc(`usedTransactions/${pr.normalizedTransactionId}`);
    const txLockSnap = await tx.get(txLockRef);
    if (txLockSnap.exists && txLockSnap.data()?.status === 'approved') {
      throw new HttpsError('already-exists', 'This Transaction ID / UTR has already been approved.');
    }

    const memRef = db.doc(`memberships/${pr.userId}`);
    const memSnap = await tx.get(memRef);
    const nowMs = Date.now();
    const existingExpiryMs = memSnap.exists && memSnap.data()?.status === 'active'
      ? Math.max(nowMs, memSnap.data()?.expiryDate?.toMillis?.() ?? nowMs)
      : nowMs;
    const durationDays = Math.max(1, Number(pr.durationDays || 365));
    const newExpiry = admin.firestore.Timestamp.fromMillis(existingExpiryMs + durationDays * DAY_MS);
    const now = admin.firestore.Timestamp.now();

    tx.set(txLockRef, {
      paymentRequestId,
      userId: pr.userId,
      status: 'approved',
      createdAt: txLockSnap.exists ? txLockSnap.data()!.createdAt : now,
    });

    tx.update(reqRef, {
      status: 'Approved',
      adminNote: String(adminNote).slice(0, 600),
      reviewedBy: actor.uid,
      reviewedAt: now,
      updatedAt: now,
    });

    tx.set(memRef, {
      userId: pr.userId,
      planId: pr.planId,
      planName: pr.planName,
      status: 'active',
      source: 'PAID_UPI',
      paymentAmount: Number(pr.amountPaid || 0),
      currency: pr.currency || 'INR',
      paymentRequestId,
      adminNote: String(adminNote).slice(0, 500),
      startDate: memSnap.exists && memSnap.data()?.status === 'active' ? memSnap.data()!.startDate : now,
      expiryDate: newExpiry,
      updatedAt: now,
    });

    tx.set(db.collection('notifications').doc(), {
      userId: pr.userId,
      title: 'Payment Approved — Premium Activated',
      message: `Your payment (${pr.currency} ${pr.amountPaid}) was verified. ${pr.planName} is active until ${newExpiry.toDate().toDateString()}.`,
      type: 'premium',
      targetUrl: '/profile',
      createdAt: now,
    });

    tx.set(db.collection('monetizationLogs').doc(), {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'Payment Approved & Premium Activated',
      targetUserId: pr.userId,
      targetId: paymentRequestId,
      reason: String(adminNote).slice(0, 300),
      details: `${pr.currency} ${pr.amountPaid} · UTR ${pr.transactionId} · +${durationDays} days`,
      createdAt: now,
    });

    return { ok: true, expiryDate: newExpiry.toDate().toISOString() };
  });
});

export const rejectPaymentRequest = onCall(async (request) => {
  const actor = await assertAdmin(request);
  const { paymentRequestId, adminNote = '' } = request.data as { paymentRequestId: string; adminNote?: string };
  if (!paymentRequestId) throw new HttpsError('invalid-argument', 'paymentRequestId is required.');

  await db.runTransaction(async (tx) => {
    const reqRef = db.doc(`paymentRequests/${paymentRequestId}`);
    const snap = await tx.get(reqRef);
    if (!snap.exists) throw new HttpsError('not-found', 'Payment request not found.');
    const pr = snap.data()!;
    const now = admin.firestore.Timestamp.now();

    tx.update(reqRef, {
      status: 'Rejected',
      adminNote: String(adminNote).slice(0, 600),
      reviewedBy: actor.uid,
      reviewedAt: now,
      updatedAt: now,
    });

    tx.set(db.collection('notifications').doc(), {
      userId: pr.userId,
      title: 'Payment Request Rejected',
      message: adminNote ? `Reason: ${adminNote}` : 'Your payment could not be verified. Please contact support or submit valid details.',
      type: 'payment',
      targetUrl: '/premium',
      createdAt: now,
    });

    tx.set(db.collection('monetizationLogs').doc(), {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'Payment Rejected',
      targetUserId: pr.userId,
      targetId: paymentRequestId,
      reason: String(adminNote).slice(0, 300),
      details: `UTR ${pr.transactionId}`,
      createdAt: now,
    });
  });

  return { ok: true };
});

export const grantFreePremium = onCall(async (request) => {
  const actor = await assertAdmin(request);
  const { userId, planId, planName, durationDays, reason, adminNote = '' } = request.data as {
    userId: string;
    planId: string;
    planName: string;
    durationDays: number;
    reason: string;
    adminNote?: string;
  };
  if (!userId || !planId || !durationDays || durationDays < 1 || !reason) {
    throw new HttpsError('invalid-argument', 'Missing required grant fields.');
  }

  return db.runTransaction(async (tx) => {
    const memRef = db.doc(`memberships/${userId}`);
    const memSnap = await tx.get(memRef);
    const nowMs = Date.now();
    const baseMs = memSnap.exists && memSnap.data()?.status === 'active'
      ? Math.max(nowMs, memSnap.data()?.expiryDate?.toMillis?.() ?? nowMs)
      : nowMs;
    const expiry = admin.firestore.Timestamp.fromMillis(baseMs + Math.round(durationDays) * DAY_MS);
    const now = admin.firestore.Timestamp.now();

    tx.set(memRef, {
      userId,
      planId,
      planName: planName || 'OTT HUB Premium',
      status: 'active',
      source: 'ADMIN_GRANT',
      paymentAmount: 0,
      currency: 'INR',
      grantingAdminId: actor.uid,
      grantReason: String(reason).slice(0, 300),
      adminNote: String(adminNote).slice(0, 500),
      startDate: now,
      expiryDate: expiry,
      updatedAt: now,
    });

    tx.set(db.collection('notifications').doc(), {
      userId,
      title: 'Free Premium Membership Granted',
      message: `An administrator granted you ${planName || 'OTT HUB Premium'} for ${durationDays} days. Enjoy unlimited viewing!`,
      type: 'premium',
      targetUrl: '/profile',
      createdAt: now,
    });

    tx.set(db.collection('monetizationLogs').doc(), {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'Admin Granted Free Premium',
      targetUserId: userId,
      reason: String(reason).slice(0, 300),
      details: `ADMIN_GRANT · ₹0 · ${durationDays} days`,
      createdAt: now,
    });

    return { ok: true, expiryDate: expiry.toDate().toISOString() };
  });
});

export const checkExpiringMemberships = onSchedule('every 24 hours', async () => {
  const nowMs = Date.now();
  const snap = await db.collection('memberships').where('status', '==', 'active').limit(500).get();
  const batch = db.batch();
  const now = admin.firestore.Timestamp.now();

  for (const docSnap of snap.docs) {
    const m = docSnap.data();
    const expMs = m.expiryDate?.toMillis?.() ?? 0;
    const daysLeft = Math.ceil((expMs - nowMs) / DAY_MS);

    if (expMs <= nowMs) {
      batch.update(docSnap.ref, { status: 'expired', updatedAt: now });
      batch.set(db.collection('notifications').doc(), {
        userId: m.userId,
        title: 'Premium Membership Expired',
        message: 'Your Premium membership has expired. Renew to continue unlimited viewing without preview timers.',
        type: 'premium',
        targetUrl: '/premium',
        createdAt: now,
      });
    } else if (daysLeft === 7 || daysLeft === 3) {
      batch.set(db.collection('notifications').doc(), {
        userId: m.userId,
        title: `Premium Expiring in ${daysLeft} Days`,
        message: `Your ${m.planName} expires in ${daysLeft} days. Renew anytime to keep uninterrupted access.`,
        type: 'premium',
        targetUrl: '/premium',
        createdAt: now,
      });
    }
  }
  await batch.commit();
});
