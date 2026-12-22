import { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    let timer: number | undefined;

    const handleOffline = () => {
      window.clearTimeout(timer);
      setShowReconnected(false);
      setIsOnline(false);
    };

    const handleOnline = () => {
      setIsOnline(true);
      setShowReconnected(true);
      timer = window.setTimeout(() => setShowReconnected(false), 3000);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (isOnline && !showReconnected) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed left-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 z-50 flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium shadow-2xl backdrop-blur-md transition-all ${
        isOnline
          ? 'bg-emerald-950/90 border-emerald-500/30 text-emerald-200'
          : 'bg-[#181018]/95 border-[#E50914]/40 text-[#FCA5A5]'
      }`}
    >
      {isOnline ? (
        <>
          <Wifi className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>Back online</span>
        </>
      ) : (
        <>
          <WifiOff className="h-3.5 w-3.5 text-[#E50914] shrink-0" />
          <span>You&apos;re offline — cached pages remain available</span>
        </>
      )}
    </div>
  );
}
