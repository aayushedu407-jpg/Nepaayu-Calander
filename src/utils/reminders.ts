import type {
  AdDate,
  BsDate,
  CustomReminder,
  DigitScript,
  EventCategory,
  ReminderRepeat,
  UpcomingReminder,
} from '../types/calendar';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  addAdDays,
  adToBs,
  bsToAd,
  daysInBsMonth,
  diffAdDays,
  formatAdIso,
  formatDigit,
  getWeekdayIndex,
  isValidBsDate,
  shiftBsMonth,
} from './bsCalendar';

export const REMINDER_REPEAT_OPTIONS: Array<{ value: ReminderRepeat; label: string }> = [
  { value: 'none', label: 'One-time' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly (BS)' },
  { value: 'yearly', label: 'Yearly (BS)' },
];

export const REMINDER_ADVANCE_PRESETS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'On the date' },
  { value: 1, label: '1 day before' },
  { value: 7, label: '1 week before' },
];

export const EVENT_CATEGORIES: Array<{ id: EventCategory; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'family', label: 'Family' },
  { id: 'work', label: 'Work' },
  { id: 'festival', label: 'Festival / Puja' },
  { id: 'health', label: 'Health' },
  { id: 'finance', label: 'Bills / Finance' },
  { id: 'other', label: 'Other' },
];

export function getEventCategoryLabel(category?: EventCategory): string {
  return EVENT_CATEGORIES.find((c) => c.id === category)?.label ?? 'General';
}

export function getRepeatLabel(repeat?: ReminderRepeat): string {
  return REMINDER_REPEAT_OPTIONS.find((r) => r.value === repeat)?.label ?? 'One-time';
}

export function resolveNextReminderOccurrence(
  reminder: CustomReminder,
  todayAd: AdDate,
): { occurrenceBs: BsDate; occurrenceAd: AdDate } | null {
  const baseBs: BsDate = {
    year: reminder.bsYear,
    month: reminder.bsMonth,
    day: Math.min(reminder.bsDay, daysInBsMonth(reminder.bsYear, reminder.bsMonth)),
  };
  if (!isValidBsDate(baseBs)) return null;

  const baseAd = bsToAd(baseBs);
  const repeat: ReminderRepeat = reminder.repeat ?? 'none';

  // If completed or one-time, anchor strictly on the saved BS date
  if (repeat === 'none' || Boolean(reminder.completedAt)) {
    return { occurrenceBs: baseBs, occurrenceAd: baseAd };
  }

  const diff = diffAdDays(todayAd, baseAd);
  if (diff >= 0) {
    return { occurrenceBs: baseBs, occurrenceAd: baseAd };
  }

  if (repeat === 'daily') {
    const ad = todayAd;
    return { occurrenceBs: adToBs(ad), occurrenceAd: ad };
  }

  if (repeat === 'weekly') {
    const daysBehind = -diff;
    const weeksToAdd = Math.ceil(daysBehind / 7);
    const ad = addAdDays(baseAd, weeksToAdd * 7);
    try {
      return { occurrenceBs: adToBs(ad), occurrenceAd: ad };
    } catch {
      return { occurrenceBs: baseBs, occurrenceAd: baseAd };
    }
  }

  if (repeat === 'monthly') {
    const todayBs = adToBs(todayAd);
    let y = todayBs.year;
    let m = todayBs.month;
    for (let step = 0; step < 3; step++) {
      const clampedDay = Math.min(reminder.bsDay, daysInBsMonth(y, m));
      const candidateBs: BsDate = { year: y, month: m, day: clampedDay };
      const candidateAd = bsToAd(candidateBs);
      if (diffAdDays(todayAd, candidateAd) >= 0) {
        return { occurrenceBs: candidateBs, occurrenceAd: candidateAd };
      }
      const next = shiftBsMonth(y, m, 1);
      y = next.year;
      m = next.month;
    }
  }

  if (repeat === 'yearly') {
    const todayBs = adToBs(todayAd);
    for (let y = Math.max(BS_MIN_YEAR, todayBs.year); y <= BS_MAX_YEAR; y++) {
      const clampedDay = Math.min(reminder.bsDay, daysInBsMonth(y, reminder.bsMonth));
      const candidateBs: BsDate = { year: y, month: reminder.bsMonth, day: clampedDay };
      const candidateAd = bsToAd(candidateBs);
      if (diffAdDays(todayAd, candidateAd) >= 0) {
        return { occurrenceBs: candidateBs, occurrenceAd: candidateAd };
      }
    }
  }

  return { occurrenceBs: baseBs, occurrenceAd: baseAd };
}

