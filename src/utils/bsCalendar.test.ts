import assert from 'node:assert/strict';
import test from 'node:test';
import DateConverter from '@remotemerge/nepali-date-converter';
import { getBuiltInHolidaysForYear } from '../data/nepalHolidays';
import {
  computeUpcomingBirthday,
  formatCountdownLabel,
  getUnsentDueReminders,
  makeReminderLogKey,
  resolveBsBirthdayInYear,
  validateBirthdayInput,
} from './birthdays';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  adToBs,
  bsToAd,
  buildMonthGrid,
  daysInBsMonth,
  getKathmanduDateTime,
  toDevanagariDigits,
} from './bsCalendar';
import { buildBirthdayIcs } from './icsExport';
import {
  birthdayNotificationId,
  buildBirthdayNotificationPlan,
  getKathmanduMorningUtcDate,
} from './notificationPlan';
import { parseBackupJson } from './storage';

test('BS <-> AD round-trip holds across the full 1970-2100 BS range', () => {
  const sampleYears = [1970, 1974, 1975, 1990, 2000, 2050, 2081, 2082, 2083, 2090, 2099, 2100];
  for (const year of sampleYears) {
    for (let month = 1; month <= 12; month++) {
      const lastDay = daysInBsMonth(year, month);
      for (const day of [1, 15, lastDay]) {
        const bs = { year, month, day };
        const ad = bsToAd(bs);
        const roundTrip = adToBs(ad);
        assert.deepEqual(roundTrip, bs, `Round-trip failed for ${year}-${month}-${day}`);
      }
    }
  }
  assert.equal(BS_MIN_YEAR, 1970);
  assert.equal(BS_MAX_YEAR, 2100);
});

test('1975-2099 BS matches @remotemerge/nepali-date-converter exactly', () => {
  const checkpoints = [
    { year: 1975, month: 1, day: 1 },
    { year: 2000, month: 1, day: 1 },
    { year: 2055, month: 9, day: 12 },
    { year: 2082, month: 12, day: 30 },
    { year: 2083, month: 1, day: 1 },
    { year: 2083, month: 6, day: 25 },
    { year: 2083, month: 7, day: 4 },
    { year: 2083, month: 7, day: 25 },
    { year: 2083, month: 9, day: 9 },
    { year: 2083, month: 11, day: 22 },
    { year: 2099, month: 12, day: 30 },
  ];

  for (const bs of checkpoints) {
    const ad = bsToAd(bs);
    const ref = new DateConverter(`${bs.year}-${bs.month}-${bs.day}`).toAd();
    assert.deepEqual(ad, { year: ref.year, month: ref.month, day: ref.date });
  }
});

test('getKathmanduDateTime anchors accurately to UTC+05:45 across UTC day boundary', () => {
  // 2026-12-23T19:19:10Z -> 2026-12-24 01:04:10 NPT -> 9 Poush 2083 BS
  const ktm = getKathmanduDateTime(new Date('2026-12-23T19:19:10Z'));
  assert.deepEqual(ktm.ad, { year: 2026, month: 12, day: 24 });
  assert.deepEqual(ktm.bs, { year: 2083, month: 9, day: 9 });
  assert.equal(ktm.hours, 1);
  assert.equal(ktm.minutes, 4);
  assert.equal(ktm.weekdayIndex, 4); // Thursday
});

test('toDevanagariDigits converts digits correctly', () => {
  assert.equal(toDevanagariDigits('2083-09-09'), '२०८३-०९-०९');
  assert.equal(toDevanagariDigits(1234567890), '१२३४५६७८९०');
});

test('birthday validation checks exact days in BS birth month/year', () => {
  // Asar 2083 has 32 days -> valid
  assert.equal(
    validateBirthdayInput({ name: 'Rohan', bsBirthYear: 2083, bsMonth: 3, bsDay: 32 }).valid,
    true,
  );
  // Poush 2083 has 30 days -> day 31 invalid
  const invalid = validateBirthdayInput({ name: 'Rohan', bsBirthYear: 2083, bsMonth: 9, bsDay: 31 });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.bsDay);
  // Empty name invalid
  assert.equal(
    validateBirthdayInput({ name: '   ', bsBirthYear: 2055, bsMonth: 1, bsDay: 1 }).valid,
    false,
  );
});

