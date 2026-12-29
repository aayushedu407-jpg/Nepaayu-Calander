import assert from 'node:assert/strict';
import test from 'node:test';
import {
  capCellMarkers,
  getStandardGridSpacerCount,
  isViewingTodayMonth,
  resolveLayoutSwitchDirection,
} from './calendarCellLayout';

test('capCellMarkers returns all markers when total is within cap', () => {
  const result = capCellMarkers({
    hasHoliday: true,
    holidayAccentKind: 'national',
    hasBirthday: true,
    specialLunarBadge: 'purnima',
    hasReminder: false,
  });

  assert.equal(result.totalCount, 3);
  assert.equal(result.overflowCount, 0);
  assert.deepEqual(
    result.visible.map((m) => m.kind),
    ['holiday', 'birthday', 'lunar'],
  );
});

test('capCellMarkers prioritizes holiday, birthday, and shows +N overflow when 4 markers present', () => {
  const result = capCellMarkers(
    {
      hasHoliday: true,
      holidayAccentKind: 'cultural',
      hasBirthday: true,
      specialLunarBadge: 'ekadashi',
      hasReminder: true,
    },
    3,
  );

  assert.equal(result.totalCount, 4);
  assert.equal(result.overflowCount, 2);
  assert.deepEqual(
    result.visible.map((m) => m.kind),
    ['holiday', 'birthday'],
  );
  assert.equal(result.visible[0].accentKind, 'cultural');
});

test('capCellMarkers returns empty list when day has no markers', () => {
  const result = capCellMarkers({
    hasHoliday: false,
    holidayAccentKind: 'none',
    hasBirthday: false,
    specialLunarBadge: null,
    hasReminder: false,
  });

  assert.equal(result.totalCount, 0);
  assert.equal(result.overflowCount, 0);
  assert.equal(result.visible.length, 0);
});

test('isViewingTodayMonth matches exact BS year and month', () => {
  const today = { year: 2083, month: 9, day: 14 };
  assert.equal(isViewingTodayMonth(2083, 9, today), true);
  assert.equal(isViewingTodayMonth(2083, 10, today), false);
  assert.equal(isViewingTodayMonth(2082, 9, today), false);
});

test('getStandardGridSpacerCount pads 5-row months up to 42 slots for stable grid height', () => {
  assert.equal(getStandardGridSpacerCount(28), 14);
  assert.equal(getStandardGridSpacerCount(35), 7);
  assert.equal(getStandardGridSpacerCount(42), 0);
  assert.equal(getStandardGridSpacerCount(49), 0);
});

test('resolveLayoutSwitchDirection tracks tab order left/right', () => {
  assert.equal(resolveLayoutSwitchDirection('month', 'week'), 'next');
  assert.equal(resolveLayoutSwitchDirection('month', 'agenda'), 'next');
  assert.equal(resolveLayoutSwitchDirection('agenda', 'month'), 'prev');
  assert.equal(resolveLayoutSwitchDirection('week', 'month'), 'prev');
  assert.equal(resolveLayoutSwitchDirection('week', 'week'), 'none');
});
