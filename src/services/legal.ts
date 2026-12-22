import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from '../lib/firebase';
import { isValidId, sanitizeId } from '../lib/security';
import { copyrightComplaintSchema } from '../lib/validation';
import { logSuperAdminAction } from './admin';
import type {
  ContentAvailabilityStatus,
  ContentRightsStatus,
  CopyrightComplaint,
  CopyrightComplaintStatus,
  CopyrightComplaintStatusLookup,
  CopyrightRepresentativeRole,
  LegalAuditLog,
  Movie,
} from '../types';

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

export const MAX_EVIDENCE_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const COOLDOWN_KEY = 'otthub_copyright_last_submit_at';
const COOLDOWN_MS = 60_000;

export interface LegalActor {
  uid: string;
  email?: string | null;
  role?: string;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) clean[k] = v;
  }
  return clean;
}

function makeLogId(prefix = 'legal'): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${ts}_${rand}`;
}

/**
 * Determines whether a movie is permitted to be shown/streamed to non-admin users.
 * Legacy movies without rightsStatus remain viewable until reviewed by an admin,
 * whereas explicitly disabled, Unverified, Disputed, or Removed titles are blocked.
 */
export function isMoviePubliclyStreamable(movie?: Partial<Movie> | null): boolean {
  if (!movie) return false;
  if (movie.status !== 'published') return false;
  if (movie.availabilityStatus === 'disabled') return false;
  if (
    movie.rightsStatus === 'Unverified' ||
    movie.rightsStatus === 'Disputed' ||
    movie.rightsStatus === 'Removed'
  ) {
    return false;
  }
  return true;
}

export function getRightsBadgeMeta(
  rightsStatus?: ContentRightsStatus,
  availabilityStatus?: ContentAvailabilityStatus
): { label: string; className: string; isBlocked: boolean } {
  if (availabilityStatus === 'disabled' && rightsStatus !== 'Removed') {
    return {
      label: rightsStatus ? `${rightsStatus} · Disabled` : 'Disabled',
      className: 'bg-[#E50914]/15 text-[#ff7b82] border-[#E50914]/40',
      isBlocked: true,
    };
  }
  switch (rightsStatus) {
    case 'Licensed':
      return {
        label: 'Licensed',
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
        isBlocked: false,
      };
    case 'Authorized':
      return {
        label: 'Authorized',
        className: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
        isBlocked: false,
      };
    case 'Unverified':
      return {
        label: 'Unverified',
        className: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
        isBlocked: true,
      };
    case 'Disputed':
      return {
        label: 'Disputed',
        className: 'bg-[#E50914]/15 text-[#ff7b82] border-[#E50914]/40',
        isBlocked: true,
      };
    case 'Removed':
      return {
        label: 'Removed',
        className: 'bg-zinc-500/20 text-zinc-300 border-zinc-500/40',
        isBlocked: true,
      };
    default:
      return {
        label: 'Legacy · Needs Review',
        className: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
        isBlocked: false,
      };
  }
}

export function generateComplaintId(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < 6; i += 1) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `CC-${y}${m}${d}-${suffix}`;
}

export function extractMovieIdFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/\/(?:movies|watch\/movie)\/([a-zA-Z0-9_-]+)/i);
    if (match && isValidId(match[1])) {
      return match[1];
    }
    return null;
  } catch {
    return null;
  }
}

export function getComplaintCooldownRemainingMs(): number {
  try {
    const raw = window.localStorage.getItem(COOLDOWN_KEY);
    if (!raw) return 0;
    const last = Number(raw);
    if (!Number.isFinite(last)) return 0;
    const remaining = COOLDOWN_MS - (Date.now() - last);
    return remaining > 0 ? remaining : 0;
  } catch {
    return 0;
  }
}

function recordComplaintSubmitTime(): void {
  try {
    window.localStorage.setItem(COOLDOWN_KEY, String(Date.now()));
  } catch {
    // Ignore storage quota errors
  }
}

export function validateEvidenceFile(file: File): string | null {
  if (!ALLOWED_EVIDENCE_MIME_TYPES.includes(file.type as (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number])) {
    return 'Only PDF, JPG, JPEG, PNG, or WEBP evidence files are allowed.';
  }
  if (file.size <= 0) {
    return 'Selected file is empty.';
  }
  if (file.size > MAX_EVIDENCE_FILE_BYTES) {
    return 'Evidence file must be 5 MB or smaller.';
  }
  return null;
}

export async function uploadCopyrightEvidence(
  file: File,
  uid: string,
  complaintId: string
): Promise<{ url: string; path: string; name: string }> {
  const err = validateEvidenceFile(file);
  if (err) throw new Error(err);
  if (!isValidId(uid) || !isValidId(complaintId)) {
    throw new Error('Invalid user or complaint identifier for evidence upload.');
  }
  const safeBaseName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
  const path = `copyrightEvidence/${uid}/${complaintId}/${Date.now()}_${safeBaseName}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file, {
    contentType: file.type,
    customMetadata: {
      complaintId,
      uploadedBy: uid,
    },
  });
  const url = await getDownloadURL(storageRef);
  return { url, path, name: safeBaseName };
}

