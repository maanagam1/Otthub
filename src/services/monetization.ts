import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type {
  ContentPreviewOverride,
  EffectiveEntitlement,
  FreePreviewSettings,
  FreePreviewUsage,
  MembershipPlan,
  MonetizationLog,
  PaymentRequest,
  PaymentRequestStatus,
  UpiPaymentSettings,
  UserMembership,
} from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_FREE_PREVIEW_SETTINGS: FreePreviewSettings = {
  enabled: true,
  defaultDurationMinutes: 15,
  applyToExistingUsage: 'keep_usage',
};

export const DEFAULT_PREMIUM_PLAN: MembershipPlan = {
  id: 'ott_hub_premium',
  name: 'OTT HUB Premium',
  price: 100,
  currency: 'INR',
  durationDays: 365,
  billingCycle: 'Yearly',
  benefits: [
    'Unlimited authorized video viewing',
    'No Free Preview time restriction',
    'Premium membership badge on your profile',
    'Continue Watching and Watch History sync',
    'Priority access to Admin-enabled Premium features',
  ],
  enabled: true,
  isDefault: true,
};

export const DEFAULT_UPI_SETTINGS: UpiPaymentSettings = {
  enabled: false,
  upiId: '',
  qrCodeURL: '',
  qrStoragePath: '',
  accountDisplayName: 'OTT HUB',
  instructions:
    'Scan the QR code or copy the UPI ID to pay the exact membership amount in any UPI app. After completing the payment, submit your Transaction ID / UTR below for manual Admin verification.',
  acceptedAmount: 100,
  membershipDurationDays: 365,
};

export const PREVIEW_DURATION_PRESETS_MIN = [1, 2, 5, 10, 15, 20, 30, 45, 60] as const;

export const GRANT_DURATION_PRESETS_DAYS = [
  { label: '7 Days', days: 7 },
  { label: '30 Days', days: 30 },
  { label: '90 Days', days: 90 },
  { label: '180 Days', days: 180 },
  { label: '365 Days', days: 365 },
] as const;

export const PAYMENT_SUBMITTED_MESSAGE =
  'Your payment request has been submitted successfully. Your Premium Membership will activate after Admin verification.';

export function generateMonetizationId(prefix = 'pay'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function normalizeTransactionId(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_').slice(0, 64);
}

export function toMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }
  const maybe = val as { toMillis?: () => number; seconds?: number };
  if (typeof maybe.toMillis === 'function') return maybe.toMillis();
  if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  return 0;
}