test('day-32 birthday clamps cleanly to last valid day in shorter years', () => {
  // Asar 2083 has 32 days, Asar 2084 has 31 days
  assert.equal(daysInBsMonth(2083, 3), 32);
  assert.equal(daysInBsMonth(2084, 3), 31);

  const clamped = resolveBsBirthdayInYear(3, 32, 2084);
  assert.deepEqual(clamped.bs, { year: 2084, month: 3, day: 31 });
  assert.equal(clamped.wasClamped, true);

  const notClamped = resolveBsBirthdayInYear(3, 32, 2083);
  assert.deepEqual(notClamped.bs, { year: 2083, month: 3, day: 32 });
  assert.equal(notClamped.wasClamped, false);
});

test('upcoming birthday calculation handles today, countdown, turning age, and deduplication', () => {
  const todayBs = { year: 2083, month: 9, day: 9 };
  const todayAd = bsToAd(todayBs);

  const bToday = computeUpcomingBirthday(
    {
      id: 'b1',
      name: 'Sita',
      bsBirthYear: 2052,
      bsMonth: 9,
      bsDay: 9,
      remindDaysBefore: 0,
      createdAt: '',
    },
    todayBs,
    todayAd,
  );
  assert.equal(bToday.daysUntil, 0);
  assert.equal(bToday.turningAge, 31);
  assert.equal(bToday.isReminderDueToday, true);
  assert.equal(formatCountdownLabel(bToday.daysUntil), 'Today!');

  const b3Days = computeUpcomingBirthday(
    {
      id: 'b2',
      name: 'Aayush',
      bsBirthYear: 2055,
      bsMonth: 9,
      bsDay: 12,
      remindDaysBefore: 3,
      createdAt: '',
    },
    todayBs,
    todayAd,
  );
  assert.equal(b3Days.daysUntil, 3);
  assert.equal(b3Days.turningAge, 28);
  assert.equal(b3Days.isReminderDueToday, true);
  assert.equal(formatCountdownLabel(b3Days.daysUntil), 'In 3 days');

  const logKey = makeReminderLogKey('2026-12-24', 'b1', 0);
  const unsent = getUnsentDueReminders([bToday, b3Days], '2026-12-24', {
    [logKey]: { sentAt: '2026-12-24T00:00:00Z', birthdayName: 'Sita', daysUntil: 0 },
  });
  assert.deepEqual(unsent.map((u) => u.id), ['b2']);
});

test('calendar grid builds clean 7-column weeks with holidays and birthdays attached', () => {
  const todayBs = { year: 2083, month: 9, day: 9 };
  const holidays = getBuiltInHolidaysForYear(2083);
  const grid = buildMonthGrid(2083, 9, todayBs, holidays, []);
  assert.equal(grid.length % 7, 0);
  const todayCell = grid.find((c) => c.isToday);
  assert.ok(todayCell);
  assert.equal(todayCell.isPublicHoliday, true); // Udhauli Parva / Yomari Punhi
  assert.ok(todayCell.holidays.some((h) => h.titleEn.includes('Udhauli')));
});

