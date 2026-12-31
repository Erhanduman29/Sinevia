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

const ACCENTS: Record<string, string> = {
  success: 'border-l-green-400/80',
  warning: 'border-l-amber-400/80',
  error: 'border-l-red-400/80',
  info: 'border-l-blue-400/80',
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
      className={`flex flex-col gap-2 bg-ink-900/95 backdrop-blur-md border border-ink-700 border-l-4 ${ACCENTS[toast.type] || ACCENTS.info} rounded-xl px-3 py-2.5 sm:px-3.5 sm:py-3 shadow-xl animate-slide-in-right w-[min(23rem,calc(100vw-1.5rem))] sm:w-auto sm:max-w-[min(23rem,calc(100vw-2rem))]`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="flex items-start gap-2">
        <Icon size={17} className={`${COLORS[toast.type] || COLORS.info} shrink-0 mt-0.5`} aria-hidden="true" />
        <span className="text-[13px] sm:text-sm text-ink-100 leading-snug flex-1 min-w-0 break-words">
          {toast.message}
        </span>
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="Bildirimi kapat"
          className="-mr-1.5 -mt-1.5 shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-ink-400 hover:text-ink-100 hover:bg-white/5 transition-colors"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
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
          className="self-end shrink-0 min-h-9 sm:min-h-10 px-3 py-1.5 rounded-lg text-[11.5px] sm:text-xs font-extrabold text-gold-300 bg-gold-500/15 border border-gold-500/30 hover:bg-gold-500/25 transition-colors"
        >
          {toast.action.label}
        </button>
      )}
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
  const rightInset = 'max(0.75rem, env(safe-area-inset-right))';
  return (
    <div
      className="fixed z-[70] flex flex-col gap-2 items-end pointer-events-none right-[max(0.75rem,env(safe-area-inset-right))] sm:right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom)+var(--sv-toast-offset,0px))] md:bottom-[calc(1rem+var(--sv-toast-offset,0px))]"
      style={{
        ['--sv-toast-offset' as string]: `${stackOffset > 0 ? stackOffset + 8 : 0}px`,
        right: rightInset,
      }}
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
