import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getBuiltInHolidaysForYear,
  getMergedHolidaysForYear,
  hasCuratedHolidaysForYear,
} from '../data/nepalHolidays';
import type { Birthday, CustomReminder, Holiday } from '../types/calendar';
import { computeAllUpcomingBirthdays } from './birthdays';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  addAdDays,
  adToBs,
  bsToAd,
  buildMonthGrid,
  daysInBsMonth,
  diffAdDays,
  getKathmanduDateTime,
  getWeekdayIndex,
  shiftBsMonth,
} from './bsCalendar';
import { buildReminderDayMapForMonth, computeAllUpcomingReminders, doesReminderAppearOnBsDate } from './reminders';
import { DEFAULT_PREFERENCES } from './storage';
import { buildUpcomingDashboard } from './upcomingDashboard';
import { buildWidgetSnapshot, buildWidgetSnapshotSignature } from './widgetBridge';

test('exhaustive 1970-2100 BS calendar conversion, month boundaries, and New Year continuity', () => {
  for (let year = BS_MIN_YEAR; year <= BS_MAX_YEAR; year++) {
    let yearDayCount = 0;

    for (let month = 1; month <= 12; month++) {
      const daysCount = daysInBsMonth(year, month);
      assert.ok(daysCount >= 29 && daysCount <= 32, `Unexpected day count ${daysCount} for ${year}-${month}`);
      yearDayCount += daysCount;

      const startBs = { year, month, day: 1 };
      const endBs = { year, month, day: daysCount };
      const startAd = bsToAd(startBs);
      const endAd = bsToAd(endBs);

      assert.deepEqual(adToBs(startAd), startBs);
      assert.deepEqual(adToBs(endAd), endBs);
      assert.equal(diffAdDays(startAd, endAd), daysCount - 1);

      // Verify month-end + 1 AD day lands cleanly on next BS month's day 1 (or Baisakh 1 of next year)
      if (!(year === BS_MAX_YEAR && month === 12)) {
        const nextMonth = shiftBsMonth(year, month, 1);
        const expectedNextStart = { year: nextMonth.year, month: nextMonth.month, day: 1 };
        const dayAfterEndAd = addAdDays(endAd, 1);
        assert.deepEqual(adToBs(dayAfterEndAd), expectedNextStart);
        assert.deepEqual(bsToAd(expectedNextStart), dayAfterEndAd);
      }
    }

    if (year < BS_MAX_YEAR) {
      const baisakh1Curr = bsToAd({ year, month: 1, day: 1 });
      const baisakh1Next = bsToAd({ year: year + 1, month: 1, day: 1 });
      assert.equal(diffAdDays(baisakh1Curr, baisakh1Next), yearDayCount);
      assert.ok(yearDayCount === 365 || yearDayCount === 366);
    }
  }
});

test('Gregorian leap-year dates (Feb 28 -> Feb 29 -> Mar 1) advance monotonically by 1 BS day', () => {
  for (const leapYear of [1916, 1972, 2000, 2024, 2040]) {
    const feb28 = { year: leapYear, month: 2, day: 28 };
    const feb29 = { year: leapYear, month: 2, day: 29 };
    const mar01 = { year: leapYear, month: 3, day: 1 };

    const bs28 = adToBs(feb28);
    const bs29 = adToBs(feb29);
    const bsMar1 = adToBs(mar01);

    assert.deepEqual(bsToAd(bs28), feb28);
    assert.deepEqual(bsToAd(bs29), feb29);
    assert.deepEqual(bsToAd(bsMar1), mar01);
    assert.equal(diffAdDays(feb28, feb29), 1);
    assert.equal(diffAdDays(feb29, mar01), 1);
  }
});

test('getWeekdayIndex matches JS UTC getUTCDay across boundaries and leap days', () => {
  const sampleDates = [
    bsToAd({ year: BS_MIN_YEAR, month: 1, day: 1 }),
    bsToAd({ year: BS_MAX_YEAR, month: 12, day: 30 }),
    { year: 1916, month: 2, day: 29 },
    { year: 2000, month: 2, day: 29 },
    { year: 2024, month: 2, day: 29 },
    { year: 2026, month: 4, day: 14 },
  ];
  for (const ad of sampleDates) {
    const expected = new Date(Date.UTC(ad.year, ad.month - 1, ad.day)).getUTCDay();
    assert.equal(getWeekdayIndex(ad), expected);
  }
});

