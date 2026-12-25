import { getMergedHolidaysForYear } from '../data/nepalHolidays';
import type {
  AdDate,
  BsDate,
  DigitScript,
  Holiday,
  UpcomingBirthday,
  UpcomingReminder,
} from '../types/calendar';
import { formatCountdownLabel, formatTurningAgeLabel } from './birthdays';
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
        formatTurningAgeLabel(b.turningAge, digitScript) ??
        (digitScript === 'ne' ? 'जन्मदिन' : 'Birthday');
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
        badgeText: `${formatCountdownLabel(b.daysUntil, digitScript)} · ${ageLabel}`,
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
      const timeLabel = formatReminderTime(r.time, digitScript);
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
        badgeText: r.isCompleted
          ? digitScript === 'ne'
            ? 'सम्पन्न'
            : 'Completed'
          : formatCountdownLabel(r.daysUntil, digitScript),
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

export const RECENT_SEARCHES_KEY = 'np_patro_recent_searches_v1';

export function loadRecentSearches(): string[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, 6);
  } catch {
    return [];
  }
}

export function saveRecentSearch(query: string, max = 6): string[] {
  const trimmed = query.trim();
  if (trimmed.length < 2) return loadRecentSearches();
  const existing = loadRecentSearches().filter(
    (item) => item.toLowerCase() !== trimmed.toLowerCase(),
  );
  const next = [trimmed, ...existing].slice(0, Math.max(1, max));
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota restrictions.
  }
  return next;
}

export function removeRecentSearch(query: string): string[] {
  const target = query.trim().toLowerCase();
  const next = loadRecentSearches().filter((item) => item.toLowerCase() !== target);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota restrictions.
  }
  return next;
}

export function clearRecentSearches(): string[] {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(RECENT_SEARCHES_KEY);
    }
  } catch {
    // Ignore storage quota restrictions.
  }
  return [];
}

export interface MatchSegment {
  text: string;
  matched: boolean;
}

export function splitMatchSegments(text: string, query: string): MatchSegment[] {
  if (!text) return [];
  const terms = Array.from(
    new Set(
      query
        .trim()
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0),
    ),
  );
  if (terms.length === 0) {
    return [{ text, matched: false }];
  }

  const lowerText = text.toLowerCase();
  const ranges: Array<[number, number]> = [];
  for (const term of terms) {
    const lowerTerm = term.toLowerCase();
    let idx = lowerText.indexOf(lowerTerm);
    while (idx !== -1) {
      ranges.push([idx, idx + lowerTerm.length]);
      idx = lowerText.indexOf(lowerTerm, idx + lowerTerm.length);
    }
  }

  if (ranges.length === 0) {
    return [{ text, matched: false }];
  }

  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of ranges) {
    const last = merged[merged.length - 1];
    if (!last || start > last[1]) {
      merged.push([start, end]);
    } else if (end > last[1]) {
      last[1] = end;
    }
  }

  const segments: MatchSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), matched: false });
    }
    segments.push({ text: text.slice(start, end), matched: true });
    cursor = end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), matched: false });
  }
  return segments;
}
