import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { HapticIntensity } from '../types/calendar';
import { triggerHapticSelection } from '../utils/haptics';
import {
  MOTION_EASING,
  isTopmostActiveOverlay,
  prefersReducedMotion,
} from '../utils/motion';
import {
  SWIPE_EXIT_DURATION_MS,
  SWIPE_SPRING_RETURN_MS,
  computeDynamicDismissThreshold,
  hasActiveTextSelection,
  hasScrolledAncestorBetween,
  isInteractiveDragTarget,
  recordDragVelocitySample,
  resolveBackdropOpacityForDrag,
  resolveDragVelocity,
  resolveSwipeDismissOutcome,
  resolveSwipeDragOffset,
  shouldEngageSwipeDrag,
  shouldStartBodySwipeDismiss,
  type DragVelocitySample,
} from '../utils/swipeDismiss';

export interface UseSwipeToDismissOptions {
  /** Whether the overlay is currently open (used to reset inline transforms on reopen). */
  open: boolean;
  /** Standard dismiss callback (same path as close button / Escape / backdrop tap). */
  onDismiss: () => void;
  /** Optional overlay ID from `useOverlayPresence` so nested overlays never collide. */
  overlayId?: number;
  /** When false (e.g. dirty form or busy async operation), spring back instead of flying off-screen. */
  canDismissDirectly?: boolean;
  /** Optional handler invoked when release crosses threshold while `canDismissDirectly === false`. */
  onGuardedDismiss?: () => void;
  /** Optional quiet dismiss callback when threshold haptic has already fired. */
  onDismissQuietly?: () => void;
  /** Disable swipe gesture completely when needed. */
  enabled?: boolean;
  /** Allow starting a swipe-down from the panel body when scrolled to top. */
  allowBodyDrag?: boolean;
  /** Enable/configure subtle threshold detent haptic. */
  hapticsEnabled?: boolean;
  hapticIntensity?: HapticIntensity;
}

interface DragSession {
  pointerId: number;
  source: 'handle' | 'body';
  startX: number;
  startY: number;
  currentOffset: number;
  state: 'pending' | 'dragging' | 'cancelled';
  captureTarget: HTMLElement | null;
  crossedThreshold: boolean;
  samples: DragVelocitySample[];
  panelHeight: number;
  dismissThreshold: number;
}

/**
 * Reusable 60 Hz swipe-down-to-dismiss hook for bottom sheets, modals, and cards.
 *
 * Uses Pointer Events + `requestAnimationFrame` direct DOM transforms (`translate3d`
 * and backdrop `opacity`) so drags stay fluid on 4 GB / 60 Hz Android WebViews with
 * zero React re-renders per frame.
 */
