import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import {
  DEFAULT_CHAT_SETTINGS,
  fetchChatSettings,
  fetchNotificationSettings,
  subscribeUserConversations,
  updateMyPresence,
} from '../services/chat';
import type { Conversation } from '../types';

export function useChatSettings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['chatSettings'],
    queryFn: fetchChatSettings,
    enabled: Boolean(user),
    staleTime: 60_000,
    placeholderData: DEFAULT_CHAT_SETTINGS,
  });
}

export function useNotificationSettings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['userNotificationSettings', user?.uid],
    queryFn: () => fetchNotificationSettings(user!.uid),
    enabled: Boolean(user?.uid),
  });
}

/**
 * Single real-time subscription to the authenticated user's conversations.
 * Automatically computes total unread messages across all non-deleted threads.
 */
export function useConversations() {
  const { user, authReady } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady) return;
    if (!user?.uid) {
      setConversations([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    const unsub = subscribeUserConversations(
      user.uid,
      (list) => {
        setConversations(list);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return unsub;
  }, [user?.uid, authReady]);

  const totalUnread = useMemo(() => {
    if (!user?.uid) return 0;
    return conversations.reduce((sum, conv) => sum + Number(conv.unreadCount?.[user.uid] || 0), 0);
  }, [conversations, user?.uid]);

  return { conversations, totalUnread, loading, error };
}

/**
 * Quota-efficient presence updater: updates on sign-in, tab visibility changes
 * (throttled to >= 60s), and beforeunload — never uses polling intervals.
 */
export function usePresenceTracker() {
  const { user } = useAuth();

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;

    let lastPing = 0;
    const ping = (online: boolean, force = false) => {
      const now = Date.now();
      if (!force && now - lastPing < 60_000) return;
      lastPing = now;
      void updateMyPresence({ userId: uid, online });
    };

    ping(true, true);

    const onVisibility = () => {
      ping(document.visibilityState === 'visible', document.visibilityState === 'hidden');
    };
    const onUnload = () => {
      void updateMyPresence({ userId: uid, online: false });
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onUnload);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onUnload);
      void updateMyPresence({ userId: uid, online: false });
    };
  }, [user?.uid]);
}