test('buildBirthdayIcs outputs valid RFC 5545 calendar reminder', () => {
  const todayBs = { year: 2083, month: 9, day: 9 };
  const todayAd = bsToAd(todayBs);
  const upcoming = computeUpcomingBirthday(
    {
      id: 'b-ics',
      name: 'Priya, K.',
      bsBirthYear: 2058,
      bsMonth: 10,
      bsDay: 5,
      note: 'Bring cake',
      remindDaysBefore: 1,
      createdAt: '',
    },
    todayBs,
    todayAd,
  );
  const ics = buildBirthdayIcs(upcoming, new Date('2026-12-24T03:00:00Z'));
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('BEGIN:VEVENT'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:'));
  assert.ok(ics.includes('BEGIN:VALARM'));
  assert.ok(ics.includes('Priya\\, K.'));
  assert.ok(ics.includes('END:VCALENDAR'));
});

test('parseBackupJson validates full backups and raw holiday arrays', () => {
  const valid = parseBackupJson(
    JSON.stringify({
      version: 1,
      birthdays: [
        {
          id: 'b-1',
          name: 'Kiran',
          bsBirthYear: 2050,
          bsMonth: 2,
          bsDay: 10,
          remindDaysBefore: 3,
          createdAt: '2026-01-01T00:00:00Z',
        },
      ],
      customHolidays: [
        {
          id: 'h-1',
          bsYear: 2083,
          bsMonth: 9,
          bsDay: 20,
          titleEn: 'Local Fair',
          titleNe: 'मेला',
          category: 'Cultural',
        },
      ],
    }),
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.birthdays.length, 1);
  assert.equal(valid.customHolidays.length, 1);
  assert.equal(valid.customHolidays[0].isCustom, true);

  const invalid = parseBackupJson('{not valid json');
  assert.equal(invalid.ok, false);
});

test('birthdayNotificationId generates deterministic positive 32-bit integer IDs', () => {
  const idA1 = birthdayNotificationId('bday-sita-001');
  const idA2 = birthdayNotificationId('bday-sita-001');
  const idB = birthdayNotificationId('bday-aayush-002');
  assert.equal(idA1, idA2);
  assert.notEqual(idA1, idB);
  assert.ok(Number.isInteger(idA1) && idA1 >= 1 && idA1 <= 2_000_000_000);
  assert.ok(Number.isInteger(idB) && idB >= 1 && idB <= 2_000_000_000);
});

test('getKathmanduMorningUtcDate maps 8:00 AM NPT strictly to 02:15 UTC', () => {
  const utc = getKathmanduMorningUtcDate({ year: 2026, month: 12, day: 24 });
  assert.equal(utc.toISOString(), '2026-12-24T02:15:00.000Z');
});

test('buildBirthdayNotificationPlan schedules at 8:00 AM NPT, rolls past dates, and clamps day 32', () => {
  // 2026-12-24 01:00 NPT (before 08:00 NPT) -> 9 Poush 2083 BS
  const before8amUtc = new Date('2026-12-23T19:15:00.000Z');
  const todayBs = { year: 2083, month: 9, day: 9 };

  // Same-day birthday before 8:00 AM NPT schedules for today at 08:00 NPT
  const sameDayPlan = buildBirthdayNotificationPlan(
    {
      id: 'b-today',
      name: 'Sita',
      bsBirthYear: 2052,
      bsMonth: 9,
      bsDay: 9,
      remindDaysBefore: 0,
      createdAt: '',
    },
    todayBs,
    before8amUtc,
  );
  assert.equal(sameDayPlan.scheduleAt.toISOString(), '2026-12-24T02:15:00.000Z');
  assert.equal(sameDayPlan.turningAge, 31);
  assert.equal(sameDayPlan.isPastSkipped, false);

  // After 8:00 AM NPT -> rolls forward to 2084 BS
  const after8amUtc = new Date('2026-12-24T03:00:00.000Z');
  const rolledPlan = buildBirthdayNotificationPlan(
    {
      id: 'b-today',
      name: 'Sita',
      bsBirthYear: 2052,
      bsMonth: 9,
      bsDay: 9,
      remindDaysBefore: 0,
      createdAt: '',
    },
    todayBs,
    after8amUtc,
  );
  assert.equal(rolledPlan.nextBs.year, 2084);
  assert.equal(rolledPlan.turningAge, 32);
  assert.ok(rolledPlan.scheduleAt.getTime() > after8amUtc.getTime());

  // Lead time of 3 days subtracts 3 AD days cleanly
  const leadPlan = buildBirthdayNotificationPlan(
    {
      id: 'b-lead',
      name: 'Aayush',
      bsBirthYear: 2055,
      bsMonth: 9,
      bsDay: 12, // 2026-12-27 AD
      remindDaysBefore: 3, // reminder 2026-12-24 AD 08:00 NPT
      createdAt: '',
    },
    todayBs,
    before8amUtc,
  );
  assert.equal(leadPlan.scheduleAt.toISOString(), '2026-12-24T02:15:00.000Z');
  assert.equal(leadPlan.title, 'Upcoming Birthday: Aayush (in 3 days)');

  // Day-32 Asar clamps to day 31 in 2084 BS
  const clampedPlan = buildBirthdayNotificationPlan(
    {
      id: 'b-32',
      name: 'Rohan',
      bsBirthYear: 2056,
      bsMonth: 3,
      bsDay: 32,
      remindDaysBefore: 1,
      createdAt: '',
    },
    todayBs,
    before8amUtc,
  );
  assert.deepEqual(clampedPlan.nextBs, { year: 2084, month: 3, day: 31 });
  assert.equal(clampedPlan.wasClamped, true);
  assert.ok(clampedPlan.body.includes('adjusted from day 32'));
});