export function formatShortDate(val: unknown): string {
  const ms = toMillis(val);
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDurationLabel(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    const h = minutes / 60;
    return h === 1 ? '1 hour' : `${h} hours`;
  }
  if (minutes > 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h}h ${m}m`;
  }
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export function resolveEffectivePreviewPolicy(
  globalSettings: FreePreviewSettings | null | undefined,
  override: ContentPreviewOverride | null | undefined
): { enabled: boolean; durationMinutes: number; allowedSeconds: number; source: 'override' | 'global' } {
  if (override) {
    const mins = Math.min(1440, Math.max(1, Math.round(override.durationMinutes || 15)));
    return {
      enabled: override.enabled !== false,
      durationMinutes: mins,
      allowedSeconds: mins * 60,
      source: 'override',
    };
  }
  const g = globalSettings ?? DEFAULT_FREE_PREVIEW_SETTINGS;
  const mins = Math.min(1440, Math.max(1, Math.round(g.defaultDurationMinutes || 15)));
  return {
    enabled: g.enabled !== false,
    durationMinutes: mins,
    allowedSeconds: mins * 60,
    source: 'global',
  };
}

export function resolveEntitlement(membership: UserMembership | null | undefined): EffectiveEntitlement {
  if (!membership) {
    return { tier: 'free', isPremiumActive: false, membership: null, remainingDays: 0 };
  }
  const expMs = toMillis(membership.expiryDate);
  const nowMs = Date.now();
  const active = membership.status === 'active' && expMs > nowMs;
  if (active) {
    const remainingDays = Math.max(1, Math.ceil((expMs - nowMs) / DAY_MS));
    return {
      tier: membership.source === 'ADMIN_GRANT' ? 'admin_grant' : 'premium',
      isPremiumActive: true,
      membership,
      remainingDays,
    };
  }
  return {
    tier: membership.status === 'expired' || expMs <= nowMs ? 'expired' : 'free',
    isPremiumActive: false,
    membership,
    remainingDays: 0,
  };
}

function assertValidAssetUrl(url: string | undefined): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('/src/assets/images/')) {
    return trimmed.slice(0, 500);
  }
  return '';
}

// ==================================================
// FREE PREVIEW SETTINGS & OVERRIDES
// ==================================================

export async function fetchFreePreviewSettings(): Promise<FreePreviewSettings> {
  try {
    const snap = await getDoc(doc(db, 'monetizationSettings', 'freePreview'));
    if (!snap.exists()) return DEFAULT_FREE_PREVIEW_SETTINGS;
    const data = snap.data() as FreePreviewSettings;
    return {
      enabled: data.enabled !== false,
      defaultDurationMinutes: Math.min(1440, Math.max(1, Math.round(Number(data.defaultDurationMinutes || 15)))),
      applyToExistingUsage: 'keep_usage',
      updatedAt: data.updatedAt,
      updatedBy: data.updatedBy,
    };
  } catch {
    return DEFAULT_FREE_PREVIEW_SETTINGS;
  }
}

export async function saveFreePreviewSettings(params: {
  enabled: boolean;
  defaultDurationMinutes: number;
  actor: { uid: string; email?: string; role?: string };
}): Promise<void> {
  const mins = Math.min(1440, Math.max(1, Math.round(params.defaultDurationMinutes)));
  await setDoc(doc(db, 'monetizationSettings', 'freePreview'), {
    enabled: params.enabled,
    defaultDurationMinutes: mins,
    applyToExistingUsage: 'keep_usage',
    updatedBy: params.actor.uid,
    updatedAt: serverTimestamp(),
  });
  await logMonetizationEvent({
    actorUid: params.actor.uid,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: 'Updated Free Preview Timer',
    targetId: 'freePreview',
    details: `enabled=${params.enabled}, defaultDurationMinutes=${mins}`,
  });
}

export async function fetchContentPreviewOverrides(): Promise<ContentPreviewOverride[]> {
  try {
    const snap = await getDocs(query(collection(db, 'contentPreviewOverrides'), limit(500)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContentPreviewOverride, 'id'>) }));
  } catch {
    return [];
  }
}

export async function fetchContentPreviewOverride(
  contentType: 'movie' | 'episode',
  contentId: string
): Promise<ContentPreviewOverride | null> {
  try {
    const id = `${contentType}_${contentId}`;
    const snap = await getDoc(doc(db, 'contentPreviewOverrides', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<ContentPreviewOverride, 'id'>) };
  } catch {
    return null;
  }
}

export async function saveContentPreviewOverride(params: {
  contentId: string;
  contentType: 'movie' | 'episode';
  contentTitle?: string;
  enabled: boolean;
  durationMinutes: number;
  actor: { uid: string; email?: string; role?: string };
}): Promise<void> {
  const id = `${params.contentType}_${params.contentId}`;
  const mins = Math.min(1440, Math.max(1, Math.round(params.durationMinutes)));
  await setDoc(doc(db, 'contentPreviewOverrides', id), {
    id,
    contentId: params.contentId,
    contentType: params.contentType,
    contentTitle: (params.contentTitle || '').slice(0, 160),
    enabled: params.enabled,
    durationMinutes: mins,
    updatedBy: params.actor.uid,
    updatedAt: serverTimestamp(),
  });
  await logMonetizationEvent({
    actorUid: params.actor.uid,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: 'Updated Content Preview Override',
    targetId: id,
    details: `${params.contentType} ${params.contentTitle || params.contentId}: enabled=${params.enabled}, ${mins}m`,
  });
}

export async function deleteContentPreviewOverride(
  contentType: 'movie' | 'episode',
  contentId: string,
  actor: { uid: string; email?: string; role?: string }
): Promise<void> {
  const id = `${contentType}_${contentId}`;
  await deleteDoc(doc(db, 'contentPreviewOverrides', id));
  await logMonetizationEvent({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'Reset Preview Override to Global Default',
    targetId: id,
  });
}

// ==================================================
// FREE PREVIEW USAGE TRANSACTIONS
// NOTE: Uses Firestore transactions validated by serverTimestamp() and monotonic rules.
// Deploy /functions/src/index.ts for full Cloud Functions authority in production.
// ==================================================

export interface PreviewSessionResult {
  allowedSeconds: number;
  consumedSeconds: number;
  remainingSeconds: number;
  completed: boolean;
  superseded?: boolean;
}

export async function startFreePreviewSession(params: {
  userId: string;
  contentId: string;
  contentType: 'movie' | 'episode';
  sessionId: string;
  policyAllowedSeconds: number;
}): Promise<PreviewSessionResult> {
  const usageId = `${params.userId}_${params.contentId}`;
  const ref = doc(db, 'freePreviewUsage', usageId);

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      const allowed = Math.min(86400, Math.max(60, Math.round(params.policyAllowedSeconds)));
      tx.set(ref, {
        id: usageId,
        userId: params.userId,
        contentId: params.contentId,
        contentType: params.contentType,
        allowedDurationSeconds: allowed,
        consumedDurationSeconds: 0,
        remainingDurationSeconds: allowed,
        completed: false,
        activeSessionId: params.sessionId.slice(0, 128),
        sessionStartedAt: serverTimestamp(),
        lastHeartbeatAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        allowedSeconds: allowed,
        consumedSeconds: 0,
        remainingSeconds: allowed,
        completed: false,
      };
    }

    const existing = snap.data() as FreePreviewUsage;
    const consumed = Math.max(0, Math.round(Number(existing.consumedDurationSeconds || 0)));
    const allowed = existing.completed
      ? Math.max(60, Math.round(Number(existing.allowedDurationSeconds || params.policyAllowedSeconds)))
      : Math.min(86400, Math.max(60, Math.round(params.policyAllowedSeconds)));
    const remaining = Math.max(0, allowed - consumed);
    const completed = Boolean(existing.completed || remaining <= 0);

    tx.update(ref, {
      allowedDurationSeconds: allowed,
      consumedDurationSeconds: consumed,
      remainingDurationSeconds: remaining,
      completed,
      activeSessionId: completed ? '' : params.sessionId.slice(0, 128),
      sessionStartedAt: serverTimestamp(),
      lastHeartbeatAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      allowedSeconds: allowed,
      consumedSeconds: consumed,
      remainingSeconds: remaining,
      completed,
    };
  });
}

export async function heartbeatFreePreviewSession(params: {
  userId: string;
  contentId: string;
  sessionId: string;
  elapsedDeltaSeconds: number;
}): Promise<PreviewSessionResult> {
  const usageId = `${params.userId}_${params.contentId}`;
  const ref = doc(db, 'freePreviewUsage', usageId);

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      return { allowedSeconds: 0, consumedSeconds: 0, remainingSeconds: 0, completed: false };
    }
    const data = snap.data() as FreePreviewUsage;
    if (data.activeSessionId && data.activeSessionId !== params.sessionId) {
      return {
        allowedSeconds: Number(data.allowedDurationSeconds || 0),
        consumedSeconds: Number(data.consumedDurationSeconds || 0),
        remainingSeconds: Number(data.remainingDurationSeconds || 0),
        completed: Boolean(data.completed),
        superseded: true,
      };
    }

    const lastMs = toMillis(data.lastHeartbeatAt);
    const wallDelta = lastMs > 0 ? Math.floor((Date.now() - lastMs) / 1000) : params.elapsedDeltaSeconds;
    const step = Math.max(0, Math.min(90, Math.max(wallDelta, Math.round(params.elapsedDeltaSeconds))));
    const allowed = Math.max(60, Math.round(Number(data.allowedDurationSeconds || 900)));
    const nextConsumed = Math.min(864000, Math.max(0, Math.round(Number(data.consumedDurationSeconds || 0)) + step));
    const nextRemaining = Math.max(0, allowed - nextConsumed);
    const completed = Boolean(data.completed || nextRemaining <= 0);

    tx.update(ref, {
      consumedDurationSeconds: nextConsumed,
      remainingDurationSeconds: nextRemaining,
      completed,
      lastHeartbeatAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      allowedSeconds: allowed,
      consumedSeconds: nextConsumed,
      remainingSeconds: nextRemaining,
      completed,
    };
  });
}

export async function stopFreePreviewSession(params: {
  userId: string;
  contentId: string;
  sessionId: string;
  elapsedDeltaSeconds: number;
}): Promise<void> {
  const usageId = `${params.userId}_${params.contentId}`;
  const ref = doc(db, 'freePreviewUsage', usageId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as FreePreviewUsage;
      if (data.activeSessionId && data.activeSessionId !== params.sessionId) return;
      const lastMs = toMillis(data.lastHeartbeatAt);
      const wallDelta = lastMs > 0 ? Math.floor((Date.now() - lastMs) / 1000) : params.elapsedDeltaSeconds;
      const step = Math.max(0, Math.min(90, Math.max(wallDelta, Math.round(params.elapsedDeltaSeconds))));
      const allowed = Math.max(60, Math.round(Number(data.allowedDurationSeconds || 900)));
      const nextConsumed = Math.min(864000, Math.max(0, Math.round(Number(data.consumedDurationSeconds || 0)) + step));
      const nextRemaining = Math.max(0, allowed - nextConsumed);
      tx.update(ref, {
        consumedDurationSeconds: nextConsumed,
        remainingDurationSeconds: nextRemaining,
        completed: Boolean(data.completed || nextRemaining <= 0),
        activeSessionId: '',
        lastHeartbeatAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Best-effort flush on unmount/tab close
  }
}

export async function fetchFreePreviewUsageAllAdmin(): Promise<FreePreviewUsage[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'freePreviewUsage'), orderBy('updatedAt', 'desc'), limit(500))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FreePreviewUsage, 'id'>) }));
  } catch {
    return [];
  }
}

// ==================================================
// MEMBERSHIP PLANS & UPI SETTINGS
// ==================================================

export async function fetchMembershipPlans(): Promise<MembershipPlan[]> {
  try {
    const snap = await getDocs(query(collection(db, 'membershipPlans'), limit(50)));
    if (snap.empty) return [DEFAULT_PREMIUM_PLAN];
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MembershipPlan, 'id'>) }));
    return items.sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)) || a.price - b.price);
  } catch {
    return [DEFAULT_PREMIUM_PLAN];
  }
}

export async function saveMembershipPlan(
  plan: Omit<MembershipPlan, 'createdAt' | 'updatedAt'>,
  actor: { uid: string; email?: string; role?: string }
): Promise<void> {
  const safeId = plan.id.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  const ref = doc(db, 'membershipPlans', safeId);
  const snap = await getDoc(ref);
  await setDoc(ref, {
    id: safeId,
    name: plan.name.trim().slice(0, 100),
    price: Number(plan.price),
    currency: (plan.currency || 'INR').toUpperCase().slice(0, 6),
    durationDays: Math.max(1, Math.round(Number(plan.durationDays))),
    billingCycle: plan.billingCycle.trim().slice(0, 40),
    benefits: plan.benefits.map((b) => b.trim()).filter(Boolean).slice(0, 15),
    enabled: Boolean(plan.enabled),
    isDefault: Boolean(plan.isDefault),
    createdAt: snap.exists() && snap.data().createdAt ? snap.data().createdAt : serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await logMonetizationEvent({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: snap.exists() ? 'Updated Membership Plan' : 'Created Membership Plan',
    targetId: safeId,
    details: `${plan.name} · ${plan.currency} ${plan.price} / ${plan.durationDays} days`,
  });
}

export async function deleteMembershipPlan(
  planId: string,
  actor: { uid: string; email?: string; role?: string }
): Promise<void> {
  await deleteDoc(doc(db, 'membershipPlans', planId));
  await logMonetizationEvent({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'Deleted Membership Plan',
    targetId: planId,
  });
}

export async function fetchUpiPaymentSettings(): Promise<UpiPaymentSettings> {
  try {
    const snap = await getDoc(doc(db, 'paymentSettings', 'upi'));
    if (!snap.exists()) return DEFAULT_UPI_SETTINGS;
    return { ...DEFAULT_UPI_SETTINGS, ...(snap.data() as Partial<UpiPaymentSettings>) };
  } catch {
    return DEFAULT_UPI_SETTINGS;
  }
}

export async function saveUpiPaymentSettings(
  settings: Omit<UpiPaymentSettings, 'updatedAt' | 'updatedBy'>,
  actor: { uid: string; email?: string; role?: string }
): Promise<void> {
  await setDoc(doc(db, 'paymentSettings', 'upi'), {
    enabled: Boolean(settings.enabled),
    upiId: settings.upiId.trim().slice(0, 120),
    qrCodeURL: assertValidAssetUrl(settings.qrCodeURL),
    qrStoragePath: (settings.qrStoragePath || '').slice(0, 260),
    accountDisplayName: (settings.accountDisplayName || 'OTT HUB').trim().slice(0, 100),
    instructions: (settings.instructions || '').trim().slice(0, 1200),
    acceptedAmount: Math.max(0, Number(settings.acceptedAmount)),
    membershipDurationDays: Math.max(1, Math.round(Number(settings.membershipDurationDays))),
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });
  await logMonetizationEvent({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'Updated UPI Payment Settings',
    targetId: 'upi',
    details: `enabled=${settings.enabled}, amount=${settings.acceptedAmount}, duration=${settings.membershipDurationDays}d`,
  });
}

// ==================================================
// PAYMENT REQUESTS & ATOMIC APPROVAL
// ==================================================

export async function submitPaymentRequest(params: {
  paymentRequestId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  plan: MembershipPlan;
  transactionId: string;
  amountPaid: number;
  paymentDate: string;
  screenshotURL?: string;
  screenshotStoragePath?: string;
  note?: string;
}): Promise<PaymentRequest> {
  const normalizedTx = normalizeTransactionId(params.transactionId);
  if (normalizedTx.length < 6) {
    throw new Error('Please enter a valid Transaction ID / UTR (at least 6 alphanumeric characters).');
  }

  const reqRef = doc(db, 'paymentRequests', params.paymentRequestId);
  const txLockRef = doc(db, 'usedTransactions', normalizedTx);
  const notifRef = doc(collection(db, 'notifications'));
  const logRef = doc(collection(db, 'monetizationLogs'));

  const payload = {
    paymentRequestId: params.paymentRequestId,
    userId: params.userId,
    userName: (params.userName || '').slice(0, 80),
    userEmail: (params.userEmail || '').slice(0, 180),
    planId: params.plan.id,
    planName: params.plan.name.slice(0, 100),
    durationDays: Math.max(1, Math.round(params.plan.durationDays)),
    transactionId: params.transactionId.trim().slice(0, 64),
    normalizedTransactionId: normalizedTx,
    amountPaid: Number(params.amountPaid),
    currency: (params.plan.currency || 'INR').slice(0, 6),
    paymentDate: params.paymentDate.trim().slice(0, 40),
    screenshotURL: assertValidAssetUrl(params.screenshotURL),
    screenshotStoragePath: (params.screenshotStoragePath || '').slice(0, 260),
    note: (params.note || '').trim().slice(0, 500),
    status: 'Pending' as PaymentRequestStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await runTransaction(db, async (tx) => {
    const existingLock = await tx.get(txLockRef);
    if (existingLock.exists()) {
      throw new Error('This Transaction ID / UTR has already been submitted. Please verify your payment reference.');
    }
    tx.set(txLockRef, {
      paymentRequestId: params.paymentRequestId,
      userId: params.userId,
      status: 'reserved',
      createdAt: serverTimestamp(),
    });
    tx.set(reqRef, payload);
    tx.set(notifRef, {
      userId: params.userId,
      title: 'Payment Request Submitted',
      message: `Your payment request (${payload.currency} ${payload.amountPaid}, Ref: ${payload.transactionId}) is pending Admin verification.`,
      type: 'payment',
      targetUrl: '/premium',
      createdAt: serverTimestamp(),
    });
    tx.set(logRef, {
      actorUid: params.userId,
      actorEmail: (params.userEmail || '').slice(0, 180),
      actorRole: 'USER',
      action: 'Payment Request Submitted',
      targetUserId: params.userId,
      targetId: params.paymentRequestId,
      details: `${payload.currency} ${payload.amountPaid} · UTR ${payload.transactionId}`,
      createdAt: serverTimestamp(),
    });
  });

  return payload as unknown as PaymentRequest;
}

export async function fetchMyPaymentRequests(userId: string): Promise<PaymentRequest[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'paymentRequests'),
        where('userId', '==', userId),
        orderBy('createdAt', 'desc'),
        limit(50)
      )
    );
    return snap.docs.map((d) => d.data() as PaymentRequest);
  } catch {
    return [];
  }
}

export async function fetchAllPaymentRequestsAdmin(): Promise<PaymentRequest[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'paymentRequests'), orderBy('createdAt', 'desc'), limit(400))
    );
    return snap.docs.map((d) => d.data() as PaymentRequest);
  } catch {
    return [];
  }
}

export async function approvePaymentRequestAdmin(params: {
  paymentRequestId: string;
  adminNote?: string;
  actor: { uid: string; email?: string; role?: string };
}): Promise<{ expiryDate: Date }> {
  const reqRef = doc(db, 'paymentRequests', params.paymentRequestId);
  const notifRef = doc(collection(db, 'notifications'));
  const logRef = doc(collection(db, 'monetizationLogs'));

  return runTransaction(db, async (tx) => {
    const reqSnap = await tx.get(reqRef);
    if (!reqSnap.exists()) throw new Error('Payment request not found.');
    const pr = reqSnap.data() as PaymentRequest;
    if (pr.status === 'Approved') {
      throw new Error('This payment request has already been approved.');
    }

    const txLockRef = doc(db, 'usedTransactions', pr.normalizedTransactionId);
    const txLockSnap = await tx.get(txLockRef);
    if (txLockSnap.exists() && txLockSnap.data().status === 'approved') {
      throw new Error('This Transaction ID / UTR has already been approved for another request.');
    }

    const memRef = doc(db, 'memberships', pr.userId);
    const memSnap = await tx.get(memRef);
    const nowMs = Date.now();
    const existingData = memSnap.exists() ? (memSnap.data() as UserMembership) : null;
    const existingExpiryMs =
      existingData && existingData.status === 'active'
        ? Math.max(nowMs, toMillis(existingData.expiryDate))
        : nowMs;

    const durationDays = Math.max(1, Math.round(Number(pr.durationDays || 365)));
    const newExpiryDate = new Date(existingExpiryMs + durationDays * DAY_MS);
    const newExpiryTs = Timestamp.fromDate(newExpiryDate);

    tx.set(
      txLockRef,
      {
        paymentRequestId: pr.paymentRequestId,
        userId: pr.userId,
        status: 'approved',
        createdAt: txLockSnap.exists() && txLockSnap.data().createdAt ? txLockSnap.data().createdAt : serverTimestamp(),
      },
      { merge: true }
    );

    tx.update(reqRef, {
      status: 'Approved',
      adminNote: (params.adminNote || '').trim().slice(0, 600),
      reviewedBy: params.actor.uid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    tx.set(memRef, {
      userId: pr.userId,
      planId: pr.planId,
      planName: pr.planName,
      status: 'active',
      source: 'PAID_UPI',
      paymentAmount: Number(pr.amountPaid || 0),
      currency: pr.currency || 'INR',
      paymentRequestId: pr.paymentRequestId,
      adminNote: (params.adminNote || '').trim().slice(0, 500),
      startDate:
        existingData && existingData.status === 'active' && existingData.startDate
          ? existingData.startDate
          : serverTimestamp(),
      expiryDate: newExpiryTs,
      updatedAt: serverTimestamp(),
    });

    tx.set(notifRef, {
      userId: pr.userId,
      title: 'Payment Approved — Premium Activated',
      message: `Your payment (${pr.currency} ${pr.amountPaid}) was verified. ${pr.planName} is active until ${newExpiryDate.toLocaleDateString('en-IN')}.`,
      type: 'premium',
      targetUrl: '/profile',
      createdAt: serverTimestamp(),
    });

    tx.set(logRef, {
      actorUid: params.actor.uid,
      actorEmail: params.actor.email || '',
      actorRole: params.actor.role || 'ADMIN',
      action: 'Payment Approved & Premium Activated',
      targetUserId: pr.userId,
      targetId: pr.paymentRequestId,
      reason: (params.adminNote || '').trim().slice(0, 300),
      details: `${pr.currency} ${pr.amountPaid} · UTR ${pr.transactionId} · +${durationDays} days`,
      createdAt: serverTimestamp(),
    });

    return { expiryDate: newExpiryDate };
  });
}

export async function updatePaymentRequestStatusAdmin(params: {
  paymentRequestId: string;
  status: Extract<PaymentRequestStatus, 'Under Review' | 'Rejected' | 'Refunded'>;
  adminNote?: string;
  actor: { uid: string; email?: string; role?: string };
}): Promise<void> {
  const reqRef = doc(db, 'paymentRequests', params.paymentRequestId);
  const notifRef = doc(collection(db, 'notifications'));
  const logRef = doc(collection(db, 'monetizationLogs'));

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) throw new Error('Payment request not found.');
    const pr = snap.data() as PaymentRequest;
    const note = (params.adminNote || '').trim().slice(0, 600);

    tx.update(reqRef, {
      status: params.status,
      adminNote: note,
      reviewedBy: params.actor.uid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.status === 'Rejected') {
      const txLockRef = doc(db, 'usedTransactions', pr.normalizedTransactionId);
      const txSnap = await tx.get(txLockRef);
      if (txSnap.exists() && txSnap.data().status !== 'approved') {
        tx.update(txLockRef, { status: 'rejected' });
      }
    }

    const titleMap: Record<typeof params.status, string> = {
      'Under Review': 'Payment Request Under Review',
      Rejected: 'Payment Request Rejected',
      Refunded: 'Payment Marked Refunded',
    };
    const msgMap: Record<typeof params.status, string> = {
      'Under Review': `Your payment (Ref: ${pr.transactionId}) is currently being verified by our team.`,
      Rejected: note
        ? `Your payment request (Ref: ${pr.transactionId}) was rejected. Note: ${note}`
        : `Your payment request (Ref: ${pr.transactionId}) could not be verified. Please check your transaction reference and resubmit.`,
      Refunded: note
        ? `Your payment (Ref: ${pr.transactionId}) has been marked refunded. ${note}`
        : `Your payment (Ref: ${pr.transactionId}) has been marked refunded.`,
    };

    tx.set(notifRef, {
      userId: pr.userId,
      title: titleMap[params.status],
      message: msgMap[params.status],
      type: 'payment',
      targetUrl: '/premium',
      createdAt: serverTimestamp(),
    });

    tx.set(logRef, {
      actorUid: params.actor.uid,
      actorEmail: params.actor.email || '',
      actorRole: params.actor.role || 'ADMIN',
      action: `Payment Marked ${params.status}`,
      targetUserId: pr.userId,
      targetId: pr.paymentRequestId,
      reason: note.slice(0, 300),
      details: `UTR ${pr.transactionId}`,
      createdAt: serverTimestamp(),
    });
  });
}

// ==================================================
// MEMBERSHIPS & ADMIN FREE PREMIUM GRANT
// ==================================================

export async function fetchMyMembership(userId: string): Promise<UserMembership | null> {
  try {
    const snap = await getDoc(doc(db, 'memberships', userId));
    if (!snap.exists()) return null;
    return snap.data() as UserMembership;
  } catch {
    return null;
  }
}

export async function fetchAllMembershipsAdmin(): Promise<UserMembership[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'memberships'), orderBy('updatedAt', 'desc'), limit(500))
    );
    return snap.docs.map((d) => d.data() as UserMembership);
  } catch {
    return [];
  }
}

export async function grantFreePremiumAdmin(params: {
  userId: string;
  plan: MembershipPlan;
  durationDays: number;
  reason: string;
  adminNote?: string;
  actor: { uid: string; email?: string; role?: string };
}): Promise<Date> {
  const memRef = doc(db, 'memberships', params.userId);
  const notifRef = doc(collection(db, 'notifications'));
  const logRef = doc(collection(db, 'monetizationLogs'));
  const days = Math.max(1, Math.round(params.durationDays));

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(memRef);
    const nowMs = Date.now();
    const existing = snap.exists() ? (snap.data() as UserMembership) : null;
    const baseMs =
      existing && existing.status === 'active'
        ? Math.max(nowMs, toMillis(existing.expiryDate))
        : nowMs;
    const expiryDate = new Date(baseMs + days * DAY_MS);

    tx.set(memRef, {
      userId: params.userId,
      planId: params.plan.id,
      planName: params.plan.name.slice(0, 100),
      status: 'active',
      source: 'ADMIN_GRANT',
      paymentAmount: 0,
      currency: params.plan.currency || 'INR',
      grantingAdminId: params.actor.uid,
      grantReason: params.reason.trim().slice(0, 300),
      adminNote: (params.adminNote || '').trim().slice(0, 500),
      startDate: serverTimestamp(),
      expiryDate: Timestamp.fromDate(expiryDate),
      updatedAt: serverTimestamp(),
    });

    tx.set(notifRef, {
      userId: params.userId,
      title: 'Free Premium Membership Granted',
      message: `An administrator granted you ${params.plan.name} for ${days} days (active until ${expiryDate.toLocaleDateString('en-IN')}).`,
      type: 'premium',
      targetUrl: '/profile',
      createdAt: serverTimestamp(),
    });

    tx.set(logRef, {
      actorUid: params.actor.uid,
      actorEmail: params.actor.email || '',
      actorRole: params.actor.role || 'ADMIN',
      action: 'Admin Granted Free Premium',
      targetUserId: params.userId,
      reason: params.reason.trim().slice(0, 300),
      details: `ADMIN_GRANT · ₹0 · ${days} days · ${params.plan.name}`,
      createdAt: serverTimestamp(),
    });

    return expiryDate;
  });
}

export async function manageMembershipAdmin(params: {
  userId: string;
  action: 'extend' | 'suspend' | 'revoke';
  extendDays?: number;
  reason?: string;
  actor: { uid: string; email?: string; role?: string };
}): Promise<void> {
  const memRef = doc(db, 'memberships', params.userId);
  const notifRef = doc(collection(db, 'notifications'));
  const logRef = doc(collection(db, 'monetizationLogs'));

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(memRef);
    if (!snap.exists()) throw new Error('Membership record not found.');
    const m = snap.data() as UserMembership;

    let nextStatus = m.status;
    let nextExpiry = m.expiryDate;
    let actionLabel = '';
    let notifTitle = '';
    let notifMsg = '';

    if (params.action === 'extend') {
      const days = Math.max(1, Math.round(params.extendDays || 30));
      const baseMs = Math.max(Date.now(), toMillis(m.expiryDate));
      const d = new Date(baseMs + days * DAY_MS);
      nextStatus = 'active';
      nextExpiry = Timestamp.fromDate(d);
      actionLabel = `Extended Membership (+${days}d)`;
      notifTitle = 'Premium Membership Extended';
      notifMsg = `Your ${m.planName} has been extended by ${days} days until ${d.toLocaleDateString('en-IN')}.`;
    } else if (params.action === 'suspend') {
      nextStatus = 'suspended';
      actionLabel = 'Suspended Membership';
      notifTitle = 'Premium Membership Suspended';
      notifMsg = params.reason
        ? `Your Premium membership was temporarily suspended. Reason: ${params.reason}`
        : 'Your Premium membership was temporarily suspended by an administrator.';
    } else {
      nextStatus = 'revoked';
      nextExpiry = Timestamp.now();
      actionLabel = 'Revoked Membership';
      notifTitle = 'Premium Membership Revoked';
      notifMsg = params.reason
        ? `Your Premium membership was revoked. Reason: ${params.reason}`
        : 'Your Premium membership was revoked by an administrator.';
    }

    tx.update(memRef, {
      status: nextStatus,
      expiryDate: nextExpiry,
      adminNote: (params.reason || m.adminNote || '').slice(0, 500),
      updatedAt: serverTimestamp(),
    });

    tx.set(notifRef, {
      userId: params.userId,
      title: notifTitle,
      message: notifMsg,
      type: 'premium',
      targetUrl: '/profile',
      createdAt: serverTimestamp(),
    });

    tx.set(logRef, {
      actorUid: params.actor.uid,
      actorEmail: params.actor.email || '',
      actorRole: params.actor.role || 'ADMIN',
      action: actionLabel,
      targetUserId: params.userId,
      reason: (params.reason || '').slice(0, 300),
      details: `${m.source} · ${m.planName}`,
      createdAt: serverTimestamp(),
    });
  });
}

// ==================================================
// MONETIZATION AUDIT LOGS
// ==================================================

export async function logMonetizationEvent(params: {
  actorUid: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  targetUserId?: string;
  targetId?: string;
  reason?: string;
  details?: string;
}): Promise<void> {
  try {
    await setDoc(doc(collection(db, 'monetizationLogs')), {
      actorUid: params.actorUid,
      actorEmail: (params.actorEmail || '').slice(0, 180),
      actorRole: (params.actorRole || '').slice(0, 40),
      action: params.action.slice(0, 120),
      targetUserId: (params.targetUserId || '').slice(0, 128),
      targetId: (params.targetId || '').slice(0, 128),
      reason: (params.reason || '').slice(0, 300),
      details: (params.details || '').slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Monetization log write skipped:', err);
  }
}

export async function fetchMonetizationLogsAdmin(): Promise<MonetizationLog[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'monetizationLogs'), orderBy('createdAt', 'desc'), limit(250))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MonetizationLog, 'id'>) }));
  } catch {
    return [];
  }
}
