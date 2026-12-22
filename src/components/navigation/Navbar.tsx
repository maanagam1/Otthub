import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Bookmark,
  CheckCheck,
  Crown,
  Download,
  Film,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MessageSquare,
  PlusCircle,
  Search,
  User,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useDownloads } from '../../contexts/DownloadContext';
import { useConversations } from '../../hooks/useChat';
import { useNotifications, usePlatformSettings, useReadNotificationIds } from '../../hooks/useCatalog';
import { markAllNotificationsRead, markNotificationRead } from '../../services/requests';
import { formatRelativeTime } from '../../utils/format';
import { UserAvatar } from '../common/UserAvatar';
import { InstallGuideModal, PWAInstallButton, PWAInstallMenuItem } from '../common/PWAInstallButton';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { BottomNav } from './BottomNav';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/movies', label: 'Movies' },
  { to: '/series', label: 'Web Series' },
  { to: '/trending', label: 'Trending' },
];

export function Navbar() {
  const { user, profile, isAdmin, logout } = useAuth();
  const { activeCount } = useDownloads();
  const { totalUnread: chatUnread } = useConversations();
  const { data: settings } = usePlatformSettings();
  const { data: notifications = [] } = useNotifications();
  const { data: readIds = [] } = useReadNotificationIds();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();

  const [scrolled, setScrolled] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const { isIOS, isAndroid, isInIframe } = usePWAInstall();
  const notifRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setNotifOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const readSet = new Set(readIds);
  const unreadIds = notifications.filter((n) => !readSet.has(n.id)).map((n) => n.id);
  const unreadCount = user ? unreadIds.length : notifications.length;

  return (
    <>
      {/* Desktop & Mobile Top Navigation */}
      <header
        className={`fixed top-0 left-0 right-0 z-40 h-14 md:h-16 transition-colors duration-200 ${
          scrolled || location.pathname !== '/'
            ? 'glass-nav'
            : 'bg-gradient-to-b from-[#09090F]/92 via-[#09090F]/55 to-transparent'
        }`}
      >
        <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-6 lg:px-10 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            className="font-display text-lg md:text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <span className="h-2.5 w-2.5 rounded-[3px] bg-gradient-to-br from-[#8B5CF6] to-[#E50914] inline-block" aria-hidden="true" />
            <span>{settings?.siteName || 'OTT HUB'}</span>
          </Link>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#A1A1B5]">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    isActive
                      ? 'text-white border-[#8B5CF6]'
                      : 'border-transparent hover:text-white'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
            {user && (
              <>
                <NavLink
                  to="/my-list"
                  className={({ isActive }) =>
                    `whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                      isActive
                        ? 'text-white border-[#8B5CF6]'
                        : 'border-transparent hover:text-white'
                    }`
                  }
                >
                  My List
                </NavLink>
                <NavLink
                  to="/request"
                  className={({ isActive }) =>
                    `whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                      isActive
                        ? 'text-white border-[#E50914]'
                        : 'border-transparent hover:text-white'
                    }`
                  }
                >
                  Request a Movie
                </NavLink>
                <NavLink
                  to="/premium"
                  className={({ isActive }) =>
                    `whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors inline-flex items-center gap-1 ${
                      isActive
                        ? 'text-[#FCA5A5] border-[#E50914]'
                        : 'text-[#FCA5A5]/90 border-transparent hover:text-white'
                    }`
                  }
                >
                  <Crown className="h-3.5 w-3.5" /> Premium
                </NavLink>
              </>
            )}
          </nav>

          {/* Zone 3: Install + Compact action utilities + Profile/Sign In */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 lg:gap-3 shrink-0">
            <PWAInstallButton />

            <Link
              to="/search"
              aria-label="Search catalog"
              className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg flex items-center justify-center text-[#A1A1B5] hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              <Search className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </Link>

            {user && (
              <Link
                to="/chat"
                aria-label="Chat messages"
                className="relative flex h-8 w-8 sm:h-9 sm:w-9 rounded-lg items-center justify-center text-[#A1A1B5] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                <MessageSquare className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                {chatUnread > 0 && (
                  <span className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 min-w-[15px] h-[15px] sm:min-w-[16px] sm:h-4 px-1 rounded-full bg-[#E50914] text-[10px] font-semibold text-white flex items-center justify-center tabular-nums">
                    {chatUnread > 9 ? '9+' : chatUnread}
                  </span>
                )}
              </Link>
            )}

            <Link
              to="/downloads"
              aria-label="Download manager"
              className="relative hidden sm:flex h-9 w-9 rounded-lg items-center justify-center text-[#A1A1B5] hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              <Download className="h-4.5 w-4.5" />
              {activeCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#8B5CF6] text-[10px] font-semibold text-white flex items-center justify-center tabular-nums">
                  {activeCount}
                </span>
              )}
            </Link>

            {/* Notifications popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="relative h-8 w-8 sm:h-9 sm:w-9 rounded-lg flex items-center justify-center text-[#A1A1B5] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                <Bell className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                {unreadCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 min-w-[15px] h-[15px] sm:min-w-[16px] sm:h-4 px-1 rounded-full bg-[#E50914] text-[10px] font-semibold text-white flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[310px] sm:w-[360px] rounded-xl bg-[#11111A] border border-white/10 shadow-2xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/[0.06] flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">Notifications</span>
                    <div className="flex items-center gap-2.5">
                      {user && unreadIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            void markAllNotificationsRead(user.uid, unreadIds).then(() => {
                              void queryClient.invalidateQueries({ queryKey: ['notificationReads', user.uid] });
                            });
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C4B5FD] hover:text-white"
                        >
                          <CheckCheck className="h-3.5 w-3.5" /> Mark all
                        </button>
                      )}
                      <Link
                        to="/notifications"
                        onClick={() => setNotifOpen(false)}
                        className="text-[11px] text-[#8D8DA6] hover:text-white"
                      >
                        View all
                      </Link>
                    </div>
                  </div>
                  <div className="max-h-[320px] overflow-y-auto divide-y divide-white/[0.05]">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-8 text-center text-xs text-[#8D8DA6]">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.slice(0, 8).map((item) => {
                        const isUnread = user ? !readSet.has(item.id) : false;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              if (user && isUnread) {
                                void markNotificationRead(user.uid, item.id).then(() => {
                                  void queryClient.invalidateQueries({ queryKey: ['notificationReads', user.uid] });
                                });
                              }
                              if (item.targetUrl) navigate(item.targetUrl);
                              else navigate('/notifications');
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-white/[0.05] transition-colors flex items-start gap-2.5 ${
                              isUnread ? 'bg-[#8B5CF6]/[0.08]' : ''
                            }`}
                          >
                            {item.actorPhotoURL && (
                              <UserAvatar src={item.actorPhotoURL} name={item.title} size="xs" className="mt-0.5" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-white leading-snug flex items-center gap-1.5">
                                {isUnread && <span className="h-1.5 w-1.5 rounded-full bg-[#E50914] shrink-0" />}
                                <span className="truncate">{item.title}</span>
                              </p>
                              <p className="mt-0.5 text-xs text-[#A1A1B5] line-clamp-2 leading-relaxed">{item.message}</p>
                              <p className="mt-1 text-[11px] text-[#707089]">
                                {item.type} · {formatRelativeTime(item.createdAt)}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {user ? (
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-label="Account menu"
                  className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] hover:scale-105 transition-transform"
                >
                  <UserAvatar
                    src={profile?.photoURL || user.photoURL}
                    name={profile?.displayName || user.displayName || user.email}
                    size="md"
                  />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-60 rounded-xl bg-[#11111A] border border-white/10 shadow-2xl overflow-hidden py-1.5">
                    <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center gap-2.5">
                      <UserAvatar
                        src={profile?.photoURL || user.photoURL}
                        name={profile?.displayName || user.displayName || user.email}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {profile?.fullName || profile?.displayName || user.displayName || 'Viewer'}
                        </p>
                        <p className="text-xs text-[#8D8DA6] truncate">{user.email}</p>
                      </div>
                    </div>
                    <Link to="/profile" className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#D8D8EC] hover:bg-white/[0.05]">
                      <User className="h-4 w-4 text-[#8D8DA6]" /> My Profile
                    </Link>
                    <Link to="/chat" className="flex items-center justify-between px-4 py-2 text-sm text-[#D8D8EC] hover:bg-white/[0.05]">
                      <span className="flex items-center gap-2.5">
                        <MessageSquare className="h-4 w-4 text-[#E50914]" /> Messages
                      </span>
                      {chatUnread > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#E50914] text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                          {chatUnread}
                        </span>
                      )}
                    </Link>
                    <Link to="/premium" className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#FCA5A5] hover:bg-[#E50914]/10 font-medium">
                      <Crown className="h-4 w-4 text-[#E50914]" /> Premium Membership
                    </Link>
                    <Link to="/request" className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#D8D8EC] hover:bg-white/[0.05]">
                      <PlusCircle className="h-4 w-4 text-[#E50914]" /> Request a Movie
                    </Link>
                    <Link to="/my-requests" className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#D8D8EC] hover:bg-white/[0.05]">
                      <ListChecks className="h-4 w-4 text-[#8D8DA6]" /> My Requests
                    </Link>
                    <Link to="/my-list" className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#D8D8EC] hover:bg-white/[0.05]">
                      <Bookmark className="h-4 w-4 text-[#8D8DA6]" /> My List
                    </Link>
                    <Link to="/downloads" className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#D8D8EC] hover:bg-white/[0.05]">
                      <Download className="h-4 w-4 text-[#8D8DA6]" /> Downloads
                    </Link>
                    <Link to="/notifications" className="flex items-center justify-between px-4 py-2 text-sm text-[#D8D8EC] hover:bg-white/[0.05]">
                      <span className="flex items-center gap-2.5">
                        <Bell className="h-4 w-4 text-[#8D8DA6]" /> Notifications
                      </span>
                      {unreadIds.length > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#E50914] text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                          {unreadIds.length}
                        </span>
                      )}
                    </Link>
                    <Link to="/history" className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#D8D8EC] hover:bg-white/[0.05]">
                      <Film className="h-4 w-4 text-[#8D8DA6]" /> Watch History
                    </Link>
                    <PWAInstallMenuItem
                      onAction={() => setMenuOpen(false)}
                      onOpenGuide={() => setInstallGuideOpen(true)}
                    />
                    {isAdmin && (
                      <Link to="/admin" className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#C4B5FD] hover:bg-[#8B5CF6]/10 border-t border-white/[0.06] mt-1">
                        <LayoutDashboard className="h-4 w-4 text-[#8B5CF6]" /> Admin Studio
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => void logout().then(() => navigate('/'))}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-[#F87171] hover:bg-[#E50914]/10 border-t border-white/[0.06] mt-1"
                    >
                      <LogOut className="h-4 w-4" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/login"
                className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <BottomNav />
      <InstallGuideModal
        open={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        isIOS={isIOS}
        isAndroid={isAndroid}
        isInIframe={isInIframe}
      />
    </>
  );
}
