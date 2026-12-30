import assert from 'node:assert/strict';
import test from 'node:test';
import {
  IMPORTANT_HAPTIC_DEDUPE_MS,
  MIN_HAPTIC_INTERVAL_MS,
  configureHaptics,
  resolveHapticVibrationPattern,
  shouldFireHapticForRole,
  triggerHapticConfirm,
  triggerHapticError,
  triggerHapticLight,
  triggerHapticSelection,
  triggerHapticSuccess,
} from './haptics';
import {
  MOTION_DURATION_MS,
  MOTION_EASING,
  MOTION_PRESETS,
  getOverlayClasses,
  hasAutostartParam,
  isTopmostOverlayId,
  resolveSplashSchedule,
} from './motion';

test('motion easing curves avoid linear movement and excessive bounce overshoot', () => {
  for (const [name, curve] of Object.entries(MOTION_EASING)) {
    assert.ok(curve.startsWith('cubic-bezier('), `${name} uses cubic-bezier curve`);
    const nums = curve
      .replace('cubic-bezier(', '')
      .replace(')', '')
      .split(',')
      .map((s) => Number(s.trim()));
    assert.equal(nums.length, 4, `${name} has 4 control points`);
    assert.ok(nums[1] <= 1 && nums[3] <= 1, `${name} avoids overshoot bounce (>1)`);
  }
});

test('motion duration hierarchy has fast micro feedback and calmer major nav transitions', () => {
  assert.ok(MOTION_DURATION_MS.micro < MOTION_DURATION_MS.ui);
  assert.ok(MOTION_DURATION_MS.ui < MOTION_DURATION_MS.viewEnter);
  assert.ok(MOTION_DURATION_MS.overlayExit <= MOTION_DURATION_MS.overlayEnter);
  assert.equal(
    MOTION_PRESETS.monthTransition.slideDurationMs,
    MOTION_DURATION_MS.monthSlide,
  );
  assert.equal(
    MOTION_PRESETS.bottomSheet.exitMs,
    MOTION_DURATION_MS.overlayExit,
  );
});

test('resolveSplashSchedule avoids unnecessary delays and supports reduced-motion & autostart', () => {
  const normal = resolveSplashSchedule({ reducedMotion: false, autostart: false });
  assert.equal(normal.immediateSkip, false);
  assert.ok(normal.settleMs >= 2250 && normal.settleMs <= 2500);
  assert.ok(normal.exitMs >= 180 && normal.exitMs <= 300);

  const reduced = resolveSplashSchedule({ reducedMotion: true, autostart: false });
  assert.equal(reduced.immediateSkip, false);
  assert.ok(reduced.settleMs <= 150);
  assert.ok(reduced.exitMs <= 150);

  const autostart = resolveSplashSchedule({ reducedMotion: false, autostart: true });
  assert.equal(autostart.immediateSkip, true);
  assert.equal(autostart.settleMs, 0);
  assert.equal(autostart.exitMs, 0);
});

test('hasAutostartParam detects ?autostart=1 safely', () => {
  assert.equal(hasAutostartParam('?autostart=1'), true);
  assert.equal(hasAutostartParam('?tab=calendar&autostart=1'), true);
  assert.equal(hasAutostartParam('?autostart=0'), false);
  assert.equal(hasAutostartParam(''), false);
});

test('getOverlayClasses separates modal and bottom sheet presets and disables pointer events on exit', () => {
  const modalEnter = getOverlayClasses('modal', false);
  const modalExit = getOverlayClasses('modal', true);
  assert.equal(modalEnter.panelClass, 'animate-modal-enter');
  assert.equal(modalExit.panelClass, 'animate-modal-exit');
  assert.ok(modalExit.backdropClass.includes('pointer-events-none'));

  const sheetEnter = getOverlayClasses('sheet', false);
  const sheetExit = getOverlayClasses('sheet', true);
  assert.equal(sheetEnter.panelClass, 'animate-sheet-enter');
  assert.equal(sheetExit.panelClass, 'animate-sheet-exit');
  assert.ok(sheetExit.backdropClass.includes('pointer-events-none'));
});

test('shouldFireHapticForRole blocks repeated animation-frame light triggers while allowing distinct outcomes', () => {
  assert.equal(shouldFireHapticForRole('light', 1000, 0), true);
  assert.equal(shouldFireHapticForRole('light', 1030, 1000), false);
  assert.equal(
    shouldFireHapticForRole('selection', 1000 + MIN_HAPTIC_INTERVAL_MS - 1, 1000),
    false,
  );
  assert.equal(
    shouldFireHapticForRole('selection', 1000 + MIN_HAPTIC_INTERVAL_MS, 1000),
    true,
  );

  // Confirm/Success/Error still dedupe accidental same-frame triggers (< 24ms)
  assert.equal(shouldFireHapticForRole('error', 1010, 1000), false);
  assert.equal(
    shouldFireHapticForRole('error', 1000 + IMPORTANT_HAPTIC_DEDUPE_MS, 1000),
    true,
  );
  assert.equal(shouldFireHapticForRole('test', 1001, 1000), true);
});

test('resolveHapticVibrationPattern scales gently across roles and strengths', () => {
  const lightSel = resolveHapticVibrationPattern('selection', 'light') as number;
  const medConfirm = resolveHapticVibrationPattern('confirm', 'medium') as number;
  const strongConfirm = resolveHapticVibrationPattern('confirm', 'strong') as number;
  assert.ok(lightSel < medConfirm);
  assert.ok(medConfirm < strongConfirm);

  const successPattern = resolveHapticVibrationPattern('success', 'medium');
  const errorPattern = resolveHapticVibrationPattern('error', 'medium');
  assert.ok(Array.isArray(successPattern) && successPattern.length === 3);
  assert.ok(Array.isArray(errorPattern) && errorPattern.length === 5);
});

test('haptics helpers fail gracefully when navigator.vibrate and Capacitor native plugins are absent', () => {
  configureHaptics(true, 'medium');
  assert.doesNotThrow(() => {
    triggerHapticLight();
    triggerHapticSelection();
    triggerHapticConfirm();
    triggerHapticSuccess();
    triggerHapticError();
  });
});

test('isTopmostOverlayId ensures nested dialogs/sheets yield focus trapping cleanly in LIFO order', () => {
  const stack: number[] = [];
  assert.equal(isTopmostOverlayId(stack, 1), false);

  stack.push(1);
  assert.equal(isTopmostOverlayId(stack, 1), true);

  stack.push(2);
  assert.equal(isTopmostOverlayId(stack, 1), false);
  assert.equal(isTopmostOverlayId(stack, 2), true);

  stack.pop();
  assert.equal(isTopmostOverlayId(stack, 1), true);
  assert.equal(isTopmostOverlayId(stack, 2), false);
});
