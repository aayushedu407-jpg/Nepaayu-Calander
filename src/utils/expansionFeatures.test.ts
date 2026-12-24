import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { Birthday, CustomReminder, Holiday } from '../types/calendar';
import {
  computeAllUpcomingBirthdays,
  computeTurningAge,
  computeUpcomingBirthday,
  validateBirthdayInput,
} from './birthdays';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BS_YEAR_MONTH_DAYS,
  bsToAd,
  buildMonthGrid,
  getAdYearSpanForBsYear,
  getOrderedWeekdays,
} from './bsCalendar';
import {
  birthdayNotificationId,
  buildReminderNotificationPlan,
  reminderNotificationId,
} from './notificationPlan';
import {
  computeAllUpcomingReminders,
  computeUpcomingReminder,
  doesReminderAppearOnBsDate,
} from './reminders';
import { runUniversalSearch } from './search';
import {
  BACKUP_VERSION,
  DEFAULT_PREFERENCES,
  createStructuredBackupPayload,
  parseBackupJson,
  sanitizePreferences,
} from './storage';
import { buildUpcomingDashboard, formatDashboardDateLine } from './upcomingDashboard';
import { buildYearlyOverview } from './yearlyOverview';

test('Birthdays without a known BS birth year never fabricate age or birth AD dates', () => {
  const unknownYearBday: Birthday = {
    id: 'b-unknown',
    name: 'Asha Gurung',
    bsBirthYear: null,
    bsMonth: 5,
    bsDay: 32,
    remindDaysBefore: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  const todayBs = { year: 2083, month: 4, day: 1 };
  const todayAd = bsToAd(todayBs);
  const upcoming = computeUpcomingBirthday(unknownYearBday, todayBs, todayAd);

  assert.equal(upcoming.turningAge, null);
  assert.equal(computeTurningAge(null, 2083), null);
  assert.equal(computeTurningAge(undefined, 2083), null);
  assert.equal(upcoming.nextBs.month, 5);
  assert.ok(upcoming.nextBs.day <= 32);

  const validation = validateBirthdayInput({
    name: 'Asha Gurung',
    bsBirthYear: null,
    bsMonth: 5,
    bsDay: 20,
  });
  assert.equal(validation.valid, true);

  const sorted = computeAllUpcomingBirthdays(
    [
      unknownYearBday,
      {
        id: 'b-today',
        name: 'Kiran Thapa',
        bsBirthYear: 2055,
        bsMonth: 4,
        bsDay: 1,
        remindDaysBefore: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    todayBs,
    todayAd,
  );
  assert.equal(sorted[0].id, 'b-today');
  assert.equal(sorted[0].daysUntil, 0);
  assert.equal(sorted[0].turningAge, 28);
});

test('Smart reminders handle recurrence, snooze, completion, and month dots', () => {
  const todayBs = { year: 2083, month: 3, day: 10 };
  const todayAd = bsToAd(todayBs);
  const nowMs = Date.UTC(2026, 5, 24, 6, 0, 0);

  const monthly: CustomReminder = {
    id: 'r-monthly',
    title: 'Rent Due',
    bsYear: 2083,
    bsMonth: 1,
    bsDay: 31,
    time: '09:30',
    advanceDays: 1,
    repeat: 'monthly',
    category: 'finance',
    location: 'Patan',
    contactName: 'Owner',
    contactPhone: '9800000000',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  const upcomingMonthly = computeUpcomingReminder(monthly, todayAd, nowMs);
  assert.ok(upcomingMonthly);
  assert.equal(upcomingMonthly.occurrenceBs.year, 2083);
  assert.equal(upcomingMonthly.occurrenceBs.month, 3);
  assert.equal(upcomingMonthly.occurrenceBs.day, 31);
  // Month 7 (Kartik 2083) has 30 days, so monthly day 31 clamps cleanly to day 30
  assert.ok(doesReminderAppearOnBsDate(upcomingMonthly, { year: 2083, month: 7, day: 30 }));

  const completed = computeUpcomingReminder(
    { ...monthly, completedAt: '2026-06-24T05:00:00.000Z' },
    todayAd,
    nowMs,
  );
  assert.ok(completed?.isCompleted);
  assert.equal(completed?.occurrenceBs.month, 1);

  const snoozed = computeUpcomingReminder(
    { ...monthly, snoozedUntil: new Date(nowMs + 3_600_000).toISOString() },
    todayAd,
    nowMs,
  );
  assert.ok(snoozed?.isSnoozed);

  const list = computeAllUpcomingReminders([completed!, snoozed!], todayAd, nowMs);
  assert.equal(list[0].isCompleted, false);
  assert.equal(list[1].isCompleted, true);
});

test('Notification plan computes Kathmandu UTC timestamps, snooze override, and collision-free IDs', () => {
  const bId = birthdayNotificationId('same-id');
  const rId = reminderNotificationId('same-id');
  assert.notEqual(bId, rId);

  const futureBs = { year: 2085, month: 2, day: 15 };
  const reminder: CustomReminder = {
    id: 'r-plan',
    title: 'Clinic Visit',
    bsYear: futureBs.year,
    bsMonth: futureBs.month,
    bsDay: futureBs.day,
    time: '14:15',
    advanceDays: 1,
    location: 'Teaching Hospital',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  const plan = buildReminderNotificationPlan(
    reminder,
    { year: 2026, month: 6, day: 1 },
    new Date(Date.UTC(2026, 5, 1, 0, 0, 0)),
  );
  assert.equal(plan.isPastSkipped, false);
  assert.equal(plan.isSnooze, false);
  assert.ok(plan.title.includes('Clinic Visit'));
  assert.ok(plan.body.includes('Teaching Hospital'));
  // 14:15 NPT minus 5h45m = 08:30 UTC
  assert.equal(plan.scheduleAt.getUTCHours(), 8);
  assert.equal(plan.scheduleAt.getUTCMinutes(), 30);

  const snoozeTarget = Date.UTC(2026, 5, 1, 10, 0, 0);
  const snoozePlan = buildReminderNotificationPlan(
    { ...reminder, snoozedUntil: new Date(snoozeTarget).toISOString() },
    { year: 2026, month: 6, day: 1 },
    new Date(Date.UTC(2026, 5, 1, 9, 0, 0)),
  );
  assert.equal(snoozePlan.isSnooze, true);
  assert.equal(snoozePlan.scheduleAt.getTime(), snoozeTarget);
});

test('Upcoming Events Dashboard deduplicates events, groups horizons, and obeys visibility toggles', () => {
  const todayBs = { year: 2083, month: 1, day: 1 };
  const todayAd = bsToAd(todayBs);
  const tomorrowAd = bsToAd({ year: 2083, month: 1, day: 2 });

  const bdays = computeAllUpcomingBirthdays(
    [
      {
        id: 'b1',
        name: 'Sita Gurung',
        bsBirthYear: 2050,
        bsMonth: 1,
        bsDay: 2,
        remindDaysBefore: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    todayBs,
    todayAd,
  );
  const rems = computeAllUpcomingReminders(
    [
      {
        id: 'rem1',
        title: 'Puja Preparation',
        bsYear: 2083,
        bsMonth: 1,
        bsDay: 3,
        time: '07:00',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    todayAd,
    Date.UTC(2026, 3, 14, 0, 0, 0),
  );
  const customHolidays: Holiday[] = [
    {
      id: 'ch1',
      bsYear: 2083,
      bsMonth: 1,
      bsDay: 4,
      titleEn: 'Family Gathering',
      titleNe: 'परिवार जमघट',
      category: 'Personal',
    },
  ];

  const fullDash = buildUpcomingDashboard({
    todayBs,
    todayAd,
    customHolidays,
    upcomingBirthdays: bdays,
    upcomingReminders: rems,
    preferences: { ...DEFAULT_PREFERENCES },
  });

  assert.ok(fullDash.today.some((e) => e.kind === 'holiday'));
  assert.ok(fullDash.tomorrow.some((e) => e.kind === 'birthday' && e.title === 'Sita Gurung'));
  assert.ok(fullDash.next7Days.some((e) => e.kind === 'reminder' && e.title === 'Puja Preparation'));
  assert.ok(
    fullDash.next7Days.some(
      (e) => e.title === 'परिवार जमघट' || e.title === 'Family Gathering',
    ),
  );

  const keys = fullDash.allUpcoming.map((i) => i.key);
  assert.equal(keys.length, new Set(keys).size);

  const filteredDash = buildUpcomingDashboard({
    todayBs,
    todayAd,
    customHolidays,
    upcomingBirthdays: bdays,
    upcomingReminders: rems,
    preferences: {
      ...DEFAULT_PREFERENCES,
      dashboardShowBirthdays: false,
      dashboardShowHolidays: false,
      dashboardShowReminders: false,
    },
  });
  assert.equal(filteredDash.allUpcoming.length, 0);

  const bsLine = formatDashboardDateLine({ bs: todayBs, ad: tomorrowAd }, 'en', 'bs-only');
  assert.ok(!bsLine.includes('·'));
  const adLine = formatDashboardDateLine({ bs: todayBs, ad: tomorrowAd }, 'en', 'ad-only');
  assert.ok(adLine.includes('2026'));
});

test('Universal Search finds holidays, birthdays, notes, locations, contacts, and BS dates', () => {
  const todayBs = { year: 2083, month: 6, day: 1 };
  const todayAd = bsToAd(todayBs);
  const bdays = computeAllUpcomingBirthdays(
    [
      {
        id: 'b-search',
        name: 'Prakash Adhikari',
        bsBirthYear: null,
        bsMonth: 7,
        bsDay: 5,
        note: 'Prefers books',
        remindDaysBefore: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    todayBs,
    todayAd,
  );
  const rems = computeAllUpcomingReminders(
    [
      {
        id: 'r-search',
        title: 'Dentist Appointment',
        bsYear: 2083,
        bsMonth: 6,
        bsDay: 14,
        location: 'Lazimpat Clinic',
        contactName: 'Dr. Rai',
        note: 'Bring X-ray',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    todayAd,
    Date.UTC(2026, 8, 17, 0, 0, 0),
  );

  const dashainHits = runUniversalSearch({
    query: 'Dashami',
    activeYear: 2083,
    customHolidays: [],
    upcomingBirthdays: bdays,
    upcomingReminders: rems,
    digitScript: 'en',
  });
  assert.ok(dashainHits.holidays.length > 0);

  const contactHits = runUniversalSearch({
    query: 'Lazimpat',
    activeYear: 2083,
    customHolidays: [],
    upcomingBirthdays: bdays,
    upcomingReminders: rems,
    digitScript: 'en',
  });
  assert.equal(contactHits.reminders[0]?.title, 'Dentist Appointment');

  const dateJump = runUniversalSearch({
    query: '2083-01-01',
    activeYear: 2083,
    customHolidays: [],
    upcomingBirthdays: bdays,
    upcomingReminders: rems,
    digitScript: 'en',
  });
  assert.ok(dateJump.holidays.some((h) => h.bs.year === 2083 && h.bs.month === 1));
});

test('Yearly overview and Monday week start compute accurate 12-month grid data', () => {
  const mondayOrder = getOrderedWeekdays(1);
  assert.equal(mondayOrder[0].index, 1);
  assert.equal(mondayOrder[6].index, 0);

  const sundayOrder = getOrderedWeekdays(0);
  assert.equal(sundayOrder[0].index, 0);

  const cellsMon = buildMonthGrid(2083, 1, { year: 2083, month: 1, day: 1 }, [], [], 1);
  assert.equal(cellsMon.length % 7, 0);
  assert.equal(cellsMon[0].weekdayIndex, 1);

  const adSpan = getAdYearSpanForBsYear(2083);
  assert.equal(adSpan, '2026–2027 AD');

  const overview = buildYearlyOverview({
    year: 2083,
    todayBs: { year: 2083, month: 1, day: 1 },
    customHolidays: [],
    upcomingBirthdays: [],
    upcomingReminders: [],
    preferences: { ...DEFAULT_PREFERENCES, weekStartsOn: 1 },
  });
  assert.equal(overview.length, 12);
  assert.ok(overview[0].holidaysCount > 0);
  assert.ok(overview[0].cells.length >= 28);
});

test('Backup v3 preserves smart reminders, notes, personalization, and stays compatible with v1/v2', () => {
  const payload = createStructuredBackupPayload({
    birthdays: [
      {
        id: 'b1',
        name: 'No Year Person',
        bsBirthYear: null,
        bsMonth: 2,
        bsDay: 14,
        remindDaysBefore: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    customHolidays: [],
    customReminders: [
      {
        id: 'r1',
        title: 'Annual Puja',
        bsYear: 2083,
        bsMonth: 5,
        bsDay: 12,
        time: '07:30',
        repeat: 'yearly',
        advanceDays: 1,
        category: 'festival',
        location: 'Home',
        contactName: 'Pandit Ji',
        contactPhone: '9800000001',
        photoDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'r2',
        title: 'Unsafe Photo Stripped',
        bsYear: 2083,
        bsMonth: 5,
        bsDay: 13,
        photoDataUrl: 'javascript:alert(1)',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    preferences: {
      ...DEFAULT_PREFERENCES,
      weekStartsOn: 1,
      dateDisplayMode: 'bs-only',
      holidayColorPreset: 'vermilion',
      notificationSound: 'silent',
      hapticIntensity: 'strong',
    },
    sections: { birthdays: true, holidays: true, reminders: true, preferences: true },
  });

  assert.equal(payload.version, BACKUP_VERSION);
  const parsedV3 = parseBackupJson(JSON.stringify(payload));
  assert.equal(parsedV3.birthdays[0].bsBirthYear, null);
  // Unsafe javascript: photo URL record is safely rejected by strict validation (1 valid, 1 skipped)
  assert.equal(parsedV3.customReminders?.length, 1);
  assert.equal(parsedV3.summary?.skippedCount, 1);
  assert.equal(parsedV3.customReminders?.[0].repeat, 'yearly');
  assert.equal(parsedV3.customReminders?.[0].photoDataUrl, 'data:image/jpeg;base64,/9j/4AAQ');
  assert.equal(parsedV3.preferences?.weekStartsOn, 1);
  assert.equal(parsedV3.preferences?.holidayColorPreset, 'vermilion');

  const sanitized = sanitizePreferences(
    { weekStartsOn: 1, hapticIntensity: 'light' },
    DEFAULT_PREFERENCES,
  );
  assert.equal(sanitized.weekStartsOn, 1);
  assert.equal(sanitized.hapticIntensity, 'light');

  const legacyV2 = JSON.stringify({
    schema: 'nepali-patro-backup',
    version: 2,
    scope: 'birthdays',
    exportedAt: '2025-01-01T00:00:00.000Z',
    birthdays: [
      {
        id: 'old1',
        name: 'Legacy Entry',
        bsBirthYear: 2050,
        bsMonth: 1,
        bsDay: 1,
        remindDaysBefore: 0,
        createdAt: '2025-01-01T00:00:00.000Z',
      },
    ],
  });
  const parsedV2 = parseBackupJson(legacyV2);
  assert.equal(parsedV2.summary?.version, 2);
  assert.equal(parsedV2.birthdays.length, 1);
});

test('Android script NepaliDateHelper table matches bsCalendar.ts 1970-2100 BS 1:1', () => {
  const scriptSource = fs.readFileSync(
    path.resolve('scripts/configure-android-arm64.mjs'),
    'utf8',
  );
  const tableMatch = scriptSource.match(/BS_YEAR_MONTHS = new int\[\]\[]\{([\s\S]*?)\};/);
  assert.ok(tableMatch, 'BS_YEAR_MONTHS table should exist in configure-android-arm64.mjs');

  const cleanBody = tableMatch[1].replace(/\/\/.*$/gm, '');
  const yearTokens = cleanBody.match(/P_\d{4}/g) ?? [];
  assert.equal(yearTokens.length, BS_MAX_YEAR - BS_MIN_YEAR + 1);

  const patternMap: Record<string, number[]> = {};
  const patternRegex = /private static final int\[] (P_\d{4}) = \{([^}]+)\};/g;
  let m: RegExpExecArray | null;
  while ((m = patternRegex.exec(scriptSource)) !== null) {
    patternMap[m[1]] = m[2].split(',').map((s) => Number(s.trim()));
  }

  for (let i = 0; i < yearTokens.length; i++) {
    const year = BS_MIN_YEAR + i;
    const token = yearTokens[i];
    assert.deepEqual(
      patternMap[token],
      Array.from(BS_YEAR_MONTH_DAYS[year]),
      `Android NepaliDateHelper mismatch at BS year ${year}`,
    );
  }
});
