import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeNavDragProgress,
  createNavDragState,
  resolvePrimaryTabSlideDirection,
  stepNavDrag,
} from './navSwipe';

test('computeNavDragProgress maps slot centers to exact indices and clamps edges', () => {
  // 3 tabs in a 308px track with 4px padding on each side => 300px usable (100px per slot)
  // Slot centers at x = 54, 154, 254
  assert.equal(computeNavDragProgress(54, 0, 308, 3), 0);
  assert.equal(computeNavDragProgress(154, 0, 308, 3), 1);
  assert.equal(computeNavDragProgress(254, 0, 308, 3), 2);
  assert.equal(computeNavDragProgress(-40, 0, 308, 3), 0);
  assert.equal(computeNavDragProgress(420, 0, 308, 3), 2);
});

test('stepNavDrag switches early from Calendar to Birthdays as finger approaches it', () => {
  let state = createNavDragState(0, 0);

  let res = stepNavDrag(state, 0.35, 3);
  state = res.nextState;
  assert.equal(res.changed, false);
  assert.equal(res.nextIndex, 0);

  res = stepNavDrag(state, 0.43, 3);
  state = res.nextState;
  assert.equal(res.changed, true);
  assert.equal(res.nextIndex, 1);

  // Small tremor back to 0.38 must not flicker back to Calendar
  res = stepNavDrag(state, 0.38, 3);
  state = res.nextState;
  assert.equal(res.changed, false);
  assert.equal(res.nextIndex, 1);

  // Intentional pull all the way back returns cleanly to Calendar
  res = stepNavDrag(state, 0.2, 3);
  state = res.nextState;
  assert.equal(res.changed, true);
  assert.equal(res.nextIndex, 0);
});

test('stepNavDrag switches early in reverse from Holidays to Birthdays to Calendar', () => {
  let state = createNavDragState(2, 2);

  let res = stepNavDrag(state, 1.65, 3);
  state = res.nextState;
  assert.equal(res.nextIndex, 2);

  res = stepNavDrag(state, 1.56, 3);
  state = res.nextState;
  assert.equal(res.changed, true);
  assert.equal(res.nextIndex, 1);

  // Reach Birthdays center -> clears reversal lock so continuing left switches early again
  res = stepNavDrag(state, 1.0, 3);
  state = res.nextState;
  assert.equal(res.nextIndex, 1);

  res = stepNavDrag(state, 0.57, 3);
  state = res.nextState;
  assert.equal(res.changed, true);
  assert.equal(res.nextIndex, 0);
});

test('stepNavDrag handles fast multi-tab jumps cleanly in either direction', () => {
  const forward = stepNavDrag(createNavDragState(0, 0), 1.9, 3);
  assert.equal(forward.nextIndex, 2);
  assert.equal(forward.changed, true);

  const backward = stepNavDrag(createNavDragState(2, 2), 0.1, 3);
  assert.equal(backward.nextIndex, 0);
  assert.equal(backward.changed, true);
});

test('resolvePrimaryTabSlideDirection returns directional glide hints', () => {
  assert.equal(resolvePrimaryTabSlideDirection('calendar', 'birthdays'), 'next');
  assert.equal(resolvePrimaryTabSlideDirection('birthdays', 'holidays'), 'next');
  assert.equal(resolvePrimaryTabSlideDirection('holidays', 'calendar'), 'prev');
  assert.equal(resolvePrimaryTabSlideDirection('birthdays', 'calendar'), 'prev');
  assert.equal(resolvePrimaryTabSlideDirection('calendar', 'calendar'), 'none');
  assert.equal(resolvePrimaryTabSlideDirection('settings', 'calendar'), 'none');
});
