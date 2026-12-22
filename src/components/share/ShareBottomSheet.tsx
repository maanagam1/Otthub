import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  MessageCircle,
  Search,
  Send,
  Share2,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useChatSettings } from '../../hooks/useChat';
import {
  sanitizeUsername,
  searchPublicUsers,
  sendChatMessage,
} from '../../services/chat';
import {
  buildWhatsAppShareMessage,
  copyTextSafely,
  getContentShareUrl,
  nativeShareContent,
  openWhatsAppShare,
} from '../../utils/share';
import { PosterArtwork } from '../common/PosterArtwork';
import { UserAvatar } from '../common/UserAvatar';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import type { PublicProfile, ShareableContent } from '../../types';

interface ShareBottomSheetProps {
  content: ShareableContent | null;
  onClose: () => void;
}

export function ShareBottomSheet({ content, onClose }: ShareBottomSheetProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { data: chatSettings } = useChatSettings();

  const [mode, setMode] = useState<'menu' | 'chat_picker'>('menu');
  const [copied, setCopied] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [users, setUsers] = useState<PublicProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [note, setNote] = useState('');
  const [sendingTo, setSendingTo] = useState<string | null>(null);

  useEffect(() => {
    if (content) {
      setMode('menu');
      setCopied(false);
      setSearchTerm('');
      setNote('');
      setSendingTo(null);
    }
  }, [content]);

  useEffect(() => {
    if (!content) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [content, onClose]);

  useEffect(() => {
    if (mode !== 'chat_picker' || !user) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setSearching(true);
      void searchPublicUsers(searchTerm, user.uid, 20)
        .then((res) => {
          if (active) setUsers(res);
        })
        .catch(() => {
          if (active) setUsers([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [mode, searchTerm, user]);

  if (!content) return null;

  const shareUrl = getContentShareUrl(content);
  const waPreview = buildWhatsAppShareMessage(content);

  const handleWhatsApp = () => {
    openWhatsAppShare(content);
    showToast('Opening WhatsApp', `Share ${content.title}`, 'success');
    onClose();
  };

  const handleCopy = async () => {
    const ok = await copyTextSafely(shareUrl);
    if (ok) {
      setCopied(true);
      showToast('Link copied', 'Share link copied to clipboard.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      showToast('Copy failed', 'Please copy the URL manually.', 'error');
    }
  };

  const handleMoreShare = async () => {
    const res = await nativeShareContent(content);
    if (res === 'shared') {
      onClose();
    } else if (res === 'unsupported') {
      const ok = await copyTextSafely(waPreview);
      if (ok) {
        showToast('Share text copied', 'Paste it in any app to share.', 'info');
      }
    }
  };

  const handleOpenChatPicker = () => {
    if (!user) {
      showToast('Sign in required', 'Sign in to share movies inside OTT HUB Chat.', 'info');
      onClose();
      navigate('/login');
      return;
    }
    if (chatSettings && !chatSettings.enabled) {
      showToast('Chat unavailable', 'User chat is currently disabled by the administrator.', 'error');
      return;
    }
    if (chatSettings && !chatSettings.allowMovieSharing) {
      showToast('Sharing disabled', 'Movie sharing in chat is currently disabled.', 'error');
      return;
    }
    setMode('chat_picker');
  };

  const handleSendToUser = async (target: PublicProfile) => {
    if (!user || sendingTo) return;
    setSendingTo(target.uid);
    try {
      const { conversationId } = await sendChatMessage({
        sender: {
          uid: user.uid,
          displayName: profile?.displayName || user.displayName || 'Viewer',
          username:
            profile?.username ||
            sanitizeUsername(profile?.displayName || user.displayName || 'viewer', user.uid),
          photoURL: profile?.photoURL || user.photoURL || '',
        },
        receiver: target,
        text: note.trim(),
        sharedContent: content,
        chatSettings,
      });
      showToast('Shared in Chat', `Sent ${content.title} to ${target.displayName}`, 'success');
      onClose();
      navigate(`/chat?c=${conversationId}`);
    } catch (err) {
      showToast('Could not share', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setSendingTo(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Share ${content.title}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#0F131C] border border-white/10 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom,0px)]"
      >
        {/* Drag Handle (Mobile) */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === 'chat_picker' && (
              <button
                type="button"
                onClick={() => setMode('menu')}
                aria-label="Back to share options"
                className="p-1.5 rounded-lg bg-white/[0.06] text-white hover:bg-white/[0.12]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <h2 className="font-display text-base font-bold text-white truncate">
              {mode === 'chat_picker' ? 'Share in OTT HUB Chat' : 'Share Title'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share sheet"
            className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Title Preview */}
        <div className="px-5 py-3.5 flex items-center gap-3.5 border-b border-white/[0.06] bg-[#080A10]/50">
          <div className="w-12 aspect-[2/3] rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#151A26]">
            <PosterArtwork
              src={content.posterUrl}
              alt={content.title}
              title={content.title}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-white truncate">{content.title}</p>
            <p className="mt-0.5 text-xs text-[#9CA3AF] truncate">
              {[
                content.kind === 'series' ? 'Web Series' : 'Movie',
                content.episodeLabel,
                content.year ? String(content.year) : '',
                content.language,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p className="mt-1 text-[11px] text-[#6B7280] truncate">{shareUrl}</p>
          </div>
        </div>

        {mode === 'menu' ? (
          <div className="p-5 space-y-3">
            {/* Share Actions Grid */}
            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={handleWhatsApp}
                className="w-full flex items-center gap-3.5 rounded-xl bg-[#16A34A]/15 hover:bg-[#16A34A]/25 border border-[#22C55E]/30 px-4 py-3.5 text-left transition-colors active:scale-[0.99]"
              >
                <span className="h-10 w-10 rounded-full bg-[#25D366] text-black flex items-center justify-center shrink-0">
                  <MessageCircle className="h-5 w-5 fill-current" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">WhatsApp</p>
                  <p className="text-xs text-[#9CA3AF] truncate">Send title info & watch link on WhatsApp</p>
                </div>
              </button>

              <button
                type="button"
                onClick={handleOpenChatPicker}
                className="w-full flex items-center gap-3.5 rounded-xl bg-[#E50914]/12 hover:bg-[#E50914]/22 border border-[#E50914]/30 px-4 py-3.5 text-left transition-colors active:scale-[0.99]"
              >
                <span className="h-10 w-10 rounded-full bg-[#E50914] text-white flex items-center justify-center shrink-0">
                  <Send className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">Share in OTT HUB Chat</p>
                  <p className="text-xs text-[#9CA3AF] truncate">Send as a rich movie card to a friend</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void handleCopy()}
                className="w-full flex items-center gap-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-4 py-3 text-left transition-colors active:scale-[0.99]"
              >
                <span className="h-10 w-10 rounded-full bg-white/10 text-white flex items-center justify-center shrink-0">
                  {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">{copied ? 'Copied!' : 'Copy Link'}</p>
                  <p className="text-xs text-[#9CA3AF] truncate">Copy authorized details page URL</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void handleMoreShare()}
                className="w-full flex items-center gap-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-4 py-3 text-left transition-colors active:scale-[0.99]"
              >
                <span className="h-10 w-10 rounded-full bg-white/10 text-white flex items-center justify-center shrink-0">
                  <Share2 className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">More Sharing Options</p>
                  <p className="text-xs text-[#9CA3AF] truncate">System share sheet or copy full message</p>
                </div>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-3.5">
            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1.5">
                Optional message
              </label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 200))}
                placeholder="You have to watch this!"
                className="w-full rounded-xl bg-[#080A10] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:border-[#E50914]"
              />
            </div>

            <div className="relative">
              <Search className="h-4 w-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search users by name or username..."
                className="w-full rounded-xl bg-[#080A10] border border-white/10 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:border-[#E50914]"
              />
            </div>

            <div className="max-h-[260px] overflow-y-auto space-y-1.5 pr-1">
              {searching ? (
                <p className="py-8 text-center text-xs text-[#9CA3AF]">Searching users...</p>
              ) : users.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#9CA3AF]">
                  No matching users found yet.
                </p>
              ) : (
                users.map((u) => (
                  <div
                    key={u.uid}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#080A10]/70 hover:bg-white/[0.06] border border-white/[0.06] p-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar src={u.photoURL} name={u.displayName} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{u.displayName}</p>
                        <p className="text-xs text-[#9CA3AF] truncate">@{u.username}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(sendingTo)}
                      onClick={() => void handleSendToUser(u)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#F4111D] disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white shrink-0"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {sendingTo === u.uid ? 'Sending...' : 'Send'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
