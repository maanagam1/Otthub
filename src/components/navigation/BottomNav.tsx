import { motion } from 'framer-motion';
import { Film, Flame, Home, MessageSquare, User } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useConversations } from '../../hooks/useChat';

interface BottomNavItem {
  id: string;
  to: string;
  label: string;
  icon: typeof Home;
  badge?: number;
  matches: (pathname: string) => boolean;
}

export function BottomNav() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { totalUnread } = useConversations();

  const items: BottomNavItem[] = [
    {
      id: 'home',
      to: '/',
      label: 'Home',
      icon: Home,
      matches: (p) => p === '/',
    },
    {
      id: 'movies',
      to: '/movies',
      label: 'Movies',
      icon: Film,
      matches: (p) => p.startsWith('/movies') || p.startsWith('/watch/movie'),
    },
    {
      id: 'trending',
      to: '/trending',
      label: 'Trending',
      icon: Flame,
      matches: (p) => p.startsWith('/trending'),
    },
    {
      id: 'chat',
      to: user ? '/chat' : '/login',
      label: 'Chat',
      icon: MessageSquare,
      badge: user ? totalUnread : 0,
      matches: (p) => p.startsWith('/chat'),
    },
    {
      id: 'account',
      to: user ? '/profile' : '/login',
      label: user ? 'Profile' : 'Sign In',
      icon: User,
      matches: (p) =>
        p.startsWith('/login') ||
        p.startsWith('/register') ||
        p.startsWith('/profile') ||
        p.startsWith('/my-list') ||
        p.startsWith('/history') ||
        p.startsWith('/downloads'),
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#000000] border-t border-white/10 rounded-t-2xl shadow-[0_-10px_30px_rgba(0,0,0,0.9)] pb-[env(safe-area-inset-bottom,0px)] select-none overflow-hidden"
    >
      <div className="max-w-2xl mx-auto grid grid-cols-5 h-16">
        {items.map(({ id, to, label, icon: Icon, badge = 0, matches }) => {
          const isActive = matches(pathname);

          return (
            <Link
              key={id}
              to={to}
              aria-current={isActive ? 'page' : undefined}
              className="group relative flex flex-col items-center justify-center gap-1 min-w-0 px-1 active:scale-90 transition-transform duration-150 focus:outline-none focus-visible:bg-white/[0.06]"
            >
              <motion.span
                initial={false}
                animate={{
                  scale: isActive ? 1.12 : 1,
                  y: isActive ? -1 : 0,
                }}
                transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                className="relative flex items-center justify-center"
              >
                <Icon
                  className={`h-5 w-5 transition-colors duration-200 ${
                    isActive
                      ? 'text-[#E50914] drop-shadow-[0_0_8px_rgba(229,9,20,0.45)]'
                      : 'text-[#B3B3B3] group-hover:text-white'
                  }`}
                  strokeWidth={isActive ? 2.4 : 1.9}
                />
                {badge > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#E50914] text-[9px] font-bold text-white flex items-center justify-center tabular-nums ring-2 ring-black">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </motion.span>

              <span
                className={`text-[10px] leading-none tracking-[0.01em] truncate max-w-full transition-colors duration-200 ${
                  isActive
                    ? 'font-semibold text-[#E50914]'
                    : 'font-medium text-[#B3B3B3] group-hover:text-white'
                }`}
              >
                {label}
              </span>

              {isActive && (
                <motion.span
                  layoutId="bottom-nav-active-underline"
                  transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                  className="absolute bottom-1.5 h-[2.5px] w-7 rounded-full bg-[#E50914] shadow-[0_0_10px_rgba(229,9,20,0.7)]"
                  aria-hidden="true"
                />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
