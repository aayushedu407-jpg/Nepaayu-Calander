import type { AdDate, Birthday, BsDate } from '../types/calendar';
import { resolveBsBirthdayInYear } from './birthdays';
import { BS_MAX_YEAR, addAdDays, bsToAd, formatAdDateShort, getBsMonthName } from './bsCalendar';

export const BIRTHDAY_REMINDER_HOUR_NPT = 8;
export const BIRTHDAY_REMINDER_MINUTE_NPT = 0;

// Nepal Standard Time (Asia/Kathmandu) is strictly UTC+05:45 year-round (no DST).
const NPT_OFFSET_MINUTES = 5 * 60 + 45;
const MAX_NOTIFICATION_ID = 2_000_000_000;

export interface BirthdayNotificationPlan {
  id: number;
  birthdayId: string;
  title: string;
  body: string;
  scheduleAt: Date;
  reminderAd: AdDate;
  nextBs: BsDate;
  nextAd: AdDate;
  turningAge: number;
  wasClamped: boolean;
  isPastSkipped: boolean;
}

/**
 * Deterministic positive 32-bit integer ID required by Android LocalNotifications.
 */
export function birthdayNotificationId(birthdayId: string): number {
  let hash = 2166136261; // FNV-1a offset basis
  for (let i = 0; i < birthdayId.length; i++) {
    hash ^= birthdayId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const positive = hash >>> 0;
  return (positive % MAX_NOTIFICATION_ID) + 1;
}

/**
 * Converts a local wall-clock time in Asia/Kathmandu (UTC+05:45) on a given AD date
 * to its exact UTC Date instance.
 * Example: 08:00 NPT -> 02:15 UTC on the same calendar date.
 */
export function getKathmanduMorningUtcDate(
  ad: AdDate,
  hour: number = BIRTHDAY_REMINDER_HOUR_NPT,
  minute: number = BIRTHDAY_REMINDER_MINUTE_NPT,
): Date {
  const utcMs = Date.UTC(ad.year, ad.month - 1, ad.day, hour, minute, 0, 0) - NPT_OFFSET_MINUTES * 60_000;
  return new Date(utcMs);
}

/**
 * Builds the next future local notification payload for a BS birthday at 8:00 AM NPT
 * on its reminder day (upcoming AD date minus remindDaysBefore).
 * If this BS year's 8:00 AM NPT reminder timestamp has already passed, advances to
 * the next BS year (with day-32 clamping).
 */
export function buildBirthdayNotificationPlan(
  birthday: Birthday,
  todayBs: BsDate,
  now: Date = new Date(),
): BirthdayNotificationPlan {
  const id = birthdayNotificationId(birthday.id);
  let targetYear = todayBs.year;
  let resolved = resolveBsBirthdayInYear(birthday.bsMonth, birthday.bsDay, targetYear);
  let nextAd = bsToAd(resolved.bs);
  let reminderAd = addAdDays(nextAd, -birthday.remindDaysBefore);
  let scheduleAt = getKathmanduMorningUtcDate(
    reminderAd,
    BIRTHDAY_REMINDER_HOUR_NPT,
    BIRTHDAY_REMINDER_MINUTE_NPT,
  );

  if (scheduleAt.getTime() <= now.getTime()) {
    if (targetYear < BS_MAX_YEAR) {
      targetYear += 1;
      resolved = resolveBsBirthdayInYear(birthday.bsMonth, birthday.bsDay, targetYear);
      nextAd = bsToAd(resolved.bs);
      reminderAd = addAdDays(nextAd, -birthday.remindDaysBefore);
      scheduleAt = getKathmanduMorningUtcDate(
        reminderAd,
        BIRTHDAY_REMINDER_HOUR_NPT,
        BIRTHDAY_REMINDER_MINUTE_NPT,
      );
    }
  }

  const isPastSkipped = scheduleAt.getTime() <= now.getTime();
  const turningAge = Math.max(0, resolved.bs.year - birthday.bsBirthYear);
  const lead = birthday.remindDaysBefore;
  const title =
    lead === 0
      ? `BS Birthday Today: ${birthday.name}`
      : `Upcoming Birthday: ${birthday.name} (in ${lead} ${lead === 1 ? 'day' : 'days'})`;

  const bsLabel = `${resolved.bs.day} ${getBsMonthName(resolved.bs.month, 'en')} ${resolved.bs.year} BS`;
  const adLabel = `${formatAdDateShort(nextAd)}, ${nextAd.year}`;
  const parts = [`${bsLabel} (${adLabel})`];
  if (turningAge > 0) parts.push(`Turning ${turningAge}`);
  if (resolved.wasClamped) parts.push(`adjusted from day ${birthday.bsDay}`);
  let body = parts.join(' · ');
  if (birthday.note?.trim()) {
    body = `${body} — ${birthday.note.trim()}`;
  }

  return {
    id,
    birthdayId: birthday.id,
    title,
    body,
    scheduleAt,
    reminderAd,
    nextBs: resolved.bs,
    nextAd,
    turningAge,
    wasClamped: resolved.wasClamped,
    isPastSkipped,
  };
}
