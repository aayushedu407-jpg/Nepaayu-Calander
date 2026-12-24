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
import {
  computeAllUpcomingReminders,
  computeUpcomingReminder,
  formatReminderTime,
  hasDuplicateReminder,
} from './reminders';
import {
  createBackupPayload,
  createStructuredBackupPayload,
  DEFAULT_DRIVE_BACKUP_META,
  isAutoBackupDue,
  isValidReminderRecord,
  parseBackupJson,
  sanitizeDriveBackupMeta,
} from './storage';
import { resolveNavScrollStage } from './scrollStage';
import {
  applyBoundaryResistance,
  BOUNDARY_RESISTANCE,
  lockSwipeAxis,
  resolveSwipeDecision,
  SWIPE_AXIS_LOCK_PX,
} from './swipe';

const NO_OVERLAYS: OverlayState = {
  backupOpen: false,
  holidayModalOpen: false,
  birthdayModalOpen: false,
  reminderModalOpen: false,
  pickerSheetOpen: false,
  reminderDetailOpen: false,
  mobileSheetOpen: false,
};

test('getTopOpenOverlay prioritizes pickerSheet and nested modals above sheets', () => {
  assert.equal(getTopOpenOverlay(NO_OVERLAYS), null);
  assert.equal(
    getTopOpenOverlay({ ...NO_OVERLAYS, mobileSheetOpen: true }),
    'mobileSheet',
  );
  assert.equal(
    getTopOpenOverlay({ ...NO_OVERLAYS, mobileSheetOpen: true, reminderModalOpen: true }),
    'reminderModal',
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
      ...NO_OVERLAYS,
      reminderDetailOpen: true,
      mobileSheetOpen: true,
    }),
    'reminderDetail',
  );
  assert.equal(
    getTopOpenOverlay({
      ...NO_OVERLAYS,
      backupOpen: true,
      holidayModalOpen: true,
      birthdayModalOpen: true,
      reminderModalOpen: true,
      reminderDetailOpen: true,
      mobileSheetOpen: true,
    }),
    'backup',
  );
  assert.equal(
    getTopOpenOverlay({
      backupOpen: true,
      holidayModalOpen: true,
      birthdayModalOpen: true,
      reminderModalOpen: true,
      pickerSheetOpen: true,
      reminderDetailOpen: true,
      mobileSheetOpen: true,
    }),
    'pickerSheet',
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

  const pickerAction = resolveBackAction({
    overlays: { ...NO_OVERLAYS, pickerSheetOpen: true },
    activeTab: 'calendar',
    navStack: [],
    scrollPositions: {},
    lastExitAttemptAt: null,
    nowMs: 1000,
  });
  assert.deepEqual(pickerAction, { type: 'dismiss-overlay', overlay: 'pickerSheet' });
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

test('reminders helpers compute countdowns, format times, and prevent duplicates', () => {
  const rem = {
    id: 'rem-1',
    title: 'Pay electricity bill',
    bsYear: 2083,
    bsMonth: 9,
    bsDay: 9,
    time: '08:30',
    createdAt: '2026-12-24T00:00:00.000Z',
  };
  const upcoming = computeUpcomingReminder(rem, { year: 2026, month: 12, day: 24 });
  assert.ok(upcoming);
  assert.equal(upcoming.daysUntil, 0);
  assert.equal(formatReminderTime('08:30'), '8:30 AM');
  assert.equal(formatReminderTime('14:05'), '2:05 PM');
  assert.equal(formatReminderTime('bad'), '');

  const list = computeAllUpcomingReminders(
    [
      { ...rem, id: 'rem-2', time: '14:00' },
      { ...rem, id: 'rem-1', time: '08:30' },
    ],
    { year: 2026, month: 12, day: 24 },
  );
  assert.equal(list[0].id, 'rem-1');
  assert.equal(list[1].id, 'rem-2');

  assert.equal(
    hasDuplicateReminder([rem], '  pay ELECTRICITY bill ', { year: 2083, month: 9, day: 9 }),
    true,
  );
  assert.equal(
    hasDuplicateReminder([rem], 'Pay electricity bill', { year: 2083, month: 9, day: 9 }, 'rem-1'),
    false,
  );
  assert.equal(isValidReminderRecord(rem), true);
  assert.equal(isValidReminderRecord({ ...rem, bsYear: 1800 }), false);
  assert.equal(isValidReminderRecord({ ...rem, time: '99:99' }), true); // regex checks digits; formatReminderTime guards display

  const payload = createBackupPayload([], [], DEFAULT_PREFERENCES, 'full', [rem]);
  const parsed = parseBackupJson(JSON.stringify(payload));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.customReminders?.length, 1);
  assert.equal(parsed.summary?.customRemindersCount, 1);
});

