import type { AdDate, BsDate, CustomReminder, UpcomingReminder } from '../types/calendar';
import {
  bsToAd,
  diffAdDays,
  formatAdIso,
  getWeekdayIndex,
  isValidBsDate,
} from './bsCalendar';

export function computeUpcomingReminder(
  reminder: CustomReminder,
  todayAd: AdDate,
): UpcomingReminder | null {
  const bs: BsDate = {
    year: reminder.bsYear,
    month: reminder.bsMonth,
    day: reminder.bsDay,
  };
  if (!isValidBsDate(bs)) return null;
  const ad = bsToAd(bs);
  return {
    ...reminder,
    ad,
    adIso: formatAdIso(ad),
    weekdayIndex: getWeekdayIndex(ad),
    daysUntil: diffAdDays(todayAd, ad),
  };
}

export function computeAllUpcomingReminders(
  reminders: CustomReminder[],
  todayAd: AdDate,
): UpcomingReminder[] {
  const results: UpcomingReminder[] = [];
  for (const r of reminders) {
    const computed = computeUpcomingReminder(r, todayAd);
    if (computed) results.push(computed);
  }
  return results.sort((a, b) => {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
    return (a.time ?? '23:59').localeCompare(b.time ?? '23:59');
  });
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

export function formatReminderTime(time?: string): string {
  if (!time || !/^\d{2}:\d{2}$/.test(time)) return '';
  const [hStr, mStr] = time.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (h < 0 || h > 23 || m < 0 || m > 59) return '';
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}
