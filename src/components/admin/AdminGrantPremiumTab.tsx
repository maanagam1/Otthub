import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Gift,
  Search,
  ShieldCheck,
  Ban,
  CalendarPlus,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_PREMIUM_PLAN,
  GRANT_DURATION_PRESETS_DAYS,
  formatShortDate,
  grantFreePremiumAdmin,
  manageMembershipAdmin,
  resolveEntitlement,
} from '../../services/monetization';
import { grantPremiumSchema } from '../../lib/validation';
import type { MembershipPlan, UserMembership, UserProfile } from '../../types';

interface Props {
  users: UserProfile[];
  plans: MembershipPlan[];
  memberships: UserMembership[];
  actor: { uid: string; email?: string; role?: string };
  onRefresh: () => void;
}

export function AdminGrantPremiumTab({ users, plans, memberships, actor, onRefresh }: Props) {
  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [planId, setPlanId] = useState(plans[0]?.id || DEFAULT_PREMIUM_PLAN.id);
  const [durationDays, setDurationDays] = useState(30);
  const [reason, setReason] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const matchingUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users.slice(0, 12);
    return users
      .filter(
        (u) =>
          (u.displayName || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [users, search]);

  const userMap = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users]);
  const selectedPlan = plans.find((p) => p.id === planId) || plans[0] || DEFAULT_PREMIUM_PLAN;

  const handleGrant = async () => {
    setMsg(null);
    const check = grantPremiumSchema.safeParse({
      userId: selectedUserId,
      planId: selectedPlan.id,
      durationDays: Number(durationDays),
      reason,
      adminNote,
    });
    if (!check.success) {
      setMsg({ type: 'err', text: check.error.issues[0]?.message || 'Check grant details.' });
      return;
    }

    setBusy(true);
    try {
      const expiry = await grantFreePremiumAdmin({
        userId: check.data.userId,
        plan: selectedPlan,
        durationDays: check.data.durationDays,
        reason: check.data.reason,
        adminNote: check.data.adminNote,
        actor,
      });
      setReason('');
      setAdminNote('');
      setMsg({
        type: 'ok',
        text: `Granted free ${selectedPlan.name} (ADMIN_GRANT · ₹0) until ${expiry.toLocaleDateString('en-IN')}.`,
      });
      onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Grant failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleManage = async (userId: string, action: 'extend' | 'suspend' | 'revoke') => {
    setMsg(null);
    setBusy(true);
    try {
      await manageMembershipAdmin({
        userId,
        action,
        extendDays: action === 'extend' ? 30 : undefined,
        actor,
      });
      setMsg({ type: 'ok', text: `Membership updated (${action}).` });
      onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
          <Gift className="h-5 w-5 text-[#C4B5FD]" /> Grant Free Premium & Manage Memberships
        </h2>
        <p className="text-xs text-[#9A9AB2] mt-0.5">
          Complimentary grants record source = ADMIN_GRANT and paymentAmount = ₹0. They bypass Free Preview limits and are NEVER counted as paid revenue.
        </p>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2 ${
            msg.type === 'ok'
              ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
              : 'bg-[#E50914]/15 border-[#E50914]/35 text-[#FCA5A5]'
          }`}
        >
          {msg.type === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Grant Form */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.08] p-6 space-y-5">
        <div className="relative">
          <Search className="h-4 w-4 text-[#8D8DA6] absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user by name, email, or Firebase UID…"
            className="w-full rounded-xl bg-[#0B0B13] border border-white/10 pl-10 pr-4 py-2.5 text-sm text-white outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[200px] overflow-y-auto pr-1">
          {matchingUsers.map((u) => {
            const active = selectedUserId === u.uid;
            return (
              <button
                key={u.uid}
                type="button"
                onClick={() => setSelectedUserId(u.uid)}
                className={`text-left rounded-xl border px-3 py-2.5 transition-colors ${
                  active
                    ? 'bg-[#8B5CF6]/20 border-[#8B5CF6] text-white'
                    : 'bg-[#0B0B13] border-white/[0.07] text-[#C4C4D8] hover:border-white/25'
                }`}
              >
                <p className="text-xs font-semibold truncate">{u.displayName || 'User'}</p>
                <p className="text-[11px] text-[#8D8DA6] truncate">{u.email || u.uid}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Membership Plan</span>
            <select
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Custom Duration (Days)</span>
            <input
              type="number"
              min="1"
              max="3650"
              value={durationDays}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none tabular-nums"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {GRANT_DURATION_PRESETS_DAYS.map((preset) => (
            <button
              key={preset.days}
              type="button"
              onClick={() => setDurationDays(preset.days)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                durationDays === preset.days
                  ? 'bg-[#8B5CF6] border-[#8B5CF6] text-white'
                  : 'bg-[#0B0B13] border-white/10 text-[#C4C4D8] hover:border-white/25'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Reason for Grant *</span>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Giveaway winner, beta tester, VIP partner"
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Admin Note (Optional)</span>
            <input
              type="text"
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Internal reference note"
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none"
            />
          </label>
        </div>

        <button
          type="button"
          disabled={busy || !selectedUserId}
          onClick={() => void handleGrant()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white"
        >
          <Gift className="h-4 w-4" />
          {busy ? 'Granting…' : `Grant Free Premium (${durationDays} Days · ₹0)`}
        </button>
      </div>

      {/* Existing Memberships Table */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" /> All Membership Records ({memberships.length})
          </h3>
        </div>
        {memberships.length === 0 ? (
          <p className="p-6 text-xs text-[#8D8DA6]">No membership records yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[760px]">
              <thead>
                <tr className="border-b border-white/10 text-[#8D8DA6] bg-[#0D0D16]">
                  <th className="py-3 px-4 font-medium">User</th>
                  <th className="py-3 px-4 font-medium">Source</th>
                  <th className="py-3 px-4 font-medium">Amount</th>
                  <th className="py-3 px-4 font-medium">Expiry</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {memberships.map((m) => {
                  const u = userMap.get(m.userId);
                  const ent = resolveEntitlement(m);
                  return (
                    <tr key={m.userId} className="text-[#D4D4E4]">
                      <td className="py-3 px-4">
                        <p className="font-medium text-white">{u?.displayName || m.userId}</p>
                        <p className="text-[11px] text-[#8D8DA6]">{u?.email || m.grantReason || ''}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            m.source === 'ADMIN_GRANT'
                              ? 'bg-[#8B5CF6]/20 text-[#DDD6FE]'
                              : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {m.source === 'ADMIN_GRANT' ? 'ADMIN_GRANT' : 'PAID_UPI'}
                        </span>
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        {m.source === 'ADMIN_GRANT' ? '₹0' : `${m.currency === 'INR' ? '₹' : `${m.currency} `}${m.paymentAmount}`}
                      </td>
                      <td className="py-3 px-4">
                        {formatShortDate(m.expiryDate)}
                        {ent.isPremiumActive && (
                          <span className="block text-[11px] text-emerald-300">{ent.remainingDays}d left</span>
                        )}
                      </td>
                      <td className="py-3 px-4 capitalize">{m.status}</td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleManage(m.userId, 'extend')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300"
                        >
                          <CalendarPlus className="h-3 w-3" /> +30d
                        </button>
                        {m.status === 'active' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleManage(m.userId, 'suspend')}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300"
                          >
                            <Ban className="h-3 w-3" /> Suspend
                          </button>
                        )}
                        {m.status !== 'revoked' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleManage(m.userId, 'revoke')}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#E50914]/15 hover:bg-[#E50914]/25 px-2.5 py-1.5 text-[11px] font-semibold text-[#FCA5A5]"
                          >
                            <XCircle className="h-3 w-3" /> Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
