import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  Eraser,
  Flag,
  Lock,
  MessageSquare,
  MoreVertical,
  Search,
  Send,
  Settings,
  ShieldBan,
  Smile,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useChatSettings, useConversations } from '../hooks/useChat';
import {
  blockUser,
  checkBlockedStatus,
  clearChatHistoryForSelf,
  deleteConversationForSelf,
  fetchOlderMessages,
  fetchPublicProfile,
  getConversationId,
  markConversationSeen,
  pingTyping,
  sanitizeUsername,
  searchPublicUsers,
  sendChatMessage,
  subscribeConversationMessages,
  subscribeUserPresence,
  toMillis,
  unblockUser,
} from '../services/chat';
import { formatFirestoreErrorMessage } from '../lib/firebase';
import { formatRelativeTime } from '../utils/format';
import { UserAvatar } from '../components/common/UserAvatar';
import { SharedMovieMessageCard } from '../components/chat/SharedMovieMessageCard';
import { ChatPrivacyModal } from '../components/chat/ChatPrivacyModal';
import { ReportUserModal } from '../components/chat/ReportUserModal';
import type { ChatMessage, Conversation, PublicProfile, UserPresence } from '../types';

const EMOJIS = [
  '😀', '😂', '😍', '🔥', '🎬', '🍿', '❤️', '👍',
  '👏', '🤩', '😎', '🙌', '😢', '😮', '🤣', '✨',
  '💯', '🙏', '🎉', '👀', '😴', '🤯', '🥰', '👌',
];

