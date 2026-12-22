import { useState } from 'react';
import { Shield, Trash2, UserPlus } from 'lucide-react';
import {
  deleteAdminRole,
  logSuperAdminAction,
  upsertAdminRole,
} from '../../services/admin';
import { ADMIN_ROLE_META, ALL_ADMIN_ROLES } from '../../lib/permissions';
import { adminRoleSchema } from '../../lib/validation';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { ConfirmDialog } from '../common/ConfirmDialog';
import type { AdminAccountStatus, AdminRoleRecord, AdminRoleType, UserProfile } from '../../types';

interface AdminRolesTabProps {
  roles: AdminRoleRecord[];
  users: UserProfile[];
  onRefresh: () => void;
}

export function AdminRolesTab({ roles, users, onRefresh }: AdminRolesTabProps) {
  const { user, isSuperAdmin, adminRole } = useAuth();
  const { showToast } = useToast();

  const [selectedUid, setSelectedUid] = useState('');
  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<AdminRoleType>('CONTENT_MANAGER');
  const [status, setStatus] = useState<AdminAccountStatus>('active');
  const [notes, setNotes] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<AdminRoleRecord | null>(null);

  const pickExistingUser = (userId: string) => {
    setSelectedUid(userId);
    const match = users.find((u) => u.uid === userId);
    if (match) {
      setUid(match.uid);
      setEmail(match.email);
      setDisplayName(match.fullName || match.displayName);
      setEditing(roles.some((r) => r.uid === match.uid));
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isSuperAdmin) {
      showToast('Super Admin required', 'Only a verified Super Admin can manage admin roles.', 'error');
      return;
    }
    const parsed = adminRoleSchema.safeParse({ uid, email, displayName, role, status, notes });
    if (!parsed.success) {
      showToast('Invalid details', parsed.error.issues[0]?.message || 'Check fields.', 'error');
      return;
    }
    setBusy(true);
    try {
      const exists = roles.some((r) => r.uid === parsed.data.uid);
      await upsertAdminRole(parsed.data, user.uid, exists);
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'SUPER_ADMIN',
        action: exists ? 'Updated Admin Role' : 'Assigned Admin Role',
        targetType: 'adminRole',
        targetId: parsed.data.uid,
        details: `${parsed.data.email} → ${parsed.data.role} (${parsed.data.status})`,
      });
      setUid('');
      setEmail('');
      setDisplayName('');
      setNotes('');
      setSelectedUid('');
      setEditing(false);
      onRefresh();
      showToast('Role saved', `${parsed.data.email} assigned ${ADMIN_ROLE_META[parsed.data.role].label}.`, 'success');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget || !user || !isSuperAdmin) return;
    setBusy(true);
    try {
      await deleteAdminRole(revokeTarget.uid);
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'SUPER_ADMIN',
        action: 'Revoked Admin Access',
        targetType: 'adminRole',
        targetId: revokeTarget.uid,
        details: `${revokeTarget.email} (${revokeTarget.role})`,
      });
      setRevokeTarget(null);
      onRefresh();
      showToast('Access revoked', revokeTarget.email, 'info');
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Role Matrix */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {ALL_ADMIN_ROLES.map((r) => {
          const meta = ADMIN_ROLE_META[r];
          return (
            <div key={r} className="rounded-xl bg-[#11111A] border border-white/[0.06] p-4 space-y-1.5">
              <span className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wider ${meta.badgeClass}`}>
                {meta.shortLabel}
              </span>
              <p className="text-xs text-[#A1A1B5] leading-relaxed">{meta.description}</p>
            </div>
          );
        })}
      </div>

      {/* Assign Role Form */}
      {isSuperAdmin ? (
        <form onSubmit={(e) => void handleSaveRole(e)} className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#E50914]" />
            <h3 className="font-display text-base font-semibold text-white">{editing ? 'Update Admin Role' : 'Assign New Admin Role'}</h3>
          </div>
          <select value={selectedUid} onChange={(e) => pickExistingUser(e.target.value)} className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
            <option value="">Pick an existing registered user (optional)...</option>
            {users.map((u) => (
              <option key={u.uid} value={u.uid}>{u.fullName || u.displayName} — {u.email}</option>
            ))}
          </select>
          <div className="grid sm:grid-cols-3 gap-3">
            <input value={uid} onChange={(e) => setUid(e.target.value)} required placeholder="Firebase UID *" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs font-mono text-white" />
            <input value={email} onChange={(e) => setEmail(e.target.value)} required type="email" placeholder="Admin email *" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required placeholder="Display name *" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <select value={role} onChange={(e) => setRole(e.target.value as AdminRoleType)} className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
              {ALL_ADMIN_ROLES.map((r) => (
                <option key={r} value={r}>{ADMIN_ROLE_META[r].label}</option>
              ))}
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value as AdminAccountStatus)} className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="revoked">Revoked</option>
            </select>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
          </div>
          <button type="submit" disabled={busy} className="rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-5 py-2 text-xs font-semibold text-white disabled:opacity-60">
            Save Admin Role
          </button>
        </form>
      ) : (
        <div className="rounded-xl bg-[#11111A] border border-amber-500/20 px-4 py-3 text-xs text-amber-200">
          Role creation, modification, and revocation are strictly restricted to Super Admins.
        </div>
      )}

      {/* Active Admin Directory */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] overflow-hidden">
        <div className="px-5 py-3 border-b border-white/[0.06] flex items-center gap-2">
          <Shield className="h-4 w-4 text-[#8B5CF6]" />
          <h3 className="font-display text-sm font-semibold text-white">Assigned Admin Accounts ({roles.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/[0.03] text-[#8D8DA6]">
              <tr>
                <th className="py-3 px-4">Admin</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {roles.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#8D8DA6]">
                    No delegated admins assigned yet. Primary bootstrap Super Admin remains active via verified email.
                  </td>
                </tr>
              ) : (
                roles.map((r) => (
                  <tr key={r.uid}>
                    <td className="py-3 px-4 text-white font-medium">{r.displayName}</td>
                    <td className="py-3 px-4 text-[#A1A1B5]">{r.email}</td>
                    <td className="py-3 px-4">
                      <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${ADMIN_ROLE_META[r.role]?.badgeClass || ''}`}>
                        {ADMIN_ROLE_META[r.role]?.shortLabel || r.role}
                      </span>
                    </td>
                    <td className="py-3 px-4 capitalize text-white">{r.status}</td>
                    <td className="py-3 px-4 text-right">
                      {isSuperAdmin && r.role !== 'SUPER_ADMIN' && (
                        <button type="button" onClick={() => setRevokeTarget(r)} className="p-1.5 rounded bg-white/5 hover:bg-[#E50914]/20 text-[#FCA5A5]" title="Revoke access">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke Admin Access?"
        description={`Remove "${revokeTarget?.email}" from the adminRoles collection?`}
        confirmLabel="Revoke Access"
        destructive
        busy={busy}
        onConfirm={() => void handleRevoke()}
        onCancel={() => !busy && setRevokeTarget(null)}
      />
    </div>
  );
}