test('Asia/Kathmandu UTC+05:45 rollover aligns exactly around 18:15 UTC including Nepali New Year', () => {
  // 2026-04-13T18:14:59Z -> 2026-04-13 23:59:59 NPT (2082-12-30 Chaitra last day)
  const beforeNewYear = getKathmanduDateTime(new Date('2026-04-13T18:14:59Z'));
  assert.deepEqual(beforeNewYear.ad, { year: 2026, month: 4, day: 13 });
  assert.deepEqual(beforeNewYear.bs, { year: 2082, month: 12, day: 30 });
  assert.equal(beforeNewYear.hours, 23);
  assert.equal(beforeNewYear.minutes, 59);

  // 2026-04-13T18:15:00Z -> 2026-04-14 00:00:00 NPT (2083-01-01 Baisakh 1)
  const atNewYear = getKathmanduDateTime(new Date('2026-04-13T18:15:00Z'));
  assert.deepEqual(atNewYear.ad, { year: 2026, month: 4, day: 14 });
  assert.deepEqual(atNewYear.bs, { year: 2083, month: 1, day: 1 });
  assert.equal(atNewYear.hours, 0);
  assert.equal(atNewYear.minutes, 0);
});

test('buildMonthGrid aligns 1970-01 and 2100-12 boundary spacers cleanly for Sunday & Monday starts', () => {
  const minGridSun = buildMonthGrid(BS_MIN_YEAR, 1, { year: 2083, month: 9, day: 9 }, [], [], 0);
  assert.equal(minGridSun[0].bs.day, 1);
  assert.equal(minGridSun[0].weekdayIndex, 0);
  assert.equal(Boolean(minGridSun[0].isOutOfRange), false);

  // Monday-first grid places Sunday 1970-01-01 in index 6 (Sunday column) with 6 out-of-range spacers before it
  const minGridMon = buildMonthGrid(BS_MIN_YEAR, 1, { year: 2083, month: 9, day: 9 }, [], [], 1);
  assert.equal(minGridMon.length % 7, 0);
  for (let i = 0; i < 6; i++) {
    assert.equal(minGridMon[i].isOutOfRange, true);
  }
  assert.equal(Boolean(minGridMon[6].isOutOfRange), false);
  assert.deepEqual(minGridMon[6].bs, { year: 1970, month: 1, day: 1 });
  assert.equal(minGridMon[6].weekdayIndex, 0);

  // Upper bound 2100-12 marks trailing post-2100 cells as out of range cleanly
  const maxGrid = buildMonthGrid(BS_MAX_YEAR, 12, { year: 2083, month: 9, day: 9 }, [], [], 0);
  assert.equal(maxGrid.length % 7, 0);
  const lastInMonth = maxGrid.filter((c) => c.isCurrentMonth).at(-1);
  assert.deepEqual(lastInMonth?.bs, { year: BS_MAX_YEAR, month: 12, day: daysInBsMonth(BS_MAX_YEAR, 12) });
  const trailing = maxGrid.filter((c) => !c.isCurrentMonth && c.bs.month === 12);
  assert.ok(trailing.length > 0 && trailing.every((c) => c.isOutOfRange === true));
});

test('month grid attaches holidays & birthdays (including clamped day 32) without mutating shared base grid cache', () => {
  const todayBs = { year: 2084, month: 3, day: 1 };
  const todayAd = bsToAd(todayBs);
  const clampedBday: Birthday = {
    id: 'b-asar-32',
    name: 'Rohan',
    bsBirthYear: 2056,
    bsMonth: 3,
    bsDay: 32,
    remindDaysBefore: 1,
    createdAt: '',
  };
  const upcomingBdays = computeAllUpcomingBirthdays([clampedBday], todayBs, todayAd);
  const customHol: Holiday = {
    id: 'h-custom-1',
    bsYear: 2084,
    bsMonth: 3,
    bsDay: 15,
    titleEn: 'Custom Day',
    titleNe: 'विशेष दिन',
    category: 'Personal',
    isCustom: true,
  };

  const mergedA = getMergedHolidaysForYear(2084, [customHol]);
  const mergedB = getMergedHolidaysForYear(2084, []);
  assert.equal(hasCuratedHolidaysForYear(2083), true);
  assert.equal(hasCuratedHolidaysForYear(2084), true);
  assert.equal(hasCuratedHolidaysForYear(2085), false);
  assert.ok(mergedB.some((h) => h.id === 'np-2084-bijaya-dashami'));
  assert.ok(mergedB.some((h) => h.id === 'np-2084-bhai-tika'));
  assert.ok(mergedA.some((h) => h.id === 'h-custom-1'));
  assert.equal(mergedB.some((h) => h.id === 'h-custom-1'), false);

  // First build with overlays
  const gridWithEvents = buildMonthGrid(2084, 3, todayBs, mergedA, upcomingBdays, 0);
  // Asar 2084 has 31 days, so day-32 birthday clamps to day 31
  const asar31Cell = gridWithEvents.find((c) => c.isCurrentMonth && c.bs.day === 31);
  assert.equal(asar31Cell?.birthdays.length, 1);
  assert.equal(asar31Cell?.holidays.some((h) => h.id === 'h-custom-1'), false);
  const asar15Cell = gridWithEvents.find((c) => c.isCurrentMonth && c.bs.day === 15);
  assert.equal(asar15Cell?.holidays.some((h) => h.id === 'h-custom-1'), true);

  // Second build with empty overlays must stay clean (no shared array contamination)
  const cleanGrid = buildMonthGrid(2084, 3, todayBs, [], [], 0);
  assert.equal(cleanGrid.find((c) => c.isCurrentMonth && c.bs.day === 31)?.birthdays.length, 0);
  assert.equal(cleanGrid.find((c) => c.isCurrentMonth && c.bs.day === 15)?.holidays.length, 0);
});

