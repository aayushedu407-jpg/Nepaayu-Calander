import { getMergedHolidaysForYear } from '../data/nepalHolidays';
import type {
  AdDate,
  AppPreferences,
  BsDate,
  CalendarCellData,
  DayOffClassification,
  Holiday,
  UpcomingBirthday,
  UpcomingReminder,
  WeekStartDay,
} from '../types/calendar';
import {
  adToBs,
  addAdDays,
  bsToAd,
  getWeekdayIndex,
  isValidBsDate,
  sameBsDate,
} from './bsCalendar';
import { resolveBsBirthdayInYear } from './birthdays';
import { resolveDayOffClassification } from './holidayRules';
import { getPanchangaForDate, type PanchangaInfo } from './panchanga';
import { doesReminderAppearOnBsDate } from './reminders';

export type CalendarLayoutView = 'month' | 'week' | 'agenda';
export type AgendaFilterMode = 'highlights' | 'all';

export interface CalendarRichDayItem {
  cell: CalendarCellData;
  status: DayOffClassification;
  reminders: UpcomingReminder[];
  panchanga: PanchangaInfo;
}

function makeBsKey(bs: BsDate): string {
  return `${bs.year}-${bs.month}-${bs.day}`;
}

/**
 * Returns the 7-day sequence (Sun..Sat or Mon..Sun) containing `targetBs`.
 * Handles BS month and year boundaries seamlessly via UTC AD arithmetic.
 */
export function getWeekDatesAround(
  targetBs: BsDate,
  weekStartsOn: WeekStartDay = 0,
): Array<{ bs: BsDate; ad: AdDate; weekdayIndex: number }> {
  const safeTarget = isValidBsDate(targetBs) ? targetBs : { year: 2083, month: 1, day: 1 };
  const targetAd = bsToAd(safeTarget);
  const wd = getWeekdayIndex(targetAd);
  const offsetFromStart = (wd - weekStartsOn + 7) % 7;

  const days: Array<{ bs: BsDate; ad: AdDate; weekdayIndex: number }> = [];
  for (let i = 0; i < 7; i++) {
    const ad = addAdDays(targetAd, i - offsetFromStart);
    try {
      const bs = adToBs(ad);
      days.push({ bs, ad, weekdayIndex: (weekStartsOn + i) % 7 });
    } catch {
      // Skip out-of-range edges near 1970 or 2100 BS
    }
  }
  return days;
}

export function shiftBsByDays(bs: BsDate, deltaDays: number): BsDate | null {
  if (!isValidBsDate(bs)) return null;
  try {
    const ad = bsToAd(bs);
    const shiftedAd = addAdDays(ad, deltaDays);
    return adToBs(shiftedAd);
  } catch {
    return null;
  }
}

export function buildWeekDayEntries(params: {
  anchorBs: BsDate;
  todayBs: BsDate;
  weekStartsOn: WeekStartDay;
  customHolidays: Holiday[];
  upcomingBirthdays: UpcomingBirthday[];
  upcomingReminders: UpcomingReminder[];
  preferences: AppPreferences;
}): CalendarRichDayItem[] {
  const {
    anchorBs,
    todayBs,
    weekStartsOn,
    customHolidays,
    upcomingBirthdays,
    upcomingReminders,
    preferences,
  } = params;

  const weekDates = getWeekDatesAround(anchorBs, weekStartsOn);
  const holidaysByYear = new Map<number, Holiday[]>();
  const birthdaysByKey = new Map<string, UpcomingBirthday[]>();

  const uniqueYears = Array.from(new Set(weekDates.map((d) => d.bs.year)));
  for (const yr of uniqueYears) {
    for (const b of upcomingBirthdays) {
      const resolved = resolveBsBirthdayInYear(b.bsMonth, b.bsDay, yr);
      const key = makeBsKey(resolved.bs);
      const list = birthdaysByKey.get(key);
      if (list) list.push(b);
      else birthdaysByKey.set(key, [b]);
    }
  }

  return weekDates.map(({ bs, ad, weekdayIndex }) => {
    let yearHolidays = holidaysByYear.get(bs.year);
    if (!yearHolidays) {
      yearHolidays = getMergedHolidaysForYear(bs.year, customHolidays);
      holidaysByYear.set(bs.year, yearHolidays);
    }

    const dayHolidays = yearHolidays.filter(
      (h) => h.bsMonth === bs.month && h.bsDay === bs.day,
    );
    const key = makeBsKey(bs);
    const dayBirthdays = birthdaysByKey.get(key) ?? [];
    const dayReminders = upcomingReminders.filter((r) => doesReminderAppearOnBsDate(r, bs));

    const isPublicHoliday = dayHolidays.some(
      (h) => h.category === 'Public' && (!h.scope || h.scope === 'national'),
    );

    const cell: CalendarCellData = {
      bs,
      ad,
      weekdayIndex,
      isCurrentMonth: bs.year === anchorBs.year && bs.month === anchorBs.month,
      isToday: sameBsDate(bs, todayBs),
      isSaturday: weekdayIndex === 6,
      isPublicHoliday,
      holidays: dayHolidays,
      birthdays: dayBirthdays,
      reminders: dayReminders,
    };

    const status = resolveDayOffClassification(bs, weekdayIndex, dayHolidays, preferences);
    const panchanga = getPanchangaForDate(ad, bs);

    return {
      cell,
      status,
      reminders: dayReminders,
      panchanga,
    };
  });
}

export function buildMonthAgendaDays(params: {
  entries: Array<{
    cell: CalendarCellData;
    status: DayOffClassification;
    reminders: UpcomingReminder[];
  }>;
  filter: AgendaFilterMode;
}): CalendarRichDayItem[] {
  const { entries, filter } = params;
  const result: CalendarRichDayItem[] = [];

  for (const entry of entries) {
    const { cell, status, reminders } = entry;
    if (cell.isOutOfRange || !cell.isCurrentMonth) continue;

    const panchanga = getPanchangaForDate(cell.ad, cell.bs);
    const hasActivity =
      cell.isToday ||
      cell.holidays.length > 0 ||
      cell.birthdays.length > 0 ||
      reminders.length > 0 ||
      panchanga.specialBadge !== null;

    if (filter === 'highlights' && !hasActivity) continue;

    result.push({
      cell,
      status,
      reminders,
      panchanga,
    });
  }

  return result;
}
