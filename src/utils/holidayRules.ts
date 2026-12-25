import type {
  BsDate,
  DayAccentKind,
  DayOffClassification,
  Holiday,
  HolidayRulePreferences,
  WeeklyHolidayProfile,
} from '../types/calendar';

/**
 * Nepal Government decision effective date for the two-day weekend
 * (Saturday + Sunday) for government offices, public bodies, and
 * educational institutions: Chaitra 23, 2082 BS (April 6, 2026 AD).
 *
 * Kept decoupled from UI components so future government notices can
 * update this policy in one place.
 */
export const NEPAL_SUNDAY_GOV_HOLIDAY_EFFECTIVE_BS: BsDate = {
  year: 2082,
  month: 12,
  day: 23,
};

export const WEEKLY_HOLIDAY_PROFILES: Array<{
  id: WeeklyHolidayProfile;
  title: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'government',
    title: 'Government, Public Bodies & Schools',
    shortLabel: 'Govt / Schools',
    description:
      'Saturday general off + Sunday weekly off effective Chaitra 23, 2082 BS (Apr 6, 2026). Does not apply universally to private offices.',
  },
  {
    id: 'standard',
    title: 'Saturday Only (Private / Standard)',
    shortLabel: 'Saturday Only',
    description:
      'Marks only Saturday as a general weekly holiday. Recommended for private businesses operating Sunday–Friday.',
  },
  {
    id: 'custom',
    title: 'Custom Workplace Schedule',
    shortLabel: 'Custom',
    description: 'Choose manually whether Saturday and/or Sunday are weekly days off for your schedule.',
  },
];

export const DEFAULT_HOLIDAY_RULE_PREFS: HolidayRulePreferences = {
  weeklyProfile: 'government',
  customSaturdayOff: true,
  customSundayOff: false,
  showRegionalHolidays: true,
};

export function compareBsDates(a: BsDate, b: BsDate): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

/**
 * Checks whether a BS date falls on or after Chaitra 23, 2082 BS,
 * when Nepal's government/public/education Sunday holiday rule took effect.
 */
export function isSundayGovPolicyActiveOn(bs: BsDate): boolean {
  return compareBsDates(bs, NEPAL_SUNDAY_GOV_HOLIDAY_EFFECTIVE_BS) >= 0;
}

export function isRegionalLikeHoliday(h: Holiday): boolean {
  return (
    h.category === 'Regional' ||
    h.category === 'Optional' ||
    h.scope === 'kathmandu-valley' ||
    h.scope === 'hills' ||
    h.scope === 'terai' ||
    h.scope === 'community'
  );
}

export function isPersonalHoliday(h: Holiday): boolean {
  return h.category === 'Personal' || h.scope === 'personal';
}

export function getHolidayCategoryLabel(h: Holiday): string {
  if (h.category === 'Public') {
    if (h.scope === 'hills') return 'Regional · Hills';
    if (h.scope === 'terai') return 'Regional · Terai';
    if (h.scope === 'community') return 'Community Public';
    return 'National Public';
  }
  if (h.category === 'Regional' || h.category === 'Optional') {
    if (h.scope === 'kathmandu-valley') return 'Regional · Valley';
    return 'Regional / Optional';
  }
  if (h.category === 'Personal') return 'Personal';
  return 'Cultural';
}

export function resolveDayOffClassification(
  bs: BsDate,
  weekdayIndex: number,
  holidays: Holiday[],
  rules: HolidayRulePreferences,
): DayOffClassification {
  const isSat = weekdayIndex === 6;
  const isSun = weekdayIndex === 0;
  const isSundayRuleEligible = isSun && isSundayGovPolicyActiveOn(bs);

  const isSaturdayOff =
    isSat &&
    (rules.weeklyProfile === 'custom' ? rules.customSaturdayOff : true);

  const isSundayGovOff =
    isSun &&
    (rules.weeklyProfile === 'government'
      ? isSundayGovPolicyActiveOn(bs)
      : rules.weeklyProfile === 'custom'
        ? rules.customSundayOff
        : false);

  const isNationalHoliday = holidays.some(
    (h) => h.category === 'Public' && (!h.scope || h.scope === 'national'),
  );
  const isRegionalHoliday = holidays.some(
    (h) =>
      isRegionalLikeHoliday(h) ||
      (h.category === 'Public' &&
        h.scope !== undefined &&
        h.scope !== 'national'),
  );
  const isPersonal = holidays.some(isPersonalHoliday);
  const isCulturalObservance = holidays.some((h) => h.category === 'Cultural');

  const isDayOff =
    isNationalHoliday ||
    isSaturdayOff ||
    isSundayGovOff ||
    isPersonal;

  let accentKind: DayAccentKind = 'none';
  let shortLabel: string | null = null;
  let reasonText: string | null = null;

  if (isNationalHoliday) {
    accentKind = 'national';
    shortLabel = 'DAY OFF';
    reasonText = 'National public holiday';
  } else if (isPersonal) {
    accentKind = 'personal';
    shortLabel = 'PERSONAL';
    reasonText = 'Personal holiday';
  } else if (isSaturdayOff) {
    accentKind = 'weekly-sat';
    shortLabel = 'DAY OFF';
    reasonText = 'General weekly holiday (Saturday)';
  } else if (isSundayGovOff) {
    accentKind = 'weekly-sun';
    shortLabel = rules.weeklyProfile === 'government' ? 'GOV OFF' : 'DAY OFF';
    reasonText =
      rules.weeklyProfile === 'government'
        ? 'Weekly off for govt offices, public bodies & schools'
        : 'Custom weekly off (Sunday)';
  } else if (isRegionalHoliday && rules.showRegionalHolidays) {
    accentKind = 'regional';
    shortLabel = 'REGIONAL';
    reasonText = 'Regional, district, or community holiday';
  } else if (isCulturalObservance) {
    accentKind = 'cultural';
    shortLabel = null;
    reasonText = 'Cultural observance';
  }

  return {
    isSaturdayOff,
    isSundayGovOff,
    isSundayRuleEligible,
    isNationalHoliday,
    isRegionalHoliday,
    isCulturalObservance,
    isPersonalHoliday: isPersonal,
    isDayOff,
    accentKind,
    shortLabel,
    reasonText,
  };
}

export interface YearHolidayTimelineInfo {
  pastIds: Set<string>;
  nextUpcomingId: string | null;
}

export function classifyYearHolidaysTimeline(
  holidays: Holiday[],
  todayBs: BsDate,
): YearHolidayTimelineInfo {
  const pastIds = new Set<string>();
  let nextUpcomingId: string | null = null;
  let nextUpcomingDate: BsDate | null = null;

  for (const h of holidays) {
    const holidayDate: BsDate = {
      year: h.bsYear,
      month: h.bsMonth,
      day: h.bsDay,
    };
    if (compareBsDates(holidayDate, todayBs) < 0) {
      pastIds.add(h.id);
    } else if (nextUpcomingDate === null || compareBsDates(holidayDate, nextUpcomingDate) < 0) {
      nextUpcomingDate = holidayDate;
      nextUpcomingId = h.id;
    }
  }

  return { pastIds, nextUpcomingId };
}

