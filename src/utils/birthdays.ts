import type { AdDate, Birthday, BsDate, ReminderLeadDays, ReminderLogEntry, UpcomingBirthday } from '../types/calendar';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  bsToAd,
  daysInBsMonth,
  diffAdDays,
  formatAdIso,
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

export interface BirthdayValidationResult {
  valid: boolean;
  errors: Partial<Record<'name' | 'bsBirthYear' | 'bsMonth' | 'bsDay', string>>;
}

export function validateBirthdayInput(input: {
  name: string;
  bsBirthYear: number;
  bsMonth: number;
  bsDay: number;
}): BirthdayValidationResult {
  const errors: BirthdayValidationResult['errors'] = {};

  if (!input.name.trim()) {
    errors.name = 'Please enter a name.';
  }

  if (!Number.isInteger(input.bsBirthYear) || input.bsBirthYear < BS_MIN_YEAR || input.bsBirthYear > BS_MAX_YEAR) {
    errors.bsBirthYear = `Enter a valid BS year (${BS_MIN_YEAR}–${BS_MAX_YEAR}).`;
  }

  if (!Number.isInteger(input.bsMonth) || input.bsMonth < 1 || input.bsMonth > 12) {
    errors.bsMonth = 'Select a valid BS month.';
  }

  if (!errors.bsBirthYear && !errors.bsMonth) {
    const maxDay = daysInBsMonth(input.bsBirthYear, input.bsMonth);
    if (!Number.isInteger(input.bsDay) || input.bsDay < 1 || input.bsDay > maxDay) {
      errors.bsDay = `Selected month only has ${maxDay} days in ${input.bsBirthYear} BS.`;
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

  const turningAge = Math.max(0, candidate.bs.year - birthday.bsBirthYear);

  return {
    ...birthday,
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

export function formatCountdownLabel(daysUntil: number): string {
  if (daysUntil === 0) return 'Today!';
  if (daysUntil === 1) return 'Tomorrow';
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
