import type { AdDate, Birthday, BsDate, CustomReminder, Holiday } from '../types/calendar';
import { computeTurningAge, resolveBsBirthdayInYear } from './birthdays';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  addAdDays,
  adToBs,
  bsToAd,
  daysInBsMonth,
  diffAdDays,
  formatAdDateShort,
  getBsMonthName,
  isValidBsDate,
  shiftBsMonth,
} from './bsCalendar';
import { resolveNextReminderOccurrence } from './reminders';

export const BIRTHDAY_REMINDER_HOUR_NPT = 8;
export const BIRTHDAY_REMINDER_MINUTE_NPT = 0;
export const HOLIDAY_REMINDER_HOUR_NPT = 8;
export const HOLIDAY_REMINDER_MINUTE_NPT = 0;
export const HOLIDAY_LOOKAHEAD_DAYS = 90;
export const MAX_SCHEDULED_HOLIDAY_NOTIFICATIONS = 30;
export const MAX_REMINDER_ADVANCE_DAYS = 60;

// Nepal Standard Time (Asia/Kathmandu) is strictly UTC+05:45 year-round (no DST).
const NPT_OFFSET_MINUTES = 5 * 60 + 45;
const MAX_NOTIFICATION_ID = 1_000_000_000;
const HOLIDAY_NOTIFICATION_ID_OFFSET = 2_000_000_000;
const MAX_HOLIDAY_NOTIFICATION_IDS = 99_999_999;

export type ManagedNotificationType =
  | 'bs-birthday-reminder'
  | 'holiday-reminder'
  | 'smart-reminder';

export interface NotificationNavigationTarget {
  type: ManagedNotificationType;
  bsDate: BsDate;
  birthdayId?: string;
  holidayId?: string;
  reminderId?: string;
}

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

export interface HolidayNotificationPlan {
  id: number;
  holidayId: string;
  title: string;
  body: string;
  scheduleAt: Date;
  bsDate: BsDate;
  adDate: AdDate;
  daysUntil: number;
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

function hashPositiveInt(seed: string, modulus: number = MAX_NOTIFICATION_ID): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % modulus) + 1;
}

/**
 * Deterministic positive 32-bit integer ID required by Android LocalNotifications.
 * Ranges are strictly disjoint so editing/resaving never duplicates or collides:
 * - Birthdays: 1 .. 1,000,000,000
 * - Smart reminders: 1,000,000,001 .. 2,000,000,000
 * - Holidays: 2,000,000,001 .. 2,099,999,999
 * - Test notification: 2,100,000,001 (in nativeNotifications.ts)
 */
export function birthdayNotificationId(birthdayId: string): number {
  return hashPositiveInt(`bday::${birthdayId}`);
}

export function reminderNotificationId(reminderId: string): number {
  return MAX_NOTIFICATION_ID + hashPositiveInt(`rem::${reminderId}`);
}

