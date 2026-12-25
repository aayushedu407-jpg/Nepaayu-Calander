import { getMergedHolidaysForYear } from '../data/nepalHolidays';
import type {
  AdDate,
  BsDate,
  DigitScript,
  Holiday,
  UpcomingBirthday,
  UpcomingReminder,
} from '../types/calendar';
import { formatCountdownLabel } from './birthdays';
import {
  BS_MONTHS,
  bsToAd,
  formatAdDateFull,
  formatBsDateFull,
  formatBsIso,
  formatAdIso,
  isValidBsDate,
} from './bsCalendar';
import { formatReminderTime, getEventCategoryLabel } from './reminders';

export type SearchResultCategory = 'birthday' | 'holiday' | 'reminder';

export interface SearchResultItem {
  id: string;
  category: SearchResultCategory;
  title: string;
  secondaryTitle?: string;
  subtitle: string;
  badgeText?: string;
  bs: BsDate;
  ad: AdDate;
  searchTokens: string;
  birthday?: UpcomingBirthday;
  holiday?: Holiday;
  reminder?: UpcomingReminder;
}

export interface SearchResultsBundle {
  birthdays: SearchResultItem[];
  holidays: SearchResultItem[];
  reminders: SearchResultItem[];
  totalCount: number;
}

const DATE_SEARCH_CACHE = new Map<string, string>();
function buildDateSearchString(bs: BsDate, ad: AdDate): string {
  const key = `${bs.year}-${bs.month}-${bs.day}`;
  const cached = DATE_SEARCH_CACHE.get(key);
  if (cached) return cached;

  const monthMeta = BS_MONTHS[bs.month - 1];
  const str = [
    formatBsIso(bs),
    formatAdIso(ad),
    formatBsDateFull(bs, 'en'),
    formatBsDateFull(bs, 'ne'),
    formatAdDateFull(ad),
    monthMeta?.en ?? '',
    monthMeta?.ne ?? '',
    `${bs.day} ${monthMeta?.en ?? ''}`,
    `${monthMeta?.en ?? ''} ${bs.day}`,
  ]
    .join(' ')
    .toLowerCase();

  if (DATE_SEARCH_CACHE.size >= 400) {
    const oldest = DATE_SEARCH_CACHE.keys().next().value;
    if (oldest !== undefined) DATE_SEARCH_CACHE.delete(oldest);
  }
  DATE_SEARCH_CACHE.set(key, str);
  return str;
}

export function runUniversalSearch(params: {
  query: string;
  activeYear: number;
  customHolidays: Holiday[];
  upcomingBirthdays: UpcomingBirthday[];
  upcomingReminders: UpcomingReminder[];
  digitScript: DigitScript;
}): SearchResultsBundle {
  const {
    query,
    activeYear,
    customHolidays,
    upcomingBirthdays,
    upcomingReminders,
    digitScript,
  } = params;

  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return { birthdays: [], holidays: [], reminders: [], totalCount: 0 };
  }
  const terms = trimmed.split(/\s+/).filter(Boolean);
  const matchesAllTerms = (haystack: string) => terms.every((t) => haystack.includes(t));

  const birthdays: SearchResultItem[] = [];
  for (const b of upcomingBirthdays) {
    const tokens = [
      b.name,
      b.phone ?? '',
      b.relationship ?? '',
      b.note ?? '',
      buildDateSearchString(b.nextBs, b.nextAd),
      b.bsBirthYear ? String(b.bsBirthYear) : '',
    ]
      .join(' ')
      .toLowerCase();

    if (matchesAllTerms(tokens)) {
      const ageLabel =
        b.turningAge !== null && b.turningAge > 0 ? `Turns ${b.turningAge}` : 'Birthday';
      birthdays.push({
        id: `b-${b.id}`,
        category: 'birthday',
        title: b.name,
        subtitle: [
          formatBsDateFull(b.nextBs, digitScript),
          formatAdDateFull(b.nextAd),
          b.relationship,
          b.phone,
          b.note,
        ]
          .filter(Boolean)
          .join(' · '),
        badgeText: `${formatCountdownLabel(b.daysUntil)} · ${ageLabel}`,
        bs: b.nextBs,
        ad: b.nextAd,
        searchTokens: tokens,
        birthday: b,
      });
    }
  }

  const holidays: SearchResultItem[] = [];
  const merged = getMergedHolidaysForYear(activeYear, customHolidays);
  for (const h of merged) {
    const bs: BsDate = { year: h.bsYear, month: h.bsMonth, day: h.bsDay };
    if (!isValidBsDate(bs)) continue;
    const ad = bsToAd(bs);
    const tokens = [
      h.titleEn,
      h.titleNe,
      h.description ?? '',
      h.category,
      buildDateSearchString(bs, ad),
    ]
      .join(' ')
      .toLowerCase();

    if (matchesAllTerms(tokens)) {
      holidays.push({
        id: `h-${h.id}-${h.bsYear}`,
        category: 'holiday',
        title: h.titleEn,
        secondaryTitle: h.titleNe || undefined,
        subtitle: `${formatBsDateFull(bs, digitScript)} · ${formatAdDateFull(ad)}`,
        badgeText: h.isCustom ? `Custom · ${h.category}` : h.category,
        bs,
        ad,
        searchTokens: tokens,
        holiday: h,
      });
    }
  }

  const reminders: SearchResultItem[] = [];
  for (const r of upcomingReminders) {
    const tokens = [
      r.title,
      r.note ?? '',
      r.location ?? '',
      r.contactName ?? '',
      r.contactPhone ?? '',
      getEventCategoryLabel(r.category),
      buildDateSearchString(r.occurrenceBs, r.ad),
    ]
      .join(' ')
      .toLowerCase();

    if (matchesAllTerms(tokens)) {
      const timeLabel = formatReminderTime(r.time);
      reminders.push({
        id: `r-${r.id}`,
        category: 'reminder',
        title: r.title,
        subtitle: [
          formatBsDateFull(r.occurrenceBs, digitScript),
          timeLabel,
          r.location?.trim(),
          r.contactName?.trim(),
        ]
          .filter(Boolean)
          .join(' · '),
        badgeText: r.isCompleted ? 'Completed' : formatCountdownLabel(r.daysUntil),
        bs: r.occurrenceBs,
        ad: r.ad,
        searchTokens: tokens,
        reminder: r,
      });
    }
  }

  return {
    birthdays,
    holidays,
    reminders,
    totalCount: birthdays.length + holidays.length + reminders.length,
  };
}
