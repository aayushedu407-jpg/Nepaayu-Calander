import { useCallback, useEffect, useRef } from 'react';

export interface UseLongPressOptions {
  delayMs?: number;
  cancelDistancePx?: number;
  onLongPress: (payload: { key: string; clientX: number; clientY: number }) => void;
}

/**
 * Reusable long-press detector that cancels immediately if the user starts
 * sliding horizontally/vertically, preventing conflicts with pill scrubbing or scroll.
 */
export function useLongPress({
  delayMs = 420,
  cancelDistancePx = 6,
  onLongPress,
}: UseLongPressOptions) {
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<{ pointerId: number; x: number; y: number; key: string } | null>(null);
  const didTriggerRef = useRef(false);
  const onLongPressRef = useRef(onLongPress);
  onLongPressRef.current = onLongPress;

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startRef.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  const start = useCallback(
    (key: string, pointerId: number, clientX: number, clientY: number) => {
      cancel();
      didTriggerRef.current = false;
      startRef.current = { pointerId, x: clientX, y: clientY, key };
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        didTriggerRef.current = true;
        onLongPressRef.current({ key, clientX, clientY });
      }, delayMs);
    },
    [cancel, delayMs],
  );

  const checkMove = useCallback(
    (pointerId: number, clientX: number, clientY: number) => {
      const origin = startRef.current;
      if (!origin || origin.pointerId !== pointerId) return;
      const dist = Math.hypot(clientX - origin.x, clientY - origin.y);
      if (dist >= cancelDistancePx) {
        cancel();
      }
    },
    [cancel, cancelDistancePx],
  );

  const consumeTriggered = useCallback((): boolean => {
    if (!didTriggerRef.current) return false;
    didTriggerRef.current = false;
    return true;
  }, []);

  return { start, checkMove, cancel, consumeTriggered };
}