test('pitchBlack defaults to false and migrates safely', () => {
  assert.equal(DEFAULT_PREFERENCES.pitchBlack, false);
  assert.equal(sanitizePreferences({}, DEFAULT_PREFERENCES).pitchBlack, false);
  assert.equal(sanitizePreferences({ pitchBlack: true }, DEFAULT_PREFERENCES).pitchBlack, true);
  assert.equal(sanitizePreferences({ pitchBlack: false }, DEFAULT_PREFERENCES).pitchBlack, false);
  assert.equal(sanitizePreferences({ pitchBlack: 'yes' }, DEFAULT_PREFERENCES).pitchBlack, false);
});

test('swipe axis lock respects deadzone and prefers vertical scroll on ties', () => {
  assert.equal(lockSwipeAxis(0, 0), 'none');
  assert.equal(lockSwipeAxis(SWIPE_AXIS_LOCK_PX - 1, SWIPE_AXIS_LOCK_PX - 2), 'none');
  assert.equal(lockSwipeAxis(14, 4), 'horizontal');
  assert.equal(lockSwipeAxis(-14, 6), 'horizontal');
  assert.equal(lockSwipeAxis(5, 16), 'vertical');
  assert.equal(lockSwipeAxis(12, 12), 'vertical');
});

test('applyBoundaryResistance dampens drags past supported BS bounds', () => {
  assert.equal(applyBoundaryResistance(100, true, true), 100);
  assert.equal(applyBoundaryResistance(-100, true, true), -100);
  assert.equal(applyBoundaryResistance(100, false, true), 100 * BOUNDARY_RESISTANCE);
  assert.equal(applyBoundaryResistance(-100, true, false), -100 * BOUNDARY_RESISTANCE);
  assert.equal(applyBoundaryResistance(-100, false, true), -100);
  assert.equal(applyBoundaryResistance(100, true, false), 100);
});

test('resolveSwipeDecision handles distance commit, fast flick, snap-back, and bounds', () => {
  const width = 360;
  // Drag left past 22% width (79.2px) slowly -> next month
  assert.equal(
    resolveSwipeDecision({
      dx: -95,
      elapsedMs: 500,
      containerWidth: width,
      canGoPrev: true,
      canGoNext: true,
    }),
    'next',
  );
  // Drag right past 22% width slowly -> prev month
  assert.equal(
    resolveSwipeDecision({
      dx: 95,
      elapsedMs: 500,
      containerWidth: width,
      canGoPrev: true,
      canGoNext: true,
    }),
    'prev',
  );
  // Fast short flick (>= 24px, >= 0.35 px/ms) -> commits
  assert.equal(
    resolveSwipeDecision({
      dx: -36,
      elapsedMs: 80,
      containerWidth: width,
      canGoPrev: true,
      canGoNext: true,
    }),
    'next',
  );
  // Slow short drag -> snaps back
  assert.equal(
    resolveSwipeDecision({
      dx: -40,
      elapsedMs: 400,
      containerWidth: width,
      canGoPrev: true,
      canGoNext: true,
    }),
    'none',
  );
  // Clamped at earliest / latest month
  assert.equal(
    resolveSwipeDecision({
      dx: 150,
      elapsedMs: 120,
      containerWidth: width,
      canGoPrev: false,
      canGoNext: true,
    }),
    'none',
  );
  assert.equal(
    resolveSwipeDecision({
      dx: -150,
      elapsedMs: 120,
      containerWidth: width,
      canGoPrev: true,
      canGoNext: false,
    }),
    'none',
  );
});

