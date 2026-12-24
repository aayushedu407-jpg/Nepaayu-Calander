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
import {
  DEFAULT_HOLIDAY_RULE_PREFS,
  getHolidayCategoryLabel,
  isSundayGovPolicyActiveOn,
  resolveDayOffClassification,
} from './holidayRules';
import { buildBirthdayIcs } from './icsExport';
import {
  birthdayNotificationId,
  buildBirthdayNotificationPlan,
  getKathmanduMorningUtcDate,
} from './notificationPlan';
import {
  BACKUP_SCHEMA,
  BACKUP_VERSION,
  DEFAULT_PREFERENCES,
  createBackupPayload,
  parseBackupJson,
  sanitizePreferences,
} from './storage';
import { detectActiveFestival, resolveFestivalTheme, resolveThemeMode } from './themes';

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

test('Nepal government Sunday holiday boundary: Chaitra 23, 2082 BS equals April 6, 2026 AD', () => {
  const effectiveBs = { year: 2082, month: 12, day: 23 };
  assert.deepEqual(bsToAd(effectiveBs), { year: 2026, month: 4, day: 6 });

  assert.equal(isSundayGovPolicyActiveOn({ year: 2082, month: 12, day: 22 }), false);
  assert.equal(isSundayGovPolicyActiveOn(effectiveBs), true);
  assert.equal(isSundayGovPolicyActiveOn({ year: 2083, month: 1, day: 1 }), true);
});

test('resolveDayOffClassification respects weekly profiles and holiday categories', () => {
  const postPolicySun = { year: 2083, month: 1, day: 6 }; // Sunday after Chaitra 23, 2082
  const prePolicySun = { year: 2082, month: 12, day: 16 }; // Sunday before Chaitra 23, 2082
  const normalWed = { year: 2083, month: 9, day: 8 };

  // Government profile marks post-policy Sunday as GOV OFF, pre-policy as normal
  const govPostSun = resolveDayOffClassification(postPolicySun, 0, [], {
    ...DEFAULT_HOLIDAY_RULE_PREFS,
    weeklyProfile: 'government',
  });
  assert.equal(govPostSun.isDayOff, true);
  assert.equal(govPostSun.isSundayGovOff, true);
  assert.equal(govPostSun.shortLabel, 'GOV OFF');

  const govPreSun = resolveDayOffClassification(prePolicySun, 0, [], {
    ...DEFAULT_HOLIDAY_RULE_PREFS,
    weeklyProfile: 'government',
  });
  assert.equal(govPreSun.isDayOff, false);
  assert.equal(govPreSun.shortLabel, null);

  // Private / standard profile marks Saturday off, NOT Sunday
  const privSun = resolveDayOffClassification(postPolicySun, 0, [], {
    ...DEFAULT_HOLIDAY_RULE_PREFS,
    weeklyProfile: 'standard',
  });
  assert.equal(privSun.isDayOff, false);
  assert.equal(privSun.isSundayGovOff, false);

  const privSat = resolveDayOffClassification(normalWed, 6, [], {
    ...DEFAULT_HOLIDAY_RULE_PREFS,
    weeklyProfile: 'standard',
  });
  assert.equal(privSat.isDayOff, true);
  assert.equal(privSat.isSaturdayOff, true);
  assert.equal(privSat.shortLabel, 'DAY OFF');

  // Custom profile allows Sunday off & Saturday working
  const customSun = resolveDayOffClassification(postPolicySun, 0, [], {
    ...DEFAULT_HOLIDAY_RULE_PREFS,
    weeklyProfile: 'custom',
    customSaturdayOff: false,
    customSundayOff: true,
  });
  assert.equal(customSun.isDayOff, true);
  assert.equal(customSun.shortLabel, 'DAY OFF');

  const customSat = resolveDayOffClassification(normalWed, 6, [], {
    ...DEFAULT_HOLIDAY_RULE_PREFS,
    weeklyProfile: 'custom',
    customSaturdayOff: false,
    customSundayOff: true,
  });
  assert.equal(customSat.isDayOff, false);

  // National holiday overrides weekday
  const nat = resolveDayOffClassification(
    normalWed,
    3,
    [
      {
        id: 'nat-1',
        bsYear: 2083,
        bsMonth: 9,
        bsDay: 8,
        titleEn: 'Republic Day',
        titleNe: 'गणतन्त्र दिवस',
        category: 'Public',
        scope: 'national',
      },
    ],
    DEFAULT_HOLIDAY_RULE_PREFS,
  );
  assert.equal(nat.isNationalHoliday, true);
  assert.equal(nat.isDayOff, true);
  assert.equal(nat.shortLabel, 'DAY OFF');

  // Regional holiday honors showRegionalHolidays toggle
  const regionalHol = {
    id: 'reg-1',
    bsYear: 2083,
    bsMonth: 5,
    bsDay: 11,
    titleEn: 'Gai Jatra',
    titleNe: 'गाईजात्रा',
    category: 'Regional' as const,
    scope: 'kathmandu-valley' as const,
  };
  assert.equal(getHolidayCategoryLabel(regionalHol), 'Regional · Valley');

  const regShown = resolveDayOffClassification({ year: 2083, month: 5, day: 11 }, 2, [regionalHol], {
    ...DEFAULT_HOLIDAY_RULE_PREFS,
    showRegionalHolidays: true,
  });
  assert.equal(regShown.isRegionalHoliday, true);
  assert.equal(regShown.accentKind, 'regional');
  assert.equal(regShown.shortLabel, 'REGIONAL');
  assert.equal(regShown.isDayOff, false);

  const regHidden = resolveDayOffClassification({ year: 2083, month: 5, day: 11 }, 2, [regionalHol], {
    ...DEFAULT_HOLIDAY_RULE_PREFS,
    showRegionalHolidays: false,
  });
  assert.equal(regHidden.accentKind, 'none');
  assert.equal(regHidden.shortLabel, null);

  // Personal holiday marks day off with PERSONAL label
  const personal = resolveDayOffClassification(
    normalWed,
    3,
    [
      {
        id: 'per-1',
        bsYear: 2083,
        bsMonth: 9,
        bsDay: 8,
        titleEn: 'Family Anniversary',
        titleNe: 'पारिवारिक वार्षिकोत्सव',
        category: 'Personal',
        scope: 'personal',
        isCustom: true,
      },
    ],
    DEFAULT_HOLIDAY_RULE_PREFS,
  );
  assert.equal(personal.isPersonalHoliday, true);
  assert.equal(personal.isDayOff, true);
  assert.equal(personal.shortLabel, 'PERSONAL');
});

