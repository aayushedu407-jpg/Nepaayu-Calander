/**
 * Pure geometry and anticipatory hysteresis logic for live bottom-nav
 * hold-and-swipe tab switching. Zero DOM dependencies so it stays unit-testable.
 */

export const DEFAULT_NAV_TRACK_PADDING_PX = 4;
export const DEFAULT_LOOKAHEAD_OFFSET = 0.42;
export const DEFAULT_REVERSE_LOCK_MARGIN = 0.18;
export const DEFAULT_SETTLE_CLEAR_MARGIN = 0.22;
const DIRECTION_EPSILON = 0.015;

export interface NavDragState {
  currentIndex: number;
  lastProgress: number;
  direction: -1 | 0 | 1;
  /** Prevents micro-jitter immediately after an early forward switch. */
  reverseLockMin: number | null;
  /** Prevents micro-jitter immediately after an early backward switch. */
  reverseLockMax: number | null;
}

export interface NavDragStepResult {
  nextState: NavDragState;
  changed: boolean;
  previousIndex: number;
  nextIndex: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Converts a viewport pointer X coordinate into a continuous tab progress
 * value clamped between `0` and `tabCount - 1`.
 */
export function computeNavDragProgress(
  clientX: number,
  navLeft: number,
  navWidth: number,
  tabCount: number,
  trackPaddingPx = DEFAULT_NAV_TRACK_PADDING_PX,
): number {
  if (tabCount <= 1 || navWidth <= 0) return 0;
  const trackLeft = navLeft + trackPaddingPx;
  const trackWidth = Math.max(1, navWidth - trackPaddingPx * 2);
  const slotWidth = trackWidth / tabCount;
  const raw = (clientX - trackLeft - slotWidth / 2) / slotWidth;
  return clamp(raw, 0, tabCount - 1);
}

/**
 * Initializes hysteresis tracking state when a nav bar swipe begins.
 */
export function createNavDragState(startIndex: number, startProgress = startIndex): NavDragState {
  return {
    currentIndex: startIndex,
    lastProgress: startProgress,
    direction: 0,
    reverseLockMin: null,
    reverseLockMax: null,
  };
}

/**
 * Advances live tab selection as the user drags across the nav bar.
 * Switches slightly before the finger reaches the next tab's midpoint
 * (`lookaheadOffset = 0.42`) while holding a small reversal lock so tiny
 * hand tremors right at the threshold never flicker between adjacent tabs.
 */
export function stepNavDrag(
  state: NavDragState,
  rawProgress: number,
  tabCount: number,
  options?: {
    lookaheadOffset?: number;
    reverseLockMargin?: number;
    settleClearMargin?: number;
  },
): NavDragStepResult {
  const maxIndex = Math.max(0, tabCount - 1);
  const progress = clamp(rawProgress, 0, maxIndex);
  const lookahead = options?.lookaheadOffset ?? DEFAULT_LOOKAHEAD_OFFSET;
  const lockMargin = options?.reverseLockMargin ?? DEFAULT_REVERSE_LOCK_MARGIN;
  const settleMargin = options?.settleClearMargin ?? DEFAULT_SETTLE_CLEAR_MARGIN;

  const delta = progress - state.lastProgress;
  let direction = state.direction;
  if (delta > DIRECTION_EPSILON) direction = 1;
  else if (delta < -DIRECTION_EPSILON) direction = -1;

  let reverseLockMin = state.reverseLockMin;
  let reverseLockMax = state.reverseLockMax;
  let nextIndex = state.currentIndex;

  // Once the finger settles close to the current tab's center, release any
  // post-switch reversal guard so the next swipe feels eager in either direction.
  if (Math.abs(progress - nextIndex) <= settleMargin) {
    reverseLockMin = null;
    reverseLockMax = null;
  }

  // Forward (rightward) anticipatory switch(es).
  if (direction >= 0 && nextIndex < maxIndex) {
    while (nextIndex < maxIndex && progress >= nextIndex + lookahead) {
      if (reverseLockMax !== null && progress < reverseLockMax) break;
      const crossedAt = nextIndex + lookahead;
      nextIndex += 1;
      reverseLockMin = Math.max(0, crossedAt - lockMargin);
      reverseLockMax = null;
    }
  }

  // Backward (leftward) anticipatory switch(es).
  if (direction <= 0 && nextIndex > 0) {
    while (nextIndex > 0 && progress <= nextIndex - lookahead) {
      if (reverseLockMin !== null && progress > reverseLockMin) break;
      const crossedAt = nextIndex - lookahead;
      nextIndex -= 1;
      reverseLockMax = Math.min(maxIndex, crossedAt + lockMargin);
      reverseLockMin = null;
    }
  }

  const changed = nextIndex !== state.currentIndex;
  return {
    changed,
    previousIndex: state.currentIndex,
    nextIndex,
    nextState: {
      currentIndex: nextIndex,
      lastProgress: progress,
      direction,
      reverseLockMin,
      reverseLockMax,
    },
  };
}

const PRIMARY_TAB_ORDER = ['calendar', 'birthdays', 'holidays'] as const;

export type TabSlideDirection = 'next' | 'prev' | 'none';

/**
 * Determines the horizontal slide direction when transitioning between the
 * three primary bottom-nav tabs (`calendar` <-> `birthdays` <-> `holidays`).
 */
export function resolvePrimaryTabSlideDirection(
  fromTab: string,
  toTab: string,
): TabSlideDirection {
  const fromIdx = PRIMARY_TAB_ORDER.indexOf(fromTab as (typeof PRIMARY_TAB_ORDER)[number]);
  const toIdx = PRIMARY_TAB_ORDER.indexOf(toTab as (typeof PRIMARY_TAB_ORDER)[number]);
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return 'none';
  return toIdx > fromIdx ? 'next' : 'prev';
}
