import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EXIT_CONFIRM_WINDOW_MS,
  getTopOpenOverlay,
  hasKathmanduMinuteChanged,
  pushTabHistory,
  resolveBackAction,
  type OverlayState,
} from './navigationStack';
import { DEFAULT_PREFERENCES, sanitizePreferences } from './storage';
import type { KathmanduDateTime } from '../types/calendar';

import { getPastReminderEntries } from './birthdays';

const NO_OVERLAYS: OverlayState = {
  backupOpen: false,
  holidayModalOpen: false,
  birthdayModalOpen: false,
  reminderDetailOpen: false,
  mobileSheetOpen: false,
};

test('getTopOpenOverlay prioritizes nested modals above sheets', () => {
  assert.equal(getTopOpenOverlay(NO_OVERLAYS), null);
  assert.equal(
    getTopOpenOverlay({ ...NO_OVERLAYS, mobileSheetOpen: true }),
    'mobileSheet',
  );
  assert.equal(
    getTopOpenOverlay({ ...NO_OVERLAYS, mobileSheetOpen: true, birthdayModalOpen: true }),
    'birthdayModal',
  );
  assert.equal(
    getTopOpenOverlay({
      ...NO_OVERLAYS,
      birthdayModalOpen: true,
      holidayModalOpen: true,
    }),
    'holidayModal',
  );
  assert.equal(
    getTopOpenOverlay({
      backupOpen: false,
      holidayModalOpen: false,
      birthdayModalOpen: false,
      reminderDetailOpen: true,
      mobileSheetOpen: true,
    }),
    'reminderDetail',
  );
  assert.equal(
    getTopOpenOverlay({
      backupOpen: true,
      holidayModalOpen: true,
      birthdayModalOpen: true,
      reminderDetailOpen: true,
      mobileSheetOpen: true,
    }),
    'backup',
  );
});

test('pushTabHistory avoids duplicates and skips same-tab presses', () => {
  let stack = pushTabHistory([], 'calendar', 'calendar');
  assert.deepEqual(stack, []);

  stack = pushTabHistory(stack, 'calendar', 'birthdays');
  assert.deepEqual(stack, ['calendar']);

  stack = pushTabHistory(stack, 'birthdays', 'settings');
  assert.deepEqual(stack, ['calendar', 'birthdays']);

  // Duplicate top should not double-push
  stack = pushTabHistory(stack, 'birthdays', 'settings');
  assert.deepEqual(stack, ['calendar', 'birthdays']);
});

test('resolveBackAction dismisses open overlays before popping Alerts or other screens', () => {
  const action = resolveBackAction({
    overlays: { ...NO_OVERLAYS, backupOpen: true },
    activeTab: 'alerts',
    navStack: ['calendar', 'birthdays'],
    scrollPositions: { birthdays: 420 },
    lastExitAttemptAt: null,
    nowMs: 1000,
  });

  assert.deepEqual(action, { type: 'dismiss-overlay', overlay: 'backup' });
});

test('resolveBackAction pops Alerts back to originating tab with scroll offset', () => {
  const stack = pushTabHistory(['calendar'], 'birthdays', 'alerts');
  const action = resolveBackAction({
    overlays: NO_OVERLAYS,
    activeTab: 'alerts',
    navStack: stack,
    scrollPositions: { birthdays: 310 },
    lastExitAttemptAt: null,
    nowMs: 1000,
  });

  assert.deepEqual(action, {
    type: 'pop-tab',
    nextTab: 'birthdays',
    nextStack: ['calendar'],
    scrollY: 310,
  });
});

test('resolveBackAction pops previous screen and restores saved scroll offset', () => {
  const firstPop = resolveBackAction({
    overlays: NO_OVERLAYS,
    activeTab: 'settings',
    navStack: ['calendar', 'birthdays'],
    scrollPositions: { calendar: 120, birthdays: 540 },
    lastExitAttemptAt: null,
    nowMs: 1000,
  });

  assert.deepEqual(firstPop, {
    type: 'pop-tab',
    nextTab: 'birthdays',
    nextStack: ['calendar'],
    scrollY: 540,
  });

  const secondPop = resolveBackAction({
    overlays: NO_OVERLAYS,
    activeTab: 'birthdays',
    navStack: ['calendar'],
    scrollPositions: { calendar: 120 },
    lastExitAttemptAt: null,
    nowMs: 2000,
  });

  assert.deepEqual(secondPop, {
    type: 'pop-tab',
    nextTab: 'calendar',
    nextStack: [],
    scrollY: 120,
  });
});

