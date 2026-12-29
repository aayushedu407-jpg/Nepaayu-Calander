import type { BsDate, UpcomingBirthday } from '../types/calendar';

export type BirthdaySectionId = 'soon' | 'upcoming' | 'later';

export interface BirthdaySectionGroup {
  id: BirthdaySectionId;
  titleEn: string;
  titleNe: string;
  items: UpcomingBirthday[];
}

export interface BirthdaySummaryStats {
  total: number;
  todayCount: number;
  thisMonthCount: number;
  nextUpcoming: UpcomingBirthday | null;
}

/**
 * Computes concise summary metrics for the Birthdays header strip
 * without duplicating row details.
 */
export function buildBirthdaySummaryStats(
  birthdays: UpcomingBirthday[],
  todayBs: BsDate,
): BirthdaySummaryStats {
  let todayCount = 0;
  let thisMonthCount = 0;
  let nextUpcoming: UpcomingBirthday | null = null;

  for (const b of birthdays) {
    if (b.daysUntil === 0) todayCount += 1;
    if (b.nextBs.month === todayBs.month && b.nextBs.year === todayBs.year) {
      thisMonthCount += 1;
    }
    if (!nextUpcoming || b.daysUntil < nextUpcoming.daysUntil) {
      nextUpcoming = b;
    }
  }

  return {
    total: birthdays.length,
    todayCount,
    thisMonthCount,
    nextUpcoming,
  };
}

/**
 * Groups filtered upcoming birthdays into calm, scannable temporal bands:
 * - Today & Soon (0–7 days)
 * - Upcoming (8–30 days)
 * - Later This Year (31+ days)
 *
 * Empty groups are omitted. Order within each group is preserved.
 */
export function groupUpcomingBirthdays(
  birthdays: UpcomingBirthday[],
): BirthdaySectionGroup[] {
  const soon: UpcomingBirthday[] = [];
  const upcoming: UpcomingBirthday[] = [];
  const later: UpcomingBirthday[] = [];

  for (const b of birthdays) {
    if (b.daysUntil <= 7) {
      soon.push(b);
    } else if (b.daysUntil <= 30) {
      upcoming.push(b);
    } else {
      later.push(b);
    }
  }

  const groups: BirthdaySectionGroup[] = [];
  if (soon.length > 0) {
    groups.push({
      id: 'soon',
      titleEn: 'Today & Soon',
      titleNe: 'आज र छिट्टै',
      items: soon,
    });
  }
  if (upcoming.length > 0) {
    groups.push({
      id: 'upcoming',
      titleEn: 'Upcoming (8–30d)',
      titleNe: 'आगामी (८–३० दिन)',
      items: upcoming,
    });
  }
  if (later.length > 0) {
    groups.push({
      id: 'later',
      titleEn: 'Later This Year',
      titleNe: 'यस वर्ष पछि',
      items: later,
    });
  }
  return groups;
}
