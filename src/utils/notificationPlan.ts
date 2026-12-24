import type { AdDate, Birthday, BsDate, CustomReminder } from '../types/calendar';
import { computeTurningAge, resolveBsBirthdayInYear } from './birthdays';
import { BS_MAX_YEAR, addAdDays, bsToAd, formatAdDateShort, getBsMonthName } from './bsCalendar';
import { resolveNextReminderOccurrence } from './reminders';

export const BIRTHDAY_REMINDER_HOUR_NPT = 8;
export const BIRTHDAY_REMINDER_MINUTE_NPT = 0;

// Nepal Standard Time (Asia/Kathmandu) is strictly UTC+05:45 year-round (no DST).
const NPT_OFFSET_MINUTES = 5 * 60 + 45;
const MAX_NOTIFICATION_ID = 1_000_000_000;

export interface BirthdayNotificationPlan {
  id: number;
  birthdayId: string;
  title: string;
  body: string;
  scheduleAt: Date;
  reminderAd: AdDate;
  nextBs: BsDate;
  nextAd: AdDate;
  turningAge: number | null;
  wasClamped: boolean;
  isPastSkipped: boolean;
}

export interface CustomReminderNotificationPlan {
  id: number;
  reminderId: string;
  title: string;
  body: string;
  scheduleAt: Date;
  occurrenceBs: BsDate;
  occurrenceAd: AdDate;
  isSnooze: boolean;
  isPastSkipped: boolean;
}

function hashPositiveInt(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % MAX_NOTIFICATION_ID) + 1;
}

/**
 * Deterministic positive 32-bit integer ID required by Android LocalNotifications (birthdays: 1..1B).
 */
export function birthdayNotificationId(birthdayId: string): number {
  return hashPositiveInt(`bday::${birthdayId}`);
}

/**
 * Deterministic positive 32-bit integer ID for smart reminders (1B+1..2B, collision-free with birthdays).
 */
export function reminderNotificationId(reminderId: string): number {
  return MAX_NOTIFICATION_ID + hashPositiveInt(`rem::${reminderId}`);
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
  const utcMs =
    Date.UTC(ad.year, ad.month - 1, ad.day, hour, minute, 0, 0) - NPT_OFFSET_MINUTES * 60_000;
  return new Date(utcMs);
}

/** Parse "HH:mm" safely into { hour, minute }, defaulting to 08:00 NPT. */
export function parseReminderHourMinute(time?: string): { hour: number; minute: number } {
  if (!time || !/^\d{2}:\d{2}$/.test(time)) {
    return { hour: BIRTHDAY_REMINDER_HOUR_NPT, minute: BIRTHDAY_REMINDER_MINUTE_NPT };
  }
  const [hStr, mStr] = time.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return { hour: BIRTHDAY_REMINDER_HOUR_NPT, minute: BIRTHDAY_REMINDER_MINUTE_NPT };
  }
  return { hour: h, minute: m };
}

/**
 * Builds the next future local notification payload for a BS birthday at 8:00 AM NPT
 * on its reminder day (upcoming AD date minus remindDaysBefore).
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
  const turningAge = computeTurningAge(birthday.bsBirthYear, resolved.bs.year);
  const lead = birthday.remindDaysBefore;
  const title =
    lead === 0
      ? `BS Birthday Today: ${birthday.name}`
      : `Upcoming Birthday: ${birthday.name} (in ${lead} ${lead === 1 ? 'day' : 'days'})`;

  const bsLabel = `${resolved.bs.day} ${getBsMonthName(resolved.bs.month, 'en')} ${resolved.bs.year} BS`;
  const adLabel = `${formatAdDateShort(nextAd)}, ${nextAd.year}`;
  const parts = [`${bsLabel} (${adLabel})`];
  if (turningAge !== null && turningAge > 0) parts.push(`Turning ${turningAge}`);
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

/**
 * Builds the next future local notification payload for a Smart Reminder / Personal Event
 * using Asia/Kathmandu time, advance lead days, recurrence, and optional active snooze timestamp.
 */
export function buildReminderNotificationPlan(
  reminder: CustomReminder,
  todayAd: AdDate,
  now: Date = new Date(),
): CustomReminderNotificationPlan {
  const id = reminderNotificationId(reminder.id);
  const resolved = resolveNextReminderOccurrence(reminder, todayAd);
  if (!resolved || reminder.completedAt) {
    return {
      id,
      reminderId: reminder.id,
      title: reminder.title,
      body: '',
      scheduleAt: new Date(0),
      occurrenceBs: { year: reminder.bsYear, month: reminder.bsMonth, day: reminder.bsDay },
      occurrenceAd: todayAd,
      isSnooze: false,
      isPastSkipped: true,
    };
  }

  const { occurrenceBs, occurrenceAd } = resolved;
  const snoozeMs = reminder.snoozedUntil ? Date.parse(reminder.snoozedUntil) : NaN;
  const isActiveSnooze = Number.isFinite(snoozeMs) && snoozeMs > now.getTime();

  const leadDays = Math.max(0, Math.min(30, Math.trunc(reminder.advanceDays ?? 0)));
  const { hour, minute } = parseReminderHourMinute(reminder.time);

  const scheduleAt = isActiveSnooze
    ? new Date(snoozeMs)
    : getKathmanduMorningUtcDate(addAdDays(occurrenceAd, -leadDays), hour, minute);

  const isPastSkipped = scheduleAt.getTime() <= now.getTime();
  const bsLabel = `${occurrenceBs.day} ${getBsMonthName(occurrenceBs.month, 'en')} ${occurrenceBs.year} BS`;
  const adLabel = `${formatAdDateShort(occurrenceAd)}, ${occurrenceAd.year}`;
  const title = isActiveSnooze
    ? `Snoozed: ${reminder.title}`
    : leadDays > 0
      ? `Upcoming Reminder: ${reminder.title} (in ${leadDays} ${leadDays === 1 ? 'day' : 'days'})`
      : reminder.title;

  const bodyParts = [`${bsLabel} (${adLabel})`];
  if (reminder.location?.trim()) bodyParts.push(reminder.location.trim());
  if (reminder.note?.trim()) bodyParts.push(reminder.note.trim());

  return {
    id,
    reminderId: reminder.id,
    title,
    body: bodyParts.join(' · '),
    scheduleAt,
    occurrenceBs,
    occurrenceAd,
    isSnooze: isActiveSnooze,
    isPastSkipped,
  };
}
