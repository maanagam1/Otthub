import { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Eye,
  PauseCircle,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteUserProfileDoc,
  getMillis,
  logSuperAdminAction,
  updateUserAccountStatus,
} from '../../services/admin';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { formatTimestamp } from '../../utils/format';
import { UserAvatar } from '../common/UserAvatar';
import { ConfirmDialog } from '../common/ConfirmDialog';
import type { AccountStatus, AdminRoleRecord, ContentReport, UserProfile } from '../../types';

interface AdminUsersTabProps {
  users: UserProfile[];
  adminRoles: AdminRoleRecord[];
  reports: ContentReport[];
  onRefresh: () => void;
}

const STATUS_STYLE: Record<AccountStatus, string> = {
  active: 'bg-emerald-500/15 text-emerald-300',
  suspended: 'bg-amber-500/15 text-amber-300',
  blocked: 'bg-[#E50914]/15 text-[#FCA5A5]',
  deleted: 'bg-white/10 text-[#8D8DA6]',
};

export function AdminUsersTab({ users, adminRoles, reports, onRefresh }: AdminUsersTabProps) {
  const { user: currentUser, adminRole, isSuperAdmin } = useAuth();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'last_login'>('newest');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [busy, setBusy] = useState(false);

  const roleMap = useMemo(() => {
    const map = new Map<string, AdminRoleRecord>();
    adminRoles.forEach((r) => map.set(r.uid, r));
    return map;
  }, [adminRoles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => {
        if (statusFilter !== 'all' && u.status !== statusFilter) return false;
        if (
          q &&
          !(u.fullName || '').toLowerCase().includes(q) &&
          !u.displayName.toLowerCase().includes(q) &&
          !u.email.toLowerCase().includes(q) &&
          !u.uid.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return (a.fullName || a.displayName).localeCompare(b.fullName || b.displayName);
        if (sortBy === 'last_login') return getMillis(b.lastLoginAt) - getMillis(a.lastLoginAt);
        return getMillis(b.createdAt) - getMillis(a.createdAt);
      });
  }, [users, search, statusFilter, sortBy]);

  const handleSetStatus = async (target: UserProfile, status: AccountStatus, reason = '') => {
    if (!currentUser) return;
    if (target.uid === currentUser.uid && status !== 'active') {
      showToast('Protected action', 'You cannot restrict your own active account.', 'error');
      return;
    }
    setBusy(true);
    try {
      await updateUserAccountStatus(target.uid, status, reason);
      await logSuperAdminAction({
        adminUid: currentUser.uid,
        adminEmail: currentUser.email || '',
        actorRole: adminRole || 'ADMIN',
        action: `User Status: ${status}`,
        targetType: 'user',
        targetId: target.uid,
        details: `${target.email} → ${status}${reason ? ` (${reason})` : ''}`,
      });
      onRefresh();
      setSelectedUser((prev) => (prev?.uid === target.uid ? { ...prev, status, statusReason: reason } : prev));
      setStatusReason('');
      showToast('Account updated', `${target.displayName} is now ${status}.`, 'success');
    } catch (err) {
      showToast('Update failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteUserDoc = async () => {
    if (!deleteTarget || !currentUser || !isSuperAdmin) return;
    setBusy(true);
    try {
      await deleteUserProfileDoc(deleteTarget.uid);
      await logSuperAdminAction({
        adminUid: currentUser.uid,
        adminEmail: currentUser.email || '',
        actorRole: adminRole || 'SUPER_ADMIN',
        action: 'Deleted User Profile',
        targetType: 'user',
        targetId: deleteTarget.uid,
        details: deleteTarget.email,
      });
      setDeleteTarget(null);
      setSelectedUser(null);
      onRefresh();
      showToast('User profile removed', 'Auth account deletion requires Firebase Console or Admin SDK.', 'info');
    } catch (err) {
      showToast('Delete failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const userReports = useMemo(() => {
    if (!selectedUser) return [];
    return reports.filter((r) => r.targetId === selectedUser.uid || r.reporterUid === selectedUser.uid);
  }, [reports, selectedUser]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-[#707089] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, or Firebase UID..."
            className="w-full rounded-lg bg-[#171724] border border-white/10 pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-[#8B5CF6]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | AccountStatus)}
          className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="blocked">Blocked</option>
          <option value="deleted">Deleted</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white"
        >
          <option value="newest">Sort: Newest</option>
          <option value="last_login">Sort: Last Login</option>
          <option value="name">Sort: Name</option>
        </select>
      </div>

      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/[0.03] text-[#8D8DA6] border-b border-white/[0.06]">
              <tr>
                <th className="py-3 px-4 font-medium">User</th>
                <th className="py-3 px-4 font-medium">Email</th>
                <th className="py-3 px-4 font-medium">User ID</th>
                <th className="py-3 px-4 font-medium">Created</th>
                <th className="py-3 px-4 font-medium">Last Login</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#8D8DA6]">No users found matching your filters.</td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const assigned = roleMap.get(u.uid);
                  return (
                    <tr key={u.uid} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar src={u.photoURL} name={u.displayName} size="xs" />
                          <span className="font-medium text-white truncate max-w-[140px]">{u.fullName || u.displayName}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#A1A1B5]">{u.email}</td>
                      <td className="py-3 px-4 text-[#707089] font-mono text-[11px]">{u.uid.slice(0, 10)}…</td>
                      <td className="py-3 px-4 text-[#8D8DA6] whitespace-nowrap">{formatTimestamp(u.createdAt)}</td>
                      <td className="py-3 px-4 text-[#8D8DA6] whitespace-nowrap">{u.lastLoginAt ? formatTimestamp(u.lastLoginAt) : '—'}</td>
                      <td className="py-3 px-4">
                        <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[11px] text-[#DDD6FE]">
                          {assigned && assigned.status === 'active' ? assigned.role : u.role}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize ${STATUS_STYLE[u.status] || STATUS_STYLE.active}`}>
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button type="button" onClick={() => setSelectedUser(u)} className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-white" title="View details">
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {u.status === 'active' ? (
                            <button type="button" disabled={busy} onClick={() => void handleSetStatus(u, 'suspended', 'Suspended by admin')} className="p-1.5 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-300" title="Suspend">
                              <PauseCircle className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <button type="button" disabled={busy} onClick={() => void handleSetStatus(u, 'active')} className="p-1.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300" title="Activate">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isSuperAdmin && u.uid !== currentUser?.uid && (
                            <button type="button" onClick={() => setDeleteTarget(u)} className="p-1.5 rounded bg-white/5 hover:bg-[#E50914]/20 text-[#FCA5A5]" title="Delete profile">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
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

      {/* User Detail Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#11111A] border border-white/10 p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <UserAvatar src={selectedUser.photoURL} name={selectedUser.displayName} size="md" />
                <div>
                  <h3 className="font-display text-lg font-bold text-white">{selectedUser.fullName || selectedUser.displayName}</h3>
                  <p className="text-xs text-[#A1A1B5]">{selectedUser.email}</p>
                  <p className="text-[11px] font-mono text-[#707089] mt-0.5">UID: {selectedUser.uid}</p>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedUser(null)} className="text-[#8D8DA6] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs rounded-xl bg-[#171724] border border-white/[0.06] p-3.5">
              <div><span className="text-[#707089]">Status</span><p className="text-white font-semibold capitalize mt-0.5">{selectedUser.status}</p></div>
              <div><span className="text-[#707089]">Created</span><p className="text-white mt-0.5">{formatTimestamp(selectedUser.createdAt)}</p></div>
              <div><span className="text-[#707089]">Last Login</span><p className="text-white mt-0.5">{selectedUser.lastLoginAt ? formatTimestamp(selectedUser.lastLoginAt) : 'Not recorded'}</p></div>
              <div><span className="text-[#707089]">Preferred Quality</span><p className="text-white mt-0.5">{selectedUser.preferredQuality || '720p'}</p></div>
            </div>

            {selectedUser.statusReason && (
              <p className="text-xs text-amber-300 bg-amber-500/10 rounded-lg px-3 py-2">
                Reason: {selectedUser.statusReason}
              </p>
            )}

            <div>
              <label className="block text-xs text-[#A1A1B5] mb-1">Status Action Reason (optional)</label>
              <input
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="e.g. Policy violation or resolved ticket"
                className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => void handleSetStatus(selectedUser, 'active', statusReason)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" /> Activate
              </button>
              <button type="button" disabled={busy} onClick={() => void handleSetStatus(selectedUser, 'suspended', statusReason)} className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 px-3 py-1.5 text-xs font-semibold text-amber-300">
                <PauseCircle className="h-3.5 w-3.5" /> Suspend
              </button>
              <button type="button" disabled={busy} onClick={() => void handleSetStatus(selectedUser, 'blocked', statusReason)} className="inline-flex items-center gap-1 rounded-lg bg-[#E50914]/20 hover:bg-[#E50914]/35 px-3 py-1.5 text-xs font-semibold text-[#FCA5A5]">
                <Ban className="h-3.5 w-3.5" /> Block
              </button>
            </div>

            {userReports.length > 0 && (
              <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                <p className="text-xs font-semibold text-white">Related Reports ({userReports.length})</p>
                {userReports.slice(0, 3).map((r) => (
                  <div key={r.id} className="text-[11px] text-[#A1A1B5] bg-[#171724] rounded-lg px-3 py-2">
                    <span className="uppercase text-[#FCA5A5] font-semibold mr-1.5">{r.category}</span>
                    {r.reason} ({r.status})
                  </div>
                ))}
              </div>
            )}

            <p className="text-[11px] text-[#707089]">
              Passwords, tokens, and private credentials are never exposed. Removing the Firestore profile does not delete Firebase Auth credentials—use the Firebase Console or an Admin SDK Cloud Function for full account erasure.
            </p>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete User Profile?"
        description={`Remove "${deleteTarget?.email}" profile document from Firestore? This is a Super Admin action.`}
        confirmLabel="Delete Profile"
        destructive
        busy={busy}
        onConfirm={() => void handleDeleteUserDoc()}
        onCancel={() => !busy && setDeleteTarget(null)}
      />
    </div>
  );
}
