import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useRef } from 'react';
import { MOTION_DURATION_MS, MOTION_PRESETS, useExitPresence } from '../utils/motion';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'info' | 'warning' | 'error';
  action?: ToastAction;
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

  const { present, closing } = useExitPresence(Boolean(toast), MOTION_DURATION_MS.toastExit);
  const displayToast = toast ?? lastToastRef.current;

  if (!present || !displayToast) return null;

  const tone = displayToast.tone ?? 'success';
  const borderClass =
    tone === 'error'
      ? 'border-[var(--danger-border)]'
      : tone === 'warning'
        ? 'border-[var(--warning-border)]'
        : 'border-[var(--border-strong)]';

  return (
    <div
      key={displayToast.id}
      role="status"
      aria-live="polite"
      className={`${
        closing ? MOTION_PRESETS.toast.exitClass : MOTION_PRESETS.toast.enterClass
      } fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-[90] mx-auto max-w-sm rounded-2xl border ${borderClass} bg-[var(--bg-elevated)] px-4 py-3 text-sm font-medium text-[var(--text-ink)] shadow-[var(--modal-shadow)] md:inset-x-auto md:bottom-5 md:right-5`}
    >
      <div className="flex items-center gap-2.5">
        {tone === 'error' ? (
          <XCircle className="h-4 w-4 shrink-0 text-[var(--danger-ink)]" />
        ) : tone === 'warning' ? (
          <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--warning)]" />
        ) : tone === 'info' ? (
          <Info className="h-4 w-4 shrink-0 text-[var(--accent-ink)]" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--success)]" />
        )}
        <span className="min-w-0 flex-1 leading-snug">{displayToast.text}</span>
        {displayToast.action && (
          <button
            type="button"
            data-testid="toast-action-btn"
            onClick={() => {
              displayToast.action?.onClick();
              onDismiss();
            }}
            className="pressable shrink-0 rounded-full bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-bold text-[var(--accent-ink)] hover:opacity-90"
          >
            {displayToast.action.label}
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="pressable -my-2 -mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
        >
          <X aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
