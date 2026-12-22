import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  title: string;
  message?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (title: string, message?: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((title: string, message?: string, variant: ToastVariant = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, message, variant }]);
    window.setTimeout(() => dismiss(id), 4200);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed right-4 bottom-20 md:bottom-6 z-50 flex flex-col gap-2.5 w-[min(360px,calc(100vw-2rem))] pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex items-start gap-3 rounded-xl bg-[#141420]/95 backdrop-blur-md border border-white/10 px-4 py-3 shadow-2xl text-sm transition-all"
          >
            <div className="mt-0.5 shrink-0">
              {toast.variant === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
              {toast.variant === 'error' && <AlertCircle className="h-4 w-4 text-[#E50914]" />}
              {toast.variant === 'info' && <Info className="h-4 w-4 text-[#8B5CF6]" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-medium text-white leading-snug">{toast.title}</p>
              {toast.message && (
                <p className="mt-0.5 text-xs text-[#A1A1B5] leading-relaxed">{toast.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              className="shrink-0 text-[#707089] hover:text-white transition-colors p-0.5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
