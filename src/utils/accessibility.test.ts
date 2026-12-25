import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INDICATOR_META,
  getNextTrapFocusIndex,
  resolveCalendarGridKeyAction,
} from './accessibility';

test('getNextTrapFocusIndex wraps cleanly forward and backward inside dialogs', () => {
  assert.equal(getNextTrapFocusIndex(0, 0, false), -1);
  assert.equal(getNextTrapFocusIndex(-1, 4, false), 0);
  assert.equal(getNextTrapFocusIndex(-1, 4, true), 3);
  assert.equal(getNextTrapFocusIndex(0, 4, false), 1);
  assert.equal(getNextTrapFocusIndex(3, 4, false), 0);
  assert.equal(getNextTrapFocusIndex(0, 4, true), 3);
  assert.equal(getNextTrapFocusIndex(2, 4, true), 1);
});

test('resolveCalendarGridKeyAction handles arrows, Home, End, and month boundaries', () => {
  assert.deepEqual(
    resolveCalendarGridKeyAction({ key: 'ArrowRight', currentIndex: 10, totalCells: 35 }),
    { type: 'move', index: 11 },
  );
  assert.deepEqual(
    resolveCalendarGridKeyAction({ key: 'ArrowLeft', currentIndex: 0, totalCells: 35 }),
    { type: 'prev-month' },
  );
  assert.deepEqual(
    resolveCalendarGridKeyAction({ key: 'ArrowRight', currentIndex: 34, totalCells: 35 }),
    { type: 'next-month' },
  );
  assert.deepEqual(
    resolveCalendarGridKeyAction({ key: 'ArrowUp', currentIndex: 3, totalCells: 35 }),
    { type: 'prev-month' },
  );
  assert.deepEqual(
    resolveCalendarGridKeyAction({ key: 'ArrowUp', currentIndex: 10, totalCells: 35 }),
    { type: 'move', index: 3 },
  );
  assert.deepEqual(
    resolveCalendarGridKeyAction({ key: 'ArrowDown', currentIndex: 10, totalCells: 35 }),
    { type: 'move', index: 17 },
  );
  assert.deepEqual(
    resolveCalendarGridKeyAction({ key: 'ArrowDown', currentIndex: 30, totalCells: 35 }),
    { type: 'next-month' },
  );
  assert.deepEqual(
    resolveCalendarGridKeyAction({ key: 'Home', currentIndex: 10, totalCells: 35 }),
    { type: 'move', index: 7 },
  );
  assert.deepEqual(
    resolveCalendarGridKeyAction({ key: 'End', currentIndex: 10, totalCells: 35 }),
    { type: 'move', index: 13 },
  );
  assert.deepEqual(
    resolveCalendarGridKeyAction({ key: 'Enter', currentIndex: 10, totalCells: 35 }),
    { type: 'none' },
  );
});

test('every calendar indicator uses a distinct non-colour shape and meaningful label', () => {
  const entries = Object.values(INDICATOR_META);
  const shapes = new Set(entries.map((m) => m.shapeName));
  assert.equal(shapes.size, entries.length);
  for (const meta of entries) {
    assert.ok(meta.label.trim().length > 3);
  }
});
