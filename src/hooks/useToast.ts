import { useCallback, useEffect, useRef, useState } from 'react';
import type { ToastAction, ToastMessage } from '../components/Toast';

export type ToastTone = NonNullable<ToastMessage['tone']>;

export interface ShowToastOptions {
  action?: ToastAction;
  durationMs?: number;
}

export interface ToastController {
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastTone, options?: ShowToastOptions) => void;
  dismissToast: () => void;
}

export function useToast(): ToastController {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (text: string, tone: ToastTone = 'success', options?: ShowToastOptions) => {
      setToast({ id: Date.now(), text, tone, action: options?.action });
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        setToast(null);
      }, options?.durationMs ?? 3600);
    },
    [],
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  return { toast, showToast, dismissToast };
}
