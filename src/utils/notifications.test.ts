import assert from 'node:assert/strict';
import test from 'node:test';
import type { Birthday, CustomReminder, Holiday } from '../types/calendar';
import { getUnsentDueReminders, computeAllUpcomingBirthdays, makeReminderLogKey } from './birthdays';
import { adToBs, bsToAd, daysInBsMonth } from './bsCalendar';
import { TEST_NOTIFICATION_ID } from './nativeNotifications';
import {
  HOLIDAY_LOOKAHEAD_DAYS,
  MAX_SCHEDULED_HOLIDAY_NOTIFICATIONS,
  birthdayNotificationId,
  buildBirthdayNotificationPlan,
  buildHolidayNotificationPlan,
  buildReminderNotificationPlan,
  buildUpcomingHolidayNotificationPlans,
  getKathmanduMorningUtcDate,
  holidayNotificationId,
  parseNotificationTarget,
  reminderNotificationId,
} from './notificationPlan';
import { DEFAULT_PREFERENCES, sanitizePreferences } from './storage';

test('notification IDs stay deterministic and strictly disjoint across categories', () => {
  const bId = birthdayNotificationId('shared-record-id');
  const rId = reminderNotificationId('shared-record-id');
  const hId = holidayNotificationId('shared-record-id');

  assert.equal(bId, birthdayNotificationId('shared-record-id'));
  assert.equal(rId, reminderNotificationId('shared-record-id'));
  assert.equal(hId, holidayNotificationId('shared-record-id'));

  assert.ok(bId >= 1 && bId <= 1_000_000_000);
  assert.ok(rId >= 1_000_000_001 && rId <= 2_000_000_000);
  assert.ok(hId >= 2_000_000_001 && hId < TEST_NOTIFICATION_ID);

  assert.notEqual(bId, rId);
  assert.notEqual(bId, hId);
  assert.notEqual(rId, hId);
});

test('getKathmanduMorningUtcDate anchors strictly to UTC+05:45 with no DST drift', () => {
  const winter = getKathmanduMorningUtcDate({ year: 2026, month: 1, day: 15 }, 8, 0);
  const summer = getKathmanduMorningUtcDate({ year: 2026, month: 7, day: 15 }, 8, 0);

  assert.equal(winter.toISOString(), '2026-01-15T02:15:00.000Z');
  assert.equal(summer.toISOString(), '2026-07-15T02:15:00.000Z');

  // Early morning 00:30 NPT falls on the previous UTC calendar date (18:45 UTC).
  const early = getKathmanduMorningUtcDate({ year: 2026, month: 4, day: 14 }, 0, 30);
  assert.equal(early.toISOString(), '2026-04-13T18:45:00.000Z');
});

