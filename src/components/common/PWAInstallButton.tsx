import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  Monitor,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useToast } from '../../contexts/ToastContext';

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  isIOS: boolean;
  isAndroid: boolean;
  isInIframe: boolean;
}

export function InstallGuideModal({
  open,
  onClose,
  isIOS,
  isAndroid,
  isInIframe,
}: InstallGuideModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const title = isIOS
    ? 'Install on iPhone or iPad'
    : isAndroid
      ? 'Install OTT HUB on Android'
      : 'Install OTT HUB App';

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#11111A] border border-white/10 shadow-2xl overflow-hidden text-[#F5F5FA]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 border-b border-white/[0.06]">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="OTT HUB app icon"
              className="h-12 w-12 rounded-xl border border-white/10 shrink-0 object-cover"
            />
            <div className="min-w-0">
              <h2 id="pwa-install-title" className="font-display text-lg font-bold text-white leading-tight">
                {title}
              </h2>
              <p className="text-xs text-[#A1A1B5] mt-0.5">
                Full-screen app experience on your home screen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-[#8D8DA6] hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Steps */}
        <div className="px-5 py-4 space-y-4">
          {isInIframe && (
            <div className="rounded-xl bg-[#E50914]/10 border border-[#E50914]/30 px-3.5 py-3 text-xs text-[#FCA5A5] leading-relaxed space-y-2">
              <p>
                Browser install prompts are blocked inside an embedded preview window. Copy the link and open it directly in Chrome or Safari to install OTT HUB as an app.
              </p>
              {currentUrl && (
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#c80812] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Link copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy App Link
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {isIOS ? (
            <ol className="space-y-3 text-sm text-[#D8D8EC]">
              <li className="flex items-start gap-3">
                <span className="h-6 w-6 rounded-full bg-white/[0.08] text-xs font-semibold text-white flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span className="leading-relaxed">
                  Open this site in <strong className="text-white">Safari</strong> and tap the{' '}
                  <Share className="inline h-3.5 w-3.5 text-[#8B5CF6] -mt-0.5 mx-0.5" />{' '}
                  <strong className="text-white">Share</strong> button.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="h-6 w-6 rounded-full bg-white/[0.08] text-xs font-semibold text-white flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span className="leading-relaxed">
                  Scroll down and tap{' '}
                  <PlusSquare className="inline h-3.5 w-3.5 text-[#8B5CF6] -mt-0.5 mx-0.5" />{' '}
                  <strong className="text-white">Add to Home Screen</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="h-6 w-6 rounded-full bg-white/[0.08] text-xs font-semibold text-white flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span className="leading-relaxed">
                  Tap <strong className="text-white">Add</strong> to launch OTT HUB like a native app.
                </span>
              </li>
            </ol>
          ) : isAndroid ? (
            <ol className="space-y-3 text-sm text-[#D8D8EC]">
              <li className="flex items-start gap-3">
                <span className="h-6 w-6 rounded-full bg-white/[0.08] text-xs font-semibold text-white flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span className="leading-relaxed">
                  Open this site in <strong className="text-white">Google Chrome</strong> on your Android phone.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="h-6 w-6 rounded-full bg-white/[0.08] text-xs font-semibold text-white flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span className="leading-relaxed">
                  Tap the menu icon{' '}
                  <MoreVertical className="inline h-3.5 w-3.5 text-[#E50914] -mt-0.5 mx-0.5" />{' '}
                  at the top right.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="h-6 w-6 rounded-full bg-white/[0.08] text-xs font-semibold text-white flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span className="leading-relaxed">
                  Select <strong className="text-white">Install app</strong> or{' '}
                  <strong className="text-white">Add to Home screen</strong>, then confirm.
                </span>
              </li>
            </ol>
          ) : (
            <div className="space-y-3.5 text-sm text-[#D8D8EC]">
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-lg bg-[#E50914]/15 flex items-center justify-center shrink-0 mt-0.5">
                  <Smartphone className="h-4 w-4 text-[#E50914]" />
                </div>
                <p className="leading-relaxed">
                  <strong className="text-white block mb-0.5">Android (Chrome)</strong>
                  Tap the <MoreVertical className="inline h-3.5 w-3.5 -mt-0.5" /> menu and choose{' '}
                  <strong className="text-white">Install app</strong> or{' '}
                  <strong className="text-white">Add to Home screen</strong>.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-lg bg-[#8B5CF6]/15 flex items-center justify-center shrink-0 mt-0.5">
                  <Monitor className="h-4 w-4 text-[#C4B5FD]" />
                </div>
                <p className="leading-relaxed">
                  <strong className="text-white block mb-0.5">Desktop (Chrome / Edge)</strong>
                  Click the install icon in the browser address bar or open browser menu →{' '}
                  <strong className="text-white">Install OTT HUB</strong>.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/[0.06] flex items-center justify-end gap-2 bg-[#0D0D14]">
          {!isInIframe && currentUrl && (
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-3.5 py-2 text-xs font-medium text-[#D8D8EC] transition-colors"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#E50914] hover:bg-[#c80812] px-4 py-2 text-xs font-semibold text-white transition-colors"
          >
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const { showToast } = useToast();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        showToast('OTT HUB installed', 'Launch OTT HUB anytime from your home screen.', 'success');
      } else if (outcome === 'unavailable') {
        setGuideOpen(true);
      }
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="Install OTT HUB app"
        className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#c80812] active:scale-95 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-all shadow-lg shadow-[#E50914]/25"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className="sm:hidden">Install</span>
        <span className="hidden sm:inline">Install App</span>
      </button>

      <InstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        isIOS={isIOS}
        isAndroid={isAndroid}
        isInIframe={isInIframe}
      />
    </>
  );
}

export function PWAInstallMenuItem({
  onAction,
  onOpenGuide,
}: {
  onAction?: () => void;
  onOpenGuide?: () => void;
}) {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const { showToast } = useToast();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      onAction?.();
      const outcome = await install();
      if (outcome === 'accepted') {
        showToast('OTT HUB installed', 'Launch OTT HUB anytime from your home screen.', 'success');
      } else if (outcome === 'unavailable') {
        if (onOpenGuide) onOpenGuide();
        else setGuideOpen(true);
      }
      return;
    }
    if (onOpenGuide) {
      onAction?.();
      onOpenGuide();
    } else {
      setGuideOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-[#FCA5A5] hover:bg-[#E50914]/10 font-medium"
      >
        <Smartphone className="h-4 w-4 text-[#E50914]" /> Install App
      </button>
      {!onOpenGuide && (
        <InstallGuideModal
          open={guideOpen}
          onClose={() => setGuideOpen(false)}
          isIOS={isIOS}
          isAndroid={isAndroid}
          isInIframe={isInIframe}
        />
      )}
    </>
  );
}
