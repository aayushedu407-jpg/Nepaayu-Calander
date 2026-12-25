import type { AdDate, Birthday, BsDate, DigitScript, ReminderLeadDays, ReminderLogEntry, UpcomingBirthday } from '../types/calendar';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BS_YEAR_MONTH_DAYS,
  bsToAd,
  daysInBsMonth,
  diffAdDays,
  formatAdIso,
  formatDigit,
  getWeekdayIndex,
} from './bsCalendar';

export const REMINDER_LEAD_OPTIONS: Array<{ value: ReminderLeadDays; label: string }> = [
  { value: 0, label: 'On the day' },
  { value: 1, label: '1 day before' },
  { value: 3, label: '3 days before' },
  { value: 7, label: '7 days before' },
];

export function getReminderLeadLabel(days: ReminderLeadDays): string {
  return REMINDER_LEAD_OPTIONS.find((o) => o.value === days)?.label ?? 'On the day';
}

export function getMaxPossibleDaysForBsMonth(bsMonth: number): number {
  if (!Number.isInteger(bsMonth) || bsMonth < 1 || bsMonth > 12) return 32;
  let max = 29;
  for (const yearStr of Object.keys(BS_YEAR_MONTH_DAYS)) {
    const days = BS_YEAR_MONTH_DAYS[Number(yearStr)][bsMonth - 1];
    if (days > max) max = days;
  }
  return max;
}

export interface BirthdayValidationResult {
  valid: boolean;
  errors: Partial<Record<'name' | 'bsBirthYear' | 'bsMonth' | 'bsDay', string>>;
}

