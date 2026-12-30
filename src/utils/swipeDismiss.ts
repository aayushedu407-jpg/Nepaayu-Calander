import {
  SHEET_DISMISS_DISTANCE_PX,
  SHEET_DISMISS_VELOCITY_PX_PER_MS,
  SHEET_FLICK_MIN_DISTANCE_PX,
  SHEET_MAX_UPWARD_STRETCH_PX,
  resolveSheetDragOffset,
} from './dateSheet';

/**
 * Pure gesture math and scroll-conflict helpers for Nepaayu's
 * swipe-down-to-dismiss system (bottom sheets, modals, floating cards).
 *
 * Kept strictly DOM-optional so core gesture math is unit-testable with `node:test`.
 */

export const SWIPE_DISMISS_DEADZONE_PX = 8;
export const SWIPE_AXIS_LOCK_RATIO = 1.35;
export const SWIPE_DEFAULT_DISMISS_DISTANCE_PX = SHEET_DISMISS_DISTANCE_PX;
export const SWIPE_MIN_DISMISS_DISTANCE_PX = 88;
export const SWIPE_MAX_DISMISS_DISTANCE_PX = 160;
export const SWIPE_DISMISS_HEIGHT_FRACTION = 0.24;
export const SWIPE_FLICK_MIN_DISTANCE_PX = SHEET_FLICK_MIN_DISTANCE_PX;
export const SWIPE_DISMISS_VELOCITY_PX_PER_MS = SHEET_DISMISS_VELOCITY_PX_PER_MS;
export const SWIPE_MAX_UPWARD_STRETCH_PX = SHEET_MAX_UPWARD_STRETCH_PX;
export const SWIPE_VELOCITY_SAMPLE_WINDOW_MS = 120;
export const SWIPE_BACKDROP_MIN_OPACITY = 0.12;
export const SWIPE_EXIT_DURATION_MS = 200;
export const SWIPE_SPRING_RETURN_MS = 240;

export interface DragVelocitySample {
  y: number;
  timeMs: number;
}

export type SwipeLockDecision = 'wait' | 'drag' | 'cancel';
export type SwipeDismissOutcome = 'dismiss' | 'reset';

/**
 * Clamps a numeric value to `[min, max]`.
 */
export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes the downward displacement threshold based on overlay height so short
 * cards stay easy to flick and tall sheets don't dismiss on accidental nudges.
 */
export function computeDynamicDismissThreshold(panelHeightPx?: number | null): number {
  if (typeof panelHeightPx !== 'number' || !Number.isFinite(panelHeightPx) || panelHeightPx <= 0) {
    return SWIPE_DEFAULT_DISMISS_DISTANCE_PX;
  }
  return Math.round(
    clampNumber(
      panelHeightPx * SWIPE_DISMISS_HEIGHT_FRACTION,
      SWIPE_MIN_DISMISS_DISTANCE_PX,
      SWIPE_MAX_DISMISS_DISTANCE_PX,
    ),
  );
}

/**
 * Reuses the existing date-sheet resistance curve: 1:1 downward tracking and
 * damped upward rubber-band capped at `-18px`.
 */
export function resolveSwipeDragOffset(dy: number): number {
  return resolveSheetDragOffset(dy);
}

/**
 * Smoothly fades the overlay backdrop from `1` down toward `0.12` as the user
 * drags the panel downward. Upward pull keeps backdrop fully opaque.
 */
export function resolveBackdropOpacityForDrag(
  offsetPx: number,
  panelHeightPx?: number | null,
): number {
  if (!Number.isFinite(offsetPx) || offsetPx <= 0) return 1;
  const referenceHeight =
    typeof panelHeightPx === 'number' && Number.isFinite(panelHeightPx) && panelHeightPx > 0
      ? Math.max(panelHeightPx * 0.72, 220)
      : 360;
  const progress = clampNumber(offsetPx / referenceHeight, 0, 1);
  return Number((1 - progress * (1 - SWIPE_BACKDROP_MIN_OPACITY)).toFixed(3));
}

/**
 * Appends a pointer sample and prunes stale samples outside the velocity window.
 */
export function recordDragVelocitySample(
  samples: readonly DragVelocitySample[],
  y: number,
  timeMs: number,
  windowMs: number = SWIPE_VELOCITY_SAMPLE_WINDOW_MS,
): DragVelocitySample[] {
  if (!Number.isFinite(y) || !Number.isFinite(timeMs)) return [...samples];
  const cutoff = timeMs - windowMs;
  const recent = samples.filter((s) => s.timeMs >= cutoff && s.timeMs <= timeMs);
  recent.push({ y, timeMs });
  if (recent.length > 8) {
    return recent.slice(recent.length - 8);
  }
  return recent;
}

/**
 * Computes instantaneous downward velocity (px/ms) across the recent sample window.
 * Positive values mean downward movement; negative values mean upward rebound.
 */
export function resolveDragVelocity(
  samples: readonly DragVelocitySample[],
  nowMs?: number,
): number {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  const refTime = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : last.timeMs;

  // If the finger paused right before lifting, avoid firing a stale flick velocity.
  if (refTime - last.timeMs > 90) return 0;

  const first = samples[0];
  const dt = last.timeMs - first.timeMs;
  if (dt < 8) return 0;

  const velocity = (last.y - first.y) / dt;
  return Number.isFinite(velocity) ? velocity : 0;
}

/**
 * Determines whether pointer movement from a handle/header should stay undecided,
 * engage vertical swipe-to-dismiss, or cancel because the user moved horizontally.
 */