test('birthday reminders cross BS month and Nepali New Year boundaries accurately', () => {
  const newYearBirthday: Birthday = {
    id: 'bday-ny',
    name: 'Nabin Thapa',
    bsBirthYear: 2050,
    bsMonth: 1, // Baisakh
    bsDay: 1,
    remindDaysBefore: 3,
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  // Late Chaitra 2082 BS (just before Baisakh 1, 2083 BS)
  const todayBs = { year: 2082, month: 12, day: 25 };
  const todayAd = bsToAd(todayBs);
  const now = getKathmanduMorningUtcDate(todayAd, 9, 0);

  const plan = buildBirthdayNotificationPlan(newYearBirthday, todayBs, now);
  assert.equal(plan.isPastSkipped, false);
  assert.equal(plan.nextBs.year, 2083);
  assert.equal(plan.nextBs.month, 1);
  assert.equal(plan.nextBs.day, 1);
  assert.equal(plan.turningAge, 33);

  // Reminder date must be 3 AD days before 1 Baisakh 2083 BS at 08:00 NPT (02:15 UTC).
  const expectedNewYearAd = bsToAd({ year: 2083, month: 1, day: 1 });
  const diffMs =
    getKathmanduMorningUtcDate(expectedNewYearAd, 8, 0).getTime() - plan.scheduleAt.getTime();
  assert.equal(diffMs, 3 * 24 * 60 * 60 * 1000);
});

test('birthday reminders clamp day-32 cleanly and roll over after today 8:00 AM NPT', () => {
  const day32Birthday: Birthday = {
    id: 'bday-32',
    name: 'Pratiksha Rai',
    bsBirthYear: 2055,
    bsMonth: 3, // Asar
    bsDay: 32,
    remindDaysBefore: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  // Find a year where Asar has 31 days vs 32 days to verify clamping logic directly.
  const testYear = daysInBsMonth(2083, 3) === 31 ? 2083 : 2084;
  const maxAsar = daysInBsMonth(testYear, 3);
  const onDayBs = { year: testYear, month: 3, day: maxAsar };
  const onDayAd = bsToAd(onDayBs);

  // At 09:00 NPT on the birthday itself, the 08:00 NPT alarm has passed -> roll to next BS year!
  const afterMorning = getKathmanduMorningUtcDate(onDayAd, 9, 0);
  const rolledPlan = buildBirthdayNotificationPlan(day32Birthday, onDayBs, afterMorning);

  assert.equal(rolledPlan.isPastSkipped, false);
  assert.equal(rolledPlan.nextBs.year, testYear + 1);
  assert.equal(rolledPlan.nextBs.month, 3);
  assert.equal(rolledPlan.nextBs.day, Math.min(32, daysInBsMonth(testYear + 1, 3)));
  assert.equal(rolledPlan.wasClamped, daysInBsMonth(testYear + 1, 3) < 32);

  // Editing/resaving produces the exact same notification ID (no duplicate alarm).
  const resavedPlan = buildBirthdayNotificationPlan(
    { ...day32Birthday, name: 'Pratiksha R.', note: 'Call morning' },
    onDayBs,
    afterMorning,
  );
  assert.equal(resavedPlan.id, rolledPlan.id);
});

test('holiday notifications respect category filters, lookahead window, and alarm cap', () => {
  const todayAd = bsToAd({ year: 2083, month: 1, day: 1 });
  const now = getKathmanduMorningUtcDate(todayAd, 7, 0);

  const holidays: Holiday[] = [
    {
      id: 'h-past',
      bsYear: 2082,
      bsMonth: 12,
      bsDay: 29,
      titleEn: 'Past Holiday',
      titleNe: 'विगत',
      category: 'Public',
    },
    {
      id: 'h-today-public',
      bsYear: 2083,
      bsMonth: 1,
      bsDay: 1,
      titleEn: 'Nepali New Year',
      titleNe: 'नयाँ वर्ष',
      category: 'Public',
    },
    {
      id: 'h-regional',
      bsYear: 2083,
      bsMonth: 1,
      bsDay: 5,
      titleEn: 'Valley Festival',
      titleNe: 'जात्रा',
      category: 'Regional',
    },
    {
      id: 'h-cultural',
      bsYear: 2083,
      bsMonth: 1,
      bsDay: 8,
      titleEn: 'Cultural Observance',
      titleNe: 'पर्व',
      category: 'Cultural',
    },
    {
      id: 'h-custom-cultural',
      bsYear: 2083,
      bsMonth: 1,
      bsDay: 10,
      titleEn: 'Family Puja',
      titleNe: 'पूजा',
      category: 'Cultural',
      isCustom: true,
    },
    {
      id: 'h-far',
      bsYear: 2083,
      bsMonth: 8,
      bsDay: 1,
      titleEn: 'Far Future Holiday',
      titleNe: 'टाढा',
      category: 'Public',
    },
  ];

  // Past holiday skipped
  assert.equal(buildHolidayNotificationPlan(holidays[0], todayAd, now).isPastSkipped, true);

  // With regional enabled: includes today public, regional, custom cultural; excludes non-custom cultural, past, and far
  const withRegional = buildUpcomingHolidayNotificationPlans(holidays, todayAd, now, {
    showRegionalHolidays: true,
  });
  assert.deepEqual(
    withRegional.map((p) => p.holidayId),
    ['h-today-public', 'h-regional', 'h-custom-cultural'],
  );

  // With regional disabled: excludes regional holiday
  const withoutRegional = buildUpcomingHolidayNotificationPlans(holidays, todayAd, now, {
    showRegionalHolidays: false,
  });
  assert.deepEqual(
    withoutRegional.map((p) => p.holidayId),
    ['h-today-public', 'h-custom-cultural'],
  );

  // Bounded cap: even with 50 upcoming holidays within 90 days, cap at MAX_SCHEDULED_HOLIDAY_NOTIFICATIONS
  const many: Holiday[] = Array.from({ length: 50 }, (_, idx) => {
    const ad = { year: todayAd.year, month: todayAd.month, day: todayAd.day };
    const shifted = new Date(Date.UTC(ad.year, ad.month - 1, ad.day + idx + 1));
    const bs = adToBs({
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
    });
    return {
      id: `bulk-${idx}`,
      bsYear: bs.year,
      bsMonth: bs.month,
      bsDay: bs.day,
      titleEn: `Holiday ${idx}`,
      titleNe: `बिदा ${idx}`,
      category: 'Public',
    };
  });
  const capped = buildUpcomingHolidayNotificationPlans(many, todayAd, now, {
    lookaheadDays: HOLIDAY_LOOKAHEAD_DAYS,
    maxCount: MAX_SCHEDULED_HOLIDAY_NOTIFICATIONS,
  });
  assert.equal(capped.length, MAX_SCHEDULED_HOLIDAY_NOTIFICATIONS);
});

test('recurring custom reminders roll forward when today trigger time has already passed', () => {
  const todayBs = { year: 2083, month: 1, day: 15 };
  const todayAd = bsToAd(todayBs);
  const nowAfterMorning = getKathmanduMorningUtcDate(todayAd, 10, 30);

  // Daily reminder at 08:00 NPT -> rolls to tomorrow 08:00 NPT
  const daily: CustomReminder = {
    id: 'rem-daily',
    title: 'Morning Meditation',
    bsYear: 2083,
    bsMonth: 1,
    bsDay: 15,
    time: '08:00',
    repeat: 'daily',
    createdAt: '2026-04-01T00:00:00.000Z',
  };
  const dailyPlan = buildReminderNotificationPlan(daily, todayAd, nowAfterMorning);
  assert.equal(dailyPlan.isPastSkipped, false);
  assert.equal(dailyPlan.scheduleAt.getTime() > nowAfterMorning.getTime(), true);
  assert.equal(dailyPlan.occurrenceBs.day, 16);

  // Weekly reminder at 08:00 NPT -> rolls +7 days
  const weekly: CustomReminder = {
    ...daily,
    id: 'rem-weekly',
    repeat: 'weekly',
  };
  const weeklyPlan = buildReminderNotificationPlan(weekly, todayAd, nowAfterMorning);
  assert.equal(weeklyPlan.isPastSkipped, false);
  assert.equal(weeklyPlan.occurrenceBs.day, 22);

  // Monthly day-32 reminder when month end passed -> advances to next month and clamps cleanly
  const monthly: CustomReminder = {
    id: 'rem-monthly-32',
    title: 'Rent Due',
    bsYear: 2083,
    bsMonth: 1,
    bsDay: 32,
    time: '08:00',
    repeat: 'monthly',
    createdAt: '2026-04-01T00:00:00.000Z',
  };
  const monthEndBs = { year: 2083, month: 1, day: daysInBsMonth(2083, 1) };
  const monthEndAd = bsToAd(monthEndBs);
  const monthlyPlan = buildReminderNotificationPlan(
    monthly,
    monthEndAd,
    getKathmanduMorningUtcDate(monthEndAd, 12, 0),
  );
  assert.equal(monthlyPlan.isPastSkipped, false);
  assert.equal(monthlyPlan.occurrenceBs.month, 2);
  assert.equal(monthlyPlan.occurrenceBs.day, Math.min(32, daysInBsMonth(2083, 2)));

  // Yearly reminder with advanceDays = 45 (> 30!) must NOT clamp down to 30
  const yearly: CustomReminder = {
    id: 'rem-yearly-adv',
    title: 'License Renewal',
    bsYear: 2083,
    bsMonth: 6,
    bsDay: 10,
    time: '09:00',
    advanceDays: 45,
    repeat: 'yearly',
    createdAt: '2026-04-01T00:00:00.000Z',
  };
  const yearlyPlan = buildReminderNotificationPlan(yearly, todayAd, nowAfterMorning);
  const eventMs = getKathmanduMorningUtcDate(bsToAd({ year: 2083, month: 6, day: 10 }), 9, 0).getTime();
  assert.equal(eventMs - yearlyPlan.scheduleAt.getTime(), 45 * 24 * 60 * 60 * 1000);

  // Completed reminder is skipped cleanly
  const completedPlan = buildReminderNotificationPlan(
    { ...daily, completedAt: '2026-04-28T05:00:00.000Z' },
    todayAd,
    nowAfterMorning,
  );
  assert.equal(completedPlan.isPastSkipped, true);

  // Active snooze overrides scheduleAt cleanly
  const snoozeIso = new Date(nowAfterMorning.getTime() + 15 * 60_000).toISOString();
  const snoozedPlan = buildReminderNotificationPlan(
    { ...daily, snoozedUntil: snoozeIso },
    todayAd,
    nowAfterMorning,
  );
  assert.equal(snoozedPlan.isSnooze, true);
  assert.equal(snoozedPlan.isPastSkipped, false);
  assert.equal(snoozedPlan.scheduleAt.toISOString(), snoozeIso);
});

test('sanitizePreferences preserves legacy settings and defaults independent toggles to true', () => {
  const legacy = {
    digitScript: 'en',
    notificationsEnabled: false,
  };
  const sanitized = sanitizePreferences(legacy, DEFAULT_PREFERENCES);
  assert.equal(sanitized.notificationsEnabled, false);
  assert.equal(sanitized.birthdayNotificationsEnabled, true);
  assert.equal(sanitized.holidayNotificationsEnabled, true);
  assert.equal(sanitized.reminderNotificationsEnabled, true);

  const custom = sanitizePreferences(
    {
      notificationsEnabled: true,
      birthdayNotificationsEnabled: false,
      holidayNotificationsEnabled: true,
      reminderNotificationsEnabled: false,
    },
    DEFAULT_PREFERENCES,
  );
  assert.equal(custom.birthdayNotificationsEnabled, false);
  assert.equal(custom.holidayNotificationsEnabled, true);
  assert.equal(custom.reminderNotificationsEnabled, false);
});

test('parseNotificationTarget validates BS date and rejects malformed extras safely', () => {
  const validBirthday = parseNotificationTarget({
    type: 'bs-birthday-reminder',
    birthdayId: 'bday-1',
    bsYear: 2083,
    bsMonth: 1,
    bsDay: 1,
  });
  assert.deepEqual(validBirthday, {
    type: 'bs-birthday-reminder',
    bsDate: { year: 2083, month: 1, day: 1 },
    birthdayId: 'bday-1',
    holidayId: undefined,
    reminderId: undefined,
  });

  assert.equal(
    parseNotificationTarget({ type: 'holiday-reminder', bsYear: 1800, bsMonth: 1, bsDay: 1 }),
    null,
  );
  assert.equal(
    parseNotificationTarget({ type: 'unknown-type', bsYear: 2083, bsMonth: 1, bsDay: 1 }),
    null,
  );
  assert.equal(parseNotificationTarget(null), null);
});

test('getUnsentDueReminders deduplicates reminders already sent on the same Kathmandu day', () => {
  const todayBs = { year: 2083, month: 1, day: 10 };
  const todayAd = bsToAd(todayBs);
  const todayAdIso = `${todayAd.year}-${String(todayAd.month).padStart(2, '0')}-${String(todayAd.day).padStart(2, '0')}`;

  const birthdays: Birthday[] = [
    {
      id: 'b-1',
      name: 'Anita K.',
      bsMonth: 1,
      bsDay: 10,
      remindDaysBefore: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const upcoming = computeAllUpcomingBirthdays(birthdays, todayBs, todayAd);
  assert.equal(getUnsentDueReminders(upcoming, todayAdIso, {}).length, 1);

  const key = makeReminderLogKey(todayAdIso, 'b-1', 0);
  const log = {
    [key]: { sentAt: new Date().toISOString(), birthdayName: 'Anita K.', daysUntil: 0 },
  };
  assert.equal(getUnsentDueReminders(upcoming, todayAdIso, log).length, 0);
});
