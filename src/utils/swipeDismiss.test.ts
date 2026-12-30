import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SWIPE_BACKDROP_MIN_OPACITY,
  SWIPE_DEFAULT_DISMISS_DISTANCE_PX,
  SWIPE_MAX_DISMISS_DISTANCE_PX,
  SWIPE_MAX_UPWARD_STRETCH_PX,
  SWIPE_MIN_DISMISS_DISTANCE_PX,
  computeDynamicDismissThreshold,
  createScrollLockController,
  recordDragVelocitySample,
  resolveBackdropOpacityForDrag,
  resolveDragVelocity,
  resolveSwipeDismissOutcome,
  resolveSwipeDragOffset,
  shouldEngageSwipeDrag,
  shouldStartBodySwipeDismiss,
} from './swipeDismiss';

test('computeDynamicDismissThreshold clamps smoothly across overlay heights', () => {
  assert.equal(computeDynamicDismissThreshold(undefined), SWIPE_DEFAULT_DISMISS_DISTANCE_PX);
  assert.equal(computeDynamicDismissThreshold(0), SWIPE_DEFAULT_DISMISS_DISTANCE_PX);
  assert.equal(computeDynamicDismissThreshold(200), SWIPE_MIN_DISMISS_DISTANCE_PX);
  assert.equal(computeDynamicDismissThreshold(500), 120);
  assert.equal(computeDynamicDismissThreshold(900), SWIPE_MAX_DISMISS_DISTANCE_PX);
});

test('resolveSwipeDragOffset tracks 1:1 downward and resists upward pull', () => {
  assert.equal(resolveSwipeDragOffset(0), 0);
  assert.equal(resolveSwipeDragOffset(95), 95);
  assert.equal(resolveSwipeDragOffset(-20), -4);
  assert.equal(resolveSwipeDragOffset(-200), -SWIPE_MAX_UPWARD_STRETCH_PX);
  assert.equal(resolveSwipeDragOffset(Number.NaN), 0);
});

test('resolveBackdropOpacityForDrag fades gradually downward and clamps cleanly', () => {
  assert.equal(resolveBackdropOpacityForDrag(0, 500), 1);
  assert.equal(resolveBackdropOpacityForDrag(-40, 500), 1);
  const mid = resolveBackdropOpacityForDrag(180, 500);
  assert.ok(mid < 1 && mid > SWIPE_BACKDROP_MIN_OPACITY);
  assert.equal(resolveBackdropOpacityForDrag(1200, 500), SWIPE_BACKDROP_MIN_OPACITY);
});

test('recordDragVelocitySample and resolveDragVelocity track recent flicks and ignore stale pauses', () => {
  let samples = recordDragVelocitySample([], 100, 0);
  samples = recordDragVelocitySample(samples, 130, 40);
  samples = recordDragVelocitySample(samples, 175, 80);
  const v = resolveDragVelocity(samples, 80);
  assert.ok(v > 0.9, `expected fast downward velocity, got ${v}`);

  // Finger paused 150ms before release -> stale flick suppressed
  assert.equal(resolveDragVelocity(samples, 230), 0);
});

test('shouldEngageSwipeDrag enforces deadzone and vertical axis lock', () => {
  assert.equal(shouldEngageSwipeDrag({ dx: 2, dy: 4 }), 'wait');
  assert.equal(shouldEngageSwipeDrag({ dx: 2, dy: 16 }), 'drag');
  assert.equal(shouldEngageSwipeDrag({ dx: 18, dy: 6 }), 'cancel');
  assert.equal(shouldEngageSwipeDrag({ dx: 12, dy: 12 }), 'cancel');
  assert.equal(shouldEngageSwipeDrag({ dx: 0, dy: -14, allowUpwardPull: false }), 'cancel');
  assert.equal(shouldEngageSwipeDrag({ dx: 0, dy: -14, allowUpwardPull: true }), 'drag');
});

test('shouldStartBodySwipeDismiss prevents scroll, selection, and interactive control conflicts', () => {
  assert.equal(
    shouldStartBodySwipeDismiss({
      scrollTop: 0,
      dx: 1,
      dy: 16,
      isInteractiveControl: false,
      hasTextSelection: false,
    }),
    'drag',
  );
  // Scrolled body must never start dismissal
  assert.equal(
    shouldStartBodySwipeDismiss({
      scrollTop: 24,
      dx: 0,
      dy: 25,
      isInteractiveControl: false,
      hasTextSelection: false,
    }),
    'cancel',
  );
  // Interactive control must stay clickable/focusable
  assert.equal(
    shouldStartBodySwipeDismiss({
      scrollTop: 0,
      dx: 0,
      dy: 20,
      isInteractiveControl: true,
      hasTextSelection: false,
    }),
    'cancel',
  );
  // Text selection must be preserved
  assert.equal(
    shouldStartBodySwipeDismiss({
      scrollTop: 0,
      dx: 0,
      dy: 20,
      isInteractiveControl: false,
      hasTextSelection: true,
    }),
    'cancel',
  );
  // Scrolling downward into content (finger moves up) cancels dismissal
  assert.equal(
    shouldStartBodySwipeDismiss({
      scrollTop: 0,
      dx: 0,
      dy: -16,
      isInteractiveControl: false,
      hasTextSelection: false,
    }),
    'cancel',
  );
});

test('resolveSwipeDismissOutcome respects distance, velocity, cancellation, and upward rebound', () => {
  assert.equal(
    resolveSwipeDismissOutcome({ dy: 24, velocityPxPerMs: 0.1, panelHeightPx: 400 }),
    'reset',
  );
  assert.equal(
    resolveSwipeDismissOutcome({ dy: 120, velocityPxPerMs: 0.05, panelHeightPx: 400 }),
    'dismiss',
  );
  // Short brisk flick dismisses cleanly
  assert.equal(
    resolveSwipeDismissOutcome({ dy: 48, velocityPxPerMs: 0.72, panelHeightPx: 500 }),
    'dismiss',
  );
  // Tiny flick below minimum distance does not dismiss
  assert.equal(
    resolveSwipeDismissOutcome({ dy: 18, velocityPxPerMs: 1.2, panelHeightPx: 500 }),
    'reset',
  );
  // Firm upward rebound cancels dismissal even past distance threshold
  assert.equal(
    resolveSwipeDismissOutcome({ dy: 130, velocityPxPerMs: -0.7, panelHeightPx: 400 }),
    'reset',
  );
  // Pointer cancel never dismisses
  assert.equal(
    resolveSwipeDismissOutcome({ dy: 200, velocityPxPerMs: 1.5, panelHeightPx: 400, cancelled: true }),
    'reset',
  );
});

test('createScrollLockController reference-counts stacked overlays accurately', () => {
  let locks = 0;
  let unlocks = 0;
  const controller = createScrollLockController(
    () => {
      locks += 1;
    },
    () => {
      unlocks += 1;
    },
  );

  controller.acquire();
  assert.equal(locks, 1);
  assert.equal(unlocks, 0);
  assert.equal(controller.getCount(), 1);

  controller.acquire();
  assert.equal(locks, 1);
  assert.equal(unlocks, 0);
  assert.equal(controller.getCount(), 2);

  controller.release();
  assert.equal(unlocks, 0);
  assert.equal(controller.getCount(), 1);

  controller.release();
  assert.equal(unlocks, 1);
  assert.equal(controller.getCount(), 0);

  // Extra release is a safe no-op
  controller.release();
  assert.equal(unlocks, 1);
  assert.equal(controller.getCount(), 0);
});
