import type { AdDate, BsDate, DigitScript, Holiday, HolidayCategory } from '../types/calendar';
import {
  BS_MONTHS,
  bsToAd,
  diffAdDays,
  formatDigit,
  getWeekdayIndex,
} from './bsCalendar';
import {
  classifyYearHolidaysTimeline,
  compareBsDates,
  isPersonalHoliday,
  isRegionalLikeHoliday,
} from './holidayRules';
import { getPanchangaForDate, type SpecialLunarBadge } from './panchanga';

export type HolidayFilterKey =
  | 'All'
  | 'Upcoming'
  | 'Public'
  | 'Regional'
  | 'Cultural'
  | 'Saturday'
  | 'Personal';

export interface EnrichedHolidayItem {
  holiday: Holiday;
  bsDate: BsDate;
  adDate: AdDate;
  weekdayIndex: number;
  isSaturday: boolean;
  daysFromToday: number;
  isPast: boolean;
  isToday: boolean;
  isNextUpcoming: boolean;
  specialBadge: SpecialLunarBadge;
}

export interface HolidayMonthGroup {
  id: string;
  bsYear: number;
  bsMonth: number;
  titleEn: string;
  titleNe: string;
  isCurrentMonth: boolean;
  isPastMonth: boolean;
  items: EnrichedHolidayItem[];
}

export interface HolidaySummaryStats {
  totalCount: number;
  nationalCount: number;
  remainingCount: number;
  nextUpcoming: EnrichedHolidayItem | null;
}

export function isNationalPublicHoliday(h: Holiday): boolean {
  return h.category === 'Public' && (!h.scope || h.scope === 'national');
}

export function isRegionalScopeHoliday(h: Holiday): boolean {
  return (
    isRegionalLikeHoliday(h) ||
    (h.category === 'Public' && Boolean(h.scope) && h.scope !== 'national')
  );
}

/**
 * Matches a holiday against the extended Holidays tab filter chips
 * while keeping existing HolidayCategory rules unchanged.
 */
export function matchesHolidayFilter(
  h: Holiday,
  filter: HolidayFilterKey,
  todayBs: BsDate,
  isSaturday?: boolean,
): boolean {
  if (filter === 'All') return true;
  if (filter === 'Upcoming') {
    return compareBsDates({ year: h.bsYear, month: h.bsMonth, day: h.bsDay }, todayBs) >= 0;
  }
  if (filter === 'Public') {
    return isNationalPublicHoliday(h);
  }
  if (filter === 'Regional') {
    return isRegionalScopeHoliday(h);
  }
  if (filter === 'Personal') {
    return isPersonalHoliday(h);
  }
  if (filter === 'Saturday') {
    if (typeof isSaturday === 'boolean') return isSaturday;
    const ad = bsToAd({ year: h.bsYear, month: h.bsMonth, day: h.bsDay });
    return getWeekdayIndex(ad) === 6;
  }
  return h.category === (filter as HolidayCategory);
}

export function formatHolidayCountdown(daysFromToday: number, script: DigitScript): string {
  if (daysFromToday === 0) {
    return script === 'ne' ? 'आज' : 'Today';
  }
  if (daysFromToday === 1) {
    return script === 'ne' ? 'भोलि' : 'Tomorrow';
  }
  if (daysFromToday === -1) {
    return script === 'ne' ? 'हिजो' : 'Yesterday';
  }
  if (daysFromToday > 1) {
    if (daysFromToday < 14) {
      return script === 'ne'
        ? `${formatDigit(daysFromToday, 'ne')} दिनमा`
        : `in ${daysFromToday}d`;
    }
    const weeks = Math.round(daysFromToday / 7);
    if (daysFromToday < 60) {
      return script === 'ne'
        ? `${formatDigit(weeks, 'ne')} हप्तामा`
        : `in ${weeks}w`;
    }
    return script === 'ne'
      ? `${formatDigit(daysFromToday, 'ne')} दिनमा`
      : `in ${daysFromToday}d`;
  }
  const abs = Math.abs(daysFromToday);
  return script === 'ne' ? `${formatDigit(abs, 'ne')} दिन अघि` : `${abs}d ago`;
}

export function getHolidayScopeLabel(h: Holiday, script: DigitScript): string {
  if (isPersonalHoliday(h)) {
    return script === 'ne' ? 'व्यक्तिगत बिदा (तपाईंले थपेको)' : 'Personal · Saved locally';
  }
  switch (h.scope) {
    case 'kathmandu-valley':
      return script === 'ne' ? 'काठमाडौं उपत्यका मात्र' : 'Kathmandu Valley only';
    case 'hills':
      return script === 'ne' ? 'पहाडी क्षेत्र' : 'Hills region';
    case 'terai':
      return script === 'ne' ? 'तराई / मधेश क्षेत्र' : 'Terai / Madhesh region';
    case 'community':
      return script === 'ne' ? 'सम्बन्धित समुदाय / क्षेत्र' : 'Relevant community only';
    case 'national':
      return script === 'ne' ? 'देशव्यापी (नेपाल राजपत्र)' : 'Nationwide (Nepal Gazette)';
    default:
      if (h.category === 'Public') {
        return script === 'ne' ? 'देशव्यापी (नेपाल राजपत्र)' : 'Nationwide (Nepal Gazette)';
      }
      if (h.category === 'Cultural') {
        return script === 'ne' ? 'देशव्यापी सांस्कृतिक पर्व' : 'Nationwide cultural observance';
      }
      return script === 'ne' ? 'क्षेत्रीय / ऐच्छिक' : 'Regional / Optional scope';
  }
}

