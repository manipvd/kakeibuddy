'use client';

import { clsx } from 'clsx';
import { AlertTriangle, CheckCircle2, Info, X, type LucideIcon } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastOptions {
  tone?: ToastTone;
  /** Milliseconds before the toast dismisses itself. `0` keeps it until closed. */
  duration?: number;
}

interface ToastItem extends Required<ToastOptions> {
  id: number;
  message: ReactNode;
}

const DEFAULT_DURATION = 6_000;

const tones: Record<ToastTone, { classes: string; icon: LucideIcon }> = {
  info: {
    classes: 'border-[var(--action-primary)] bg-[var(--selection)] text-[var(--text-primary)]',
    icon: Info,
  },
  success: {
    classes: 'border-green-200 bg-white text-slate-900',
    icon: CheckCircle2,
  },
  warning: {
    classes: 'border-amber-200 bg-white text-slate-900',
    icon: AlertTriangle,
  },
  danger: {
    classes: 'border-red-200 bg-white text-slate-900',
    icon: AlertTriangle,
  },
};

type Notify = (message: ReactNode, options?: ToastOptions) => void;

const ToastContext = createContext<Notify>(() => {});

/** Imperative feedback for mutations and background work: `toast('Saved', { tone: 'success' })`. */
export function useToast(): Notify {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((items) => items.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback<Notify>(
    (message, options = {}) => {
      const id = ++nextId.current;
      const tone = options.tone ?? 'info';
      const duration = options.duration ?? DEFAULT_DURATION;
      setToasts((items) => [...items.slice(-4), { id, message, tone, duration }]);
      if (duration > 0) {
        timers.current.set(
          id,
          setTimeout(() => dismiss(id), duration),
        );
      }
    },
    [dismiss],
  );

  const value = useMemo(() => notify, [notify]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-label="Notifications"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96"
      >
        {toasts.map((toast) => {
          const { classes, icon: Icon } = tones[toast.tone];
          const IconTone =
            toast.tone === 'success'
              ? 'text-green-600'
              : toast.tone === 'warning'
                ? 'text-amber-600'
                : toast.tone === 'danger'
                  ? 'text-red-600'
                  : 'text-[var(--action-primary)]';
          return (
            <div
              key={toast.id}
              role={toast.tone === 'danger' ? 'alert' : 'status'}
              className={clsx(
                'pointer-events-auto flex w-full items-start gap-3 rounded-surface border px-4 py-3 shadow-lg',
                classes,
              )}
            >
              <Icon size={18} className={clsx('mt-0.5 shrink-0', IconTone)} aria-hidden />
              <div className="min-w-0 flex-1 text-sm font-medium">{toast.message}</div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(toast.id)}
                className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={15} aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
