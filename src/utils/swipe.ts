export type SwipeAxis = 'none' | 'horizontal' | 'vertical';
export type SwipeDirection = 'prev' | 'next' | 'none';

export const SWIPE_AXIS_LOCK_PX = 8;
export const SWIPE_MIN_VELOCITY_PX_PER_MS = 0.35;
export const SWIPE_MIN_DISTANCE_RATIO = 0.22;
export const SWIPE_MIN_DISTANCE_FLOOR_PX = 52;
export const SWIPE_FLICK_DISTANCE_PX = 24;
export const BOUNDARY_RESISTANCE = 0.24;

/**
 * Determines whether a pointer drag intends to scroll vertically or swipe
 * horizontally between calendar months. Returns 'none' below the deadzone
 * so normal date taps remain completely unaffected.
 */
export function lockSwipeAxis(
  dx: number,
  dy: number,
  deadzonePx: number = SWIPE_AXIS_LOCK_PX,
): SwipeAxis {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < deadzonePx && absY < deadzonePx) return 'none';
  return absX > absY ? 'horizontal' : 'vertical';
}

/**
 * Applies soft rubber-band resistance when dragging past the earliest
 * or latest supported BS month (1970 Baisakh / 2100 Chaitra).
 */
export function applyBoundaryResistance(
  dx: number,
  canGoPrev: boolean,
  canGoNext: boolean,
): number {
  if (dx > 0 && !canGoPrev) return dx * BOUNDARY_RESISTANCE;
  if (dx < 0 && !canGoNext) return dx * BOUNDARY_RESISTANCE;
  return dx;
}

/**
 * Decides whether a released horizontal drag should advance to the next
 * month, return to the previous month, or snap back to the current month.
 * Negative dx = finger dragged left = advance to next month.
 * Positive dx = finger dragged right = return to previous month.
 */
export function resolveSwipeDecision(params: {
  dx: number;
  elapsedMs: number;
  containerWidth: number;
  canGoPrev: boolean;
  canGoNext: boolean;
}): SwipeDirection {
  const { dx, elapsedMs, containerWidth, canGoPrev, canGoNext } = params;
  const safeDuration = Math.max(16, elapsedMs);
  const velocity = Math.abs(dx) / safeDuration;
  const distanceThreshold = Math.max(
    SWIPE_MIN_DISTANCE_FLOOR_PX,
    containerWidth * SWIPE_MIN_DISTANCE_RATIO,
  );
  const isCommitted =
    Math.abs(dx) >= distanceThreshold ||
    (velocity >= SWIPE_MIN_VELOCITY_PX_PER_MS && Math.abs(dx) >= SWIPE_FLICK_DISTANCE_PX);

  if (!isCommitted) return 'none';
  if (dx < 0 && canGoNext) return 'next';
  if (dx > 0 && canGoPrev) return 'prev';
  return 'none';
}