export function getHolidayLunarLabel(
  badge: SpecialLunarBadge,
  script: DigitScript,
): string | null {
  if (badge === 'purnima') return script === 'ne' ? 'पूर्णिमा' : 'Purnima';
  if (badge === 'ekadashi') return script === 'ne' ? 'एकादशी' : 'Ekadashi';
  if (badge === 'amavasya') return script === 'ne' ? 'औंसी' : 'Amavasya';
  return null;
}

export function enrichHolidaysForYear(
  holidays: Holiday[],
  todayBs: BsDate,
  options?: { highlightNextUpcoming?: boolean },
): EnrichedHolidayItem[] {
  const todayAd = bsToAd(todayBs);
  const timeline = classifyYearHolidaysTimeline(holidays, todayBs);
  const highlightNext = options?.highlightNextUpcoming ?? true;

  return holidays.map((h) => {
    const bsDate: BsDate = { year: h.bsYear, month: h.bsMonth, day: h.bsDay };
    const adDate = bsToAd(bsDate);
    const weekdayIndex = getWeekdayIndex(adDate);
    const daysFromToday = diffAdDays(todayAd, adDate);
    const isPast = daysFromToday < 0;
    const isToday = daysFromToday === 0;
    const isNextUpcoming = Boolean(highlightNext && timeline.nextUpcomingId === h.id);
    const specialBadge = getPanchangaForDate(adDate, bsDate).specialBadge;

    return {
      holiday: h,
      bsDate,
      adDate,
      weekdayIndex,
      isSaturday: weekdayIndex === 6,
      daysFromToday,
      isPast,
      isToday,
      isNextUpcoming,
      specialBadge,
    };
  });
}

export function groupHolidaysByMonth(
  items: EnrichedHolidayItem[],
  todayBs: BsDate,
  selectedYear: number,
): HolidayMonthGroup[] {
  const map = new Map<string, HolidayMonthGroup>();

  for (const item of items) {
    const key = `${item.bsDate.year}-${item.bsDate.month}`;
    let group = map.get(key);
    if (!group) {
      const monthMeta = BS_MONTHS.find((m) => m.index === item.bsDate.month);
      const isPastMonth =
        item.bsDate.year < todayBs.year ||
        (item.bsDate.year === todayBs.year && item.bsDate.month < todayBs.month);
      const isCurrentMonth =
        item.bsDate.year === todayBs.year && item.bsDate.month === todayBs.month;
      group = {
        id: key,
        bsYear: item.bsDate.year,
        bsMonth: item.bsDate.month,
        titleEn: `${monthMeta?.en ?? `Month ${item.bsDate.month}`} ${item.bsDate.year}`,
        titleNe: `${monthMeta?.ne ?? `महिना ${formatDigit(item.bsDate.month, 'ne')}`} ${formatDigit(item.bsDate.year, 'ne')}`,
        isCurrentMonth,
        isPastMonth: selectedYear <= todayBs.year && isPastMonth,
        items: [],
      };
      map.set(key, group);
    }
    group.items.push(item);
  }

  return Array.from(map.values())
    .sort((a, b) => (a.bsYear !== b.bsYear ? a.bsYear - b.bsYear : a.bsMonth - b.bsMonth))
    .map((group) => ({
      ...group,
      items: [...group.items].sort((a, b) => a.bsDate.day - b.bsDate.day),
    }));
}

export function buildHolidaySummaryStats(
  holidays: Holiday[],
  todayBs: BsDate,
  selectedYear: number,
): HolidaySummaryStats {
  const enriched = enrichHolidaysForYear(holidays, todayBs, {
    highlightNextUpcoming: selectedYear === todayBs.year,
  });
  const nationalCount = holidays.filter(isNationalPublicHoliday).length;
  const remainingItems =
    selectedYear === todayBs.year
      ? enriched.filter((item) => item.daysFromToday >= 0)
      : enriched;
  const nextUpcoming =
    selectedYear === todayBs.year
      ? enriched.find((item) => item.isNextUpcoming) ?? null
      : null;

  return {
    totalCount: holidays.length,
    nationalCount,
    remainingCount: remainingItems.length,
    nextUpcoming,
  };
}
