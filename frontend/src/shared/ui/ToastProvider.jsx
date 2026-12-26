import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';

import { ToastContext } from './toastContext';

const VARIANT_STYLES = {
  success: {
    container: 'border-emerald-300 bg-white text-emerald-950',
    icon: 'text-emerald-700',
    Icon: CheckCircle2,
  },
  error: {
    container: 'border-rose-300 bg-white text-rose-950',
    icon: 'text-rose-700',
    Icon: AlertCircle,
  },
  info: {
    container: 'border-blue-300 bg-white text-slate-950',
    icon: 'text-blue-700',
    Icon: Info,
  },
  warning: {
    container: 'border-amber-300 bg-white text-amber-950',
    icon: 'text-amber-700',
    Icon: AlertCircle,
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message, variant = 'info', durationMs = 3800) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [
        ...prev.filter((item) => item.message !== message).slice(-2),
        { id, message, variant },
      ]);
      if (durationMs > 0) {
        setTimeout(() => {
          removeToast(id);
        }, durationMs);
      }
    },
    [removeToast],
  );

  const api = useMemo(
    () => ({
      showToast,
      success: (msg) => showToast(msg, 'success'),
      error: (msg) => showToast(msg, 'error', 5000),
      info: (msg) => showToast(msg, 'info'),
      warning: (msg) => showToast(msg, 'warning', 4500),
    }),
    [showToast],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
      >
        {toasts.map((toast) => {
          const style = VARIANT_STYLES[toast.variant] || VARIANT_STYLES.info;
          const IconComponent = style.Icon;
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-md border px-4 py-3 shadow-sm transition-all ${style.container}`}
            >
              <IconComponent className={`mt-0.5 h-5 w-5 shrink-0 ${style.icon}`} />
              <p className="flex-1 text-sm font-medium leading-relaxed">{toast.message}</p>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="rounded p-0.5 text-slate-600 transition hover:text-slate-950"
                aria-label="Đóng thông báo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
