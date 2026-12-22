import { useState } from 'react';
import { Bell, Send, Trash2 } from 'lucide-react';
import { createNotification } from '../../services/firestore';
import { deleteNotificationAdmin } from '../../services/requests';
import { logSuperAdminAction } from '../../services/admin';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { formatTimestamp } from '../../utils/format';
import type { NotificationType, UserProfile } from '../../types';

interface AdminNotificationsTabProps {
  history: Array<{
    id: string;
    userId: string;
    title: string;
    message: string;
    type: string;
    audience?: string;
    status?: string;
    scheduledFor?: string;
    imageUrl?: string;
    targetUrl?: string;
    createdAt?: unknown;
  }>;
  users: UserProfile[];
  onRefresh: () => void;
}

export function AdminNotificationsTab({ history, users, onRefresh }: AdminNotificationsTabProps) {
  const { user, adminRole } = useAuth();
  const { showToast } = useToast();

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<NotificationType>('announcement');
  const [audience, setAudience] = useState<'all' | 'selected'>('all');
  const [targetUserId, setTargetUserId] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (sendMode: 'sent' | 'draft' | 'scheduled') => {
    if (!user || !title.trim() || !message.trim()) return;
    if (audience === 'selected' && !targetUserId) {
      showToast('Select recipient', 'Choose a target user for a direct notification.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createNotification({
        userId: audience === 'all' ? 'all' : targetUserId,
        title: title.trim(),
        message: message.trim(),
        type,
        imageUrl: imageUrl.trim() || undefined,
        targetUrl: targetUrl.trim() || undefined,
        audience,
        status: sendMode,
        scheduledFor: sendMode === 'scheduled' ? scheduledFor : undefined,
      });
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'ADMIN',
        action: sendMode === 'sent' ? 'Notification Sent' : `Notification Saved (${sendMode})`,
        targetType: 'notification',
        details: `${title.trim()} → ${audience === 'all' ? 'all users' : targetUserId}`,
      });
      setTitle('');
      setMessage('');
      setImageUrl('');
      setTargetUrl('');
      setScheduledFor('');
      onRefresh();
      showToast(
        sendMode === 'sent' ? 'In-app notification published' : 'Notification saved',
        'Stored in Firestore notification centre.',
        'success'
      );
    } catch (err) {
      showToast('Failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-[1.2fr_1fr] gap-6">
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-[#E50914]" />
            <h3 className="font-display text-lg font-semibold text-white">Notification Centre</h3>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <select value={type} onChange={(e) => setType(e.target.value as NotificationType)} className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
              <option value="announcement">General Announcement</option>
              <option value="release">New Movie Release</option>
              <option value="episode">New Web Series / Episode</option>
              <option value="request">Request Status Update</option>
              <option value="maintenance">Maintenance Notice</option>
            </select>
            <select value={audience} onChange={(e) => setAudience(e.target.value as 'all' | 'selected')} className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
              <option value="all">Target: All Users</option>
              <option value="selected">Target: Selected User</option>
            </select>
          </div>

          {audience === 'selected' && (
            <select value={targetUserId} onChange={(e) => setTargetUserId(e.target.value)} className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white">
              <option value="">Choose recipient...</option>
              {users.map((u) => (
                <option key={u.uid} value={u.uid}>{u.fullName || u.displayName} ({u.email})</option>
              ))}
            </select>
          )}

          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} placeholder="Notification headline *" className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2.5 text-sm text-white" />
          <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={600} placeholder="Write announcement or release alert..." className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2.5 text-sm text-white" />

          <div className="grid sm:grid-cols-2 gap-3">
            <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="Optional image HTTPS URL" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
            <input value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} placeholder="Optional deep link (e.g. /movies)" className="rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />
          </div>

          <input type="datetime-local" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-xs text-white" />

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button type="button" disabled={busy || !title.trim() || !message.trim()} onClick={() => void handleSubmit('sent')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60">
              <Send className="h-3.5 w-3.5" /> Send Now
            </button>
            <button type="button" disabled={busy || !title.trim() || !message.trim()} onClick={() => void handleSubmit('draft')} className="rounded-lg bg-white/10 hover:bg-white/15 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-60">
              Save Draft
            </button>
            {scheduledFor && (
              <button type="button" disabled={busy || !title.trim() || !message.trim()} onClick={() => void handleSubmit('scheduled')} className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-60">
                Schedule
              </button>
            )}
          </div>
          <p className="text-[11px] text-[#707089] leading-relaxed">
            In-app notifications deliver live via Cloud Firestore. External browser/Android push delivery via Firebase Cloud Messaging (FCM) requires configuring a VAPID key and Cloud Function sender.
          </p>
        </div>

        {/* Live Preview */}
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-6 space-y-4 h-fit">
          <p className="text-xs uppercase tracking-wider text-[#8D8DA6] font-semibold">Live Preview</p>
          <div className="rounded-xl bg-[#171724] border border-white/10 p-4 space-y-2">
            {imageUrl && imageUrl.startsWith('https://') && (
              <img src={imageUrl} alt="Preview" className="w-full h-32 object-cover rounded-lg" />
            )}
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#C4B5FD] font-semibold uppercase">{type}</span>
              <span className="text-[#707089]">OTT HUB</span>
            </div>
            <p className="text-sm font-bold text-white">{title || 'Notification headline'}</p>
            <p className="text-xs text-[#A1A1B5] leading-relaxed">{message || 'Your message preview will appear here.'}</p>
          </div>
        </div>
      </div>

      {/* History */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] overflow-hidden">
        <div className="px-5 py-3 border-b border-white/[0.06]">
          <h3 className="font-display text-sm font-semibold text-white">Notification History ({history.length})</h3>
        </div>
        <div className="divide-y divide-white/[0.05]">
          {history.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#8D8DA6]">No notifications sent yet.</p>
          ) : (
            history.slice(0, 30).map((n) => (
              <div key={n.id} className="px-5 py-3 flex items-start justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <p className="text-white font-semibold truncate">{n.title}</p>
                  <p className="text-[#A1A1B5] truncate max-w-xl">{n.message}</p>
                  <p className="text-[11px] text-[#707089] mt-0.5">
                    {n.type} · Target: {n.userId} · {n.status || 'sent'} · {formatTimestamp(n.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteNotificationAdmin(n.id).then(onRefresh)}
                  className="text-[#707089] hover:text-[#FCA5A5] p-1 shrink-0"
                  title="Delete notification"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
