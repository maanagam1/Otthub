import { useState } from 'react';
import { DatabaseBackup, ShieldCheck } from 'lucide-react';
import { createBackupRecord, logSuperAdminAction } from '../../services/admin';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID, formatFirestoreErrorMessage } from '../../lib/firebase';
import { formatTimestamp } from '../../utils/format';
import type { AdminLog, AnalyticsEvent, BackupRecord } from '../../types';

interface AdminSecurityBackupTabProps {
  backups: BackupRecord[];
  logs: AdminLog[];
  securityEvents: AnalyticsEvent[];
  onRefresh: () => void;
}

export function AdminSecurityBackupTab({
  backups,
  logs,
  securityEvents,
  onRefresh,
}: AdminSecurityBackupTabProps) {
  const { user, isSuperAdmin, adminRole } = useAuth();
  const { showToast } = useToast();

  const [scope, setScope] = useState<'firestore' | 'storage' | 'full'>('firestore');
  const [destination, setDestination] = useState(`gs://${FIREBASE_PROJECT_ID}-backups`);
  const [cadence, setCadence] = useState('Daily at 03:00 UTC');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const handleLogBackup = async (triggerType: 'scheduled_policy' | 'restore_request') => {
    if (!user || !isSuperAdmin) {
      showToast('Super Admin required', 'Only Super Admins can manage backup policies.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createBackupRecord({
        scope,
        triggerType,
        destination: destination.trim(),
        scheduleCadence: triggerType === 'scheduled_policy' ? cadence.trim() : undefined,
        status: triggerType === 'scheduled_policy' ? 'configured' : 'requested',
        notes: notes.trim(),
        actorUid: user.uid,
        actorEmail: user.email || '',
      });
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'SUPER_ADMIN',
        action: triggerType === 'scheduled_policy' ? 'Configured Backup Policy' : 'Requested Restore',
        targetType: 'backup',
        details: `${scope} → ${destination.trim()}`,
      });
      setNotes('');
      onRefresh();
      showToast(
        triggerType === 'scheduled_policy' ? 'Policy recorded' : 'Restore request logged',
        'Execute actual export/import in Google Cloud Console.',
        'success'
      );
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const securityActions = logs.filter((l) =>
    /role|login|block|suspend|settings|maintenance|backup|delete/i.test(l.action)
  );

  return (
    <div className="space-y-6">
      {/* Security Posture */}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold">
            <ShieldCheck className="h-4 w-4" /> Firestore RBAC Rules
          </div>
          <p className="text-xs text-[#A1A1B5]">
            Server-enforced multi-admin rules protect roles, settings, backups, and private user records.
          </p>
        </div>
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 space-y-1.5">
          <div className="text-sky-300 text-xs font-semibold">Two-Step Verification</div>
          <p className="text-xs text-[#A1A1B5]">
            Enforce 2FA on admin Google accounts in Google Workspace / Google Account Security settings.
          </p>
        </div>
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 space-y-1.5">
          <div className="text-[#C4B5FD] text-xs font-semibold">Sensitive Events</div>
          <p className="font-display text-2xl font-bold text-white tabular-nums">{securityActions.length + securityEvents.length}</p>
        </div>
      </div>

      {/* Backup Policy & Honest Export Guidance */}
      <div className="grid lg:grid-cols-[1.15fr_1fr] gap-6">
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <DatabaseBackup className="h-5 w-5 text-[#E50914]" />
            <h3 className="font-display text-base font-semibold text-white">Firestore & Storage Backup Manager</h3>
          </div>
          <p className="text-xs text-[#A1A1B5] leading-relaxed">
            Scheduled exports run through Google Cloud / Firebase infrastructure. Use this panel to record backup policies and track verified restore requests—backups are never marked completed until verified in Cloud Storage.
          </p>
          <div className="rounded-lg bg-[#171724] border border-white/[0.06] px-3.5 py-2.5 text-[11px] font-mono text-[#C4B5FD] break-all">
            gcloud firestore export {destination} --database={FIRESTORE_DATABASE_ID} --project={FIREBASE_PROJECT_ID}
          </div>

          {isSuperAdmin && (
            <div className="space-y-3 text-xs">
              <div className="grid sm:grid-cols-2 gap-3">
                <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white">
                  <option value="firestore">Firestore Database</option>
                  <option value="storage">Firebase Storage</option>
                  <option value="full">Full Backup</option>
                </select>
                <input value={cadence} onChange={(e) => setCadence(e.target.value)} placeholder="Schedule cadence" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" />
              </div>
              <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="GCS Bucket URI (gs://...)" className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 font-mono text-white" />
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes or restore instructions..." className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" />
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => void handleLogBackup('scheduled_policy')} className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2 font-semibold text-white">
                  Record Backup Policy
                </button>
                <button type="button" disabled={busy} onClick={() => void handleLogBackup('restore_request')} className="rounded-lg bg-white/10 hover:bg-white/15 px-4 py-2 font-semibold text-white">
                  Log Restore Request
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Backup History */}
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-6 space-y-3">
          <h3 className="font-display text-sm font-semibold text-white">Backup Policy & History ({backups.length})</h3>
          {backups.length === 0 ? (
            <p className="text-xs text-[#8D8DA6] py-8 text-center">No backup policies recorded yet.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {backups.slice(0, 10).map((b) => (
                <div key={b.id} className="rounded-xl bg-[#171724] px-3.5 py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white capitalize">{b.scope} · {b.triggerType.replace('_', ' ')}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 uppercase font-semibold">{b.status}</span>
                  </div>
                  <p className="text-[11px] text-[#8D8DA6] font-mono truncate">{b.destination || '—'}</p>
                  <p className="text-[11px] text-[#707089]">{formatTimestamp(b.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Security Event Feed */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] overflow-hidden">
        <div className="px-5 py-3 border-b border-white/[0.06]">
          <h3 className="font-display text-sm font-semibold text-white">Recent Sensitive Admin & Security Events</h3>
        </div>
        <div className="divide-y divide-white/[0.05]">
          {securityActions.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#8D8DA6]">No sensitive security events logged yet.</p>
          ) : (
            securityActions.slice(0, 15).map((l) => (
              <div key={l.id} className="px-5 py-3 flex items-start justify-between gap-4 text-xs">
                <div>
                  <p className="text-white font-semibold">{l.action}</p>
                  <p className="text-[#A1A1B5]">{l.details || l.targetType} · by {l.adminEmail || l.adminUid}</p>
                </div>
                <span className="text-[#707089] shrink-0">{formatTimestamp(l.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