export function shouldEngageSwipeDrag(params: {
  dx: number;
  dy: number;
  deadzonePx?: number;
  axisLockRatio?: number;
  allowUpwardPull?: boolean;
}): SwipeLockDecision {
  const {
    dx,
    dy,
    deadzonePx = SWIPE_DISMISS_DEADZONE_PX,
    axisLockRatio = SWIPE_AXIS_LOCK_RATIO,
    allowUpwardPull = true,
  } = params;

  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  if (absX < deadzonePx && absY < deadzonePx) return 'wait';
  if (absX > absY && absX >= deadzonePx) return 'cancel';
  if (!allowUpwardPull && dy < 0) return 'cancel';
  if (absY >= deadzonePx && absY >= absX * axisLockRatio) return 'drag';
  if (absX > 0 && absY < absX * axisLockRatio) return 'cancel';
  return 'wait';
}

/**
 * Strict scroll-conflict guard for initiating swipe-down from a scrollable body:
 * - Inner container must already be scrolled to the very top (`scrollTop <= 0`).
 * - Movement must be downward and clearly vertical.
 * - Interactive form controls and active text selections are never hijacked.
 */
export function shouldStartBodySwipeDismiss(params: {
  scrollTop: number;
  dx: number;
  dy: number;
  isInteractiveControl: boolean;
  hasTextSelection: boolean;
  deadzonePx?: number;
}): SwipeLockDecision {
  const {
    scrollTop,
    dx,
    dy,
    isInteractiveControl,
    hasTextSelection,
    deadzonePx = SWIPE_DISMISS_DEADZONE_PX,
  } = params;

  if (isInteractiveControl || hasTextSelection) return 'cancel';
  if (!Number.isFinite(scrollTop) || scrollTop > 1) return 'cancel';
  if (dy < 0) return 'cancel';

  return shouldEngageSwipeDrag({
    dx,
    dy,
    deadzonePx,
    allowUpwardPull: false,
  });
}

/**
 * Decides on pointer release whether the overlay should exit or spring back.
 * Cancelled pointers or upward rebounds never accidentally dismiss.
 */
export function resolveSwipeDismissOutcome(params: {
  dy: number;
  velocityPxPerMs: number;
  panelHeightPx?: number | null;
  cancelled?: boolean;
  distanceThreshold?: number;
  velocityThreshold?: number;
  flickMinDistance?: number;
}): SwipeDismissOutcome {
  const {
    dy,
    velocityPxPerMs,
    panelHeightPx,
    cancelled = false,
    distanceThreshold = computeDynamicDismissThreshold(panelHeightPx),
    velocityThreshold = SWIPE_DISMISS_VELOCITY_PX_PER_MS,
    flickMinDistance = SWIPE_FLICK_MIN_DISTANCE_PX,
  } = params;

  if (cancelled || !Number.isFinite(dy) || dy <= 0) return 'reset';

  // If the user pulled down past the threshold, then flicked firmly back upward, honor cancellation.
  if (velocityPxPerMs < -0.45) return 'reset';

  if (dy >= distanceThreshold) return 'dismiss';

  if (
    Number.isFinite(velocityPxPerMs) &&
    dy >= flickMinDistance &&
    velocityPxPerMs >= velocityThreshold
  ) {
    return 'dismiss';
  }

  return 'reset';
}

const INTERACTIVE_SELECTOR = [
  'button',
  'a[href]',
  'input',
  'textarea',
  'select',
  'option',
  'label',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[role="switch"]',
  '[role="slider"]',
  '[role="tab"]',
  '[contenteditable="true"]',
  '[data-no-swipe]',
].join(',');

/**
 * Returns true if the event originated inside an interactive control that should
 * keep native click/focus/drag behavior rather than starting a sheet swipe.
 */
export function isInteractiveDragTarget(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false;
  return Boolean(target.closest(INTERACTIVE_SELECTOR));
}

/**
 * Returns true when the user currently has a non-collapsed text selection.
 */
export function hasActiveTextSelection(): boolean {
  if (typeof window === 'undefined' || typeof window.getSelection !== 'function') {
    return false;
  }
  const selection = window.getSelection();
  return Boolean(selection && !selection.isCollapsed && selection.toString().length > 0);
}

/**
 * Walks up from `target` to `stopAt` to find whether any inner scrollable element
 * is currently scrolled away from the top (`scrollTop > 1`).
 */
export function hasScrolledAncestorBetween(
  target: EventTarget | null,
  stopAt: HTMLElement | null,
): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement) || !stopAt) {
    return false;
  }
  let node: HTMLElement | null = target;
  while (node && node !== stopAt) {
    if (node.scrollHeight > node.clientHeight + 1 && node.scrollTop > 1) {
      return true;
    }
    node = node.parentElement;
  }
  return stopAt.scrollTop > 1;
}

export interface ScrollLockController {
  acquire: () => void;
  release: () => void;
  getCount: () => number;
}

/**
 * Pure reference-counted scroll-lock controller so stacked overlays never unlock
 * background scrolling while another dialog is still open.
 */
export function createScrollLockController(
  onLock: () => void,
  onUnlock: () => void,
): ScrollLockController {
  let count = 0;
  return {
    acquire() {
      count += 1;
      if (count === 1) {
        onLock();
      }
    },
    release() {
      if (count === 0) return;
      count -= 1;
      if (count === 0) {
        onUnlock();
      }
    },
    getCount() {
      return count;
    },
  };
}
