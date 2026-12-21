import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ToastItem } from '../context/AppContext';

const ICONS: Record<string, typeof CheckCircle2> = {
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
  info: Info,
};

const COLORS: Record<string, string> = {
  success: 'text-green-400',
  warning: 'text-amber-400',
  error: 'text-red-400',
  info: 'text-blue-400',
};

interface ToastRowProps {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}

function ToastRow({ toast, onDismiss }: ToastRowProps) {
  const Icon = ICONS[toast.type] || Info;
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(toast.duration ?? 3200);
  const startedAtRef = useRef(Date.now());

  useEffect(() => {
    if (paused) return;
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => onDismiss(toast.id), Math.max(400, remainingRef.current));
    return () => {
      window.clearTimeout(timer);
      remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
    };
  }, [paused, toast.id, onDismiss]);

  return (
    <div
      className="flex items-start gap-2.5 bg-ink-900 border border-ink-700 rounded-lg px-3.5 py-3 shadow-xl animate-slide-in-right max-w-[min(22rem,calc(100vw-2rem))]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon size={18} className={`${COLORS[toast.type] || COLORS.info} shrink-0 mt-0.5`} aria-hidden="true" />
      <span className="text-sm text-ink-200 leading-snug flex-1 min-w-0 break-words">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            try {
              toast.action?.onClick();
            } finally {
              onDismiss(toast.id);
            }
          }}
          className="shrink-0 px-2 py-1 rounded-md text-xs font-extrabold text-gold-300 bg-gold-500/15 border border-gold-500/30 hover:bg-gold-500/25 transition-colors"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Bildirimi kapat"
        className="shrink-0 -mr-1 -mt-1 w-7 h-7 rounded-md flex items-center justify-center text-ink-400 hover:text-ink-100 hover:bg-white/5 transition-colors"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

export default function Toasts({
  toasts,
  stackOffset = 0,
  onDismiss,
}: {
  toasts: ToastItem[];
  stackOffset?: number;
  onDismiss?: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      className="fixed right-4 z-[70] flex flex-col gap-2 items-end pointer-events-none bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-[calc(1rem+var(--sv-toast-offset,0px))]"
      style={{ ['--sv-toast-offset' as string]: `${stackOffset + 16}px` }}
      role="status"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto">
          <ToastRow toast={t} onDismiss={onDismiss || (() => {})} />
        </div>
      ))}
    </div>
  );
}