test('scoped v2 backup creation and strict validation handle all scopes and errors', () => {
  const sampleBdays = [
    {
      id: 'b-1',
      name: 'Kiran',
      bsBirthYear: 2050,
      bsMonth: 2,
      bsDay: 10,
      remindDaysBefore: 3 as const,
      createdAt: '2026-01-01T00:00:00Z',
    },
  ];
  const sampleHols = [
    {
      id: 'h-1',
      bsYear: 2083,
      bsMonth: 9,
      bsDay: 20,
      titleEn: 'Family Puja',
      titleNe: 'पूजा',
      category: 'Personal' as const,
      scope: 'personal' as const,
      isCustom: true,
    },
  ];

  // Birthdays-only backup
  const bPayload = createBackupPayload(sampleBdays, sampleHols, DEFAULT_PREFERENCES, 'birthdays');
  assert.equal(bPayload.schema, BACKUP_SCHEMA);
  assert.equal(bPayload.version, BACKUP_VERSION);
  assert.equal(bPayload.scope, 'birthdays');
  assert.equal(bPayload.customHolidays, undefined);
  assert.equal(bPayload.preferences, undefined);

  const bParsed = parseBackupJson(JSON.stringify(bPayload), 'birthdays');
  assert.equal(bParsed.ok, true);
  assert.equal(bParsed.birthdays.length, 1);
  assert.equal(bParsed.customHolidays.length, 0);
  assert.equal(bParsed.summary?.scope, 'birthdays');

  // Importing birthdays-only payload into holidays scope must fail cleanly
  const wrongScope = parseBackupJson(JSON.stringify(bPayload), 'holidays');
  assert.equal(wrongScope.ok, false);

  // Holidays-only backup
  const hPayload = createBackupPayload(sampleBdays, sampleHols, DEFAULT_PREFERENCES, 'holidays');
  assert.equal(hPayload.birthdays, undefined);
  const hParsed = parseBackupJson(JSON.stringify(hPayload), 'holidays');
  assert.equal(hParsed.ok, true);
  assert.equal(hParsed.customHolidays.length, 1);
  assert.equal(hParsed.birthdays.length, 0);

  // Full backup round-trip
  const fullPayload = createBackupPayload(sampleBdays, sampleHols, DEFAULT_PREFERENCES, 'full');
  const fullParsed = parseBackupJson(JSON.stringify(fullPayload), 'full');
  assert.equal(fullParsed.ok, true);
  assert.equal(fullParsed.birthdays.length, 1);
  assert.equal(fullParsed.customHolidays.length, 1);
  assert.equal(fullParsed.summary?.includesPreferences, true);

  // Empty file, future version, wrong schema, and skipped invalid entries
  assert.equal(parseBackupJson('   ').ok, false);
  assert.equal(parseBackupJson(JSON.stringify({ schema: BACKUP_SCHEMA, version: 99, birthdays: [] })).ok, false);
  assert.equal(parseBackupJson(JSON.stringify({ schema: 'other-app', version: 2, birthdays: [] })).ok, false);

  const partial = parseBackupJson(
    JSON.stringify({
      schema: BACKUP_SCHEMA,
      version: 2,
      scope: 'birthdays',
      birthdays: [sampleBdays[0], { id: 'bad', name: '' }],
    }),
    'birthdays',
  );
  assert.equal(partial.ok, true);
  assert.equal(partial.birthdays.length, 1);
  assert.equal(partial.summary?.skippedCount, 1);
  assert.ok((partial.summary?.warnings.length ?? 0) > 0);
});

