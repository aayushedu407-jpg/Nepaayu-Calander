import assert from 'node:assert/strict';
import test from 'node:test';
import { computeUpcomingBirthday } from './birthdays';
import { bsToAd } from './bsCalendar';
import { buildBirthdayIcs, formatIcsAlarmTrigger } from './icsExport';
import { resolveNotificationTargetPresentation } from './notificationPlan';

test('formatIcsAlarmTrigger emits valid RFC 5545 durations without -P0D', () => {
  assert.equal(formatIcsAlarmTrigger(0), 'PT9H');
  assert.equal(formatIcsAlarmTrigger(1), '-PT15H');
  assert.equal(formatIcsAlarmTrigger(2), '-P1DT15H');
  assert.equal(formatIcsAlarmTrigger(7), '-P6DT15H');
  assert.equal(formatIcsAlarmTrigger(-3), 'PT9H');
  assert.equal(formatIcsAlarmTrigger(1.9), '-PT15H');
});

test('buildBirthdayIcs uses -PT15H instead of -P0DT15H when remindDaysBefore is 1', () => {
  const todayBs = { year: 2083, month: 9, day: 9 };
  const todayAd = bsToAd(todayBs);
  const upcoming = computeUpcomingBirthday(
    {
      id: 'b-p4-ics',
      name: 'Sita, M.',
      bsBirthYear: 2055,
      bsMonth: 10,
      bsDay: 5,
      remindDaysBefore: 1,
      createdAt: '',
    },
    todayBs,
    todayAd,
  );
  const ics = buildBirthdayIcs(upcoming, new Date('2026-12-24T03:00:00Z'));
  assert.ok(ics.includes('TRIGGER:-PT15H\r\n'));
  assert.equal(ics.includes('-P0DT15H'), false);
});

test('resolveNotificationTargetPresentation routes desktop vs mobile and existing birthday profiles cleanly', () => {
  const bdayTarget = {
    type: 'bs-birthday-reminder' as const,
    bsDate: { year: 2083, month: 10, day: 5 },
    birthdayId: 'b-1',
  };

  assert.deepEqual(
    resolveNotificationTargetPresentation({
      target: bdayTarget,
      isDesktopViewport: false,
      birthdayExists: true,
    }),
    {
      openDate: { year: 2083, month: 10, day: 5 },
      openBirthdayProfileId: 'b-1',
      openMobileSheet: false,
      focusDailyAgenda: false,
    },
  );

  assert.deepEqual(
    resolveNotificationTargetPresentation({
      target: bdayTarget,
      isDesktopViewport: true,
      birthdayExists: false,
    }),
    {
      openDate: { year: 2083, month: 10, day: 5 },
      openBirthdayProfileId: null,
      openMobileSheet: false,
      focusDailyAgenda: true,
    },
  );

  assert.deepEqual(
    resolveNotificationTargetPresentation({
      target: bdayTarget,
      isDesktopViewport: false,
      birthdayExists: false,
    }),
    {
      openDate: { year: 2083, month: 10, day: 5 },
      openBirthdayProfileId: null,
      openMobileSheet: true,
      focusDailyAgenda: false,
    },
  );

  assert.deepEqual(
    resolveNotificationTargetPresentation({
      target: {
        type: 'holiday-reminder',
        bsDate: { year: 2083, month: 10, day: 1 },
        holidayId: 'maghe-sankranti',
      },
      isDesktopViewport: true,
    }),
    {
      openDate: { year: 2083, month: 10, day: 1 },
      openBirthdayProfileId: null,
      openMobileSheet: false,
      focusDailyAgenda: true,
    },
  );

  assert.deepEqual(
    resolveNotificationTargetPresentation({
      target: {
        type: 'smart-reminder',
        bsDate: { year: 2083, month: 9, day: 15 },
        reminderId: 'r-1',
      },
      isDesktopViewport: false,
    }),
    {
      openDate: { year: 2083, month: 9, day: 15 },
      openBirthdayProfileId: null,
      openMobileSheet: true,
      focusDailyAgenda: false,
    },
  );
});