export function computeUpcomingReminder(
  reminder: CustomReminder,
  todayAd: AdDate,
  nowMs: number = Date.now(),
): UpcomingReminder | null {
  const resolved = resolveNextReminderOccurrence(reminder, todayAd);
  if (!resolved) return null;

  const isCompleted = Boolean(reminder.completedAt);
  const snoozeMs = reminder.snoozedUntil ? Date.parse(reminder.snoozedUntil) : NaN;
  const isSnoozed = !isCompleted && Number.isFinite(snoozeMs) && snoozeMs > nowMs;

  return {
    ...reminder,
    occurrenceBs: resolved.occurrenceBs,
    ad: resolved.occurrenceAd,
    adIso: formatAdIso(resolved.occurrenceAd),
    weekdayIndex: getWeekdayIndex(resolved.occurrenceAd),
    daysUntil: diffAdDays(todayAd, resolved.occurrenceAd),
    isCompleted,
    isSnoozed,
  };
}

export function computeAllUpcomingReminders(
  reminders: CustomReminder[],
  todayAd: AdDate,
  nowMs: number = Date.now(),
): UpcomingReminder[] {
  const results: UpcomingReminder[] = [];
  for (const r of reminders) {
    const computed = computeUpcomingReminder(r, todayAd, nowMs);
    if (computed) results.push(computed);
  }
  return results.sort((a, b) => {
    if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
    return (a.time ?? '23:59').localeCompare(b.time ?? '23:59');
  });
}

/** Checks if a reminder (or active recurring instance) lands on a specific BS date. */
export function doesReminderAppearOnBsDate(rem: UpcomingReminder, bs: BsDate): boolean {
  if (
    rem.occurrenceBs.year === bs.year &&
    rem.occurrenceBs.month === bs.month &&
    rem.occurrenceBs.day === bs.day
  ) {
    return true;
  }
  if (
    rem.bsYear === bs.year &&
    rem.bsMonth === bs.month &&
    rem.bsDay === bs.day
  ) {
    return true;
  }
  if (rem.isCompleted) return false;

  const repeat = rem.repeat ?? 'none';
  if (repeat === 'yearly' && rem.bsMonth === bs.month) {
    const clamped = Math.min(rem.bsDay, daysInBsMonth(bs.year, bs.month));
    return clamped === bs.day;
  }
  if (repeat === 'monthly') {
    const clamped = Math.min(rem.bsDay, daysInBsMonth(bs.year, bs.month));
    return clamped === bs.day;
  }
  return false;
}

/**
 * Indexes all reminders appearing on each day (1..daysCount) of a single BS month
 * in one O(R) pass instead of checking O(days × R). Matches `doesReminderAppearOnBsDate`.
 */
export function buildReminderDayMapForMonth(
  year: number,
  month: number,
  reminders: UpcomingReminder[],
  includeCompleted = true,
): Map<number, UpcomingReminder[]> {
  const map = new Map<number, UpcomingReminder[]>();
  if (reminders.length === 0) return map;

  const daysCount = daysInBsMonth(year, month);
  const pushForDay = (day: number, rem: UpcomingReminder) => {
    if (day < 1 || day > daysCount) return;
    let bucket = map.get(day);
    if (!bucket) {
      map.set(day, [rem]);
      return;
    }
    if (!bucket.includes(rem)) {
      bucket.push(rem);
    }
  };

  for (let i = 0; i < reminders.length; i++) {
    const rem = reminders[i];
    if (!includeCompleted && rem.isCompleted) continue;

    if (rem.occurrenceBs.year === year && rem.occurrenceBs.month === month) {
      pushForDay(rem.occurrenceBs.day, rem);
    }
    if (rem.bsYear === year && rem.bsMonth === month) {
      pushForDay(rem.bsDay, rem);
    }
    if (!rem.isCompleted) {
      const repeat = rem.repeat ?? 'none';
      if ((repeat === 'yearly' && rem.bsMonth === month) || repeat === 'monthly') {
        const clamped = rem.bsDay > daysCount ? daysCount : rem.bsDay;
        pushForDay(clamped, rem);
      }
    }
  }

  return map;
}

export function hasDuplicateReminder(
  reminders: CustomReminder[],
  title: string,
  bs: BsDate,
  excludeId?: string,
): boolean {
  const normalized = title.trim().toLowerCase();
  return reminders.some(
    (r) =>
      r.id !== excludeId &&
      r.bsYear === bs.year &&
      r.bsMonth === bs.month &&
      r.bsDay === bs.day &&
      r.title.trim().toLowerCase() === normalized,
  );
}

export function formatReminderTime(time?: string, script: DigitScript = 'en'): string {
  if (!time || !/^\d{2}:\d{2}$/.test(time)) return '';
  const [hStr, mStr] = time.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (h < 0 || h > 23 || m < 0 || m > 59) return '';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const clock = `${h12}:${String(m).padStart(2, '0')}`;
  if (script === 'ne') {
    const period =
      h < 12 ? 'बिहान' : h < 17 ? 'दिउँसो' : h < 20 ? 'साँझ' : 'राति';
    return `${period} ${formatDigit(clock, 'ne')}`;
  }
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${clock} ${suffix}`;
}