test('buildReminderDayMapForMonth matches doesReminderAppearOnBsDate across repeat modes and clamping', () => {
  const todayAd = bsToAd({ year: 2083, month: 9, day: 1 });
  const rawReminders: CustomReminder[] = [
    {
      id: 'rem-once',
      title: 'One-time Poush 9',
      bsYear: 2083,
      bsMonth: 9,
      bsDay: 9,
      repeat: 'none',
      advanceDays: 0,
      category: 'general',
      createdAt: '',
    },
    {
      id: 'rem-monthly-32',
      title: 'End-of-month Rent',
      bsYear: 2083,
      bsMonth: 3,
      bsDay: 32, // clamps to month length (30 in Poush 2083, 29 in Magh 2083)
      repeat: 'monthly',
      advanceDays: 0,
      category: 'finance',
      createdAt: '',
    },
    {
      id: 'rem-yearly',
      title: 'Baisakh 1 Ritual',
      bsYear: 2080,
      bsMonth: 1,
      bsDay: 1,
      repeat: 'yearly',
      advanceDays: 1,
      category: 'festival',
      createdAt: '',
    },
    {
      id: 'rem-done',
      title: 'Completed Task',
      bsYear: 2083,
      bsMonth: 9,
      bsDay: 15,
      repeat: 'monthly',
      advanceDays: 0,
      category: 'work',
      completedAt: '2026-12-20T00:00:00Z',
      createdAt: '',
    },
  ];
  const upcoming = computeAllUpcomingReminders(rawReminders, todayAd);

  for (const [year, month] of [
    [2083, 3],
    [2083, 9],
    [2083, 10],
    [2084, 1],
  ] as Array<[number, number]>) {
    const dayMap = buildReminderDayMapForMonth(year, month, upcoming, true);
    const daysCount = daysInBsMonth(year, month);
    for (let day = 1; day <= daysCount; day++) {
      const bs = { year, month, day };
      const expectedIds = upcoming
        .filter((r) => doesReminderAppearOnBsDate(r, bs))
        .map((r) => r.id)
        .sort();
      const mappedIds = (dayMap.get(day) ?? []).map((r) => r.id).sort();
      assert.deepEqual(mappedIds, expectedIds, `Mismatch at ${year}-${month}-${day}`);
    }
  }
});

test('buildWidgetSnapshotSignature deduplicates timestamp-only changes while reflecting state updates', () => {
  const ktm = getKathmanduDateTime(new Date('2026-12-24T04:00:00Z'));
  const holidays = getBuiltInHolidaysForYear(ktm.bs.year);
  assert.ok(holidays.length > 0);
  const dashboard = buildUpcomingDashboard({
    todayBs: ktm.bs,
    todayAd: ktm.ad,
    customHolidays: [],
    upcomingBirthdays: [],
    upcomingReminders: [],
    preferences: DEFAULT_PREFERENCES,
  });

  const snap1 = buildWidgetSnapshot({
    nowKtm: ktm,
    upcomingBirthdays: [],
    upcomingDashboard: dashboard,
    preferences: DEFAULT_PREFERENCES,
    resolvedMode: 'light',
  });
  const snap2 = {
    ...snap1,
    updatedAtIso: '2099-01-01T00:00:00.000Z',
  };
  assert.equal(buildWidgetSnapshotSignature(snap1), buildWidgetSnapshotSignature(snap2));

  const snapDark = buildWidgetSnapshot({
    nowKtm: ktm,
    upcomingBirthdays: [],
    upcomingDashboard: dashboard,
    preferences: { ...DEFAULT_PREFERENCES, pitchBlack: true },
    resolvedMode: 'dark',
  });
  assert.notEqual(buildWidgetSnapshotSignature(snap1), buildWidgetSnapshotSignature(snapDark));
});