test('resolveBackAction returns home when off-home with an empty stack', () => {
  const action = resolveBackAction({
    overlays: NO_OVERLAYS,
    activeTab: 'holidays',
    navStack: [],
    scrollPositions: { calendar: 80 },
    lastExitAttemptAt: null,
    nowMs: 1000,
  });

  assert.deepEqual(action, {
    type: 'pop-tab',
    nextTab: 'calendar',
    nextStack: [],
    scrollY: 80,
  });
});

test('resolveBackAction enforces double-back-to-exit window on home screen', () => {
  const first = resolveBackAction({
    overlays: NO_OVERLAYS,
    activeTab: 'calendar',
    navStack: [],
    scrollPositions: {},
    lastExitAttemptAt: null,
    nowMs: 10_000,
  });
  assert.deepEqual(first, { type: 'confirm-exit', timestamp: 10_000 });

  // Inside 2s window -> exit
  const within = resolveBackAction({
    overlays: NO_OVERLAYS,
    activeTab: 'calendar',
    navStack: [],
    scrollPositions: {},
    lastExitAttemptAt: 10_000,
    nowMs: 10_000 + EXIT_CONFIRM_WINDOW_MS - 100,
  });
  assert.deepEqual(within, { type: 'exit' });

  // Past 2s window -> prompt again
  const expired = resolveBackAction({
    overlays: NO_OVERLAYS,
    activeTab: 'calendar',
    navStack: [],
    scrollPositions: {},
    lastExitAttemptAt: 10_000,
    nowMs: 10_000 + EXIT_CONFIRM_WINDOW_MS + 500,
  });
  assert.deepEqual(expired, { type: 'confirm-exit', timestamp: 12_500 });
});

test('hasKathmanduMinuteChanged ignores second-only ticks', () => {
  const base: KathmanduDateTime = {
    ad: { year: 2026, month: 12, day: 24 },
    bs: { year: 2083, month: 9, day: 9 },
    weekdayIndex: 4,
    hours: 11,
    minutes: 22,
    seconds: 10,
    adIso: '2026-12-24',
    bsIso: '2083-09-09',
  };
  assert.equal(hasKathmanduMinuteChanged(base, { ...base, seconds: 45 }), false);
  assert.equal(hasKathmanduMinuteChanged(base, { ...base, minutes: 23 }), true);
  assert.equal(hasKathmanduMinuteChanged(base, { ...base, adIso: '2026-12-25' }), true);
});

test('hapticsEnabled and festivalDecorationsEnabled default to true and migrate safely', () => {
  assert.equal(DEFAULT_PREFERENCES.hapticsEnabled, true);
  assert.equal(DEFAULT_PREFERENCES.festivalDecorationsEnabled, true);
  assert.equal(
    sanitizePreferences({ digitScript: 'en' }, DEFAULT_PREFERENCES).hapticsEnabled,
    true,
  );
  assert.equal(
    sanitizePreferences({ hapticsEnabled: false }, DEFAULT_PREFERENCES).hapticsEnabled,
    false,
  );
  assert.equal(
    sanitizePreferences({ hapticsEnabled: 'invalid' }, DEFAULT_PREFERENCES).hapticsEnabled,
    true,
  );
  assert.equal(
    sanitizePreferences({ festivalDecorationsEnabled: false }, DEFAULT_PREFERENCES)
      .festivalDecorationsEnabled,
    false,
  );
  assert.equal(
    sanitizePreferences({ festivalDecorationsEnabled: 'bad' }, DEFAULT_PREFERENCES)
      .festivalDecorationsEnabled,
    true,
  );
});

test('getPastReminderEntries sorts newest sent alerts first and respects limit', () => {
  const entries = getPastReminderEntries(
    {
      '2026-12-22::b1::3': { sentAt: '2026-12-22T02:15:00.000Z', birthdayName: 'Aayush', daysUntil: 3 },
      '2026-12-24::b2::0': { sentAt: '2026-12-24T02:15:00.000Z', birthdayName: 'Sita', daysUntil: 0 },
      '2026-12-23::b3::1': { sentAt: '2026-12-23T02:15:00.000Z', birthdayName: 'Rohan', daysUntil: 1 },
    },
    2,
  );
  assert.equal(entries.length, 2);
  assert.equal(entries[0].birthdayName, 'Sita');
  assert.equal(entries[0].adIso, '2026-12-24');
  assert.equal(entries[1].birthdayName, 'Rohan');
});
