import { CheckCircle2, Info, X } from 'lucide-react';
import { useRef } from 'react';
import { useExitPresence } from '../utils/useExitPresence';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'info';
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  const lastToastRef = useRef<ToastMessage | null>(toast);
  if (toast) {
    lastToastRef.current = toast;
  }

  const { present, closing } = useExitPresence(Boolean(toast), 280);
  const displayToast = toast ?? lastToastRef.current;

  if (!present || !displayToast) return null;

  return (
    <div
      key={displayToast.id}
      role="status"
      aria-live="polite"
      className={`${
        closing ? 'animate-toast-exit pointer-events-none' : 'animate-fade-slide'
      } fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-[60] mx-auto max-w-sm rounded-2xl border border-[var(--border-hairline)] bg-[var(--text-ink)] px-4 py-3 text-sm text-[var(--bg-surface)] shadow-xl md:inset-x-auto md:bottom-5 md:right-5`}
    >
      <div className="flex items-center gap-2.5">
        {displayToast.tone === 'info' ? (
          <Info className="h-4 w-4 shrink-0 opacity-80" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent)]" />
        )}
        <span className="leading-snug">{displayToast.text}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="pressable ml-auto shrink-0 rounded-full p-1 opacity-75 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
