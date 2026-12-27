import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

type ToastTone = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => {
        const withoutDuplicate = prev.filter(
          (item) => !(item.message === message && item.tone === tone),
        );
        return [...withoutDuplicate.slice(-2), { id, message, tone }];
      });
      setTimeout(() => dismiss(id), 4000);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-20 left-4 right-4 z-50 flex flex-col items-center gap-2 md:bottom-6 md:left-auto md:right-6 md:items-end"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            className={`pointer-events-auto flex w-full max-w-sm items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg backdrop-blur ${
              item.tone === 'error'
                ? 'border-red-500/40 bg-surface text-red-600 dark:text-red-400'
                : item.tone === 'success'
                  ? 'border-mintborder bg-surface text-brand-text'
                  : 'border-hairline bg-surface text-ink'
            }`}
          >
            <div className="flex items-center gap-2">
              {item.tone === 'error' ? (
                <AlertCircle size={16} className="shrink-0" />
              ) : item.tone === 'success' ? (
                <CheckCircle2 size={16} className="shrink-0 text-brand" />
              ) : (
                <Info size={16} className="shrink-0 text-brand" />
              )}
              <span>{item.message}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => dismiss(item.id)}
              className="text-ink-muted hover:text-ink"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
