import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  NAV_BOTTOM_REVEAL_PX,
  NAV_DOWN_DELTA_PX,
  NAV_EXPANDED_MAX_Y,
  NAV_HIDE_MIN_Y,
  NAV_TRANSITION_COOLDOWN_MS,
  NAV_UP_DELTA_PX,
  NAV_UP_EXPAND_DELTA_PX,
  resolveNavScrollStage,
} from './scrollStage';
import { MIN_HAPTIC_INTERVAL_MS, shouldFireHaptic } from './haptics';

test('top zone always returns expanded and resets accumulator', () => {
  const result = resolveNavScrollStage({
    scrollY: NAV_EXPANDED_MAX_Y,
    lastScrollY: 240,
    currentStage: 'hidden',
    accumulatedDelta: 40,
    nowMs: 500,
    lastTransitionAtMs: 490,
  });

  assert.equal(result.stage, 'expanded');
  assert.equal(result.nextAccumulatedDelta, 0);
  assert.equal(result.didTransition, true);
});

test('gradual downward scroll transitions expanded -> compact -> hidden', () => {
  const step1 = resolveNavScrollStage({
    scrollY: 80,
    lastScrollY: 50,
    currentStage: 'expanded',
    accumulatedDelta: 0,
    maxScrollY: 1200,
    nowMs: 1000,
    lastTransitionAtMs: 0,
  });
  assert.equal(step1.stage, 'compact');
  assert.equal(step1.nextAccumulatedDelta, 0);
  assert.equal(step1.didTransition, true);

  // Below NAV_HIDE_MIN_Y stays compact even with sufficient delta.
  const step2 = resolveNavScrollStage({
    scrollY: NAV_HIDE_MIN_Y - 10,
    lastScrollY: 80,
    currentStage: 'compact',
    accumulatedDelta: 0,
    maxScrollY: 1200,
    nowMs: 1500,
    lastTransitionAtMs: 1000,
  });
  assert.equal(step2.stage, 'compact');
  assert.equal(step2.didTransition, false);

  // Past NAV_HIDE_MIN_Y with enough downward delta hides navigation.
  const step3 = resolveNavScrollStage({
    scrollY: NAV_HIDE_MIN_Y + 20,
    lastScrollY: NAV_HIDE_MIN_Y - 10,
    currentStage: 'compact',
    accumulatedDelta: 0,
    maxScrollY: 1200,
    nowMs: 2000,
    lastTransitionAtMs: 1000,
  });
  assert.equal(step3.stage, 'hidden');
  assert.equal(step3.nextAccumulatedDelta, 0);
  assert.equal(step3.didTransition, true);
});

test('small jitter inside deadzone does not transition or flicker', () => {
  const tinyDown = resolveNavScrollStage({
    scrollY: 100 + (NAV_DOWN_DELTA_PX - 6),
    lastScrollY: 100,
    currentStage: 'expanded',
    accumulatedDelta: 0,
    maxScrollY: 1200,
    nowMs: 1000,
    lastTransitionAtMs: 0,
  });
  assert.equal(tinyDown.stage, 'expanded');
  assert.equal(tinyDown.didTransition, false);
  assert.equal(tinyDown.nextAccumulatedDelta, NAV_DOWN_DELTA_PX - 6);

  const tinyUp = resolveNavScrollStage({
    scrollY: 260 + (NAV_UP_DELTA_PX + 6),
    lastScrollY: 260,
    currentStage: 'hidden',
    accumulatedDelta: 0,
    maxScrollY: 1200,
    nowMs: 1000,
    lastTransitionAtMs: 0,
  });
  assert.equal(tinyUp.stage, 'hidden');
  assert.equal(tinyUp.didTransition, false);
  assert.equal(tinyUp.nextAccumulatedDelta, NAV_UP_DELTA_PX + 6);
});

test('rapid direction reversal resets accumulatedDelta', () => {
  const flippedUp = resolveNavScrollStage({
    scrollY: 210,
    lastScrollY: 220,
    currentStage: 'compact',
    accumulatedDelta: 15,
    maxScrollY: 1200,
    nowMs: 1000,
    lastTransitionAtMs: 0,
  });
  assert.equal(flippedUp.nextAccumulatedDelta, -10);
  assert.equal(flippedUp.stage, 'compact');
  assert.equal(flippedUp.didTransition, false);

  const flippedDown = resolveNavScrollStage({
    scrollY: 218,
    lastScrollY: 210,
    currentStage: 'compact',
    accumulatedDelta: -10,
    maxScrollY: 1200,
    nowMs: 1050,
    lastTransitionAtMs: 0,
  });
  assert.equal(flippedDown.nextAccumulatedDelta, 8);
  assert.equal(flippedDown.stage, 'compact');
  assert.equal(flippedDown.didTransition, false);
});

