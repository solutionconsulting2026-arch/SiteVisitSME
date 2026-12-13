import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useVisitStore } from '../store/visitStore';

export function ToastContainer() {
  const toasts = useVisitStore((s) => s.toasts);
  const dismissToast = useVisitStore((s) => s.dismissToast);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timers = toasts.map((t) => window.setTimeout(() => dismissToast(t.id), 5000));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [toasts, dismissToast]);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-24 sm:bottom-5 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 sm:w-96 pointer-events-none"
    >
      {toasts.map((t) => {
        const Icon =
          t.tone === 'success'
            ? CheckCircle2
            : t.tone === 'danger' || t.tone === 'warning'
              ? AlertCircle
              : Info;
        const iconColor =
          t.tone === 'success'
            ? 'text-success'
            : t.tone === 'danger'
              ? 'text-danger'
              : t.tone === 'warning'
                ? 'text-warning'
                : 'text-primary';

        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 rounded-card border border-line bg-surface p-3.5 shadow-sm"
          >
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-14 font-semibold text-ink">{t.title}</p>
              {t.message && <p className="mt-0.5 text-12 text-muted">{t.message}</p>}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 text-muted hover:bg-bg hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