export interface SubmitCopyrightComplaintInput {
  fullName: string;
  email: string;
  representativeRole: CopyrightRepresentativeRole;
  originalWork: string;
  disputedUrl: string;
  ownershipProofText: string;
  details: string;
  declarationAccepted: boolean;
  honeypot?: string;
  submitterUid?: string | null;
  evidenceFile?: File | null;
}

export async function submitCopyrightComplaint(
  input: SubmitCopyrightComplaintInput
): Promise<{ complaintId: string }> {
  // Silent honeypot check for automated spam bots
  if (input.honeypot && input.honeypot.trim().length > 0) {
    throw new Error('Unable to submit complaint. Please refresh and try again.');
  }

  const remainingMs = getComplaintCooldownRemainingMs();
  if (remainingMs > 0) {
    const secs = Math.ceil(remainingMs / 1000);
    throw new Error(`Please wait ${secs} seconds before submitting another copyright complaint.`);
  }

  const parsed = copyrightComplaintSchema.safeParse({
    fullName: input.fullName,
    email: input.email,
    representativeRole: input.representativeRole,
    originalWork: input.originalWork,
    disputedUrl: input.disputedUrl,
    ownershipProofText: input.ownershipProofText,
    details: input.details,
    declarationAccepted: input.declarationAccepted,
  });
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new Error(firstIssue?.message || 'Please check the complaint form fields.');
  }

  const complaintId = generateComplaintId();
  const linkedMovieId = extractMovieIdFromUrl(parsed.data.disputedUrl);

  let evidenceFileURL: string | undefined;
  let evidenceFilePath: string | undefined;
  let evidenceFileName: string | undefined;

  if (input.evidenceFile) {
    if (!input.submitterUid) {
      throw new Error(
        'Please sign in to attach a supporting file, or include your ownership proof and reference links in the text field.'
      );
    }
    const uploaded = await uploadCopyrightEvidence(input.evidenceFile, input.submitterUid, complaintId);
    evidenceFileURL = uploaded.url;
    evidenceFilePath = uploaded.path;
    evidenceFileName = uploaded.name;
  }

  const complaintPayload = stripUndefined({
    complaintId,
    submitterUid: input.submitterUid || undefined,
    fullName: parsed.data.fullName,
    email: parsed.data.email,
    representativeRole: parsed.data.representativeRole,
    originalWork: parsed.data.originalWork,
    disputedUrl: parsed.data.disputedUrl,
    linkedMovieId: linkedMovieId || undefined,
    ownershipProofText: parsed.data.ownershipProofText,
    evidenceFileURL,
    evidenceFilePath,
    evidenceFileName,
    details: parsed.data.details,
    declarationAccepted: true,
    status: 'Submitted' as CopyrightComplaintStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const statusPayload = {
    complaintId,
    status: 'Submitted' as CopyrightComplaintStatus,
    publicNote: 'Your copyright complaint has been logged and is awaiting review.',
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'copyrightComplaints', complaintId), complaintPayload);
    batch.set(doc(db, 'copyrightComplaintStatus', complaintId), statusPayload);
    await batch.commit();
    recordComplaintSubmitTime();
    return { complaintId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `copyrightComplaints/${complaintId}`);
  }
}