test('sanitizePreferences migrates v1 preferences without losing user choices', () => {
  const migrated = sanitizePreferences(
    { digitScript: 'en', notificationsEnabled: false, themeMode: 'bogus', weeklyProfile: 'invalid' },
    DEFAULT_PREFERENCES,
  );
  assert.equal(migrated.digitScript, 'en');
  assert.equal(migrated.notificationsEnabled, false);
  assert.equal(migrated.themeMode, 'light');
  assert.equal(migrated.weeklyProfile, 'government');
  assert.equal(migrated.festivalTheme, 'auto');
});

test('automatic festival theme detection matches actual Nepal dates and allows overrides', () => {
  const hols2083 = getBuiltInHolidaysForYear(2083);

  // Nepali New Year (Baisakh 1)
  assert.equal(detectActiveFestival({ year: 2083, month: 1, day: 1 }, { year: 2026, month: 4, day: 14 }, hols2083), 'newyear');

  // Christmas (Dec 24-26 AD)
  assert.equal(detectActiveFestival({ year: 2083, month: 9, day: 9 }, { year: 2026, month: 12, day: 24 }, hols2083), 'christmas');
  assert.equal(detectActiveFestival({ year: 2083, month: 9, day: 10 }, { year: 2026, month: 12, day: 25 }, hols2083), 'christmas');

  // Dashain (Bijaya Dashami)
  const dashain = hols2083.find((h) => h.titleEn.toLowerCase().includes('bijaya dashami'));
  assert.ok(dashain);
  assert.equal(
    detectActiveFestival(
      { year: dashain.bsYear, month: dashain.bsMonth, day: dashain.bsDay },
      bsToAd({ year: dashain.bsYear, month: dashain.bsMonth, day: dashain.bsDay }),
      hols2083,
    ),
    'dashain',
  );

  // Tihar (Bhai Tika)
  const tihar = hols2083.find((h) => h.titleEn.toLowerCase().includes('bhai tika'));
  assert.ok(tihar);
  assert.equal(
    detectActiveFestival(
      { year: tihar.bsYear, month: tihar.bsMonth, day: tihar.bsDay },
      bsToAd({ year: tihar.bsYear, month: tihar.bsMonth, day: tihar.bsDay }),
      hols2083,
    ),
    'tihar',
  );

  // Holi
  const holi = hols2083.find((h) => h.titleEn.toLowerCase().includes('holi'));
  assert.ok(holi);
  assert.equal(
    detectActiveFestival(
      { year: holi.bsYear, month: holi.bsMonth, day: holi.bsDay },
      bsToAd({ year: holi.bsYear, month: holi.bsMonth, day: holi.bsDay }),
      hols2083,
    ),
    'holi',
  );

  // Losar
  const losar = hols2083.find((h) => h.titleEn.toLowerCase().includes('lhosar'));
  assert.ok(losar);
  assert.equal(
    detectActiveFestival(
      { year: losar.bsYear, month: losar.bsMonth, day: losar.bsDay },
      bsToAd({ year: losar.bsYear, month: losar.bsMonth, day: losar.bsDay }),
      hols2083,
    ),
    'losar',
  );

  // Ordinary day reverts cleanly to 'none'
  assert.equal(detectActiveFestival({ year: 2083, month: 3, day: 10 }, { year: 2026, month: 6, day: 24 }, hols2083), 'none');

  // Explicit 'none' overrides auto detection even on Christmas
  assert.equal(
    resolveFestivalTheme('none', { year: 2083, month: 9, day: 9 }, { year: 2026, month: 12, day: 24 }, hols2083),
    'none',
  );
  // Explicit festival override
  assert.equal(
    resolveFestivalTheme('tihar', { year: 2083, month: 3, day: 10 }, { year: 2026, month: 6, day: 24 }, hols2083),
    'tihar',
  );

  // Theme mode helper
  assert.equal(resolveThemeMode('system', true), 'dark');
  assert.equal(resolveThemeMode('system', false), 'light');
  assert.equal(resolveThemeMode('dark', false), 'dark');
});


