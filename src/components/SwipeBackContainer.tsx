import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { triggerHapticSelection } from '../utils/haptics';
import { prefersReducedMotion } from '../utils/motion';

interface SwipeBackContainerProps {
  enabled: boolean;
  onBack: () => void;
  hapticsEnabled?: boolean;
  hapticIntensity?: 'light' | 'medium' | 'strong';
  children: ReactNode;
}

const INTERACTIVE_EXCLUDE_SELECTOR =
  'input, textarea, select, button, a, [data-horizontal-scroll="true"], [role="slider"]';

const AXIS_LOCK_PX = 10;
const COMMIT_RATIO = 0.28;
const COMMIT_VELOCITY = 0.55; // px/ms

/**
 * Gesture-safe horizontal swipe-back wrapper strictly for non-carousel secondary screens
 * (Year Overview, Alerts, Settings). Never used on CalendarView so month swiping stays clean.
 */
export function SwipeBackContainer({
  enabled,
  onBack,
  hapticsEnabled = true,
  hapticIntensity = 'medium',
  children,
}: SwipeBackContainerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const stateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    axis: 'none' | 'horizontal' | 'vertical';
  } | null>(null);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!enabled) return;
    // Ignore mouse drags and non-primary touches so desktop selection works normally.
    if (event.pointerType === 'mouse') return;
    const target = event.target as HTMLElement | null;
    if (target?.closest(INTERACTIVE_EXCLUDE_SELECTOR)) return;

    stateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTime: performance.now(),
      axis: 'none',
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = stateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;

    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;

    if (state.axis === 'none') {
      if (Math.abs(dx) < AXIS_LOCK_PX && Math.abs(dy) < AXIS_LOCK_PX) return;
      // Only lock horizontal swipe-back when pulling right (forward->back) more strongly than scrolling.
      if (dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        state.axis = 'horizontal';
        setIsDragging(true);
      } else {
        state.axis = 'vertical';
        return;
      }
    }

    if (state.axis === 'horizontal') {
      const clamped = Math.max(0, Math.min(dx, window.innerWidth * 0.85));
      // Mild tactile resistance near start
      const eased = prefersReducedMotion() ? 0 : clamped * 0.86;
      setDragOffsetX(eased);
    }
  };

  const finishGesture = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const state = stateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    stateRef.current = null;

    const wasHorizontal = state.axis === 'horizontal';
    const dx = Math.max(0, event.clientX - state.startX);
    const dt = Math.max(16, performance.now() - state.startTime);
    const velocity = dx / dt;
    const width = Math.max(320, window.innerWidth);

    setIsDragging(false);
    setDragOffsetX(0);

    if (
      !cancelled &&
      wasHorizontal &&
      (dx >= width * COMMIT_RATIO || (dx >= 56 && velocity >= COMMIT_VELOCITY))
    ) {
      triggerHapticSelection(hapticsEnabled, hapticIntensity);
      onBack();
    }
  };

  return (
    <div
      ref={containerRef}
      data-swipe-back={enabled ? 'enabled' : 'disabled'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishGesture(e, false)}
      onPointerCancel={(e) => finishGesture(e, true)}
      style={{
        transform: dragOffsetX > 0 ? `translate3d(${dragOffsetX}px, 0, 0)` : undefined,
        transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className="motion-reduce:!transform-none motion-reduce:!transition-none"
    >
      {children}
    </div>
  );
}