export async function lookupComplaintStatus(
  rawComplaintId: string
): Promise<CopyrightComplaintStatusLookup | null> {
  const cleaned = rawComplaintId.trim().toUpperCase();
  if (!cleaned || !isValidId(cleaned)) {
    throw new Error('Enter a valid Complaint ID (for example: CC-20261220-AB12CD).');
  }
  try {
    const snap = await getDoc(doc(db, 'copyrightComplaintStatus', cleaned));
    if (!snap.exists()) return null;
    return snap.data() as CopyrightComplaintStatusLookup;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `copyrightComplaintStatus/${cleaned}`);
  }
}

export async function logLegalAuditAction(entry: {
  actor: LegalActor;
  action: string;
  targetType: 'movie' | 'complaint' | 'settings';
  targetId?: string;
  details?: string;
}): Promise<void> {
  const id = makeLogId('legal');
  try {
    await setDoc(
      doc(db, 'legalAuditLogs', id),
      stripUndefined({
        actorUid: entry.actor.uid,
        actorEmail: (entry.actor.email || '').slice(0, 180),
        actorRole: (entry.actor.role || 'ADMIN').slice(0, 40),
        action: entry.action.slice(0, 120),
        targetType: entry.targetType,
        targetId: entry.targetId ? entry.targetId.slice(0, 128) : undefined,
        details: entry.details ? entry.details.slice(0, 800) : undefined,
        createdAt: serverTimestamp(),
      })
    );
  } catch {
    // Non-blocking fallback — adminLogs also records critical actions
  }
}

export async function fetchAllCopyrightComplaintsAdmin(): Promise<CopyrightComplaint[]> {
  try {
    const q = query(
      collection(db, 'copyrightComplaints'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as CopyrightComplaint),
      complaintId: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'copyrightComplaints');
  }
}

export async function fetchLegalAuditLogsAdmin(): Promise<LegalAuditLog[]> {
  try {
    const q = query(
      collection(db, 'legalAuditLogs'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as LegalAuditLog),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'legalAuditLogs');
  }
}