function formatBubbleTime(ts: unknown): string {
  const ms = toMillis(ts);
  if (!ms) return 'Sending...';
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ChatPage() {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: chatSettings } = useChatSettings();
  const { conversations, loading: loadingConvs } = useConversations();

  const [selectedConvId, setSelectedConvId] = useState<string>(searchParams.get('c') || '');
  const [draftPeer, setDraftPeer] = useState<PublicProfile | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [olderCursor, setOlderCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<PublicProfile[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    uid: string;
    displayName: string;
    conversationId?: string;
    messageId?: string;
    messageSnippet?: string;
  } | null>(null);

  const [peerPresence, setPeerPresence] = useState<UserPresence | null>(null);
  const [blockState, setBlockState] = useState<{ iBlockedThem: boolean; theyBlockedMe: boolean }>({
    iBlockedThem: false,
    theyBlockedMe: false,
  });

  const bottomRef = useRef<HTMLDivElement>(null);
  const lastTypingPingRef = useRef(0);
  const menuRef = useRef<HTMLDivElement>(null);

  const activeConversation = useMemo<Conversation | null>(
    () => conversations.find((c) => c.conversationId === selectedConvId) || null,
    [conversations, selectedConvId]
  );

  // Determine the other participant profile info
  const activePeer = useMemo<PublicProfile | null>(() => {
    if (!user?.uid) return null;
    if (activeConversation) {
      const otherUid = activeConversation.participantIds.find((id) => id !== user.uid);
      if (!otherUid) return null;
      const info = activeConversation.participants?.[otherUid];
      return {
        uid: otherUid,
        displayName: info?.displayName || 'OTT HUB User',
        username: info?.username || 'viewer',
        usernameLower: (info?.username || 'viewer').toLowerCase(),
        displayNameLower: (info?.displayName || 'ott hub user').toLowerCase(),
        photoURL: info?.photoURL || '',
        status: 'active',
      };
    }
    return draftPeer;
  }, [activeConversation, draftPeer, user?.uid]);

  // Sync URL query param (?c=convId or ?u=uid)
  useEffect(() => {
    const cParam = searchParams.get('c');
    const uParam = searchParams.get('u');
    if (cParam && cParam !== selectedConvId) {
      setSelectedConvId(cParam);
      setDraftPeer(null);
    } else if (uParam && user?.uid && uParam !== user.uid) {
      const convId = getConversationId(user.uid, uParam);
      if (conversations.some((c) => c.conversationId === convId)) {
        setSelectedConvId(convId);
        setDraftPeer(null);
      } else {
        void fetchPublicProfile(uParam).then((p) => {
          if (p) {
            setDraftPeer(p);
            setSelectedConvId(convId);
          }
        });
      }
    }
  }, [searchParams, user?.uid, conversations, selectedConvId]);

  // Close overflow menu on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Debounced user search (zero email exposed)
  useEffect(() => {
    if (!user?.uid) return;
    if (!showNewChat && searchTerm.trim().length === 0) {
      setSearchResults([]);
      return;
    }
    let active = true;
    const t = window.setTimeout(() => {
      setSearchingUsers(true);
      void searchPublicUsers(searchTerm, user.uid, 20)
        .then((res) => {
          if (active) setSearchResults(res);
        })
        .catch(() => {
          if (active) setSearchResults([]);
        })
        .finally(() => {
          if (active) setSearchingUsers(false);
        });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [searchTerm, showNewChat, user?.uid]);

  // Subscribe to messages for the active conversation
  useEffect(() => {
    if (!selectedConvId || !user?.uid) {
      setMessages([]);
      setOlderCursor(null);
      return;
    }
    if (!activeConversation) {
      setMessages([]);
      return;
    }
    const clearedMs = toMillis(activeConversation.clearedAt?.[user.uid]);
    const unsub = subscribeConversationMessages(
      selectedConvId,
      clearedMs,
      (list, cursor) => {
        setMessages(list);
        setOlderCursor((prev) => prev || cursor);
      },
      undefined,
      50
    );
    return unsub;
  }, [selectedConvId, activeConversation?.conversationId, activeConversation?.clearedAt, user?.uid]);

  // Mark incoming messages seen & reset unread count
  useEffect(() => {
    if (!activeConversation || !user?.uid || messages.length === 0) return;
    void markConversationSeen(activeConversation, user.uid, messages);
  }, [activeConversation, user?.uid, messages]);

  // Auto-scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedConvId]);

  // Subscribe to peer presence & check block state
  useEffect(() => {
    if (!activePeer?.uid || !user?.uid) {
      setPeerPresence(null);
      setBlockState({ iBlockedThem: false, theyBlockedMe: false });
      return;
    }
    const unsub = subscribeUserPresence(activePeer.uid, setPeerPresence);
    void checkBlockedStatus(user.uid, activePeer.uid).then(setBlockState);
    return unsub;
  }, [activePeer?.uid, user?.uid]);

  const handleSelectConversation = (conv: Conversation) => {
    setSelectedConvId(conv.conversationId);
    setDraftPeer(null);
    setSearchParams({ c: conv.conversationId });
    setMenuOpen(false);
    setShowEmoji(false);
  };

  const handleStartChatWithUser = (target: PublicProfile) => {
    if (!user?.uid) return;
    const convId = getConversationId(user.uid, target.uid);
    setSelectedConvId(convId);
    setDraftPeer(target);
    setShowNewChat(false);
    setSearchTerm('');
    setSearchResults([]);
    setSearchParams({ c: convId });
  };

  const handleInputChange = (val: string) => {
    const maxLen = chatSettings?.maxMessageLength || 1000;
    setText(val.slice(0, maxLen));
    if (!activeConversation || !user?.uid) return;
    const now = Date.now();
    if (val.trim().length > 0 && now - lastTypingPingRef.current > 3000) {
      lastTypingPingRef.current = now;
      void pingTyping(activeConversation, user.uid, true);
    } else if (val.trim().length === 0 && lastTypingPingRef.current > 0) {
      lastTypingPingRef.current = 0;
      void pingTyping(activeConversation, user.uid, false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!user || !activePeer || !text.trim() || sending) return;
    setSending(true);
    try {
      const msgText = text.trim();
      setText('');
      setShowEmoji(false);
      await sendChatMessage({
        sender: {
          uid: user.uid,
          displayName: profile?.displayName || user.displayName || 'Viewer',
          username:
            profile?.username ||
            sanitizeUsername(profile?.displayName || user.displayName || 'viewer', user.uid),
          photoURL: profile?.photoURL || user.photoURL || '',
        },
        receiver: activePeer,
        text: msgText,
        chatSettings,
      });
      setDraftPeer(null);
    } catch (err) {
      showToast('Message not sent', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const handleLoadOlder = async () => {
    if (!activeConversation || !olderCursor || !user?.uid || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const clearedMs = toMillis(activeConversation.clearedAt?.[user.uid]);
      const { messages: older, lastDoc } = await fetchOlderMessages(
        activeConversation.conversationId,
        olderCursor,
        clearedMs,
        30
      );
      if (older.length > 0) {
        setMessages((prev) => {
          const ids = new Set(prev.map((m) => m.messageId));
          return [...older.filter((m) => !ids.has(m.messageId)), ...prev];
        });
      }
      setOlderCursor(lastDoc);
    } catch {
      showToast('Load failed', 'Could not load older messages.', 'error');
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!user || !activePeer) return;
    setMenuOpen(false);
    try {
      if (blockState.iBlockedThem) {
        await unblockUser(user.uid, activePeer.uid);
        setBlockState((prev) => ({ ...prev, iBlockedThem: false }));
        showToast('User unblocked', `${activePeer.displayName} can message you again.`, 'success');
      } else {
        await blockUser(user.uid, activePeer);
        setBlockState((prev) => ({ ...prev, iBlockedThem: true }));
        showToast('User blocked', `${activePeer.displayName} can no longer send you messages.`, 'success');
      }
    } catch (err) {
      showToast('Action failed', formatFirestoreErrorMessage(err), 'error');
    }
  };

  const handleClearChat = async () => {
    if (!activeConversation || !user?.uid) return;
    setMenuOpen(false);
    await clearChatHistoryForSelf(activeConversation, user.uid);
    setMessages([]);
    showToast('Chat cleared', 'History cleared for your account only.', 'success');
  };

  const handleDeleteConversation = async () => {
    if (!activeConversation || !user?.uid) return;
    setMenuOpen(false);
    await deleteConversationForSelf(activeConversation, user.uid);
    setSelectedConvId('');
    setDraftPeer(null);
    setMessages([]);
    setSearchParams({});
    showToast('Conversation removed', 'Removed from your chat list.', 'success');
  };

  const isPeerTyping = useMemo(() => {
    if (!activeConversation || !activePeer) return false;
    const tMs = toMillis(activeConversation.typing?.[activePeer.uid]);
    return tMs > 0 && Date.now() - tMs < 6500;
  }, [activeConversation, activePeer]);

  const presenceLabel = useMemo(() => {
    if (isPeerTyping) return 'Typing...';
    if (!peerPresence) return activePeer ? `@${activePeer.username}` : '';
    if (peerPresence.showOnlineStatus && peerPresence.online) return 'Online';
    if (peerPresence.showLastSeen && peerPresence.lastSeen) {
      return `Last seen ${formatRelativeTime(peerPresence.lastSeen)}`;
    }
    return activePeer ? `@${activePeer.username}` : '';
  }, [peerPresence, isPeerTyping, activePeer]);

  const isChatDisabledByAdmin = chatSettings && !chatSettings.enabled;
  const isBlocked = blockState.iBlockedThem || blockState.theyBlockedMe;
  const isShowingThread = Boolean(selectedConvId && activePeer);

  if (!user) return null;

  return (
    <div className="min-h-screen bg-[#080A10] pt-16 lg:pt-20 pb-20 lg:pb-6">
      <div className="max-w-[1380px] mx-auto px-0 sm:px-6 lg:px-10">
        {isChatDisabledByAdmin && (
          <div className="mb-3 mx-4 sm:mx-0 rounded-xl bg-amber-500/15 border border-amber-500/30 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0" />
            User chat is temporarily disabled by the administrator. Existing conversations remain read-only.
          </div>
        )}

        <div className="h-[calc(100vh-9.2rem)] sm:h-[calc(100vh-7.5rem)] min-h-[520px] rounded-none sm:rounded-2xl bg-[#0F131C] border-y sm:border border-white/[0.08] overflow-hidden flex shadow-2xl">
          {/* LEFT PANE: Conversations + User Search */}
          <aside
            className={`w-full md:w-[340px] lg:w-[360px] shrink-0 border-r border-white/[0.08] flex flex-col bg-[#0B0E16] ${
              isShowingThread ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="p-4 border-b border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h1 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-[#E50914]" />
                  Messages
                </h1>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowNewChat((v) => !v)}
                    aria-label="New chat"
                    title="Find users"
                    className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors ${
                      showNewChat
                        ? 'bg-[#E50914] text-white'
                        : 'bg-white/[0.06] text-[#D1D5DB] hover:bg-white/[0.12]'
                    }`}
                  >
                    <UserPlus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrivacyOpen(true)}
                    aria-label="Chat privacy settings"
                    title="Privacy & Notifications"
                    className="h-8 w-8 rounded-lg bg-white/[0.06] text-[#D1D5DB] hover:bg-white/[0.12] flex items-center justify-center transition-colors"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="h-4 w-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    if (e.target.value.trim()) setShowNewChat(true);
                  }}
                  placeholder="Search users by name or username..."
                  className="w-full rounded-xl bg-[#080A10] border border-white/[0.08] pl-9 pr-3 py-2 text-xs text-white placeholder:text-[#6B7280] focus:outline-none focus:border-[#E50914]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
              {showNewChat ? (
                <div className="p-2 space-y-1">
                  <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                    Directory (Usernames Only)
                  </p>
                  {searchingUsers ? (
                    <p className="py-8 text-center text-xs text-[#9CA3AF]">Searching...</p>
                  ) : searchResults.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#9CA3AF]">
                      No registered users match your search.
                    </p>
                  ) : (
                    searchResults.map((u) => (
                      <button
                        key={u.uid}
                        type="button"
                        onClick={() => handleStartChatWithUser(u)}
                        className="w-full flex items-center gap-3 rounded-xl p-2.5 text-left hover:bg-white/[0.06] transition-colors"
                      >
                        <UserAvatar src={u.photoURL} name={u.displayName} size="md" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-white truncate">{u.displayName}</p>
                          <p className="text-xs text-[#9CA3AF] truncate">@{u.username}</p>
                        </div>
                        <span className="text-[11px] font-semibold text-[#FCA5A5] shrink-0">Chat</span>
                      </button>
                    ))
                  )}
                </div>
              ) : loadingConvs ? (
                <p className="py-12 text-center text-xs text-[#9CA3AF]">Loading conversations...</p>
              ) : conversations.length === 0 ? (
                <div className="px-6 py-14 text-center space-y-3">
                  <MessageSquare className="h-9 w-9 text-[#4B5563] mx-auto" />
                  <p className="text-sm font-semibold text-white">No messages yet</p>
                  <p className="text-xs text-[#9CA3AF] leading-relaxed">
                    Search for an OTT HUB user by username or display name to start chatting or share a movie.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowNewChat(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#E50914] hover:bg-[#F4111D] px-4 py-2 text-xs font-semibold text-white"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Start a Chat
                  </button>
                </div>
              ) : (
                conversations.map((conv) => {
                  const otherUid = conv.participantIds.find((id) => id !== user.uid) || '';
                  const other = conv.participants?.[otherUid];
                  const unread = Number(conv.unreadCount?.[user.uid] || 0);
                  const active = conv.conversationId === selectedConvId;
                  return (
                    <button
                      key={conv.conversationId}
                      type="button"
                      onClick={() => handleSelectConversation(conv)}
                      className={`w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                        active ? 'bg-white/[0.08] border-l-2 border-[#E50914]' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <UserAvatar
                        src={other?.photoURL}
                        name={other?.displayName || 'User'}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-white truncate">
                            {other?.displayName || 'OTT HUB User'}
                          </p>
                          <span className="text-[10px] text-[#6B7280] shrink-0 tabular-nums">
                            {conv.lastMessageAt ? formatRelativeTime(conv.lastMessageAt) : ''}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p className={`text-xs truncate ${unread > 0 ? 'text-white font-medium' : 'text-[#9CA3AF]'}`}>
                            {conv.lastSenderId === user.uid ? 'You: ' : ''}
                            {conv.lastMessage}
                          </p>
                          {unread > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#E50914] text-[10px] font-bold text-white flex items-center justify-center shrink-0 tabular-nums">
                              {unread > 99 ? '99+' : unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* RIGHT PANE: Active Thread */}
          <section
            className={`flex-1 flex flex-col min-w-0 bg-[#080A10]/60 ${
              isShowingThread ? 'flex' : 'hidden md:flex'
            }`}
          >
            {!activePeer ? (
              <div className="flex-1 flex items-center justify-center p-8 text-center">
                <div className="max-w-sm space-y-3">
                  <div className="mx-auto h-14 w-14 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/25 flex items-center justify-center">
                    <MessageSquare className="h-7 w-7 text-[#E50914]" />
                  </div>
                  <h2 className="font-display text-xl font-bold text-white">Your Private Chats</h2>
                  <p className="text-xs text-[#9CA3AF] leading-relaxed">
                    Select a conversation or search a user to chat in real time and share movies or web series cards.
                  </p>
                  <p className="text-[11px] text-[#6B7280]">
                    Protected in transit and by participant-only Firestore Security Rules. Not end-to-end encrypted.
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Chat Header */}
                <header className="px-4 py-3 border-b border-white/[0.08] bg-[#0F131C] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedConvId('');
                        setDraftPeer(null);
                        setSearchParams({});
                      }}
                      aria-label="Back to conversations"
                      className="md:hidden p-1.5 rounded-lg bg-white/[0.06] text-white"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <div className="relative">
                      <UserAvatar src={activePeer.photoURL} name={activePeer.displayName} size="md" />
                      {peerPresence?.showOnlineStatus && peerPresence?.online && (
                        <span
                          aria-label="Online"
                          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-[#0F131C]"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{activePeer.displayName}</p>
                      <p
                        className={`text-xs truncate ${
                          isPeerTyping
                            ? 'text-[#E50914] font-medium'
                            : peerPresence?.showOnlineStatus && peerPresence?.online
                            ? 'text-emerald-400'
                            : 'text-[#9CA3AF]'
                        }`}
                      >
                        {presenceLabel}
                      </p>
                    </div>
                  </div>

                  {/* Header Actions Menu */}
                  <div ref={menuRef} className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setMenuOpen((v) => !v)}
                      aria-label="Conversation options"
                      className="h-9 w-9 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-[#D1D5DB]"
                    >
                      <MoreVertical className="h-4.5 w-4.5" />
                    </button>
                    {menuOpen && (
                      <div className="absolute right-0 mt-2 w-52 rounded-xl bg-[#141824] border border-white/10 shadow-2xl py-1.5 z-30 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setPrivacyOpen(true);
                          }}
                          className="w-full px-3.5 py-2.5 text-left text-white hover:bg-white/[0.06] flex items-center gap-2.5"
                        >
                          <Settings className="h-3.5 w-3.5 text-[#9CA3AF]" /> Privacy & Notifications
                        </button>
                        {activeConversation && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleClearChat()}
                              className="w-full px-3.5 py-2.5 text-left text-white hover:bg-white/[0.06] flex items-center gap-2.5"
                            >
                              <Eraser className="h-3.5 w-3.5 text-[#9CA3AF]" /> Clear Chat (For Me)
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteConversation()}
                              className="w-full px-3.5 py-2.5 text-left text-white hover:bg-white/[0.06] flex items-center gap-2.5"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-[#9CA3AF]" /> Delete Chat (For Me)
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleToggleBlock()}
                          className="w-full px-3.5 py-2.5 text-left text-amber-300 hover:bg-white/[0.06] flex items-center gap-2.5 border-t border-white/[0.06] mt-1"
                        >
                          <ShieldBan className="h-3.5 w-3.5" />
                          {blockState.iBlockedThem ? 'Unblock User' : 'Block User'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setReportTarget({
                              uid: activePeer.uid,
                              displayName: activePeer.displayName,
                              conversationId: activeConversation?.conversationId,
                            });
                          }}
                          className="w-full px-3.5 py-2.5 text-left text-[#FCA5A5] hover:bg-[#E50914]/15 flex items-center gap-2.5"
                        >
                          <Flag className="h-3.5 w-3.5" /> Report User
                        </button>
                      </div>
                    )}
                  </div>
                </header>

                {/* Messages Area */}
                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
                  {olderCursor && messages.length >= 50 && (
                    <div className="text-center pb-2">
                      <button
                        type="button"
                        onClick={() => void handleLoadOlder()}
                        disabled={loadingOlder}
                        className="rounded-full bg-white/[0.06] hover:bg-white/[0.12] px-4 py-1.5 text-[11px] font-medium text-[#D1D5DB]"
                      >
                        {loadingOlder ? 'Loading...' : 'Load older messages'}
                      </button>
                    </div>
                  )}

                  {messages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-center py-12">
                      <p className="text-xs text-[#6B7280]">
                        No messages yet. Say hi to {activePeer.displayName}!
                      </p>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMine = msg.senderId === user.uid;
                      return (
                        <div
                          key={msg.messageId}
                          className={`group flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
                        >
                          {!isMine && (
                            <UserAvatar
                              src={activePeer.photoURL}
                              name={activePeer.displayName}
                              size="xs"
                              className="mb-1"
                            />
                          )}

                          {!isMine && (
                            <button
                              type="button"
                              title="Report this message"
                              onClick={() =>
                                setReportTarget({
                                  uid: msg.senderId,
                                  displayName: activePeer.displayName,
                                  conversationId: msg.conversationId,
                                  messageId: msg.messageId,
                                  messageSnippet:
                                    msg.text ||
                                    (msg.sharedContent
                                      ? `[Shared ${msg.sharedContent.kind}: ${msg.sharedContent.title}]`
                                      : ''),
                                })
                              }
                              className="order-3 opacity-0 group-hover:opacity-100 p-1 rounded text-[#6B7280] hover:text-[#FCA5A5] transition-opacity"
                            >
                              <Flag className="h-3 w-3" />
                            </button>
                          )}

                          <div
                            className={`max-w-[80%] sm:max-w-[68%] rounded-2xl px-3.5 py-2.5 space-y-2 ${
                              isMine
                                ? 'bg-[#E50914] text-white rounded-br-sm'
                                : 'bg-[#171C28] text-[#F3F4F6] border border-white/[0.06] rounded-bl-sm'
                            }`}
                          >
                            {msg.sharedContent && (
                              <SharedMovieMessageCard content={msg.sharedContent} isMine={isMine} />
                            )}
                            {msg.text && (
                              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                                {msg.text}
                              </p>
                            )}
                            <div
                              className={`flex items-center justify-end gap-1 text-[10px] tabular-nums ${
                                isMine ? 'text-white/75' : 'text-[#9CA3AF]'
                              }`}
                            >
                              <span>{formatBubbleTime(msg.createdAt)}</span>
                              {isMine && (
                                msg.seenAt ? (
                                  <CheckCheck className="h-3.5 w-3.5 text-sky-200" aria-label="Seen" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" aria-label="Delivered" />
                                )
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                {/* Composer */}
                <div className="p-3 bg-[#0F131C] border-t border-white/[0.08]">
                  {isBlocked ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 text-xs text-amber-200">
                      <span className="inline-flex items-center gap-2">
                        <Ban className="h-4 w-4 shrink-0" />
                        {blockState.iBlockedThem
                          ? 'You blocked this user. Unblock to resume chatting.'
                          : 'You cannot send messages to this user.'}
                      </span>
                      {blockState.iBlockedThem && (
                        <button
                          type="button"
                          onClick={() => void handleToggleBlock()}
                          className="rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1 font-semibold text-white shrink-0"
                        >
                          Unblock
                        </button>
                      )}
                    </div>
                  ) : (
                    <form onSubmit={(e) => void handleSend(e)} className="relative">
                      {showEmoji && (
                        <div className="absolute bottom-full left-0 mb-2 p-2.5 rounded-xl bg-[#141824] border border-white/10 shadow-2xl grid grid-cols-8 gap-1.5 z-20">
                          {EMOJIS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => handleInputChange(`${text}${em}`)}
                              className="h-8 w-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-lg"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowEmoji((v) => !v)}
                          aria-label="Toggle emoji picker"
                          className="h-10 w-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[#D1D5DB] flex items-center justify-center shrink-0"
                        >
                          <Smile className="h-5 w-5" />
                        </button>
                        <input
                          value={text}
                          disabled={Boolean(isChatDisabledByAdmin)}
                          onChange={(e) => handleInputChange(e.target.value)}
                          placeholder={
                            isChatDisabledByAdmin
                              ? 'Chat is currently disabled...'
                              : 'Type a message...'
                          }
                          className="flex-1 min-w-0 rounded-xl bg-[#080A10] border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:border-[#E50914] disabled:opacity-50"
                        />
                        <button
                          type="submit"
                          disabled={Boolean(isChatDisabledByAdmin) || !text.trim() || sending}
                          aria-label="Send message"
                          className="h-10 w-10 rounded-xl bg-[#E50914] hover:bg-[#F4111D] disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-colors"
                        >
                          <Send className="h-4.5 w-4.5" />
                        </button>
                      </div>
                      {text.length > (chatSettings?.maxMessageLength || 1000) - 100 && (
                        <p className="mt-1 text-right text-[10px] text-[#9CA3AF] tabular-nums">
                          {text.length} / {chatSettings?.maxMessageLength || 1000}
                        </p>
                      )}
                    </form>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </div>

      <ChatPrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
      <ReportUserModal target={reportTarget} onClose={() => setReportTarget(null)} />
    </div>
  );
}
