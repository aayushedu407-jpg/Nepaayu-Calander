import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { UpcomingBirthday } from '../types/calendar';
import {
  buildBirthdaySummaryStats,
  groupUpcomingBirthdays,
} from './birthdayGrouping';

function makeBirthday(
  id: string,
  name: string,
  daysUntil: number,
  nextMonth: number,
  nextYear = 2083,
  nextDay = 15,
): UpcomingBirthday {
  return {
    id,
    name,
    bsBirthYear: 2055,
    bsMonth: nextMonth,
    bsDay: nextDay,
    remindDaysBefore: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    nextBs: { year: nextYear, month: nextMonth, day: nextDay },
    nextAd: { year: 2026, month: 12, day: 29 },
    nextAdIso: '2026-12-29',
    nextWeekdayIndex: 2,
    daysUntil,
    turningAge: 28,
    wasClamped: false,
    isReminderDueToday: daysUntil === 1,
  };
}

describe('birthdayGrouping', () => {
  it('groups birthdays into soon (0-7), upcoming (8-30), and later (31+) and omits empty groups', () => {
    const sample = [
      makeBirthday('1', 'Asha', 0, 9),
      makeBirthday('2', 'Bikash', 7, 9),
      makeBirthday('3', 'Chandra', 8, 9),
      makeBirthday('4', 'Deepa', 30, 10),
      makeBirthday('5', 'Esha', 31, 10),
      makeBirthday('6', 'Firoz', 180, 3, 2084),
    ];

    const groups = groupUpcomingBirthdays(sample);
    assert.deepEqual(
      groups.map((g) => [g.id, g.items.map((i) => i.id)]),
      [
        ['soon', ['1', '2']],
        ['upcoming', ['3', '4']],
        ['later', ['5', '6']],
      ],
    );

    const onlyLater = groupUpcomingBirthdays([makeBirthday('9', 'Gita', 90, 12)]);
    assert.deepEqual(
      onlyLater.map((g) => g.id),
      ['later'],
    );
  });

  it('computes empty groups cleanly when list is empty', () => {
    assert.deepEqual(groupUpcomingBirthdays([]), []);
  });

  it('computes concise summary stats for today, this BS month, and next upcoming birthday', () => {
    const todayBs = { year: 2083, month: 9, day: 14 };
    const sample = [
      makeBirthday('1', 'Sita', 0, 9, 2083, 14),
      makeBirthday('2', 'Ram', 5, 9, 2083, 19),
      makeBirthday('3', 'Hari', 20, 10, 2083, 4),
      makeBirthday('4', 'Gita', 360, 9, 2084, 9),
    ];

    const stats = buildBirthdaySummaryStats(sample, todayBs);
    assert.equal(stats.total, 4);
    assert.equal(stats.todayCount, 1);
    assert.equal(stats.thisMonthCount, 2); // Only 2083-09, not 2084-09
    assert.equal(stats.nextUpcoming?.name, 'Sita');
  });

  it('handles empty stats safely', () => {
    const stats = buildBirthdaySummaryStats([], { year: 2083, month: 9, day: 14 });
    assert.equal(stats.total, 0);
    assert.equal(stats.todayCount, 0);
    assert.equal(stats.thisMonthCount, 0);
    assert.equal(stats.nextUpcoming, null);
  });
});