test('transition cooldown hysteresis blocks rapid flip-flopping', () => {
  const blocked = resolveNavScrollStage({
    scrollY: 260,
    lastScrollY: 220,
    currentStage: 'compact',
    accumulatedDelta: 0,
    maxScrollY: 1200,
    nowMs: 1000 + NAV_TRANSITION_COOLDOWN_MS - 1,
    lastTransitionAtMs: 1000,
  });
  assert.equal(blocked.stage, 'compact');
  assert.equal(blocked.didTransition, false);
  assert.equal(blocked.nextAccumulatedDelta, 40);

  const allowed = resolveNavScrollStage({
    scrollY: 260,
    lastScrollY: 220,
    currentStage: 'compact',
    accumulatedDelta: 0,
    maxScrollY: 1200,
    nowMs: 1000 + NAV_TRANSITION_COOLDOWN_MS,
    lastTransitionAtMs: 1000,
  });
  assert.equal(allowed.stage, 'hidden');
  assert.equal(allowed.didTransition, true);
});

test('overscroll clamping prevents false re-expansion past maxScrollY', () => {
  const result = resolveNavScrollStage({
    scrollY: 960,
    lastScrollY: 1040,
    currentStage: 'compact',
    accumulatedDelta: 0,
    maxScrollY: 900,
    nowMs: 2000,
    lastTransitionAtMs: 0,
  });
  assert.equal(result.stage, 'compact');
  assert.equal(result.nextAnchorY, 900);
  assert.equal(result.didTransition, false);
});

test('short barely-scrollable pages keep navigation expanded', () => {
  const result = resolveNavScrollStage({
    scrollY: 90,
    lastScrollY: 20,
    currentStage: 'compact',
    maxScrollY: NAV_HIDE_MIN_Y * 0.75 - 1,
    nowMs: 1000,
    lastTransitionAtMs: 0,
  });
  assert.equal(result.stage, 'expanded');
  assert.equal(result.didTransition, true);
});

test('scrolling to the very bottom reveals compact navigation from hidden', () => {
  const result = resolveNavScrollStage({
    scrollY: 1000 - NAV_BOTTOM_REVEAL_PX,
    lastScrollY: 940,
    currentStage: 'hidden',
    maxScrollY: 1000,
    nowMs: 1500,
    lastTransitionAtMs: 1490,
  });
  assert.equal(result.stage, 'compact');
  assert.equal(result.nextAccumulatedDelta, 0);
  assert.equal(result.didTransition, true);
});

test('gentle upward pull restores compact while strong upward pull restores expanded', () => {
  const gentlePull = resolveNavScrollStage({
    scrollY: 480,
    lastScrollY: 480 - NAV_UP_DELTA_PX,
    currentStage: 'hidden',
    accumulatedDelta: 0,
    maxScrollY: 1200,
    nowMs: 2000,
    lastTransitionAtMs: 0,
  });
  assert.equal(gentlePull.stage, 'compact');
  assert.equal(gentlePull.didTransition, true);

  const strongPull = resolveNavScrollStage({
    scrollY: 440,
    lastScrollY: 440 - NAV_UP_EXPAND_DELTA_PX,
    currentStage: 'hidden',
    accumulatedDelta: 0,
    maxScrollY: 1200,
    nowMs: 2000,
    lastTransitionAtMs: 0,
  });
  assert.equal(strongPull.stage, 'expanded');
  assert.equal(strongPull.didTransition, true);
});

test('shouldFireHaptic enforces minimum cooldown interval', () => {
  assert.equal(shouldFireHaptic(100, 0), true);
  assert.equal(shouldFireHaptic(100 + MIN_HAPTIC_INTERVAL_MS - 1, 100), false);
  assert.equal(shouldFireHaptic(100 + MIN_HAPTIC_INTERVAL_MS, 100), true);
  assert.equal(shouldFireHaptic(250, 100, 100), true);
  assert.equal(shouldFireHaptic(199, 100, 100), false);
});
