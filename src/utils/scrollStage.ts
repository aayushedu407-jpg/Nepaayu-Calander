export type NavScrollStage = 'expanded' | 'compact' | 'hidden';

export const NAV_EXPANDED_MAX_Y = 36;
export const NAV_HIDE_MIN_Y = 160;
export const NAV_DOWN_DELTA_PX = 18;
export const NAV_UP_DELTA_PX = -18;
export const NAV_UP_EXPAND_DELTA_PX = -44;
export const NAV_TRANSITION_COOLDOWN_MS = 180;
export const NAV_BOTTOM_REVEAL_PX = 28;

export interface ResolveNavScrollStageParams {
  scrollY: number;
  lastScrollY: number;
  currentStage: NavScrollStage;
  /** Accumulated same-direction scroll delta (resets on direction flip). */
  accumulatedDelta?: number;
  /** Maximum valid scroll offset (used to ignore rubber-band overscroll). */
  maxScrollY?: number;
  /** Monotonic timestamp in ms for transition cooldown hysteresis. */
  nowMs?: number;
  /** Timestamp of the previous stage change. */
  lastTransitionAtMs?: number;
}

export interface ResolveNavScrollStageResult {
  stage: NavScrollStage;
  nextAnchorY: number;
  nextAccumulatedDelta: number;
  didTransition: boolean;
}

/**
 * Resolves the floating mobile bottom navigation stage from vertical scroll:
 * - 'expanded': full-size bar near top or after a clear upward scroll.
 * - 'compact': subtly condensed bar while scrolling down or on gentle pull-up.
 * - 'hidden': tucked cleanly below the gesture bar after deeper downward scroll.
 *
 * Includes a direction accumulator, cooldown hysteresis, overscroll clamping,
 * and bottom-of-page reveal so rapid direction flips never flicker.
 */
export function resolveNavScrollStage(
  params: ResolveNavScrollStageParams,
): ResolveNavScrollStageResult {
  const {
    scrollY,
    lastScrollY,
    currentStage,
    accumulatedDelta = 0,
    maxScrollY,
    nowMs,
    lastTransitionAtMs,
  } = params;

  const hasValidMax = typeof maxScrollY === 'number' && maxScrollY >= 0;
  const rawY = Math.max(0, scrollY);
  const y = hasValidMax ? Math.min(rawY, maxScrollY) : rawY;
  const clampedLastY = hasValidMax ? Math.min(Math.max(0, lastScrollY), maxScrollY) : Math.max(0, lastScrollY);
  const delta = y - clampedLastY;

  // Always expand near the top of the screen regardless of cooldown.
  if (y <= NAV_EXPANDED_MAX_Y) {
    return {
      stage: 'expanded',
      nextAnchorY: y,
      nextAccumulatedDelta: 0,
      didTransition: currentStage !== 'expanded',
    };
  }

  // If the page is barely scrollable, keep navigation expanded and calm.
  if (hasValidMax && maxScrollY < NAV_HIDE_MIN_Y * 0.75) {
    return {
      stage: 'expanded',
      nextAnchorY: y,
      nextAccumulatedDelta: 0,
      didTransition: currentStage !== 'expanded',
    };
  }

  // Reveal compact navigation when scrolled to the very bottom so users are never stranded.
  if (hasValidMax && maxScrollY > 0 && y >= maxScrollY - NAV_BOTTOM_REVEAL_PX) {
    if (currentStage === 'hidden') {
      return {
        stage: 'compact',
        nextAnchorY: y,
        nextAccumulatedDelta: 0,
        didTransition: true,
      };
    }
    return {
      stage: currentStage,
      nextAnchorY: y,
      nextAccumulatedDelta: 0,
      didTransition: false,
    };
  }

  // Ignore zero movement (e.g., clamped rubber-band overscroll).
  if (delta === 0) {
    return {
      stage: currentStage,
      nextAnchorY: y,
      nextAccumulatedDelta: accumulatedDelta,
      didTransition: false,
    };
  }

  // Reset accumulator cleanly whenever scroll direction reverses.
  const sameDirection =
    accumulatedDelta === 0 || (delta > 0 && accumulatedDelta > 0) || (delta < 0 && accumulatedDelta < 0);
  const nextAccumulated = sameDirection ? accumulatedDelta + delta : delta;

  const inCooldown =
    typeof nowMs === 'number' &&
    typeof lastTransitionAtMs === 'number' &&
    nowMs - lastTransitionAtMs < NAV_TRANSITION_COOLDOWN_MS;

  if (inCooldown) {
    return {
      stage: currentStage,
      nextAnchorY: y,
      nextAccumulatedDelta: nextAccumulated,
      didTransition: false,
    };
  }

  // Deliberate downward scroll: expanded -> compact -> hidden.
  if (nextAccumulated >= NAV_DOWN_DELTA_PX) {
    let target: NavScrollStage = currentStage;
    if (currentStage === 'expanded') {
      target = 'compact';
    } else if (currentStage === 'compact' && y >= NAV_HIDE_MIN_Y) {
      target = 'hidden';
    }
    const changed = target !== currentStage;
    return {
      stage: target,
      nextAnchorY: y,
      nextAccumulatedDelta: changed ? 0 : nextAccumulated,
      didTransition: changed,
    };
  }

  // Deliberate upward scroll: restore smoothly without jitter.
  if (nextAccumulated <= NAV_UP_DELTA_PX) {
    let target: NavScrollStage = currentStage;
    if (y < NAV_EXPANDED_MAX_Y + 64 || nextAccumulated <= NAV_UP_EXPAND_DELTA_PX) {
      target = 'expanded';
    } else if (currentStage === 'hidden') {
      target = 'compact';
    } else if (currentStage === 'compact' && nextAccumulated <= NAV_UP_DELTA_PX - 12) {
      target = 'expanded';
    }
    const changed = target !== currentStage;
    return {
      stage: target,
      nextAnchorY: y,
      nextAccumulatedDelta: changed ? 0 : nextAccumulated,
      didTransition: changed,
    };
  }

  return {
    stage: currentStage,
    nextAnchorY: y,
    nextAccumulatedDelta: nextAccumulated,
    didTransition: false,
  };
}
