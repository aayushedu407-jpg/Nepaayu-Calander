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
} from './bsCalendar';
import { resolveDayOffClassification } from './holidayRules';
import { buildReminderDayMapForMonth } from './reminders';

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

  const holidaysByMonth = new Array<Holiday[]>(13);
  const birthdaysByMonth = new Array<UpcomingBirthday[]>(13);
  for (let m = 1; m <= 12; m++) {
    holidaysByMonth[m] = [];
    birthdaysByMonth[m] = [];
  }
  for (let i = 0; i < yearHolidays.length; i++) {
    const h = yearHolidays[i];
    if (h.bsMonth >= 1 && h.bsMonth <= 12) {
      holidaysByMonth[h.bsMonth].push(h);
    }
  }
  for (let i = 0; i < upcomingBirthdays.length; i++) {
    const b = upcomingBirthdays[i];
    if (b.bsMonth >= 1 && b.bsMonth <= 12) {
      birthdaysByMonth[b.bsMonth].push(b);
    }
  }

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

    const monthHolidays = holidaysByMonth[month];
    const monthBirthdays = birthdaysByMonth[month];
    const dayHolidaysMap = new Array<Holiday[] | undefined>(daysCount + 1);
    for (let i = 0; i < monthHolidays.length; i++) {
      const h = monthHolidays[i];
      if (h.bsDay >= 1 && h.bsDay <= daysCount) {
        let arr = dayHolidaysMap[h.bsDay];
        if (!arr) {
          arr = [];
          dayHolidaysMap[h.bsDay] = arr;
        }
        arr.push(h);
      }
    }

    const birthdayDays = new Uint8Array(daysCount + 1);
    for (let i = 0; i < monthBirthdays.length; i++) {
      const d = monthBirthdays[i].bsDay > daysCount ? daysCount : monthBirthdays[i].bsDay;
      birthdayDays[d] = 1;
    }

    const reminderDayMap = buildReminderDayMapForMonth(year, month, upcomingReminders, false);
    let remindersInMonthCount = 0;
    const isTodayMonth = todayBs.year === year && todayBs.month === month;

    for (let day = 1; day <= daysCount; day++) {
      const bs: BsDate = { year, month, day };
      const wd = (firstWd + day - 1) % 7;
      const dayHolidays = dayHolidaysMap[day] ?? [];
      const dayStatus = resolveDayOffClassification(bs, wd, dayHolidays, preferences);
      const dayReminderList = reminderDayMap.get(day);
      if (dayReminderList) remindersInMonthCount += dayReminderList.length;

      cells.push({
        day,
        bs,
        isToday: isTodayMonth && day === todayBs.day,
        isDayOff: dayStatus.isDayOff,
        isHoliday: dayHolidays.length > 0,
        isBirthday: birthdayDays[day] === 1,
        isReminder: Boolean(dayReminderList && dayReminderList.length > 0),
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