export function validateBirthdayInput(input: {
  name: string;
  bsBirthYear?: number | null;
  bsMonth: number;
  bsDay: number;
}): BirthdayValidationResult {
  const errors: BirthdayValidationResult['errors'] = {};

  if (!input.name.trim()) {
    errors.name = 'Please enter a name.';
  }

  const hasYear = input.bsBirthYear !== null && input.bsBirthYear !== undefined;
  if (hasYear) {
    const yr = input.bsBirthYear as number;
    if (!Number.isInteger(yr) || yr < BS_MIN_YEAR || yr > BS_MAX_YEAR) {
      errors.bsBirthYear = `Enter a valid BS year (${BS_MIN_YEAR}–${BS_MAX_YEAR}) or leave unknown.`;
    }
  }

  if (!Number.isInteger(input.bsMonth) || input.bsMonth < 1 || input.bsMonth > 12) {
    errors.bsMonth = 'Select a valid BS month.';
  }

  if (hasYear && !errors.bsBirthYear && !errors.bsMonth) {
    const maxDay = daysInBsMonth(input.bsBirthYear as number, input.bsMonth);
    if (!Number.isInteger(input.bsDay) || input.bsDay < 1 || input.bsDay > maxDay) {
      errors.bsDay = `Selected month only has ${maxDay} days in ${input.bsBirthYear} BS.`;
    }
  } else if (!errors.bsMonth) {
    const maxMonthDay = getMaxPossibleDaysForBsMonth(input.bsMonth);
    if (!Number.isInteger(input.bsDay) || input.bsDay < 1 || input.bsDay > maxMonthDay) {
      errors.bsDay = `Day must be between 1 and ${maxMonthDay} for this BS month.`;
    }
  } else if (!Number.isInteger(input.bsDay) || input.bsDay < 1 || input.bsDay > 32) {
    errors.bsDay = 'Day must be between 1 and 32.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Clamp a BS birthday day to the actual maximum day of that month in the target BS year.
 * Handles edge case where someone was born on day 32 (or 31/30) and the target year has fewer days.
 */
export function resolveBsBirthdayInYear(bsMonth: number, bsDay: number, targetBsYear: number): {
  bs: BsDate;
  wasClamped: boolean;
} {
  const safeYear = Math.min(BS_MAX_YEAR, Math.max(BS_MIN_YEAR, targetBsYear));
  const maxDay = daysInBsMonth(safeYear, bsMonth);
  const resolvedDay = Math.min(bsDay, maxDay);
  return {
    bs: { year: safeYear, month: bsMonth, day: resolvedDay },
    wasClamped: resolvedDay !== bsDay,
  };
}

/** Computes turning age strictly when a valid bsBirthYear is known; returns null otherwise. */
export function computeTurningAge(
  bsBirthYear: number | null | undefined,
  celebrationBsYear: number,
): number | null {
  if (
    bsBirthYear === null ||
    bsBirthYear === undefined ||
    !Number.isInteger(bsBirthYear) ||
    bsBirthYear < BS_MIN_YEAR ||
    bsBirthYear > BS_MAX_YEAR
  ) {
    return null;
  }
  const diff = celebrationBsYear - bsBirthYear;
  return diff >= 0 ? diff : null;
}

export function computeUpcomingBirthday(birthday: Birthday, todayBs: BsDate, todayAd: AdDate): UpcomingBirthday {
  let candidate = resolveBsBirthdayInYear(birthday.bsMonth, birthday.bsDay, todayBs.year);
  let candidateAd = bsToAd(candidate.bs);
  let daysUntil = diffAdDays(todayAd, candidateAd);

  if (daysUntil < 0) {
    const nextYear = Math.min(BS_MAX_YEAR, todayBs.year + 1);
    candidate = resolveBsBirthdayInYear(birthday.bsMonth, birthday.bsDay, nextYear);
    candidateAd = bsToAd(candidate.bs);
    daysUntil = diffAdDays(todayAd, candidateAd);
  }

  const turningAge = computeTurningAge(birthday.bsBirthYear, candidate.bs.year);

  return {
    ...birthday,
    bsBirthYear: birthday.bsBirthYear ?? null,
    nextBs: candidate.bs,
    nextAd: candidateAd,
    nextAdIso: formatAdIso(candidateAd),
    nextWeekdayIndex: getWeekdayIndex(candidateAd),
    daysUntil,
    turningAge,
    wasClamped: candidate.wasClamped,
    isReminderDueToday: daysUntil === birthday.remindDaysBefore,
  };
}

export function computeAllUpcomingBirthdays(
  birthdays: Birthday[],
  todayBs: BsDate,
  todayAd: AdDate,
): UpcomingBirthday[] {
  return birthdays
    .map((b) => computeUpcomingBirthday(b, todayBs, todayAd))
    .sort((a, b) => a.daysUntil - b.daysUntil || a.name.localeCompare(b.name));
}

export function formatTurningAgeLabel(
  age: number | null | undefined,
  script: DigitScript = 'en',
): string | null {
  if (age === null || age === undefined || !Number.isFinite(age) || age <= 0) return null;
  if (script === 'ne') {
    return `${formatDigit(age, 'ne')} वर्ष पुग्दै`;
  }
  return `Turns ${age}`;
}

export function formatCountdownLabel(daysUntil: number, script: DigitScript = 'en'): string {
  if (script === 'ne') {
    if (daysUntil === 0) return 'आज!';
    if (daysUntil === 1) return 'भोलि';
    if (daysUntil < 0) {
      const ago = Math.abs(daysUntil);
      return ago === 1 ? 'हिजो' : `${formatDigit(ago, 'ne')} दिन अघि`;
    }
    if (daysUntil >= 14 && daysUntil % 7 === 0) {
      const weeks = daysUntil / 7;
      return `${formatDigit(weeks, 'ne')} हप्तामा`;
    }
    return `${formatDigit(daysUntil, 'ne')} दिनमा`;
  }
  if (daysUntil === 0) return 'Today!';
  if (daysUntil === 1) return 'Tomorrow';
  if (daysUntil < 0) {
    const ago = Math.abs(daysUntil);
    return ago === 1 ? 'Yesterday' : `${ago}d ago`;
  }
  if (daysUntil >= 14 && daysUntil % 7 === 0) {
    const weeks = daysUntil / 7;
    return `In ${weeks} weeks`;
  }
  return `In ${daysUntil} days`;
}

export function makeReminderLogKey(todayAdIso: string, birthdayId: string, leadDays: ReminderLeadDays): string {
  return `${todayAdIso}::${birthdayId}::${leadDays}`;
}

export function getUnsentDueReminders(
  upcomingBirthdays: UpcomingBirthday[],
  todayAdIso: string,
  sentLog: Record<string, ReminderLogEntry>,
): UpcomingBirthday[] {
  return upcomingBirthdays.filter((b) => {
    if (!b.isReminderDueToday) return false;
    const key = makeReminderLogKey(todayAdIso, b.id, b.remindDaysBefore);
    return !sentLog[key];
  });
}

export interface PastReminderItem {
  key: string;
  adIso: string;
  birthdayName: string;
  daysUntil: number;
  sentAt: string;
}

/** Returns past/completed reminders from the local reminder log, newest first. */
export function getPastReminderEntries(
  sentLog: Record<string, ReminderLogEntry>,
  limit = 12,
): PastReminderItem[] {
  return Object.entries(sentLog)
    .map(([key, entry]) => ({
      key,
      adIso: key.split('::')[0] ?? '',
      birthdayName: entry.birthdayName,
      daysUntil: entry.daysUntil,
      sentAt: entry.sentAt,
    }))
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
    .slice(0, limit);
}
