import { getMergedHolidaysForYear } from '../data/nepalHolidays';
import type {
  AppPreferences,
  BsDate,
  CalendarCellData,
  DayOffClassification,
  DigitScript,
  Holiday,
  UpcomingBirthday,
  UpcomingReminder,
} from '../types/calendar';
import {
  computeTurningAge,
  formatCountdownLabel,
  formatTurningAgeLabel,
} from './birthdays';
import {
  WEEKDAYS,
  bsToAd,
  formatAdDateFull,
  formatBsDateFull,
  formatBsIso,
  getBsMonthName,
  getWeekdayIndex,
  sameBsDate,
} from './bsCalendar';
import {
  getHolidayCategoryLabel,
  resolveDayOffClassification,
} from './holidayRules';
import {
  formatNepalSambat,
  formatTithiSummary,
  getPanchangaForDate,
  type PanchangaInfo,
} from './panchanga';
import { formatReminderTime } from './reminders';

export type ShareCardPalette = 'ivory' | 'forest';
export type ShareCardFocusKind = 'date' | 'holiday' | 'birthday';

export interface ShareDateCardOptions {
  palette: ShareCardPalette;
  script: DigitScript;
  includePanchanga: boolean;
  includeBirthdays: boolean;
  includeReminders: boolean;
}

export interface ShareDateCardInput {
  cell: CalendarCellData;
  status: DayOffClassification;
  reminders: UpcomingReminder[];
  panchanga?: PanchangaInfo;
  focusKind?: ShareCardFocusKind;
  highlightHoliday?: Holiday;
  highlightBirthday?: UpcomingBirthday;
}

export function buildSingleDateShareContext(params: {
  bs: BsDate;
  todayBs: BsDate;
  customHolidays: Holiday[];
  upcomingBirthdays: UpcomingBirthday[];
  preferences: AppPreferences;
}): { cell: CalendarCellData; status: DayOffClassification } {
  const { bs, todayBs, customHolidays, upcomingBirthdays, preferences } = params;
  const ad = bsToAd(bs);
  const weekdayIndex = getWeekdayIndex(ad);
  const yearHolidays = getMergedHolidaysForYear(bs.year, customHolidays);
  const dayHolidays = yearHolidays.filter(
    (h) => h.bsMonth === bs.month && h.bsDay === bs.day,
  );
  const dayBirthdays = upcomingBirthdays.filter(
    (b) => b.nextBs.year === bs.year && b.nextBs.month === bs.month && b.nextBs.day === bs.day,
  );
  const cell: CalendarCellData = {
    bs,
    ad,
    weekdayIndex,
    isCurrentMonth: true,
    isToday: sameBsDate(bs, todayBs),
    isSaturday: weekdayIndex === 6,
    isPublicHoliday: dayHolidays.some((h) => h.category === 'Public'),
    holidays: dayHolidays,
    birthdays: dayBirthdays,
  };
  const status = resolveDayOffClassification(bs, weekdayIndex, dayHolidays, preferences);
  return { cell, status };
}

export function buildShareDateFilename(bs: { year: number; month: number; day: number }): string {
  return `nepaayu-${formatBsIso(bs)}.png`;
}

export function buildShareHolidayFilename(
  holiday: Holiday,
  bs: { year: number; month: number; day: number },
): string {
  const slug = holiday.titleEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  return `nepaayu-${slug || 'holiday'}-${formatBsIso(bs)}.png`;
}

export function buildShareBirthdayFilename(birthday: UpcomingBirthday): string {
  const slug = birthday.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  return `nepaayu-birthday-${slug || 'contact'}.png`;
}