test('resolveNavScrollStage transitions expanded -> compact -> hidden and back smoothly', () => {
  // Near top stays expanded
  assert.equal(
    resolveNavScrollStage({ scrollY: 12, lastScrollY: 0, currentStage: 'expanded' }).stage,
    'expanded',
  );
  // Small downward scroll shrinks to compact
  assert.equal(
    resolveNavScrollStage({ scrollY: 85, lastScrollY: 20, currentStage: 'expanded' }).stage,
    'compact',
  );
  // Deeper downward scroll fades out to hidden
  assert.equal(
    resolveNavScrollStage({ scrollY: 220, lastScrollY: 160, currentStage: 'compact' }).stage,
    'hidden',
  );
  // Scrolling back up mid-page reveals compact
  assert.equal(
    resolveNavScrollStage({ scrollY: 180, lastScrollY: 220, currentStage: 'hidden' }).stage,
    'compact',
  );
  // Scrolling near top expands full size
  assert.equal(
    resolveNavScrollStage({ scrollY: 20, lastScrollY: 90, currentStage: 'compact' }).stage,
    'expanded',
  );
});

test('createStructuredBackupPayload respects granular sections and includes BS/AD metadata without secrets', () => {
  const payload = createStructuredBackupPayload({
    birthdays: [],
    customHolidays: [],
    customReminders: [
      {
        id: 'r1',
        title: 'Water plants',
        bsYear: 2083,
        bsMonth: 9,
        bsDay: 9,
        createdAt: '2026-12-24T00:00:00.000Z',
      },
    ],
    preferences: DEFAULT_PREFERENCES,
    sections: { birthdays: false, holidays: false, reminders: true, preferences: true },
    now: new Date('2026-12-24T06:00:00.000Z'),
  });
  assert.equal(payload.appName, 'Nepaayu Calendar');
  assert.equal(payload.birthdays, undefined);
  assert.equal(payload.customHolidays, undefined);
  assert.equal(payload.customReminders?.length, 1);
  assert.ok(payload.preferences);
  assert.ok(payload.exportedAtBs?.includes('BS'));
  assert.ok(payload.exportedAtAd?.includes('2026'));
  assert.equal('accessToken' in payload, false);
});

test('Drive backup metadata sanitizes safely and checks daily/weekly schedules', () => {
  const sanitized = sanitizeDriveBackupMeta({
    autoBackupFrequency: 'daily',
    lastBackupAt: '2026-12-20T00:00:00.000Z',
    lastBackupStatus: 'success',
    lastBackupSizeBytes: 2048,
    accessToken: 'should-never-persist',
  });
  assert.equal(sanitized.autoBackupFrequency, 'daily');
  assert.equal(sanitized.lastBackupSizeBytes, 2048);
  assert.equal('accessToken' in sanitized, false);

  assert.equal(isAutoBackupDue(DEFAULT_DRIVE_BACKUP_META, Date.parse('2026-12-24T00:00:00.000Z')), false);
  assert.equal(isAutoBackupDue(sanitized, Date.parse('2026-12-20T12:00:00.000Z')), false);
  assert.equal(isAutoBackupDue(sanitized, Date.parse('2026-12-21T01:00:00.000Z')), true);

  const weekly = { ...sanitized, autoBackupFrequency: 'weekly' as const };
  assert.equal(isAutoBackupDue(weekly, Date.parse('2026-12-25T00:00:00.000Z')), false);
  assert.equal(isAutoBackupDue(weekly, Date.parse('2026-12-27T01:00:00.000Z')), true);
});