export function useSwipeToDismiss({
  open,
  onDismiss,
  overlayId,
  canDismissDirectly = true,
  onGuardedDismiss,
  onDismissQuietly,
  enabled = true,
  allowBodyDrag = true,
  hapticsEnabled = true,
  hapticIntensity = 'light',
}: UseSwipeToDismissOptions) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const sessionRef = useRef<DragSession | null>(null);
  const rafRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const dismissedBySwipeRef = useRef(false);

  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const onDismissQuietlyRef = useRef(onDismissQuietly);
  onDismissQuietlyRef.current = onDismissQuietly;
  const onGuardedDismissRef = useRef(onGuardedDismiss);
  onGuardedDismissRef.current = onGuardedDismiss;
  const canDismissDirectlyRef = useRef(canDismissDirectly);
  canDismissDirectlyRef.current = canDismissDirectly;
  const overlayIdRef = useRef(overlayId);
  overlayIdRef.current = overlayId;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const allowBodyDragRef = useRef(allowBodyDrag);
  allowBodyDragRef.current = allowBodyDrag;
  const hapticsEnabledRef = useRef(hapticsEnabled);
  hapticsEnabledRef.current = hapticsEnabled;
  const hapticIntensityRef = useRef(hapticIntensity);
  hapticIntensityRef.current = hapticIntensity;

  const cancelPendingFrame = useCallback(() => {
    if (rafRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const clearInlineStyles = useCallback(() => {
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (panel) {
      panel.style.transition = '';
      panel.style.transform = '';
      panel.style.animation = '';
      panel.removeAttribute('data-swipe-dismissed');
      panel.removeAttribute('data-swipe-dragging');
    }
    if (backdrop) {
      backdrop.style.transition = '';
      backdrop.style.opacity = '';
      backdrop.style.animation = '';
      backdrop.removeAttribute('data-swipe-dismissed');
    }
  }, []);

  const applyFrameStyles = useCallback((offsetPx: number, panelHeightPx: number) => {
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (panel) {
      panel.style.animation = 'none';
      panel.style.transition = 'none';
      panel.style.transform = `translate3d(0, ${offsetPx}px, 0)`;
    }
    if (backdrop) {
      backdrop.style.animation = 'none';
      backdrop.style.transition = 'none';
      backdrop.style.opacity = String(resolveBackdropOpacityForDrag(offsetPx, panelHeightPx));
    }
  }, []);

  const animateSpringReturn = useCallback(() => {
    clearSettleTimer();
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (prefersReducedMotion()) {
      clearInlineStyles();
      return;
    }
    if (panel) {
      panel.removeAttribute('data-swipe-dragging');
      panel.style.animation = 'none';
      panel.style.transition = `transform ${SWIPE_SPRING_RETURN_MS}ms ${MOTION_EASING.standard}`;
      panel.style.transform = 'translate3d(0, 0, 0)';
    }
    if (backdrop) {
      backdrop.style.animation = 'none';
      backdrop.style.transition = `opacity ${SWIPE_SPRING_RETURN_MS}ms ${MOTION_EASING.gentle}`;
      backdrop.style.opacity = '1';
    }
    if (typeof window !== 'undefined') {
      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null;
        if (!sessionRef.current && !dismissedBySwipeRef.current) {
          clearInlineStyles();
        }
      }, SWIPE_SPRING_RETURN_MS + 30);
    }
  }, [clearInlineStyles, clearSettleTimer]);

  const animateSwipeExit = useCallback(
    (crossedThreshold: boolean) => {
      clearSettleTimer();
      dismissedBySwipeRef.current = true;

      const panel = panelRef.current;
      const backdrop = backdropRef.current;

      if (prefersReducedMotion()) {
        clearInlineStyles();
        if (crossedThreshold && onDismissQuietlyRef.current) {
          onDismissQuietlyRef.current();
        } else {
          onDismissRef.current();
        }
        return;
      }

      if (panel) {
        panel.removeAttribute('data-swipe-dragging');
        panel.setAttribute('data-swipe-dismissed', 'true');
        panel.style.animation = 'none';
        panel.style.transition = `transform ${SWIPE_EXIT_DURATION_MS}ms ${MOTION_EASING.exit}`;
        panel.style.transform = 'translate3d(0, 100%, 0)';
      }
      if (backdrop) {
        backdrop.setAttribute('data-swipe-dismissed', 'true');
        backdrop.style.animation = 'none';
        backdrop.style.transition = `opacity ${SWIPE_EXIT_DURATION_MS}ms ${MOTION_EASING.exit}`;
        backdrop.style.opacity = '0';
      }

      if (typeof window !== 'undefined') {
        settleTimerRef.current = window.setTimeout(() => {
          settleTimerRef.current = null;
          clearInlineStyles();
          dismissedBySwipeRef.current = false;
        }, SWIPE_EXIT_DURATION_MS + 60);
      }

      if (crossedThreshold && onDismissQuietlyRef.current) {
        onDismissQuietlyRef.current();
      } else {
        onDismissRef.current();
      }
    },
    [clearInlineStyles, clearSettleTimer],
  );

  // Reset stale styles whenever the overlay reopens
  useEffect(() => {
    if (open) {
      dismissedBySwipeRef.current = false;
      sessionRef.current = null;
      cancelPendingFrame();
      clearSettleTimer();
      clearInlineStyles();
    }
  }, [open, cancelPendingFrame, clearSettleTimer, clearInlineStyles]);

  // Always clean up timers, rAF, and inline styles on unmount
  useEffect(() => {
    return () => {
      sessionRef.current = null;
      cancelPendingFrame();
      clearSettleTimer();
      clearInlineStyles();
    };
  }, [cancelPendingFrame, clearSettleTimer, clearInlineStyles]);

  const startSession = useCallback(
    (e: ReactPointerEvent<HTMLElement>, source: 'handle' | 'body') => {
      if (!enabledRef.current || dismissedBySwipeRef.current) return;
      if (sessionRef.current !== null) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const id = overlayIdRef.current;
      if (typeof id === 'number' && !isTopmostActiveOverlay(id)) return;

      const panel = panelRef.current;
      if (!panel) return;

      if (isInteractiveDragTarget(e.target)) return;
      if (hasActiveTextSelection()) return;

      if (source === 'body') {
        if (!allowBodyDragRef.current) return;
        if (hasScrolledAncestorBetween(e.target, panel)) return;
      }

      const panelHeight = panel.getBoundingClientRect().height;
      const now = performance.now();

      sessionRef.current = {
        pointerId: e.pointerId,
        source,
        startX: e.clientX,
        startY: e.clientY,
        currentOffset: 0,
        state: 'pending',
        captureTarget: e.currentTarget,
        crossedThreshold: false,
        samples: recordDragVelocitySample([], e.clientY, now),
        panelHeight,
        dismissThreshold: computeDynamicDismissThreshold(panelHeight),
      };
    },
    [],
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const session = sessionRef.current;
      if (!session || session.pointerId !== e.pointerId || session.state === 'cancelled') return;

      const dx = e.clientX - session.startX;
      const dy = e.clientY - session.startY;
      const now = performance.now();

      if (session.state === 'pending') {
        const decision =
          session.source === 'body'
            ? shouldStartBodySwipeDismiss({
                scrollTop: hasScrolledAncestorBetween(e.target, panelRef.current) ? 2 : 0,
                dx,
                dy,
                isInteractiveControl: false,
                hasTextSelection: hasActiveTextSelection(),
              })
            : shouldEngageSwipeDrag({ dx, dy, allowUpwardPull: true });

        if (decision === 'wait') return;
        if (decision === 'cancel') {
          session.state = 'cancelled';
          return;
        }

        // Engage smooth drag tracking
        clearSettleTimer();
        session.state = 'dragging';
        panelRef.current?.setAttribute('data-swipe-dragging', 'true');
        try {
          session.captureTarget?.setPointerCapture(e.pointerId);
        } catch {
          // Ignore capture errors on synthetic/unsupported pointers
        }
      }

      e.stopPropagation();

      session.samples = recordDragVelocitySample(session.samples, e.clientY, now);
      const offset = resolveSwipeDragOffset(dy);
      session.currentOffset = offset;

      if (!session.crossedThreshold && offset >= session.dismissThreshold) {
        session.crossedThreshold = true;
        if (hapticsEnabledRef.current) {
          triggerHapticSelection(true, hapticIntensityRef.current);
        }
      } else if (session.crossedThreshold && offset < session.dismissThreshold - 18) {
        session.crossedThreshold = false;
      }

      if (rafRef.current === null && typeof window !== 'undefined') {
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null;
          const active = sessionRef.current;
          if (!active || active.state !== 'dragging') return;
          applyFrameStyles(active.currentOffset, active.panelHeight);
        });
      }
    },
    [applyFrameStyles, clearSettleTimer],
  );

  const finishSession = useCallback(
    (e: ReactPointerEvent<HTMLElement>, cancelled: boolean) => {
      const session = sessionRef.current;
      if (!session || session.pointerId !== e.pointerId) return;
      sessionRef.current = null;

      try {
        if (session.captureTarget?.hasPointerCapture(e.pointerId)) {
          session.captureTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }

      cancelPendingFrame();

      if (session.state !== 'dragging') return;

      e.stopPropagation();

      const now = performance.now();
      const samples = recordDragVelocitySample(session.samples, e.clientY, now);
      const velocityPxPerMs = resolveDragVelocity(samples, now);
      const outcome = resolveSwipeDismissOutcome({
        dy: session.currentOffset,
        velocityPxPerMs,
        panelHeightPx: session.panelHeight,
        cancelled,
        distanceThreshold: session.dismissThreshold,
      });

      if (outcome === 'dismiss') {
        if (!canDismissDirectlyRef.current) {
          animateSpringReturn();
          if (onGuardedDismissRef.current) {
            onGuardedDismissRef.current();
          } else {
            onDismissRef.current();
          }
          return;
        }
        animateSwipeExit(session.crossedThreshold);
      } else {
        animateSpringReturn();
      }
    },
    [animateSpringReturn, animateSwipeExit, cancelPendingFrame],
  );

  const onHandlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => startSession(e, 'handle'),
    [startSession],
  );
  const onBodyPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => startSession(e, 'body'),
    [startSession],
  );
  const onPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => finishSession(e, false),
    [finishSession],
  );
  const onPointerCancel = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => finishSession(e, true),
    [finishSession],
  );

  return {
    panelRef,
    backdropRef,
    handleProps: {
      onPointerDown: onHandlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp,
      onPointerCancel,
    },
    bodyProps: {
      onPointerDown: onBodyPointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp,
      onPointerCancel,
    },
  };
}
