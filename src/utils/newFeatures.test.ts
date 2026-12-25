import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NEPAL_HOLIDAYS_2083, NEPAL_HOLIDAYS_2084, getMergedHolidaysForYear } from '../data/nepalHolidays';
import { bsToAd, buildMonthGrid, isValidBsDate } from './bsCalendar';
import { buildMonthAgendaDays, buildWeekDayEntries, getWeekDatesAround, shiftBsByDays } from './calendarViews';
import { classifyYearHolidaysTimeline, resolveDayOffClassification } from './holidayRules';
import { buildShareDateFilename, buildShareDateText } from './shareDateCard';
import { DEFAULT_PREFERENCES } from './storage';

describe('BS 2084 dataset, Week/Agenda views, and Share Date Card helpers', () => {
  it('validates expanded BS 2083 and BS 2084 holiday datasets without duplicates or invalid dates', () => {
    assert.ok(NEPAL_HOLIDAYS_2083.length >= 44);
    assert.ok(NEPAL_HOLIDAYS_2084.length >= 48);

    for (const [expectedYear, list] of [
      [2083, NEPAL_HOLIDAYS_2083],
      [2084, NEPAL_HOLIDAYS_2084],
    ] as const) {
      const seen = new Set<string>();
      for (const h of list) {
        assert.equal(h.bsYear, expectedYear);
        assert.equal(seen.has(h.id), false, `Duplicate ID: ${h.id}`);
        seen.add(h.id);
        assert.equal(
          isValidBsDate({ year: h.bsYear, month: h.bsMonth, day: h.bsDay }),
          true,
          `Invalid BS date in ${h.id}`,
        );
        assert.ok(h.titleNe.trim().length > 0, `Missing Nepali title in ${h.id}`);
      }
    }

    const ids2084 = new Set(NEPAL_HOLIDAYS_2084.map((h) => h.id));
    for (const req of [
      'np-2084-matatirtha-aunsi',
      'np-2084-kushe-aunsi',
      'np-2084-basanta-panchami',
      'np-2084-haribodhini-ekadashi',
      'np-2084-chaite-dashain',
      'np-2084-ram-navami-end',
    ]) {
      assert.ok(ids2084.has(req), `Expected enriched 2084 holiday ${req}`);
    }
  });

  it('builds 7-day Week view entries across BS month & year boundaries', () => {
    // 2083-12-30 BS is the final day of 2083; the week spans into 2084-01 BS
    const week = getWeekDatesAround({ year: 2083, month: 12, day: 30 }, 0);
    assert.equal(week.length, 7);
    assert.equal(week[0].weekdayIndex, 0);
    assert.equal(week[6].weekdayIndex, 6);
    assert.ok(week.some((d) => d.bs.year === 2083 && d.bs.month === 12));
    assert.ok(week.some((d) => d.bs.year === 2084 && d.bs.month === 1));

    const shifted = shiftBsByDays({ year: 2083, month: 12, day: 30 }, 7);
    assert.ok(shifted && shifted.year === 2084 && shifted.month === 1);

    const weekEntries = buildWeekDayEntries({
      anchorBs: { year: 2084, month: 1, day: 1 },
      todayBs: { year: 2083, month: 9, day: 9 },
      weekStartsOn: 0,
      customHolidays: [],
      upcomingBirthdays: [],
      upcomingReminders: [],
      preferences: DEFAULT_PREFERENCES,
    });
    assert.equal(weekEntries.length, 7);
    const nyEntry = weekEntries.find((e) => e.cell.bs.year === 2084 && e.cell.bs.month === 1 && e.cell.bs.day === 1);
    assert.ok(nyEntry);
    assert.ok(nyEntry.cell.holidays.some((h) => h.id === 'np-2084-new-year'));
    assert.ok(nyEntry.panchanga.tithiNameEn.length > 0);
  });

  it('filters Monthly Agenda days cleanly between highlights and all days', () => {
    const holidays = getMergedHolidaysForYear(2083, []);
    const grid = buildMonthGrid(2083, 9, { year: 2083, month: 9, day: 9 }, holidays, [], 0);
    const entries = grid.map((cell) => ({
      cell,
      status: resolveDayOffClassification(cell.bs, cell.weekdayIndex, cell.holidays, DEFAULT_PREFERENCES),
      reminders: [],
    }));

    const allDays = buildMonthAgendaDays({ entries, filter: 'all' });
    const highlightDays = buildMonthAgendaDays({ entries, filter: 'highlights' });

    assert.equal(allDays.length, 30); // Poush 2083 has 30 days
    assert.ok(highlightDays.length > 0 && highlightDays.length < allDays.length);
    assert.ok(highlightDays.some((d) => d.cell.bs.day === 9)); // Today + Yomari Punhi
    assert.ok(highlightDays.some((d) => d.cell.bs.day === 15)); // Tamu Lhosar
  });

  it('formats bilingual Share Date Card text snippets and filenames accurately', () => {
    const bs = { year: 2083, month: 9, day: 9 };
    const ad = bsToAd(bs);
    const hols = NEPAL_HOLIDAYS_2083.filter((h) => h.bsMonth === 9 && h.bsDay === 9);
    const cell = {
      bs,
      ad,
      weekdayIndex: 4,
      isCurrentMonth: true,
      isToday: true,
      isSaturday: false,
      isPublicHoliday: true,
      holidays: hols,
      birthdays: [],
    };
    const status = resolveDayOffClassification(bs, 4, hols, DEFAULT_PREFERENCES);

    assert.equal(buildShareDateFilename(bs), 'nepaayu-2083-09-09.png');

    const textNe = buildShareDateText(
      { cell, status, reminders: [] },
      { script: 'ne', includePanchanga: true, includeBirthdays: true, includeReminders: true },
    );
    assert.ok(textNe.includes('९ पुष २०८३ बि.सं.'));
    assert.ok(textNe.includes('पञ्चाङ्ग:'));
    assert.ok(textNe.includes('उधौली पर्व'));
    assert.ok(textNe.includes('Nepaayu Calendar'));

    const textEn = buildShareDateText(
      { cell, status, reminders: [] },
      { script: 'en', includePanchanga: false, includeBirthdays: false, includeReminders: false },
    );
    assert.ok(textEn.includes('9 Poush 2083 BS'));
    assert.ok(!textEn.includes('Panchanga:'));
    assert.ok(textEn.includes('Udhauli Parva'));
  });

  it('classifies past holidays and selects the earliest upcoming holiday on or after today', () => {
    const sample = [
      { id: 'future-late', bsYear: 2083, bsMonth: 11, bsDay: 10, titleEn: 'Late', titleNe: 'ढिलो', category: 'Cultural' as const },
      { id: 'past-early', bsYear: 2083, bsMonth: 1, bsDay: 1, titleEn: 'Past 1', titleNe: 'पुरानो १', category: 'Public' as const },
      { id: 'future-soon', bsYear: 2083, bsMonth: 9, bsDay: 15, titleEn: 'Soon', titleNe: 'छिटो', category: 'Public' as const },
      { id: 'past-recent', bsYear: 2083, bsMonth: 9, bsDay: 9, titleEn: 'Past 2', titleNe: 'पुरानो २', category: 'Cultural' as const },
    ];

    const timeline = classifyYearHolidaysTimeline(sample, { year: 2083, month: 9, day: 10 });
    assert.equal(timeline.pastIds.has('past-early'), true);
    assert.equal(timeline.pastIds.has('past-recent'), true);
    assert.equal(timeline.pastIds.has('future-soon'), false);
    assert.equal(timeline.pastIds.has('future-late'), false);
    assert.equal(timeline.nextUpcomingId, 'future-soon');

    // Holiday falling exactly on todayBs is considered upcoming (not past)
    const todayTimeline = classifyYearHolidaysTimeline(sample, { year: 2083, month: 9, day: 9 });
    assert.equal(todayTimeline.pastIds.has('past-recent'), false);
    assert.equal(todayTimeline.nextUpcomingId, 'past-recent');

    // All holidays in the past yield nextUpcomingId: null
    const endOfYearTimeline = classifyYearHolidaysTimeline(sample, { year: 2083, month: 12, day: 30 });
    assert.equal(endOfYearTimeline.pastIds.size, 4);
    assert.equal(endOfYearTimeline.nextUpcomingId, null);
  });
});