export function holidayNotificationId(holidayId: string): number {
  return HOLIDAY_NOTIFICATION_ID_OFFSET + hashPositiveInt(`hol::${holidayId}`, MAX_HOLIDAY_NOTIFICATION_IDS);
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

  if (scheduleAt.getTime() <= now.getTime() && targetYear < BS_MAX_YEAR) {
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
 * Builds a single local notification payload for a Nepal public, regional, or custom holiday
 * at 8:00 AM NPT on the holiday date.
 */
export function buildHolidayNotificationPlan(
  holiday: Holiday,
  todayAd: AdDate,
  now: Date = new Date(),
): HolidayNotificationPlan {
  const id = holidayNotificationId(holiday.id);
  const maxDay = daysInBsMonth(holiday.bsYear, holiday.bsMonth);
  const bsDate: BsDate = {
    year: holiday.bsYear,
    month: holiday.bsMonth,
    day: Math.min(Math.max(1, holiday.bsDay), maxDay),
  };

  if (!isValidBsDate(bsDate)) {
    return {
      id,
      holidayId: holiday.id,
      title: holiday.titleEn,
      body: '',
      scheduleAt: new Date(0),
      bsDate,
      adDate: todayAd,
      daysUntil: -1,
      isPastSkipped: true,
    };
  }

  const adDate = bsToAd(bsDate);
  const scheduleAt = getKathmanduMorningUtcDate(
    adDate,
    HOLIDAY_REMINDER_HOUR_NPT,
    HOLIDAY_REMINDER_MINUTE_NPT,
  );
  const daysUntil = diffAdDays(todayAd, adDate);
  const isPastSkipped = scheduleAt.getTime() <= now.getTime();

  const bsLabel = `${bsDate.day} ${getBsMonthName(bsDate.month, 'en')} ${bsDate.year} BS`;
  const adLabel = `${formatAdDateShort(adDate)}, ${adDate.year}`;
  const kindLabel = holiday.isCustom
    ? 'Personal Holiday'
    : holiday.category === 'Public'
      ? 'Public Holiday'
      : holiday.category === 'Regional'
        ? 'Regional Holiday'
        : holiday.category;
  const bodyParts = [kindLabel, `${bsLabel} (${adLabel})`];
  if (holiday.description?.trim()) {
    bodyParts.push(holiday.description.trim());
  }

  return {
    id,
    holidayId: holiday.id,
    title: `Holiday Today: ${holiday.titleEn}`,
    body: bodyParts.join(' · '),
    scheduleAt,
    bsDate,
    adDate,
    daysUntil,
    isPastSkipped,
  };
}

/**
 * Selects eligible upcoming holidays within a bounded lookahead window so Android's
 * AlarmManager queue stays compact and well below OS alarm limits.
 */
export function buildUpcomingHolidayNotificationPlans(
  holidays: Holiday[],
  todayAd: AdDate,
  now: Date = new Date(),
  options: {
    showRegionalHolidays?: boolean;
    lookaheadDays?: number;
    maxCount?: number;
  } = {},
): HolidayNotificationPlan[] {
  const {
    showRegionalHolidays = true,
    lookaheadDays = HOLIDAY_LOOKAHEAD_DAYS,
    maxCount = MAX_SCHEDULED_HOLIDAY_NOTIFICATIONS,
  } = options;

  const seenIds = new Set<string>();
  const plans: HolidayNotificationPlan[] = [];

  for (const holiday of holidays) {
    if (!holiday.id || seenIds.has(holiday.id)) continue;
    const isEligible =
      Boolean(holiday.isCustom) ||
      holiday.category === 'Public' ||
      (showRegionalHolidays && holiday.category === 'Regional');
    if (!isEligible) continue;

    seenIds.add(holiday.id);
    const plan = buildHolidayNotificationPlan(holiday, todayAd, now);
    if (plan.isPastSkipped) continue;
    if (plan.daysUntil > lookaheadDays) continue;
    plans.push(plan);
  }

  return plans
    .sort((a, b) => a.scheduleAt.getTime() - b.scheduleAt.getTime() || a.holidayId.localeCompare(b.holidayId))
    .slice(0, maxCount);
}

function advanceRecurringOccurrence(
  reminder: CustomReminder,
  currentBs: BsDate,
  currentAd: AdDate,
): { occurrenceBs: BsDate; occurrenceAd: AdDate } | null {
  const repeat = reminder.repeat ?? 'none';

  if (repeat === 'daily') {
    const nextAd = addAdDays(currentAd, 1);
    try {
      return { occurrenceBs: adToBs(nextAd), occurrenceAd: nextAd };
    } catch {
      return null;
    }
  }

  if (repeat === 'weekly') {
    const nextAd = addAdDays(currentAd, 7);
    try {
      return { occurrenceBs: adToBs(nextAd), occurrenceAd: nextAd };
    } catch {
      return null;
    }
  }

  if (repeat === 'monthly') {
    const shifted = shiftBsMonth(currentBs.year, currentBs.month, 1);
    if (shifted.year > BS_MAX_YEAR || shifted.year < BS_MIN_YEAR) return null;
    const clampedDay = Math.min(reminder.bsDay, daysInBsMonth(shifted.year, shifted.month));
    const nextBs: BsDate = { year: shifted.year, month: shifted.month, day: clampedDay };
    if (!isValidBsDate(nextBs)) return null;
    return { occurrenceBs: nextBs, occurrenceAd: bsToAd(nextBs) };
  }

  if (repeat === 'yearly') {
    const nextYear = currentBs.year + 1;
    if (nextYear > BS_MAX_YEAR) return null;
    const clampedDay = Math.min(reminder.bsDay, daysInBsMonth(nextYear, reminder.bsMonth));
    const nextBs: BsDate = { year: nextYear, month: reminder.bsMonth, day: clampedDay };
    if (!isValidBsDate(nextBs)) return null;
    return { occurrenceBs: nextBs, occurrenceAd: bsToAd(nextBs) };
  }

  return null;
}

/**
 * Builds the next future local notification payload for a Smart Reminder / Personal Event
 * using Asia/Kathmandu time, advance lead days (0..60), recurrence rollover, and optional active snooze timestamp.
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

  let { occurrenceBs, occurrenceAd } = resolved;
  const snoozeMs = reminder.snoozedUntil ? Date.parse(reminder.snoozedUntil) : NaN;
  const isActiveSnooze = Number.isFinite(snoozeMs) && snoozeMs > now.getTime();

  const leadDays = Math.max(
    0,
    Math.min(MAX_REMINDER_ADVANCE_DAYS, Math.trunc(reminder.advanceDays ?? 0)),
  );
  const { hour, minute } = parseReminderHourMinute(reminder.time);

  let scheduleAt = isActiveSnooze
    ? new Date(snoozeMs)
    : getKathmanduMorningUtcDate(addAdDays(occurrenceAd, -leadDays), hour, minute);

  // If today's trigger time or advance lead window has already passed for a recurring reminder,
  // roll forward to the next upcoming cycle rather than silently skipping it.
  if (!isActiveSnooze && (reminder.repeat ?? 'none') !== 'none') {
    const maxIterations = reminder.repeat === 'daily' ? 120 : reminder.repeat === 'weekly' ? 60 : 16;
    for (let i = 0; i < maxIterations && scheduleAt.getTime() <= now.getTime(); i++) {
      const next = advanceRecurringOccurrence(reminder, occurrenceBs, occurrenceAd);
      if (!next) break;
      occurrenceBs = next.occurrenceBs;
      occurrenceAd = next.occurrenceAd;
      scheduleAt = getKathmanduMorningUtcDate(addAdDays(occurrenceAd, -leadDays), hour, minute);
    }
  }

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

/**
 * Safely extracts navigation target details from a notification's `extra` payload.
 * Returns null if the notification does not carry a valid target BS date.
 */
export function parseNotificationTarget(rawExtra: unknown): NotificationNavigationTarget | null {
  if (!rawExtra || typeof rawExtra !== 'object') return null;
  const extra = rawExtra as Record<string, unknown>;
  const type = extra.type;
  if (
    type !== 'bs-birthday-reminder' &&
    type !== 'holiday-reminder' &&
    type !== 'smart-reminder'
  ) {
    return null;
  }

  const year = Number(extra.bsYear);
  const month = Number(extra.bsMonth);
  const day = Number(extra.bsDay);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    !isValidBsDate({ year, month, day })
  ) {
    return null;
  }

  return {
    type,
    bsDate: { year, month, day },
    birthdayId: typeof extra.birthdayId === 'string' && extra.birthdayId ? extra.birthdayId : undefined,
    holidayId: typeof extra.holidayId === 'string' && extra.holidayId ? extra.holidayId : undefined,
    reminderId: typeof extra.reminderId === 'string' && extra.reminderId ? extra.reminderId : undefined,
  };
}

export interface NotificationTargetPresentation {
  openDate: BsDate;
  openBirthdayProfileId: string | null;
  openMobileSheet: boolean;
  focusDailyAgenda: boolean;
}

/**
 * Resolves how tapping a notification routes the UI across mobile/tablet (< 1024px)
 * and desktop (>= 1024px where the daily agenda panel is visible inline).
 */
export function resolveNotificationTargetPresentation(params: {
  target: NotificationNavigationTarget;
  isDesktopViewport: boolean;
  birthdayExists?: boolean;
}): NotificationTargetPresentation {
  const { target, isDesktopViewport, birthdayExists = false } = params;
  if (target.type === 'bs-birthday-reminder') {
    const profileId = target.birthdayId && birthdayExists ? target.birthdayId : null;
    return {
      openDate: target.bsDate,
      openBirthdayProfileId: profileId,
      openMobileSheet: !profileId && !isDesktopViewport,
      focusDailyAgenda: !profileId && isDesktopViewport,
    };
  }
  return {
    openDate: target.bsDate,
    openBirthdayProfileId: null,
    openMobileSheet: !isDesktopViewport,
    focusDailyAgenda: isDesktopViewport,
  };
}
