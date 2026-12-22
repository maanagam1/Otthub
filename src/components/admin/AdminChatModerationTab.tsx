import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Eye,
  Lock,
  MessageSquare,
  RefreshCw,
  Save,
  ScrollText,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import {
  saveChatSettings,
  setUserChatSuspension,
  toMillis,
  updateUserReportAdmin,
} from '../../services/chat';
import { UserAvatar } from '../common/UserAvatar';
import type {
  ChatModerationLog,
  ChatSettings,
  PublicProfile,
  UserProfile,
  UserReport,
  UserReportStatus,
} from '../../types';

interface Props {
  settings: ChatSettings;
  reports: UserReport[];
  moderationLogs: ChatModerationLog[];
  users: UserProfile[];
  canEditSettings: boolean;
  actor: { uid: string; email: string; role: string };
  onRefresh: () => void;
}

type SubTab = 'reports' | 'settings' | 'access' | 'logs';

const REPORT_BADGE: Record<UserReportStatus, string> = {
  pending: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  reviewing: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  resolved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  dismissed: 'bg-white/10 text-[#C4C4D8] border-white/20',
};

function formatTime(ts: unknown): string {
  const ms = toMillis(ts);
  if (!ms) return '—';
  return new Date(ms).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminChatModerationTab({
  settings,
  reports,
  moderationLogs,
  users,
  canEditSettings,
  actor,
  onRefresh,
}: Props) {
  const [subTab, setSubTab] = useState<SubTab>('reports');
  const [reportFilter, setReportFilter] = useState<'all' | UserReportStatus>('all');
  const [selectedReport, setSelectedReport] = useState<UserReport | null>(null);
  const [adminNote, setAdminNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Settings form state
  const [enabled, setEnabled] = useState(settings.enabled);
  const [allowMovieSharing, setAllowMovieSharing] = useState(settings.allowMovieSharing);
  const [maxMessageLength, setMaxMessageLength] = useState(settings.maxMessageLength);
  const [cooldownSeconds, setCooldownSeconds] = useState(settings.cooldownSeconds);
  const [maxMessagesPerMinute, setMaxMessagesPerMinute] = useState(settings.maxMessagesPerMinute);

  useEffect(() => {
    setEnabled(settings.enabled);
    setAllowMovieSharing(settings.allowMovieSharing);
    setMaxMessageLength(settings.maxMessageLength);
    setCooldownSeconds(settings.cooldownSeconds);
    setMaxMessagesPerMinute(settings.maxMessagesPerMinute);
  }, [settings]);

  // Public profiles list for User Chat Access tab (works for Moderators too)
  const [publicProfiles, setPublicProfiles] = useState<PublicProfile[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [accessSearch, setAccessSearch] = useState('');
  const [suspendTarget, setSuspendTarget] = useState<{
    uid: string;
    name: string;
    currentlyDisabled: boolean;
  } | null>(null);
  const [suspendReason, setSuspendReason] = useState('');

  const loadPublicProfiles = async () => {
    setProfilesLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'publicProfiles'), limit(120)));
      const list = snap.docs
        .map((d) => d.data() as PublicProfile)
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
      setPublicProfiles(list);
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load chat profiles.',
      });
    } finally {
      setProfilesLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === 'access' && publicProfiles.length === 0) {
      void loadPublicProfiles();
    }
  }, [subTab]);

  const userMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    users.forEach((u) => map.set(u.uid, u));
    return map;
  }, [users]);

  const counts = useMemo(
    () => ({
      totalReports: reports.length,
      pending: reports.filter((r) => r.status === 'pending' || r.status === 'reviewing').length,
      resolved: reports.filter((r) => r.status === 'resolved').length,
      suspendedChat: publicProfiles.filter((p) => p.chatDisabled || p.status === 'suspended').length,
    }),
    [reports, publicProfiles]
  );

  const filteredReports = useMemo(
    () => (reportFilter === 'all' ? reports : reports.filter((r) => r.status === reportFilter)),
    [reports, reportFilter]
  );

  const filteredProfiles = useMemo(() => {
    const q = accessSearch.trim().toLowerCase();
    if (!q) return publicProfiles;
    return publicProfiles.filter(
      (p) =>
        p.displayNameLower.includes(q) ||
        p.usernameLower.includes(q) ||
        p.uid.toLowerCase().includes(q)
    );
  }, [publicProfiles, accessSearch]);

  const handleSaveSettings = async () => {
    if (!canEditSettings) return;
    setBusy(true);
    setMsg(null);
    try {
      await saveChatSettings(
        {
          enabled,
          allowMovieSharing,
          maxMessageLength: Number(maxMessageLength) || 1000,
          cooldownSeconds: Number(cooldownSeconds) || 0,
          maxMessagesPerMinute: Number(maxMessagesPerMinute) || 30,
        },
        actor
      );
      setMsg({ type: 'ok', text: 'Global chat settings and rate limits saved.' });
      onRefresh();
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save chat settings.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateReport = async (status: UserReportStatus) => {
    if (!selectedReport) return;
    setBusy(true);
    setMsg(null);
    try {
      await updateUserReportAdmin({
        reportId: selectedReport.reportId,
        status,
        adminNote,
        actor,
        reportedUserId: selectedReport.reportedUserId,
      });
      setMsg({ type: 'ok', text: `Report marked as ${status}.` });
      setSelectedReport(null);
      setAdminNote('');
      onRefresh();
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update report.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSuspension = async () => {
    if (!suspendTarget) return;
    const cleanReason = suspendReason.trim();
    if (!cleanReason) {
      setMsg({ type: 'err', text: 'Please provide a reason for the moderation action.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const nextSuspend = !suspendTarget.currentlyDisabled;
      await setUserChatSuspension({
        targetUserId: suspendTarget.uid,
        suspend: nextSuspend,
        reason: cleanReason,
        actor,
      });
      setMsg({
        type: 'ok',
        text: nextSuspend
          ? `Suspended chat access for ${suspendTarget.name}.`
          : `Restored chat access for ${suspendTarget.name}.`,
      });
      setSuspendTarget(null);
      setSuspendReason('');
      await loadPublicProfiles();
      onRefresh();
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update chat access.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-[#E50914]" /> Chat & Moderation Control
          </h2>
          <p className="text-xs text-[#9A9AB2] mt-0.5">
            Manage global chat availability, anti-spam rate limits, reported user snippets, chat suspensions, and audit logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            onRefresh();
            if (subTab === 'access') void loadPublicProfiles();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-3 py-1.5 text-xs font-medium text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[#11111A] border border-white/[0.08] p-4">
          <p className="text-[11px] text-[#8D8DA6]">Chat Status</p>
          <p
            className={`font-display text-lg font-bold mt-1 ${
              settings.enabled ? 'text-emerald-300' : 'text-[#FCA5A5]'
            }`}
          >
            {settings.enabled ? 'Enabled' : 'Disabled'}
          </p>
        </div>
        <div className="rounded-xl bg-[#11111A] border border-amber-500/25 p-4">
          <p className="text-[11px] text-amber-300">Open Reports</p>
          <p className="font-display text-xl font-bold text-white mt-1 tabular-nums">
            {counts.pending}
          </p>
        </div>
        <div className="rounded-xl bg-[#11111A] border border-emerald-500/25 p-4">
          <p className="text-[11px] text-emerald-300">Resolved Reports</p>
          <p className="font-display text-xl font-bold text-white mt-1 tabular-nums">
            {counts.resolved}
          </p>
        </div>
        <div className="rounded-xl bg-[#11111A] border border-white/[0.08] p-4">
          <p className="text-[11px] text-[#8D8DA6]">Rate Limit</p>
          <p className="font-display text-lg font-bold text-white mt-1 tabular-nums">
            {settings.maxMessagesPerMinute}/min · {settings.cooldownSeconds}s
          </p>
        </div>
      </div>

      {/* Privacy Guarantee Notice */}
      <div className="rounded-xl bg-[#11111A] border border-[#8B5CF6]/30 px-4 py-3 flex items-start gap-2.5 text-xs text-[#D4D4E4]">
        <Lock className="h-4 w-4 text-[#A78BFA] shrink-0 mt-0.5" />
        <p>
          <span className="font-semibold text-white">Participant Privacy Enforced:</span>{' '}
          Firestore rules restrict private conversations and messages strictly to participants. Admins and moderators only review the specific message snippet attached to a user report.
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
          {msg.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span className="flex-1">{msg.text}</span>
          <button type="button" onClick={() => setMsg(null)} className="opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3">
        {[
          { id: 'reports' as const, label: 'Reported Users', icon: ShieldAlert, count: counts.pending },
          { id: 'settings' as const, label: 'Settings & Limits', icon: Settings2, count: 0 },
          { id: 'access' as const, label: 'User Chat Access', icon: Users, count: counts.suspendedChat },
          { id: 'logs' as const, label: 'Audit Logs', icon: ScrollText, count: 0 },
        ].map(({ id, label, icon: Icon, count }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              subTab === id
                ? 'bg-[#E50914] text-white'
                : 'bg-[#11111A] border border-white/[0.08] text-[#B4B4C8] hover:text-white hover:border-white/20'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
            {count > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                  subTab === id ? 'bg-black/30 text-white' : 'bg-[#E50914]/20 text-[#FCA5A5]'
                }`}
              >
                {count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* REPORTS SUB-TAB */}
      {subTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['all', 'pending', 'reviewing', 'resolved', 'dismissed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setReportFilter(st)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  reportFilter === st
                    ? 'bg-white text-black border-white'
                    : 'bg-[#11111A] border-white/10 text-[#C4C4D8] hover:border-white/25'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-[#11111A] border border-white/[0.08] overflow-hidden">
            {filteredReports.length === 0 ? (
              <p className="p-6 text-xs text-[#8D8DA6]">No chat or user reports match this filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[760px]">
                  <thead>
                    <tr className="border-b border-white/10 text-[#8D8DA6] bg-[#0D0D16]">
                      <th className="py-3 px-4 font-medium">Reported User</th>
                      <th className="py-3 px-4 font-medium">Category</th>
                      <th className="py-3 px-4 font-medium">Snippet / Reason</th>
                      <th className="py-3 px-4 font-medium">Submitted</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {filteredReports.map((rpt) => (
                      <tr key={rpt.reportId} className="text-[#D4D4E4] hover:bg-white/[0.02]">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-white">
                            {rpt.reportedDisplayName || userMap.get(rpt.reportedUserId)?.displayName || 'User'}
                          </p>
                          <p className="text-[11px] font-mono text-[#8D8DA6] truncate max-w-[160px]">
                            {rpt.reportedUserId}
                          </p>
                        </td>
                        <td className="py-3 px-4 capitalize text-[#C4B5FD] font-medium">
                          {rpt.category}
                        </td>
                        <td className="py-3 px-4 max-w-[280px]">
                          {rpt.reportedMessageSnippet && (
                            <p className="text-[11px] text-amber-200/90 italic truncate">
                              “{rpt.reportedMessageSnippet}”
                            </p>
                          )}
                          <p className="text-[11px] text-[#9A9AB2] truncate">{rpt.reason}</p>
                        </td>
                        <td className="py-3 px-4 text-[#A1A1B5] whitespace-nowrap">
                          {formatTime(rpt.createdAt)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold capitalize ${REPORT_BADGE[rpt.status]}`}
                          >
                            {rpt.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReport(rpt);
                              setAdminNote(rpt.adminNote || '');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-white"
                          >
                            <Eye className="h-3.5 w-3.5" /> Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SETTINGS SUB-TAB */}
      {subTab === 'settings' && (
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.08] p-5 sm:p-6 space-y-6 max-w-2xl">
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-white">Global Chat Configuration</h3>
            <p className="text-xs text-[#8D8DA6]">
              Changes apply immediately at both the client and Firestore Security Rules layer.
            </p>
          </div>

          {!canEditSettings && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 text-xs text-amber-200">
              View-only mode: Only Admin or Super Admin roles can modify global chat settings.
            </div>
          )}

          <div className="space-y-4">
            <label className="flex items-center justify-between gap-4 rounded-xl bg-[#0B0B13] border border-white/[0.07] p-4 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-white">Enable User-to-User Chat</p>
                <p className="text-[11px] text-[#8D8DA6] mt-0.5">
                  When disabled, no new conversations or messages can be sent across OTT HUB.
                </p>
              </div>
              <input
                type="checkbox"
                checked={enabled}
                disabled={!canEditSettings}
                onChange={(e) => setEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#E50914]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-xl bg-[#0B0B13] border border-white/[0.07] p-4 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-white">Allow Movie & Series Sharing in Chat</p>
                <p className="text-[11px] text-[#8D8DA6] mt-0.5">
                  Controls rich catalog cards inside private chats. WhatsApp/Copy Link remain unaffected.
                </p>
              </div>
              <input
                type="checkbox"
                checked={allowMovieSharing}
                disabled={!canEditSettings}
                onChange={(e) => setAllowMovieSharing(e.target.checked)}
                className="h-4 w-4 accent-[#E50914]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#D4D4E4]">Max Message Length</span>
                <input
                  type="number"
                  min={100}
                  max={2000}
                  value={maxMessageLength}
                  disabled={!canEditSettings}
                  onChange={(e) => setMaxMessageLength(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3 py-2 text-xs text-white focus:border-[#E50914] outline-none disabled:opacity-60"
                />
                <span className="text-[10px] text-[#707089]">100 – 2000 chars</span>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#D4D4E4]">Cooldown (Seconds)</span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={cooldownSeconds}
                  disabled={!canEditSettings}
                  onChange={(e) => setCooldownSeconds(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3 py-2 text-xs text-white focus:border-[#E50914] outline-none disabled:opacity-60"
                />
                <span className="text-[10px] text-[#707089]">0 – 60s between msgs</span>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#D4D4E4]">Max Msgs / Minute</span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={maxMessagesPerMinute}
                  disabled={!canEditSettings}
                  onChange={(e) => setMaxMessagesPerMinute(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3 py-2 text-xs text-white focus:border-[#E50914] outline-none disabled:opacity-60"
                />
                <span className="text-[10px] text-[#707089]">5 – 120 msgs/min</span>
              </label>
            </div>
          </div>

          <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between gap-3">
            <p className="text-[11px] text-[#707089]">
              {settings.updatedAt ? `Last saved: ${formatTime(settings.updatedAt)}` : 'Using default settings'}
            </p>
            <button
              type="button"
              disabled={!canEditSettings || busy}
              onClick={() => void handleSaveSettings()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#E50914] hover:bg-[#F4111D] disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              <Save className="h-3.5 w-3.5" />
              {busy ? 'Saving…' : 'Save Chat Settings'}
            </button>
          </div>
        </div>
      )}

      {/* USER CHAT ACCESS SUB-TAB */}
      {subTab === 'access' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="h-4 w-4 text-[#707089] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={accessSearch}
              onChange={(e) => setAccessSearch(e.target.value)}
              placeholder="Search by display name, @username, or UID..."
              className="w-full rounded-xl bg-[#11111A] border border-white/[0.08] pl-9 pr-3 py-2 text-xs text-white placeholder:text-[#666680] outline-none focus:border-[#E50914]"
            />
          </div>

          <div className="rounded-2xl bg-[#11111A] border border-white/[0.08] overflow-hidden">
            {profilesLoading ? (
              <p className="p-6 text-xs text-[#8D8DA6]">Loading chat profiles…</p>
            ) : filteredProfiles.length === 0 ? (
              <p className="p-6 text-xs text-[#8D8DA6]">No public chat profiles found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[640px]">
                  <thead>
                    <tr className="border-b border-white/10 text-[#8D8DA6] bg-[#0D0D16]">
                      <th className="py-3 px-4 font-medium">User</th>
                      <th className="py-3 px-4 font-medium">UID</th>
                      <th className="py-3 px-4 font-medium">Chat Access</th>
                      <th className="py-3 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {filteredProfiles.map((p) => {
                      const isDisabled = Boolean(p.chatDisabled) || p.status === 'suspended';
                      return (
                        <tr key={p.uid} className="text-[#D4D4E4] hover:bg-white/[0.02]">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <UserAvatar src={p.photoURL || ''} name={p.displayName} size="sm" />
                              <div>
                                <p className="font-semibold text-white">{p.displayName}</p>
                                <p className="text-[11px] text-[#8D8DA6]">@{p.username}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-[#9A9AB2]">{p.uid}</td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                                isDisabled
                                  ? 'bg-[#E50914]/15 text-[#FCA5A5] border-[#E50914]/35'
                                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                              }`}
                            >
                              {isDisabled ? <Ban className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
                              {isDisabled ? 'Suspended' : 'Active'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSuspendTarget({
                                  uid: p.uid,
                                  name: p.displayName,
                                  currentlyDisabled: isDisabled,
                                });
                                setSuspendReason('');
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold ${
                                isDisabled
                                  ? 'bg-emerald-600/85 hover:bg-emerald-600 text-white'
                                  : 'bg-[#E50914]/90 hover:bg-[#E50914] text-white'
                              }`}
                            >
                              {isDisabled ? (
                                <>
                                  <UserCheck className="h-3.5 w-3.5" /> Restore Chat
                                </>
                              ) : (
                                <>
                                  <Ban className="h-3.5 w-3.5" /> Suspend Chat
                                </>
                              )}
                            </button>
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
      )}

      {/* AUDIT LOGS SUB-TAB */}
      {subTab === 'logs' && (
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.08] overflow-hidden">
          {moderationLogs.length === 0 ? (
            <p className="p-6 text-xs text-[#8D8DA6]">No chat moderation actions recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[780px]">
                <thead>
                  <tr className="border-b border-white/10 text-[#8D8DA6] bg-[#0D0D16]">
                    <th className="py-3 px-4 font-medium">Action</th>
                    <th className="py-3 px-4 font-medium">Actor</th>
                    <th className="py-3 px-4 font-medium">Target User / ID</th>
                    <th className="py-3 px-4 font-medium">Reason / Details</th>
                    <th className="py-3 px-4 font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {moderationLogs.map((log) => (
                    <tr key={log.id} className="text-[#D4D4E4] hover:bg-white/[0.02]">
                      <td className="py-3 px-4 font-semibold text-white">{log.action}</td>
                      <td className="py-3 px-4">
                        <p className="text-[#E5E5F0]">{log.actorEmail || log.actorUid}</p>
                        <p className="text-[10px] text-[#8D8DA6] uppercase">{log.actorRole || 'ADMIN'}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[#A1A1B5]">
                        {log.targetUserId || log.targetId || '—'}
                      </td>
                      <td className="py-3 px-4 max-w-[280px]">
                        <p className="text-[11px] text-[#C4C4D8] break-words">
                          {log.reason || log.details || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[#A1A1B5] whitespace-nowrap">
                        {formatTime(log.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Report Review Modal */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#11111A] border border-white/15 p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">Review User Report</h3>
                <p className="text-[11px] font-mono text-[#8D8DA6] mt-0.5">{selectedReport.reportId}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="rounded-lg p-1.5 text-[#A1A1B5] hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#0B0B13] border border-white/[0.06] p-3">
                <p className="text-[#8D8DA6]">Reported User</p>
                <p className="text-white font-semibold mt-0.5">
                  {selectedReport.reportedDisplayName || 'User'}
                </p>
                <p className="text-[10px] font-mono text-[#8D8DA6] break-all mt-0.5">
                  {selectedReport.reportedUserId}
                </p>
              </div>
              <div className="rounded-xl bg-[#0B0B13] border border-white/[0.06] p-3">
                <p className="text-[#8D8DA6]">Reporter UID</p>
                <p className="text-[11px] font-mono text-[#D4D4E4] break-all mt-0.5">
                  {selectedReport.reporterUid}
                </p>
                <p className="text-[10px] text-[#C4B5FD] capitalize mt-1">{selectedReport.category}</p>
              </div>
            </div>

            {selectedReport.reportedMessageSnippet && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs space-y-1">
                <p className="text-[10px] uppercase tracking-wider font-semibold text-amber-300">
                  Reported Message Snippet
                </p>
                <p className="text-amber-100 whitespace-pre-wrap break-words">
                  “{selectedReport.reportedMessageSnippet}”
                </p>
              </div>
            )}

            <div className="rounded-xl bg-[#0B0B13] border border-white/[0.06] p-3 text-xs space-y-1">
              <p className="text-[#8D8DA6]">Reporter Reason</p>
              <p className="text-[#E5E5F0] whitespace-pre-wrap break-words">{selectedReport.reason}</p>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D4D4E4]">Moderator Note (logged in audit trail)</span>
              <textarea
                rows={2}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Resolution summary or action taken…"
                className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2 text-xs text-white outline-none resize-none"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleUpdateReport('reviewing')}
                className="rounded-lg bg-sky-600/85 hover:bg-sky-600 disabled:opacity-50 px-3 py-2 text-xs font-semibold text-white"
              >
                Mark Reviewing
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleUpdateReport('resolved')}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-2 text-xs font-semibold text-white"
              >
                Resolve
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleUpdateReport('dismissed')}
                className="rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-50 px-3 py-2 text-xs font-semibold text-white"
              >
                Dismiss
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const targetUid = selectedReport.reportedUserId;
                  const targetName = selectedReport.reportedDisplayName || targetUid;
                  setSelectedReport(null);
                  setSuspendTarget({
                    uid: targetUid,
                    name: targetName,
                    currentlyDisabled: false,
                  });
                  setSuspendReason(adminNote || `Action from report ${selectedReport.reportId}`);
                }}
                className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[#E50914] hover:bg-[#F4111D] disabled:opacity-50 px-3 py-2 text-xs font-semibold text-white"
              >
                <Ban className="h-3.5 w-3.5" /> Suspend User Chat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Suspend / Restore Confirmation Modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#11111A] border border-white/15 p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display text-base font-bold text-white">
                {suspendTarget.currentlyDisabled ? 'Restore Chat Access' : 'Suspend Chat Access'}
              </h3>
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="rounded-lg p-1 text-[#A1A1B5] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-[#C4C4D8]">
              {suspendTarget.currentlyDisabled
                ? `Re-enable chat messaging for ${suspendTarget.name} (${suspendTarget.uid}).`
                : `Block ${suspendTarget.name} (${suspendTarget.uid}) from sending new chat messages and hide them from user search.`}
            </p>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D4D4E4]">Reason (required, logged immutably)</span>
              <textarea
                rows={2}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="Explain the moderation decision…"
                className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2 text-xs text-white outline-none resize-none"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="rounded-lg bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !suspendReason.trim()}
                onClick={() => void handleConfirmSuspension()}
                className={`rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                  suspendTarget.currentlyDisabled
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-[#E50914] hover:bg-[#F4111D]'
                }`}
              >
                {busy
                  ? 'Saving…'
                  : suspendTarget.currentlyDisabled
                  ? 'Confirm Restore'
                  : 'Confirm Suspend'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
