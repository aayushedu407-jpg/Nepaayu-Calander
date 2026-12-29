import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BsDate, Holiday } from '../types/calendar';
import {
  buildHolidaySummaryStats,
  enrichHolidaysForYear,
  formatHolidayCountdown,
  getHolidayScopeLabel,
  groupHolidaysByMonth,
  matchesHolidayFilter,
} from './holidayGrouping';

const TODAY_BS: BsDate = { year: 2083, month: 9, day: 14 }; // 14 Poush 2083 (Tuesday)

const SAMPLE_HOLIDAYS: Holiday[] = [
  {
    id: 'h-past',
    bsYear: 2083,
    bsMonth: 9,
    bsDay: 9,
    titleEn: 'Udhauli Parva',
    titleNe: 'उधौली पर्व',
    category: 'Public',
    scope: 'national',
  },
  {
    id: 'h-sat',
    bsYear: 2083,
    bsMonth: 9,
    bsDay: 11,
    titleEn: 'Saturday Sample',
    titleNe: 'शनिबार नमूना',
    category: 'Cultural',
  },
  {
    id: 'h-regional',
    bsYear: 2083,
    bsMonth: 9,
    bsDay: 15,
    titleEn: 'Tamu Lhosar',
    titleNe: 'तमु ल्होसार',
    category: 'Public',
    scope: 'community',
  },
  {
    id: 'h-next-national',
    bsYear: 2083,
    bsMonth: 9,
    bsDay: 27,
    titleEn: 'Prithvi Jayanti',
    titleNe: 'पृथ्वी जयन्ती',
    category: 'Public',
    scope: 'national',
  },
  {
    id: 'h-valley',
    bsYear: 2083,
    bsMonth: 10,
    bsDay: 1,
    titleEn: 'Valley Festival',
    titleNe: 'उपत्यका पर्व',
    category: 'Regional',
    scope: 'kathmandu-valley',
  },
  {
    id: 'h-personal',
    bsYear: 2083,
    bsMonth: 10,
    bsDay: 5,
    titleEn: 'Family Day Off',
    titleNe: 'पारिवारिक बिदा',
    category: 'Personal',
    scope: 'personal',
    isCustom: true,
  },
];

describe('holidayGrouping', () => {
  it('filters nationwide public, regional, cultural, saturday, personal, and upcoming accurately', () => {
    const publicMatches = SAMPLE_HOLIDAYS.filter((h) =>
      matchesHolidayFilter(h, 'Public', TODAY_BS),
    ).map((h) => h.id);
    assert.deepEqual(publicMatches, ['h-past', 'h-next-national']);

    const regionalMatches = SAMPLE_HOLIDAYS.filter((h) =>
      matchesHolidayFilter(h, 'Regional', TODAY_BS),
    ).map((h) => h.id);
    assert.deepEqual(regionalMatches, ['h-regional', 'h-valley']);

    const upcomingMatches = SAMPLE_HOLIDAYS.filter((h) =>
      matchesHolidayFilter(h, 'Upcoming', TODAY_BS),
    ).map((h) => h.id);
    assert.deepEqual(upcomingMatches, ['h-regional', 'h-next-national', 'h-valley', 'h-personal']);

    const satMatches = SAMPLE_HOLIDAYS.filter((h) =>
      matchesHolidayFilter(h, 'Saturday', TODAY_BS),
    ).map((h) => h.id);
    assert.deepEqual(satMatches, ['h-sat']);

    const personalMatches = SAMPLE_HOLIDAYS.filter((h) =>
      matchesHolidayFilter(h, 'Personal', TODAY_BS),
    ).map((h) => h.id);
    assert.deepEqual(personalMatches, ['h-personal']);
  });

  it('groups holidays by BS month in chronological order and marks current month', () => {
    const enriched = enrichHolidaysForYear(SAMPLE_HOLIDAYS, TODAY_BS);
    const groups = groupHolidaysByMonth(enriched, TODAY_BS, 2083);

    assert.equal(groups.length, 2);
    assert.equal(groups[0].bsMonth, 9);
    assert.equal(groups[0].isCurrentMonth, true);
    assert.equal(groups[0].items.length, 4);
    assert.equal(groups[1].bsMonth, 10);
    assert.equal(groups[1].isCurrentMonth, false);
    assert.equal(groups[1].items.length, 2);
  });

  it('computes summary stats and next upcoming holiday for the current year', () => {
    const stats = buildHolidaySummaryStats(SAMPLE_HOLIDAYS, TODAY_BS, 2083);
    assert.equal(stats.totalCount, 6);
    assert.equal(stats.nationalCount, 2);
    assert.equal(stats.remainingCount, 4);
    assert.equal(stats.nextUpcoming?.holiday.id, 'h-regional');
    assert.equal(stats.nextUpcoming?.daysFromToday, 1);

    const nextYearStats = buildHolidaySummaryStats(SAMPLE_HOLIDAYS, TODAY_BS, 2084);
    assert.equal(nextYearStats.nextUpcoming, null);
    assert.equal(nextYearStats.remainingCount, 6);
  });

  it('formats countdowns and scope labels in both English and Nepali scripts', () => {
    assert.equal(formatHolidayCountdown(0, 'en'), 'Today');
    assert.equal(formatHolidayCountdown(0, 'ne'), 'आज');
    assert.equal(formatHolidayCountdown(1, 'en'), 'Tomorrow');
    assert.equal(formatHolidayCountdown(1, 'ne'), 'भोलि');
    assert.equal(formatHolidayCountdown(5, 'en'), 'in 5d');
    assert.equal(formatHolidayCountdown(5, 'ne'), '५ दिनमा');
    assert.equal(formatHolidayCountdown(-3, 'en'), '3d ago');
    assert.equal(formatHolidayCountdown(-3, 'ne'), '३ दिन अघि');

    assert.equal(getHolidayScopeLabel(SAMPLE_HOLIDAYS[3], 'en'), 'Nationwide (Nepal Gazette)');
    assert.equal(getHolidayScopeLabel(SAMPLE_HOLIDAYS[4], 'en'), 'Kathmandu Valley only');
    assert.equal(getHolidayScopeLabel(SAMPLE_HOLIDAYS[5], 'en'), 'Personal · Saved locally');
  });
});
