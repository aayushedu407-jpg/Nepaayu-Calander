import type {
  CalendarCellData,
  DayOffClassification,
  DigitScript,
  UpcomingReminder,
} from '../types/calendar';
import { computeTurningAge } from './birthdays';
import {
  WEEKDAYS,
  formatAdDateFull,
  formatBsDateFull,
  formatBsIso,
} from './bsCalendar';
import {
  formatNepalSambat,
  formatTithiSummary,
  getPanchangaForDate,
  type PanchangaInfo,
} from './panchanga';
import { formatReminderTime } from './reminders';

export type ShareCardPalette = 'ivory' | 'forest';

export interface ShareDateCardOptions {
  palette: ShareCardPalette;
  script: DigitScript;
  includePanchanga: boolean;
  includeBirthdays: boolean;
  includeReminders: boolean;
}

export interface ShareDateCardInput {
  cell: CalendarCellData;
  status: DayOffClassification;
  reminders: UpcomingReminder[];
  panchanga?: PanchangaInfo;
}

export function buildShareDateFilename(bs: { year: number; month: number; day: number }): string {
  return `nepaayu-${formatBsIso(bs)}.png`;
}

export function buildShareDateText(
  input: ShareDateCardInput,
  options: Pick<
    ShareDateCardOptions,
    'script' | 'includePanchanga' | 'includeBirthdays' | 'includeReminders'
  >,
): string {
  const { cell, status, reminders } = input;
  const { script, includePanchanga, includeBirthdays, includeReminders } = options;
  const panchanga = input.panchanga ?? getPanchangaForDate(cell.ad, cell.bs);
  const weekday = WEEKDAYS[cell.weekdayIndex];

  const bsFull = formatBsDateFull(cell.bs, script);
  const bsAlt = formatBsDateFull(cell.bs, script === 'ne' ? 'en' : 'ne');
  const adFull = formatAdDateFull(cell.ad);

  const lines: string[] = [];
  if (script === 'ne') {
    lines.push(`${bsFull} बि.सं. (${weekday.ne})`);
    lines.push(`${adFull} · ${bsAlt} BS · ${weekday.en}`);
  } else {
    lines.push(`${bsFull} BS (${weekday.en})`);
    lines.push(`${adFull} · ${bsAlt} · ${weekday.ne}`);
  }

  if (status.shortLabel) {
    lines.push(
      status.reasonText
        ? `${status.shortLabel}: ${status.reasonText}`
        : status.shortLabel,
    );
  }

  if (includePanchanga) {
    const tithiLine = formatTithiSummary(panchanga, script);
    const nakshatra = script === 'ne' ? panchanga.nakshatraNe : panchanga.nakshatraEn;
    const ns = formatNepalSambat(panchanga.nepalSambatYear, script);
    lines.push('');
    lines.push(
      script === 'ne'
        ? `पञ्चाङ्ग: ${tithiLine} · ${nakshatra} नक्षत्र · ${ns}`
        : `Panchanga: ${tithiLine} · ${nakshatra} Nakshatra · ${ns}`,
    );
    lines.push(
      script === 'ne'
        ? `सूर्योदय ${panchanga.sunriseNe} · सूर्यास्त ${panchanga.sunsetNe}`
        : `Sunrise ${panchanga.sunriseEn} · Sunset ${panchanga.sunsetEn}`,
    );
  }

  if (cell.holidays.length > 0) {
    lines.push('');
    lines.push(script === 'ne' ? 'पर्व तथा बिदा:' : 'Holidays & Observances:');
    for (const h of cell.holidays) {
      const primary = script === 'ne' && h.titleNe ? h.titleNe : h.titleEn;
      const secondary = script === 'ne' ? h.titleEn : h.titleNe;
      lines.push(secondary && secondary !== primary ? `• ${primary} (${secondary})` : `• ${primary}`);
    }
  }

  if (includeBirthdays && cell.birthdays.length > 0) {
    lines.push('');
    lines.push(script === 'ne' ? 'जन्मदिन:' : 'Birthdays:');
    for (const b of cell.birthdays) {
      const age = computeTurningAge(b.bsBirthYear, cell.bs.year);
      lines.push(age !== null && age > 0 ? `• ${b.name} (Turns ${age})` : `• ${b.name}`);
    }
  }

  if (includeReminders && reminders.length > 0) {
    lines.push('');
    lines.push(script === 'ne' ? 'रिमाइन्डर:' : 'Reminders:');
    for (const r of reminders) {
      const timeText = formatReminderTime(r.time);
      lines.push(timeText ? `• ${r.title} (${timeText})` : `• ${r.title}`);
    }
  }

  lines.push('');
  lines.push('— Nepaayu Calendar');
  return lines.join('\n');
}