export async function updateComplaintAdmin(params: {
  complaint: CopyrightComplaint;
  status: CopyrightComplaintStatus;
  internalNotes: string;
  decisionSummary: string;
  linkedMovieId?: string;
  notifyComplainant?: boolean;
  actor: LegalActor;
}): Promise<void> {
  const { complaint, status, internalNotes, decisionSummary, linkedMovieId, notifyComplainant, actor } = params;
  if (!isValidId(complaint.complaintId)) {
    throw new Error('Invalid complaint identifier.');
  }

  const complaintUpdates: Record<string, unknown> = {
    status,
    internalNotes: internalNotes.trim().slice(0, 2000),
    decisionSummary: decisionSummary.trim().slice(0, 1000),
    actionBy: actor.uid,
    actionByEmail: (actor.email || '').slice(0, 180),
    actionAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (linkedMovieId !== undefined) {
    const sanitized = linkedMovieId.trim() ? sanitizeId(linkedMovieId.trim()) : '';
    complaintUpdates.linkedMovieId = sanitized;
  }

  if (notifyComplainant) {
    complaintUpdates.complainantNotifiedAt = serverTimestamp();
  }

  const publicNote =
    decisionSummary.trim().slice(0, 500) ||
    `Status updated to ${status}.`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'copyrightComplaints', complaint.complaintId), complaintUpdates);
    batch.set(
      doc(db, 'copyrightComplaintStatus', complaint.complaintId),
      {
        complaintId: complaint.complaintId,
        status,
        publicNote,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    if (notifyComplainant && complaint.submitterUid && isValidId(complaint.submitterUid)) {
      const notifId = makeLogId('ccn');
      batch.set(doc(db, 'notifications', notifId), {
        userId: complaint.submitterUid,
        title: `Copyright Complaint ${complaint.complaintId}: ${status}`,
        message: publicNote,
        type: 'copyright',
        targetUrl: '/copyright#track-status',
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();

    const details = `Complaint ${complaint.complaintId} -> ${status}${notifyComplainant ? ' (notified)' : ''}. ${decisionSummary.trim().slice(0, 300)}`;
    await Promise.all([
      logLegalAuditAction({
        actor,
        action: 'UPDATE_COMPLAINT_STATUS',
        targetType: 'complaint',
        targetId: complaint.complaintId,
        details,
      }),
      logSuperAdminAction({
        adminUid: actor.uid,
        adminEmail: actor.email || undefined,
        actorRole: actor.role,
        action: 'UPDATE_COPYRIGHT_COMPLAINT',
        targetType: 'copyrightComplaint',
        targetId: complaint.complaintId,
        details,
        result: 'success',
      }),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `copyrightComplaints/${complaint.complaintId}`);
  }
}

export async function updateMovieRightsAdmin(params: {
  movie: Movie;
  contentSource: string;
  originalSourceUrl: string;
  embedUrl: string;
  rightsStatus: ContentRightsStatus;
  authorizationEvidence: string;
  rightsNotes: string;
  availabilityStatus: ContentAvailabilityStatus;
  actor: LegalActor;
}): Promise<{ forcedUnpublished: boolean }> {
  const {
    movie,
    contentSource,
    originalSourceUrl,
    embedUrl,
    rightsStatus,
    authorizationEvidence,
    rightsNotes,
    availabilityStatus,
    actor,
  } = params;

  if (!isValidId(movie.id)) throw new Error('Invalid movie ID.');

  const isRestrictedStatus =
    rightsStatus === 'Unverified' || rightsStatus === 'Disputed' || rightsStatus === 'Removed';
  const effectiveAvailability: ContentAvailabilityStatus = isRestrictedStatus
    ? 'disabled'
    : availabilityStatus;
  const shouldForceDraft = isRestrictedStatus || effectiveAvailability === 'disabled';

  const updates: Record<string, unknown> = {
    contentSource: contentSource.trim().slice(0, 120),
    originalSourceUrl: originalSourceUrl.trim().slice(0, 500),
    embedUrl: embedUrl.trim().slice(0, 500),
    rightsStatus,
    authorizationEvidence: authorizationEvidence.trim().slice(0, 1000),
    rightsNotes: rightsNotes.trim().slice(0, 1000),
    availabilityStatus: effectiveAvailability,
    updatedAt: serverTimestamp(),
  };

  if (shouldForceDraft) {
    updates.status = 'draft';
    updates.disabledAt = serverTimestamp();
    updates.disabledBy = actor.uid;
    updates.disabledReason =
      rightsNotes.trim().slice(0, 400) ||
      `Marked ${rightsStatus} (${effectiveAvailability}) during rights review.`;
  }

  try {
    await updateDoc(doc(db, 'movies', movie.id), updates);

    const details = `Rights updated for "${movie.title}": ${rightsStatus}, availability=${effectiveAvailability}${shouldForceDraft ? ' (unpublished/draft)' : ''}.`;
    await Promise.all([
      logLegalAuditAction({
        actor,
        action: 'UPDATE_CONTENT_RIGHTS',
        targetType: 'movie',
        targetId: movie.id,
        details,
      }),
      logSuperAdminAction({
        adminUid: actor.uid,
        adminEmail: actor.email || undefined,
        actorRole: actor.role,
        action: 'UPDATE_CONTENT_RIGHTS',
        targetType: 'movie',
        targetId: movie.id,
        details,
        result: 'success',
      }),
    ]);

    return { forcedUnpublished: shouldForceDraft && movie.status === 'published' };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `movies/${movie.id}`);
  }
}

export async function emergencyDisableMovie(params: {
  movie: Pick<Movie, 'id' | 'title' | 'rightsStatus'>;
  reason: string;
  markAsRemoved?: boolean;
  actor: LegalActor;
}): Promise<void> {
  const { movie, reason, markAsRemoved, actor } = params;
  if (!isValidId(movie.id)) throw new Error('Invalid movie ID.');

  const nextRightsStatus: ContentRightsStatus = markAsRemoved
    ? 'Removed'
    : movie.rightsStatus === 'Removed'
      ? 'Removed'
      : 'Disputed';
  const cleanReason =
    reason.trim().slice(0, 400) || 'Disabled pending copyright/authorization review.';

  try {
    await updateDoc(doc(db, 'movies', movie.id), {
      status: 'draft',
      availabilityStatus: 'disabled',
      rightsStatus: nextRightsStatus,
      disabledAt: serverTimestamp(),
      disabledBy: actor.uid,
      disabledReason: cleanReason,
      updatedAt: serverTimestamp(),
    });

    const details = `EMERGENCY ${markAsRemoved ? 'REMOVAL' : 'DISABLE'} for "${movie.title}" (${nextRightsStatus}). Reason: ${cleanReason}`;
    await Promise.all([
      logLegalAuditAction({
        actor,
        action: markAsRemoved ? 'EMERGENCY_REMOVE_CONTENT' : 'EMERGENCY_DISABLE_CONTENT',
        targetType: 'movie',
        targetId: movie.id,
        details,
      }),
      logSuperAdminAction({
        adminUid: actor.uid,
        adminEmail: actor.email || undefined,
        actorRole: actor.role,
        action: markAsRemoved ? 'EMERGENCY_REMOVE_CONTENT' : 'EMERGENCY_DISABLE_CONTENT',
        targetType: 'movie',
        targetId: movie.id,
        details,
        result: 'success',
      }),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `movies/${movie.id}`);
  }
}

export async function restoreMovieAfterVerification(params: {
  movie: Pick<Movie, 'id' | 'title'>;
  rightsStatus: 'Licensed' | 'Authorized';
  authorizationEvidence: string;
  note?: string;
  publishImmediately?: boolean;
  actor: LegalActor;
}): Promise<void> {
  const { movie, rightsStatus, authorizationEvidence, note, publishImmediately = true, actor } = params;
  if (!isValidId(movie.id)) throw new Error('Invalid movie ID.');
  if (!authorizationEvidence.trim()) {
    throw new Error('Provide authorization or license evidence before restoring this content.');
  }

  try {
    await updateDoc(doc(db, 'movies', movie.id), {
      rightsStatus,
      availabilityStatus: 'active',
      authorizationEvidence: authorizationEvidence.trim().slice(0, 1000),
      rightsNotes: (note || `Restored after verification as ${rightsStatus}.`).trim().slice(0, 1000),
      status: publishImmediately ? 'published' : 'draft',
      updatedAt: serverTimestamp(),
    });

    const details = `Restored "${movie.title}" as ${rightsStatus} (published=${publishImmediately}).`;
    await Promise.all([
      logLegalAuditAction({
        actor,
        action: 'RESTORE_VERIFIED_CONTENT',
        targetType: 'movie',
        targetId: movie.id,
        details,
      }),
      logSuperAdminAction({
        adminUid: actor.uid,
        adminEmail: actor.email || undefined,
        actorRole: actor.role,
        action: 'RESTORE_VERIFIED_CONTENT',
        targetType: 'movie',
        targetId: movie.id,
        details,
        result: 'success',
      }),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `movies/${movie.id}`);
  }
}

export function buildComplainantMailtoUrl(params: {
  complaint: CopyrightComplaint;
  status: CopyrightComplaintStatus;
  decisionSummary?: string;
  copyrightEmail?: string;
}): string {
  const { complaint, status, decisionSummary, copyrightEmail } = params;
  const subject = encodeURIComponent(
    `OTT HUB Copyright Complaint ${complaint.complaintId} — Status: ${status}`
  );
  const bodyLines = [
    `Hello ${complaint.fullName},`,
    '',
    `This is an update regarding your copyright complaint (${complaint.complaintId}) concerning "${complaint.originalWork}".`,
    `Current Status: ${status}`,
    decisionSummary?.trim() ? `\nSummary:\n${decisionSummary.trim()}` : '',
    '',
    copyrightEmail ? `For further correspondence, reply to: ${copyrightEmail}` : '',
    '',
    'Regards,',
    'OTT HUB Copyright Review Team',
  ].filter(Boolean);
  const body = encodeURIComponent(bodyLines.join('\n'));
  return `mailto:${encodeURIComponent(complaint.email)}?subject=${subject}&body=${body}`;
}
