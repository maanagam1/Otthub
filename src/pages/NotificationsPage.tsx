import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Film, Megaphone, Sparkles, UserCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNotifications, useReadNotificationIds } from '../hooks/useCatalog';
import { markAllNotificationsRead, markNotificationRead } from '../services/requests';
import { formatRelativeTime } from '../utils/format';
import { UserAvatar } from '../components/common/UserAvatar';
import type { NotificationType } from '../types';

function typeIcon(type: NotificationType) {
  switch (type) {
    case 'request':
      return Sparkles;
    case 'release':
    case 'episode':
      return Film;
    case 'account':
      return UserCheck;
    default:
      return Megaphone;
  }
}

export function NotificationsPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: notifications = [], isLoading } = useNotifications();
  const { data: readIds = [] } = useReadNotificationIds();
  const [filter, setFilter] = useState<'all' | 'unread' | 'request'>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const unreadIds = useMemo(
    () => notifications.filter((n) => !readSet.has(n.id)).map((n) => n.id),
    [notifications, readSet]
  );

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'unread') return !readSet.has(n.id);
      if (filter === 'request') return n.type === 'request';
      return true;
    });
  }, [notifications, filter, readSet]);

  const handleOpen = async (id: string, targetUrl?: string) => {
    if (user?.uid && !readSet.has(id)) {
      await markNotificationRead(user.uid, id);
      void queryClient.invalidateQueries({ queryKey: ['notificationReads', user.uid] });
    }
    if (targetUrl) navigate(targetUrl);
  };

  const handleMarkAll = async () => {
    if (!user?.uid || unreadIds.length === 0) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(user.uid, unreadIds);
      void queryClient.invalidateQueries({ queryKey: ['notificationReads', user.uid] });
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="min-h-screen max-w-3xl mx-auto px-4 sm:px-6 pt-24 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Notifications</h1>
          <p className="mt-1 text-sm text-[#A1A1B5]">
            {unreadIds.length > 0
              ? `${unreadIds.length} unread update${unreadIds.length === 1 ? '' : 's'}`
              : 'You are all caught up.'}
          </p>
        </div>

        {unreadIds.length > 0 && (
          <button
            type="button"
            disabled={markingAll}
            onClick={() => void handleMarkAll()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/30 border border-[#8B5CF6]/40 px-4 py-2 text-xs font-semibold text-[#DDD6FE] self-start disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4" />
            Mark all as read
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 mb-5">
        {[
          { id: 'all' as const, label: `All (${notifications.length})` },
          { id: 'unread' as const, label: `Unread (${unreadIds.length})` },
          { id: 'request' as const, label: 'Requests' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              filter === item.id ? 'bg-[#8B5CF6] text-white' : 'bg-[#171724] text-[#A1A1B5] hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-[#11111A] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] py-16 text-center px-6">
          <Bell className="h-10 w-10 text-[#707089] mx-auto mb-3" />
          <p className="text-sm text-[#A1A1B5]">No notifications in this view.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((n) => {
            const isUnread = !readSet.has(n.id);
            const Icon = typeIcon(n.type);
            return (
              <div
                key={n.id}
                className={`rounded-2xl border p-4 transition-colors flex items-start gap-3.5 ${
                  isUnread
                    ? 'bg-[#8B5CF6]/10 border-[#8B5CF6]/35'
                    : 'bg-[#11111A] border-white/[0.06]'
                }`}
              >
                {n.actorPhotoURL ? (
                  <UserAvatar src={n.actorPhotoURL} name={profile?.displayName || n.title} size="sm" />
                ) : (
                  <div className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${
                    n.type === 'request' ? 'bg-[#E50914]/20 text-[#FCA5A5]' : 'bg-[#8B5CF6]/20 text-[#C4B5FD]'
                  }`}>
                    <Icon className="h-4 w-4" />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleOpen(n.id, n.targetUrl)}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-white leading-snug">
                      {isUnread && <span className="inline-block h-2 w-2 rounded-full bg-[#E50914] mr-2 align-middle" />}
                      {n.title}
                    </p>
                    <span className="text-[11px] text-[#707089] shrink-0">{formatRelativeTime(n.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#A1A1B5] leading-relaxed">{n.message}</p>
                </button>

                {isUnread && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!user?.uid) return;
                      void markNotificationRead(user.uid, n.id).then(() => {
                        void queryClient.invalidateQueries({ queryKey: ['notificationReads', user.uid] });
                      });
                    }}
                    className="text-[11px] font-medium text-[#C4B5FD] hover:text-white shrink-0"
                  >
                    Mark read
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