export function buildShareDateText(
  input: ShareDateCardInput,
  options: Pick<
    ShareDateCardOptions,
    'script' | 'includePanchanga' | 'includeBirthdays' | 'includeReminders'
  >,
): string {
  const {
    cell,
    status,
    reminders,
    focusKind = 'date',
    highlightHoliday,
    highlightBirthday,
  } = input;
  const { script, includePanchanga, includeBirthdays, includeReminders } = options;
  const panchanga = input.panchanga ?? getPanchangaForDate(cell.ad, cell.bs);
  const weekday = WEEKDAYS[cell.weekdayIndex];

  const bsFull = formatBsDateFull(cell.bs, script);
  const bsAlt = formatBsDateFull(cell.bs, script === 'ne' ? 'en' : 'ne');
  const adFull = formatAdDateFull(cell.ad);

  const lines: string[] = [];

  if (focusKind === 'holiday' && highlightHoliday) {
    const title = script === 'ne' && highlightHoliday.titleNe ? highlightHoliday.titleNe : highlightHoliday.titleEn;
    const altTitle = script === 'ne' ? highlightHoliday.titleEn : highlightHoliday.titleNe;
    lines.push(altTitle && altTitle !== title ? `${title} (${altTitle})` : title);
    lines.push(
      script === 'ne'
        ? `${bsFull} बि.सं. (${weekday.ne}) · ${adFull}`
        : `${bsFull} BS (${weekday.en}) · ${adFull}`,
    );
    const isHolidayOff =
      highlightHoliday.category === 'Public' ||
      highlightHoliday.category === 'Personal' ||
      status.isDayOff;
    lines.push(
      `${getHolidayCategoryLabel(highlightHoliday)}${isHolidayOff ? ' · Public Day Off' : ''}`,
    );
    if (highlightHoliday.description) {
      lines.push('');
      lines.push(highlightHoliday.description);
    }
    if (includePanchanga) {
      const tithiLine = formatTithiSummary(panchanga, script);
      const ns = formatNepalSambat(panchanga.nepalSambatYear, script);
      lines.push('');
      lines.push(
        script === 'ne'
          ? `पञ्चाङ्ग: ${tithiLine} · ${ns}`
          : `Panchanga: ${tithiLine} · ${ns}`,
      );
    }
    lines.push('');
    lines.push('— Nepaayu Calendar');
    return lines.join('\n');
  }

  if (focusKind === 'birthday' && highlightBirthday) {
    const turning = formatTurningAgeLabel(highlightBirthday.turningAge, script);
    const countdown = formatCountdownLabel(highlightBirthday.daysUntil, script);
    const birthDateText = highlightBirthday.bsBirthYear
      ? `${highlightBirthday.bsDay} ${getBsMonthName(highlightBirthday.bsMonth, script)} ${highlightBirthday.bsBirthYear}`
      : `${highlightBirthday.bsDay} ${getBsMonthName(highlightBirthday.bsMonth, script)}`;

    lines.push(
      script === 'ne'
        ? `जन्मदिन शुभकामना: ${highlightBirthday.name}`
        : `Birthday: ${highlightBirthday.name}`,
    );
    if (turning) {
      lines.push(`${turning} · ${countdown}`);
    } else {
      lines.push(countdown);
    }
    lines.push(
      script === 'ne'
        ? `जन्म मिति: ${birthDateText} बि.सं. · आगामी: ${bsFull} (${adFull})`
        : `BS Birthdate: ${birthDateText} · Next: ${bsFull} BS (${adFull})`,
    );
    if (highlightBirthday.note) {
      lines.push('');
      lines.push(highlightBirthday.note);
    }
    lines.push('');
    lines.push('— Nepaayu Calendar');
    return lines.join('\n');
  }

  if (script === 'ne') {
    lines.push(`${bsFull} बि.सं. (${weekday.ne})`);
    lines.push(`${adFull} · ${bsAlt} BS · ${weekday.en}`);
  } else {
    lines.push(`${bsFull} BS (${weekday.en})`);
    lines.push(`${adFull} · ${bsAlt} · ${weekday.ne}`);
  }

  if (status.shortLabel) {
    lines.push(
      status.reasonText
        ? `${status.shortLabel}: ${status.reasonText}`
        : status.shortLabel,
    );
  }

  if (includePanchanga) {
    const tithiLine = formatTithiSummary(panchanga, script);
    const nakshatra = script === 'ne' ? panchanga.nakshatraNe : panchanga.nakshatraEn;
    const ns = formatNepalSambat(panchanga.nepalSambatYear, script);
    lines.push('');
    lines.push(
      script === 'ne'
        ? `पञ्चाङ्ग: ${tithiLine} · ${nakshatra} नक्षत्र · ${ns}`
        : `Panchanga: ${tithiLine} · ${nakshatra} Nakshatra · ${ns}`,
    );
    lines.push(
      script === 'ne'
        ? `सूर्योदय ${panchanga.sunriseNe} · सूर्यास्त ${panchanga.sunsetNe}`
        : `Sunrise ${panchanga.sunriseEn} · Sunset ${panchanga.sunsetEn}`,
    );
  }

  if (cell.holidays.length > 0) {
    lines.push('');
    lines.push(script === 'ne' ? 'पर्व तथा बिदा:' : 'Holidays & Observances:');
    for (const h of cell.holidays) {
      const primary = script === 'ne' && h.titleNe ? h.titleNe : h.titleEn;
      const secondary = script === 'ne' ? h.titleEn : h.titleNe;
      lines.push(secondary && secondary !== primary ? `• ${primary} (${secondary})` : `• ${primary}`);
    }
  }

  if (includeBirthdays && cell.birthdays.length > 0) {
    lines.push('');
    lines.push(script === 'ne' ? 'जन्मदिन:' : 'Birthdays:');
    for (const b of cell.birthdays) {
      const age = computeTurningAge(b.bsBirthYear, cell.bs.year);
      const ageLabel = formatTurningAgeLabel(age, script);
      lines.push(ageLabel ? `• ${b.name} (${ageLabel})` : `• ${b.name}`);
    }
  }

  if (includeReminders && reminders.length > 0) {
    lines.push('');
    lines.push(script === 'ne' ? 'रिमाइन्डर:' : 'Reminders:');
    for (const r of reminders) {
      const timeText = formatReminderTime(r.time, script);
      lines.push(timeText ? `• ${r.title} (${timeText})` : `• ${r.title}`);
    }
  }

  lines.push('');
  lines.push('— Nepaayu Calendar');
  return lines.join('\n');
}
