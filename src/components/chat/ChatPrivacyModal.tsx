import { useEffect, useState } from 'react';
import { Bell, Eye, ShieldBan, X } from 'lucide-react';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  fetchBlockedUsers,
  fetchNotificationSettings,
  saveNotificationSettings,
  unblockUser,
  updateMyPresence,
} from '../../services/chat';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { UserAvatar } from '../common/UserAvatar';
import type { UserBlock, UserPresence } from '../../types';

interface ChatPrivacyModalProps {
  open: boolean;
  onClose: () => void;
}

export function ChatPrivacyModal({ open, onClose }: ChatPrivacyModalProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [showOnlineStatus, setShowOnlineStatus] = useState(true);
  const [showLastSeen, setShowLastSeen] = useState(true);
  const [chatMessages, setChatMessages] = useState(true);
  const [movieShares, setMovieShares] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [blockedUsers, setBlockedUsers] = useState<UserBlock[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !user?.uid) return;
    setLoading(true);
    Promise.all([
      getDoc(doc(db, 'userPresence', user.uid)).catch(() => null),
      fetchNotificationSettings(user.uid),
      fetchBlockedUsers(user.uid).catch(() => [] as UserBlock[]),
    ])
      .then(([presSnap, notif, blocks]) => {
        if (presSnap?.exists()) {
          const p = presSnap.data() as UserPresence;
          setShowOnlineStatus(p.showOnlineStatus !== false);
          setShowLastSeen(p.showLastSeen !== false);
        } else {
          setShowOnlineStatus(true);
          setShowLastSeen(true);
        }
        setChatMessages(notif.chatMessages ?? DEFAULT_NOTIFICATION_SETTINGS.chatMessages);
        setMovieShares(notif.movieShares ?? DEFAULT_NOTIFICATION_SETTINGS.movieShares);
        setSoundEnabled(notif.soundEnabled ?? DEFAULT_NOTIFICATION_SETTINGS.soundEnabled);
        setBlockedUsers(blocks);
      })
      .finally(() => setLoading(false));
  }, [open, user?.uid]);

  if (!open || !user) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      await Promise.all([
        updateMyPresence({
          userId: user.uid,
          online: true,
          showOnlineStatus,
          showLastSeen,
        }),
        saveNotificationSettings(user.uid, {
          chatMessages,
          movieShares,
          soundEnabled,
        }),
      ]);
      showToast('Preferences saved', 'Chat privacy and notification settings updated.', 'success');
      onClose();
    } catch (err) {
      showToast('Save failed', err instanceof Error ? err.message : 'Try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUnblock = async (block: UserBlock) => {
    try {
      await unblockUser(user.uid, block.blockedUid);
      setBlockedUsers((prev) => prev.filter((b) => b.blockedUid !== block.blockedUid));
      showToast('User unblocked', `${block.blockedDisplayName || 'User'} can now message you.`, 'success');
    } catch (err) {
      showToast('Unblock failed', err instanceof Error ? err.message : 'Try again.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Chat privacy and notification settings"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#0F131C] border border-white/10 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-white">Chat Settings & Privacy</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {loading ? (
            <p className="py-6 text-center text-xs text-[#9CA3AF]">Loading preferences...</p>
          ) : (
            <>
              <div className="space-y-3">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  <Eye className="h-3.5 w-3.5" /> Presence Privacy
                </p>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-[#080A10] border border-white/[0.06] px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-white">Show Online Status</p>
                    <p className="text-xs text-[#9CA3AF]">Let others see when you are active</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={showOnlineStatus}
                    onChange={(e) => setShowOnlineStatus(e.target.checked)}
                    className="h-4 w-4 accent-[#E50914]"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-[#080A10] border border-white/[0.06] px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-white">Show Last Seen</p>
                    <p className="text-xs text-[#9CA3AF]">Share when you were last active</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={showLastSeen}
                    onChange={(e) => setShowLastSeen(e.target.checked)}
                    className="h-4 w-4 accent-[#E50914]"
                  />
                </label>
              </div>

              <div className="space-y-3">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  <Bell className="h-3.5 w-3.5" /> Notifications
                </p>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-[#080A10] border border-white/[0.06] px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-white">Direct Message Alerts</p>
                    <p className="text-xs text-[#9CA3AF]">Unread badges for new chat messages</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={chatMessages}
                    onChange={(e) => setChatMessages(e.target.checked)}
                    className="h-4 w-4 accent-[#E50914]"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-[#080A10] border border-white/[0.06] px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-white">Movie Share Alerts</p>
                    <p className="text-xs text-[#9CA3AF]">Notify when friends share movies or series</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={movieShares}
                    onChange={(e) => setMovieShares(e.target.checked)}
                    className="h-4 w-4 accent-[#E50914]"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-[#080A10] border border-white/[0.06] px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-white">Subtle Sound</p>
                    <p className="text-xs text-[#9CA3AF]">Play chime for incoming chat messages</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={soundEnabled}
                    onChange={(e) => setSoundEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#E50914]"
                  />
                </label>
              </div>

              <div className="space-y-2.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  <ShieldBan className="h-3.5 w-3.5" /> Blocked Users ({blockedUsers.length})
                </p>
                {blockedUsers.length === 0 ? (
                  <p className="text-xs text-[#6B7280] bg-[#080A10] border border-white/[0.06] rounded-xl px-4 py-3">
                    You have not blocked anyone.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {blockedUsers.map((b) => (
                      <div
                        key={b.blockId}
                        className="flex items-center justify-between gap-3 rounded-xl bg-[#080A10] border border-white/[0.06] px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar src={b.blockedPhotoURL} name={b.blockedDisplayName || 'User'} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white truncate">
                              {b.blockedDisplayName || 'User'}
                            </p>
                            {b.blockedUsername && (
                              <p className="text-xs text-[#9CA3AF] truncate">@{b.blockedUsername}</p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleUnblock(b)}
                          className="rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white shrink-0"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <p className="text-[11px] text-[#6B7280] leading-relaxed">
                Messages are protected in transit (TLS) and restricted to conversation participants via Firebase Authentication and Firestore Security Rules. They are not end-to-end encrypted.
              </p>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-white/[0.08] flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-white/[0.06] hover:bg-white/[0.1] px-4 py-2 text-xs font-semibold text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void handleSave()}
            className="rounded-xl bg-[#E50914] hover:bg-[#F4111D] disabled:opacity-50 px-5 py-2 text-xs font-semibold text-white"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}
