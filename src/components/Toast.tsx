import { CheckCircle2, Info, X } from 'lucide-react';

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
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-fade-slide fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-[60] mx-auto max-w-sm rounded-2xl border border-white/15 bg-[#123104]/95 px-4 py-3 text-sm text-white shadow-[0_14px_32px_rgba(18,49,4,0.28)] backdrop-blur-xl md:inset-x-auto md:bottom-5 md:right-5"
    >
      <div className="flex items-center gap-2.5">
        {toast.tone === 'info' ? (
          <Info className="h-4 w-4 shrink-0 text-[#BCE0A8]" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#86EFAC]" />
        )}
        <span className="leading-snug">{toast.text}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="ml-auto shrink-0 rounded-full p-1 text-white/70 hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
