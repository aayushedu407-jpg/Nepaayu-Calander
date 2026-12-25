import { getMergedHolidaysForYear } from '../data/nepalHolidays';
import type {
  AdDate,
  AppPreferences,
  BsDate,
  Holiday,
  UpcomingBirthday,
  UpcomingReminder,
} from '../types/calendar';
import { formatCountdownLabel, formatTurningAgeLabel } from './birthdays';
import {
  BS_MAX_YEAR,
  bsToAd,
  diffAdDays,
  formatAdDateShort,
  formatBsDateFull,
  isValidBsDate,
} from './bsCalendar';
import { isPersonalHoliday, isRegionalLikeHoliday } from './holidayRules';
import { formatReminderTime } from './reminders';

export type DashboardEventKind = 'birthday' | 'holiday' | 'festival' | 'reminder';

export interface DashboardEventItem {
  key: string;
  kind: DashboardEventKind;
  title: string;
  subtitle: string;
  bs: BsDate;
  ad: AdDate;
  daysUntil: number;
  countdownLabel: string;
  isDayOff?: boolean;
  birthday?: UpcomingBirthday;
  holiday?: Holiday;
  reminder?: UpcomingReminder;
}

export interface UpcomingDashboardData {
  today: DashboardEventItem[];
  tomorrow: DashboardEventItem[];
  next7Days: DashboardEventItem[];
  allUpcoming: DashboardEventItem[];
}

export function buildUpcomingDashboard(params: {
  todayBs: BsDate;
  todayAd: AdDate;
  customHolidays: Holiday[];
  upcomingBirthdays: UpcomingBirthday[];
  upcomingReminders: UpcomingReminder[];
  preferences: AppPreferences;
  horizonDays?: number;
}): UpcomingDashboardData {
  const {
    todayBs,
    todayAd,
    customHolidays,
    upcomingBirthdays,
    upcomingReminders,
    preferences,
    horizonDays = 7,
  } = params;

  const items: DashboardEventItem[] = [];
  const seenKeys = new Set<string>();
  const script = preferences.digitScript;

  const pushUnique = (item: DashboardEventItem) => {
    if (seenKeys.has(item.key)) return;
    seenKeys.add(item.key);
    items.push(item);
  };

  if (preferences.dashboardShowBirthdays) {
    for (const b of upcomingBirthdays) {
      if (b.daysUntil < 0 || b.daysUntil > horizonDays) continue;
      const turning = formatTurningAgeLabel(b.turningAge, script);
      const agePart = turning ? ` · ${turning}` : '';
      pushUnique({
        key: `bday::${b.id}::${b.nextBs.year}-${b.nextBs.month}-${b.nextBs.day}`,
        kind: 'birthday',
        title: b.name,
        subtitle: `${script === 'ne' ? 'जन्मदिन' : 'Birthday'}${agePart}`,
        bs: b.nextBs,
        ad: b.nextAd,
        daysUntil: b.daysUntil,
        countdownLabel: formatCountdownLabel(b.daysUntil, script),
        birthday: b,
      });
    }
  }

  if (preferences.dashboardShowHolidays) {
    const yearsToCheck = [todayBs.year];
    if (todayBs.month === 12 && todayBs.year < BS_MAX_YEAR) {
      yearsToCheck.push(todayBs.year + 1);
    }
    const mergedHolidays = yearsToCheck.flatMap((yr) => getMergedHolidaysForYear(yr, customHolidays));
    for (const h of mergedHolidays) {
      const bs: BsDate = { year: h.bsYear, month: h.bsMonth, day: h.bsDay };
      if (!isValidBsDate(bs)) continue;
      if (
        !preferences.showRegionalHolidays &&
        (isRegionalLikeHoliday(h) || (h.category === 'Public' && h.scope && h.scope !== 'national'))
      ) {
        continue;
      }
      const ad = bsToAd(bs);
      const daysUntil = diffAdDays(todayAd, ad);
      if (daysUntil < 0 || daysUntil > horizonDays) continue;
      const isPublicDayOff =
        (h.category === 'Public' && (!h.scope || h.scope === 'national')) || isPersonalHoliday(h);
      const kind: DashboardEventKind = isPublicDayOff ? 'holiday' : 'festival';
      const title = script === 'ne' && h.titleNe ? h.titleNe : h.titleEn;
      pushUnique({
        key: `hol::${h.id}::${h.bsYear}-${h.bsMonth}-${h.bsDay}`,
        kind,
        title,
        subtitle:
          kind === 'holiday'
            ? isPersonalHoliday(h)
              ? script === 'ne'
                ? 'व्यक्तिगत बिदा'
                : 'Personal Holiday'
              : script === 'ne'
                ? 'सार्वजनिक बिदा'
                : 'Government / Public Holiday'
            : script === 'ne'
              ? `${h.category} पर्व`
              : `${h.category} Festival`,
        bs,
        ad,
        daysUntil,
        countdownLabel: formatCountdownLabel(daysUntil, script),
        isDayOff: isPublicDayOff,
        holiday: h,
      });
    }
  }

  if (preferences.dashboardShowReminders) {
    for (const r of upcomingReminders) {
      if (r.isCompleted) continue;
      if (r.daysUntil < 0 || r.daysUntil > horizonDays) continue;
      const timePart = formatReminderTime(r.time, script);
      const detailParts = [timePart, r.location?.trim()].filter(Boolean);
      pushUnique({
        key: `rem::${r.id}::${r.occurrenceBs.year}-${r.occurrenceBs.month}-${r.occurrenceBs.day}`,
        kind: 'reminder',
        title: r.title,
        subtitle:
          detailParts.length > 0
            ? detailParts.join(' · ')
            : script === 'ne'
              ? 'व्यक्तिगत रिमाइन्डर'
              : 'Personal Reminder',
        bs: r.occurrenceBs,
        ad: r.ad,
        daysUntil: r.daysUntil,
        countdownLabel: formatCountdownLabel(r.daysUntil, script),
        reminder: r,
      });
    }
  }

  const kindPriority: Record<DashboardEventKind, number> = {
    holiday: 0,
    birthday: 1,
    reminder: 2,
    festival: 3,
  };

  items.sort((a, b) => {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
    const pDiff = kindPriority[a.kind] - kindPriority[b.kind];
    if (pDiff !== 0) return pDiff;
    return a.title.localeCompare(b.title);
  });

  return {
    today: items.filter((i) => i.daysUntil === 0),
    tomorrow: items.filter((i) => i.daysUntil === 1),
    next7Days: items.filter((i) => i.daysUntil >= 2 && i.daysUntil <= horizonDays),
    allUpcoming: items,
  };
}

export function formatDashboardDateLine(
  item: { bs: BsDate; ad: AdDate },
  script: 'ne' | 'en',
  displayMode: AppPreferences['dateDisplayMode'],
): string {
  const bsText = formatBsDateFull(item.bs, script);
  const adText = formatAdDateShort(item.ad);
  if (displayMode === 'bs-only') return bsText;
  if (displayMode === 'ad-only') return `${adText}, ${item.ad.year}`;
  return `${bsText} · ${adText}`;
}
