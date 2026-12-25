import type { UpcomingBirthday } from '../types/calendar';
import { addAdDays, getBsMonthName, pad2 } from './bsCalendar';

function formatIcsDate(year: number, month: number, day: number): string {
  return `${year}${pad2(month)}${pad2(day)}`;
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatIcsTimestamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

/**
 * Formats an RFC 5545 VALARM TRIGGER duration for a 9:00 AM alert N days before an all-day event.
 */
export function formatIcsAlarmTrigger(remindDaysBefore: number): string {
  const days = Math.max(0, Math.trunc(remindDaysBefore));
  if (days === 0) return 'PT9H';
  if (days === 1) return '-PT15H';
  return `-P${days - 1}DT15H`;
}

/**
 * Generates an RFC 5545 compliant .ics calendar reminder for the upcoming AD date of a BS birthday.
 */
export function buildBirthdayIcs(birthday: UpcomingBirthday, now: Date = new Date()): string {
  const dtStart = formatIcsDate(birthday.nextAd.year, birthday.nextAd.month, birthday.nextAd.day);
  const nextDay = addAdDays(birthday.nextAd, 1);
  const dtEnd = formatIcsDate(nextDay.year, nextDay.month, nextDay.day);

  const bsMonthEn = getBsMonthName(birthday.bsMonth, 'en');
  const clampedNote = birthday.wasClamped
    ? ` (adjusted from day ${birthday.bsDay} to ${birthday.nextBs.day} for ${birthday.nextBs.year} BS)`
    : '';

  const summary =
    birthday.turningAge !== null && birthday.turningAge > 0
      ? `${birthday.name}'s Birthday (Turning ${birthday.turningAge})`
      : `${birthday.name}'s Birthday`;

  const descriptionLines = [
    birthday.bsBirthYear
      ? `BS Birth Date: ${birthday.bsDay} ${bsMonthEn} ${birthday.bsBirthYear} BS`
      : `BS Birthday Date: ${birthday.bsDay} ${bsMonthEn}`,
    `Celebration Date: ${birthday.nextBs.day} ${bsMonthEn} ${birthday.nextBs.year} BS${clampedNote}`,
  ];
  if (birthday.note?.trim()) {
    descriptionLines.push(`Note: ${birthday.note.trim()}`);
  }

  const trigger = formatIcsAlarmTrigger(birthday.remindDaysBefore);

  const uid = `bs-birthday-${birthday.id}-${birthday.nextBs.year}@nepali-patro.local`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nepaayu Calendar//BS Birthday Reminder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(uid)}`,
    `DTSTAMP:${formatIcsTimestamp(now)}`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(descriptionLines.join('\n'))}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Reminder: ${summary}`)}`,
    `TRIGGER:${trigger}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

export function downloadBirthdayIcs(birthday: UpcomingBirthday): void {
  const icsContent = buildBirthdayIcs(birthday);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const slug = birthday.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'birthday';
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${slug}-${birthday.nextBs.year}-bs.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
