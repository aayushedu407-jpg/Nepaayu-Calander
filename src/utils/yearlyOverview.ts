import { getMergedHolidaysForYear } from '../data/nepalHolidays';
import type {
  AppPreferences,
  BsDate,
  Holiday,
  UpcomingBirthday,
  UpcomingReminder,
} from '../types/calendar';
import {
  BS_MONTHS,
  bsToAd,
  daysInBsMonth,
  getAdSpanLabelForBsMonth,
  getWeekdayIndex,
  sameBsDate,
} from './bsCalendar';
import { resolveDayOffClassification } from './holidayRules';
import { doesReminderAppearOnBsDate } from './reminders';

export interface MiniMonthCell {
  day: number | null; // null = blank padding slot
  bs?: BsDate;
  isToday: boolean;
  isDayOff: boolean;
  isHoliday: boolean;
  isBirthday: boolean;
  isReminder: boolean;
}

export interface YearlyMonthSummary {
  year: number;
  month: number;
  nameEn: string;
  nameNe: string;
  adSpan: string;
  isCurrentMonth: boolean;
  holidaysCount: number;
  birthdaysCount: number;
  remindersCount: number;
  totalEventsCount: number;
  cells: MiniMonthCell[];
}

export function buildYearlyOverview(params: {
  year: number;
  todayBs: BsDate;
  customHolidays: Holiday[];
  upcomingBirthdays: UpcomingBirthday[];
  upcomingReminders: UpcomingReminder[];
  preferences: AppPreferences;
}): YearlyMonthSummary[] {
  const { year, todayBs, customHolidays, upcomingBirthdays, upcomingReminders, preferences } = params;
  const yearHolidays = getMergedHolidaysForYear(year, customHolidays);

  return BS_MONTHS.map((mMeta) => {
    const month = mMeta.index;
    const daysCount = daysInBsMonth(year, month);
    const firstAd = bsToAd({ year, month, day: 1 });
    const firstWd = getWeekdayIndex(firstAd);
    const leadingBlanks = preferences.weekStartsOn === 1 ? (firstWd + 6) % 7 : firstWd;

    const cells: MiniMonthCell[] = [];
    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({
        day: null,
        isToday: false,
        isDayOff: false,
        isHoliday: false,
        isBirthday: false,
        isReminder: false,
      });
    }

    const monthHolidays = yearHolidays.filter((h) => h.bsMonth === month);
    const monthBirthdays = upcomingBirthdays.filter((b) => b.bsMonth === month);
    let remindersInMonthCount = 0;

    for (let day = 1; day <= daysCount; day++) {
      const bs: BsDate = { year, month, day };
      const ad = bsToAd(bs);
      const wd = getWeekdayIndex(ad);
      const dayHolidays = monthHolidays.filter((h) => h.bsDay === day);
      const dayStatus = resolveDayOffClassification(bs, wd, dayHolidays, preferences);
      const hasBirthday = monthBirthdays.some(
        (b) => Math.min(b.bsDay, daysCount) === day,
      );
      const dayReminders = upcomingReminders.filter(
        (r) => !r.isCompleted && doesReminderAppearOnBsDate(r, bs),
      );
      if (dayReminders.length > 0) remindersInMonthCount += dayReminders.length;

      cells.push({
        day,
        bs,
        isToday: sameBsDate(bs, todayBs),
        isDayOff: dayStatus.isDayOff,
        isHoliday: dayHolidays.length > 0,
        isBirthday: hasBirthday,
        isReminder: dayReminders.length > 0,
      });
    }

    const holidaysCount = monthHolidays.length;
    const birthdaysCount = monthBirthdays.length;

    return {
      year,
      month,
      nameEn: mMeta.en,
      nameNe: mMeta.ne,
      adSpan: getAdSpanLabelForBsMonth(year, month),
      isCurrentMonth: year === todayBs.year && month === todayBs.month,
      holidaysCount,
      birthdaysCount,
      remindersCount: remindersInMonthCount,
      totalEventsCount: holidaysCount + birthdaysCount + remindersInMonthCount,
      cells,
    };
  });
}
