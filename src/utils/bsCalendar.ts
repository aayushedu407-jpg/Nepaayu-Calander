import type { AdDate, BsDate, CalendarCellData, Holiday, KathmanduDateTime, UpcomingBirthday, WeekStartDay } from '../types/calendar';

export const BS_MIN_YEAR = 1970;
export const BS_MAX_YEAR = 2100;

/**
 * Verified epoch: 1970-01-01 BS === 1913-04-13 AD (Sunday)
 * Anchored in UTC midnight so conversions never drift across local timezones.
 * Years 1975-2099 match @remotemerge/nepali-date-converter exactly.
 * Years 1970-1974 (1826 total days before 1975-01-01 = 1918-04-13) and 2100
 * extend coverage seamlessly to the full 1970 BS - 2100 BS range.
 */
const P_1975 = [31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30] as const;
const P_1976 = [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31] as const;
const P_1977 = [30, 32, 31, 32, 31, 31, 29, 30, 30, 29, 29, 31] as const;
const P_1978 = [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30] as const;
const P_1981 = [31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 29, 31] as const;
const P_1985 = [31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30] as const;
const P_1987 = [31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30] as const;
const P_1989 = [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30] as const;
const P_1991 = [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30] as const;
const P_1992 = [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31] as const;
const P_1998 = [31, 31, 32, 31, 32, 30, 30, 29, 30, 29, 30, 30] as const;
const P_2000 = [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31] as const;
const P_2062 = [30, 32, 31, 32, 31, 31, 29, 30, 29, 30, 29, 31] as const;

export const BS_YEAR_MONTH_DAYS: Record<number, readonly number[]> = {
  // 1970-1974 (1826 days prior to 1975-01-01 BS / 1918-04-13 AD)
  1970: P_1978,
  1971: P_1998,
  1972: P_1976,
  1973: P_2000,
  1974: P_1978,
  // 1975-2099 (matches @remotemerge/nepali-date-converter)
  1975: P_1975,
  1976: P_1976,
  1977: P_1977,
  1978: P_1978,
  1979: P_1975,
  1980: P_1976,
  1981: P_1981,
  1982: P_1978,
  1983: P_1975,
  1984: P_1976,
  1985: P_1985,
  1986: P_1978,
  1987: P_1987,
  1988: P_1976,
  1989: P_1989,
  1990: P_1978,
  1991: P_1991,
  1992: P_1992,
  1993: P_1989,
  1994: P_1978,
  1995: P_1991,
  1996: P_1992,
  1997: P_1978,
  1998: P_1998,
  1999: P_1976,
  2000: P_2000,
  2001: P_1978,
  2002: P_1975,
  2003: P_1976,
  2004: P_2000,
  2005: P_1978,
  2006: P_1975,
  2007: P_1976,
  2008: P_1981,
  2009: P_1978,
  2010: P_1975,
  2011: P_1976,
  2012: P_1985,
  2013: P_1978,
  2014: P_1975,
  2015: P_1976,
  2016: P_1985,
  2017: P_1978,
  2018: P_1987,
  2019: P_1992,
  2020: P_1989,
  2021: P_1978,
  2022: P_1991,
  2023: P_1992,
  2024: P_1989,
  2025: P_1978,
  2026: P_1976,
  2027: P_2000,
  2028: P_1978,
  2029: P_1998,
  2030: P_1976,
  2031: P_2000,
  2032: P_1978,
  2033: P_1975,
  2034: P_1976,
  2035: P_1977,
  2036: P_1978,
  2037: P_1975,
  2038: P_1976,
  2039: P_1985,
  2040: P_1978,
  2041: P_1975,
  2042: P_1976,
  2043: P_1985,
  2044: P_1978,
  2045: P_1987,
  2046: P_1976,
  2047: P_1989,
  2048: P_1978,
  2049: P_1991,
  2050: P_1992,
  2051: P_1989,
  2052: P_1978,
  2053: P_1991,
  2054: P_1992,
  2055: P_1978,
  2056: P_1998,
  2057: P_1976,
  2058: P_2000,
  2059: P_1978,
  2060: P_1975,
  2061: P_1976,
  2062: P_2062,
  2063: P_1978,
  2064: P_1975,
  2065: P_1976,
  2066: P_1981,
  2067: P_1978,
  2068: P_1975,
  2069: P_1976,
  2070: P_1985,
  2071: P_1978,
  2072: P_1987,
  2073: P_1976,
  2074: P_1989,
  2075: P_1978,
  2076: P_1991,
  2077: P_1992,
  2078: P_1989,
  2079: P_1978,
  2080: P_1991,
  2081: P_1992,
  2082: P_1978,
  2083: P_1978,
  2084: P_1976,
  2085: P_2000,
  2086: P_1978,
  2087: P_1975,
  2088: P_1976,
  2089: P_2000,
  2090: P_1978,
  2091: P_1975,
  2092: P_1976,
  2093: P_1981,
  2094: P_1978,
  2095: P_1975,
  2096: P_1976,
  2097: P_1985,
  2098: P_1978,
  2099: P_1975,
  2100: P_1976,
};

export const BS_MONTHS = [
  { index: 1, en: 'Baisakh', ne: 'वैशाख', shortEn: 'Bai' },
  { index: 2, en: 'Jestha', ne: 'जेठ', shortEn: 'Jes' },
  { index: 3, en: 'Asar', ne: 'असार', shortEn: 'Asa' },
  { index: 4, en: 'Shrawan', ne: 'साउन', shortEn: 'Shr' },
  { index: 5, en: 'Bhadra', ne: 'भदौ', shortEn: 'Bha' },
  { index: 6, en: 'Ashwin', ne: 'असोज', shortEn: 'Ash' },
  { index: 7, en: 'Kartik', ne: 'कात्तिक', shortEn: 'Kar' },
  { index: 8, en: 'Mangsir', ne: 'मंसिर', shortEn: 'Man' },
  { index: 9, en: 'Poush', ne: 'पुष', shortEn: 'Pou' },
  { index: 10, en: 'Magh', ne: 'माघ', shortEn: 'Mag' },
  { index: 11, en: 'Falgun', ne: 'फागुन', shortEn: 'Fal' },
  { index: 12, en: 'Chaitra', ne: 'चैत', shortEn: 'Cha' },
] as const;

export const AD_MONTHS = [
  { en: 'January', short: 'Jan' },
  { en: 'February', short: 'Feb' },
  { en: 'March', short: 'Mar' },
  { en: 'April', short: 'Apr' },
  { en: 'May', short: 'May' },
  { en: 'June', short: 'Jun' },
  { en: 'July', short: 'Jul' },
  { en: 'August', short: 'Aug' },
  { en: 'September', short: 'Sep' },
  { en: 'October', short: 'Oct' },
  { en: 'November', short: 'Nov' },
  { en: 'December', short: 'Dec' },
] as const;

export const WEEKDAYS = [
  { index: 0, en: 'Sunday', shortEn: 'Sun', ne: 'आइतबार', shortNe: 'आइत' },
  { index: 1, en: 'Monday', shortEn: 'Mon', ne: 'सोमबार', shortNe: 'सोम' },
  { index: 2, en: 'Tuesday', shortEn: 'Tue', ne: 'मंगलबार', shortNe: 'मंगल' },
  { index: 3, en: 'Wednesday', shortEn: 'Wed', ne: 'बुधबार', shortNe: 'बुध' },
  { index: 4, en: 'Thursday', shortEn: 'Thu', ne: 'बिहीबार', shortNe: 'बिही' },
  { index: 5, en: 'Friday', shortEn: 'Fri', ne: 'शुक्रबार', shortNe: 'शुक्र' },
  { index: 6, en: 'Saturday', shortEn: 'Sat', ne: 'शनिबार', shortNe: 'शनि' },
] as const;

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'] as const;
const MS_PER_DAY = 86_400_000;
const EPOCH_AD_UTC = Date.UTC(1913, 3, 13); // 1970-01-01 BS

// Precomputed cumulative day offsets from 1970-01-01 BS
const YEAR_OFFSETS: Record<number, number> = {};
// Flat O(1) lookup for cumulative day offset at start of each (year, month)
const MONTH_START_OFFSETS = new Int32Array((BS_MAX_YEAR - BS_MIN_YEAR + 1) * 12);
(() => {
  let cumulative = 0;
  for (let year = BS_MIN_YEAR; year <= BS_MAX_YEAR; year++) {
    YEAR_OFFSETS[year] = cumulative;
    const months = BS_YEAR_MONTH_DAYS[year];
    const baseIdx = (year - BS_MIN_YEAR) * 12;
    for (let m = 0; m < 12; m++) {
      MONTH_START_OFFSETS[baseIdx + m] = cumulative;
      cumulative += months[m];
    }
  }
  YEAR_OFFSETS[BS_MAX_YEAR + 1] = cumulative;
})();

export const TOTAL_SUPPORTED_DAYS = YEAR_OFFSETS[BS_MAX_YEAR + 1];

export function toDevanagariDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => DEVANAGARI_DIGITS[Number(digit)]);
}

export function formatDigit(value: string | number, script: 'ne' | 'en'): string {
  return script === 'ne' ? toDevanagariDigits(value) : String(value);
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatBsIso(bs: BsDate): string {
  return `${bs.year}-${pad2(bs.month)}-${pad2(bs.day)}`;
}

export function formatAdIso(ad: AdDate): string {
  return `${ad.year}-${pad2(ad.month)}-${pad2(ad.day)}`;
}

export function isValidBsYear(year: number): boolean {
  return Number.isInteger(year) && year >= BS_MIN_YEAR && year <= BS_MAX_YEAR;
}

export function daysInBsMonth(year: number, month: number): number {
  if (!isValidBsYear(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`BS year/month out of range: ${year}-${month}`);
  }
  return BS_YEAR_MONTH_DAYS[year][month - 1];
}

export function isValidBsDate(bs: BsDate): boolean {
  if (!isValidBsYear(bs.year) || !Number.isInteger(bs.month) || bs.month < 1 || bs.month > 12) {
    return false;
  }
  const maxDay = BS_YEAR_MONTH_DAYS[bs.year][bs.month - 1];
  return Number.isInteger(bs.day) && bs.day >= 1 && bs.day <= maxDay;
}

export function bsToAd(bs: BsDate): AdDate {
  if (!isValidBsDate(bs)) {
    throw new RangeError(`Invalid BS date: ${bs.year}-${bs.month}-${bs.day}`);
  }
  const offset =
    MONTH_START_OFFSETS[(bs.year - BS_MIN_YEAR) * 12 + (bs.month - 1)] + (bs.day - 1);

  const utc = new Date(EPOCH_AD_UTC + offset * MS_PER_DAY);
  return {
    year: utc.getUTCFullYear(),
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
  };
}

export function adToBs(ad: AdDate): BsDate {
  const utcMs = Date.UTC(ad.year, ad.month - 1, ad.day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== ad.year ||
    check.getUTCMonth() !== ad.month - 1 ||
    check.getUTCDate() !== ad.day
  ) {
    throw new RangeError(`Invalid AD date: ${ad.year}-${ad.month}-${ad.day}`);
  }

  const offset = Math.round((utcMs - EPOCH_AD_UTC) / MS_PER_DAY);
  if (offset < 0 || offset >= TOTAL_SUPPORTED_DAYS) {
    throw new RangeError(`AD date out of supported BS range (1970-2100 BS): ${formatAdIso(ad)}`);
  }

  // Binary search over 1970..2100 BS (at most 8 comparisons)
  let lo = BS_MIN_YEAR;
  let hi = BS_MAX_YEAR;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (offset >= YEAR_OFFSETS[mid]) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  const year = lo;

  const baseIdx = (year - BS_MIN_YEAR) * 12;
  // Binary search over the 12 months in this BS year (at most 4 comparisons)
  let mLo = 0;
  let mHi = 11;
  while (mLo < mHi) {
    const mMid = (mLo + mHi + 1) >> 1;
    if (offset >= MONTH_START_OFFSETS[baseIdx + mMid]) {
      mLo = mMid;
    } else {
      mHi = mMid - 1;
    }
  }

  return {
    year,
    month: mLo + 1,
    day: offset - MONTH_START_OFFSETS[baseIdx + mLo] + 1,
  };
}

export function getWeekdayIndex(ad: AdDate): number {
  const dayNum = Math.floor(Date.UTC(ad.year, ad.month - 1, ad.day) / MS_PER_DAY);
  // 1970-01-01 (dayNum 0) was Thursday (4)
  return (((dayNum + 4) % 7) + 7) % 7;
}

export function diffAdDays(from: AdDate, to: AdDate): number {
  const fromMs = Date.UTC(from.year, from.month - 1, from.day);
  const toMs = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

export function addAdDays(ad: AdDate, days: number): AdDate {
  const utc = new Date(Date.UTC(ad.year, ad.month - 1, ad.day) + days * MS_PER_DAY);
  return {
    year: utc.getUTCFullYear(),
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
  };
}

export function getKathmanduDateTime(now: Date = new Date()): KathmanduDateTime {
  // Nepal Standard Time is strictly UTC+05:45 year-round (no DST)
  const ktmMs = now.getTime() + (5 * 60 + 45) * 60_000;
  const ktmDate = new Date(ktmMs);
  const ad: AdDate = {
    year: ktmDate.getUTCFullYear(),
    month: ktmDate.getUTCMonth() + 1,
    day: ktmDate.getUTCDate(),
  };
  const bs = adToBs(ad);
  return {
    ad,
    bs,
    weekdayIndex: ktmDate.getUTCDay(),
    hours: ktmDate.getUTCHours(),
    minutes: ktmDate.getUTCMinutes(),
    seconds: ktmDate.getUTCSeconds(),
    adIso: formatAdIso(ad),
    bsIso: formatBsIso(bs),
  };
}

export function shiftBsMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const totalMonths = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  if (nextYear < BS_MIN_YEAR) return { year: BS_MIN_YEAR, month: 1 };
  if (nextYear > BS_MAX_YEAR) return { year: BS_MAX_YEAR, month: 12 };
  return { year: nextYear, month: nextMonth };
}

export function getBsMonthName(month: number, script: 'ne' | 'en' = 'en'): string {
  const found = BS_MONTHS[month - 1];
  return found ? (script === 'ne' ? found.ne : found.en) : '';
}

export function formatBsDateFull(bs: BsDate, script: 'ne' | 'en'): string {
  const monthName = getBsMonthName(bs.month, script);
  if (script === 'ne') {
    return `${toDevanagariDigits(bs.day)} ${monthName} ${toDevanagariDigits(bs.year)}`;
  }
  return `${bs.day} ${monthName} ${bs.year}`;
}

export function formatAdDateFull(ad: AdDate): string {
  const monthName = AD_MONTHS[ad.month - 1]?.en ?? '';
  return `${monthName} ${ad.day}, ${ad.year}`;
}

export function formatAdDateShort(ad: AdDate): string {
  const monthName = AD_MONTHS[ad.month - 1]?.short ?? '';
  return `${monthName} ${ad.day}`;
}

const AD_SPAN_CACHE = new Map<string, string>();
export function getAdSpanLabelForBsMonth(year: number, month: number): string {
  const key = `${year}-${month}`;
  const cached = AD_SPAN_CACHE.get(key);
  if (cached) return cached;
  const startAd = bsToAd({ year, month, day: 1 });
  const endAd = bsToAd({ year, month, day: daysInBsMonth(year, month) });
  const startShort = AD_MONTHS[startAd.month - 1].short;
  const endShort = AD_MONTHS[endAd.month - 1].short;
  const label =
    startAd.year === endAd.year
      ? `${startShort} – ${endShort} ${startAd.year}`
      : `${startShort} ${startAd.year} – ${endShort} ${endAd.year}`;
  if (AD_SPAN_CACHE.size >= 180) {
    const oldest = AD_SPAN_CACHE.keys().next().value;
    if (oldest !== undefined) AD_SPAN_CACHE.delete(oldest);
  }
  AD_SPAN_CACHE.set(key, label);
  return label;
}

export function formatKathmanduClock(hours: number, minutes: number, script: 'ne' | 'en'): string {
  const periodEn = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  const formatted = `${h12}:${pad2(minutes)}`;
  return script === 'ne'
    ? `${toDevanagariDigits(formatted)} ${periodEn}`
    : `${formatted} ${periodEn}`;
}

export function sameBsDate(a: BsDate, b: BsDate): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

const ORDERED_WEEKDAYS_SUN = [...WEEKDAYS];
const ORDERED_WEEKDAYS_MON = [...WEEKDAYS.slice(1), WEEKDAYS[0]];
export function getOrderedWeekdays(weekStartsOn: WeekStartDay = 0) {
  return weekStartsOn === 1 ? ORDERED_WEEKDAYS_MON : ORDERED_WEEKDAYS_SUN;
}

export function getAdYearSpanForBsYear(year: number): string {
  const startAd = bsToAd({ year, month: 1, day: 1 });
  const endAd = bsToAd({ year, month: 12, day: daysInBsMonth(year, 12) });
  return startAd.year === endAd.year ? `${startAd.year} AD` : `${startAd.year}–${endAd.year} AD`;
}

export interface BaseCalendarCell {
  bs: BsDate;
  ad: AdDate;
  weekdayIndex: number;
  isCurrentMonth: boolean;
  isSaturday: boolean;
  isOutOfRange?: boolean;
}

const BASE_GRID_CACHE = new Map<string, readonly BaseCalendarCell[]>();
const MAX_BASE_GRID_CACHE = 160;

export function getCachedBaseMonthGrid(
  year: number,
  month: number,
  weekStartsOn: WeekStartDay = 0,
): readonly BaseCalendarCell[] {
  const cacheKey = `${year}-${month}-${weekStartsOn}`;
  const cached = BASE_GRID_CACHE.get(cacheKey);
  if (cached) return cached;

  const daysCount = daysInBsMonth(year, month);
  const firstAd = bsToAd({ year, month, day: 1 });
  const firstWeekday = getWeekdayIndex(firstAd); // 0=Sun..6=Sat
  const leadingBlanks = weekStartsOn === 1 ? (firstWeekday + 6) % 7 : firstWeekday;
  const cells: BaseCalendarCell[] = [];

  if (leadingBlanks > 0) {
    if (year > BS_MIN_YEAR || month > 1) {
      const prev = shiftBsMonth(year, month, -1);
      const prevDays = daysInBsMonth(prev.year, prev.month);
      for (let i = leadingBlanks - 1; i >= 0; i--) {
        const d = prevDays - i;
        const bs: BsDate = { year: prev.year, month: prev.month, day: d };
        const ad = addAdDays(firstAd, -(i + 1));
        const weekdayIndex = (firstWeekday - (i + 1) + 7) % 7;
        cells.push({
          bs,
          ad,
          weekdayIndex,
          isCurrentMonth: false,
          isSaturday: weekdayIndex === 6,
        });
      }
    } else {
      // Pre-1970-01 epoch spacers preserve 7-column weekday alignment when weekStartsOn === 1
      for (let i = leadingBlanks; i >= 1; i--) {
        const ad = addAdDays(firstAd, -i);
        const weekdayIndex = (firstWeekday - i + 7) % 7;
        cells.push({
          bs: { year: BS_MIN_YEAR, month: 1, day: -i },
          ad,
          weekdayIndex,
          isCurrentMonth: false,
          isSaturday: weekdayIndex === 6,
          isOutOfRange: true,
        });
      }
    }
  }

  for (let d = 1; d <= daysCount; d++) {
    const ad = d === 1 ? firstAd : addAdDays(firstAd, d - 1);
    const weekdayIndex = (firstWeekday + d - 1) % 7;
    cells.push({
      bs: { year, month, day: d },
      ad,
      weekdayIndex,
      isCurrentMonth: true,
      isSaturday: weekdayIndex === 6,
    });
  }

  const remainder = cells.length % 7;
  const trailingCount = remainder === 0 ? 0 : 7 - remainder;
  if (trailingCount > 0) {
    const lastAd = cells[cells.length - 1].ad;
    const lastWeekday = cells[cells.length - 1].weekdayIndex;
    if (year < BS_MAX_YEAR || month < 12) {
      const next = shiftBsMonth(year, month, 1);
      for (let d = 1; d <= trailingCount; d++) {
        const bs: BsDate = { year: next.year, month: next.month, day: d };
        const ad = addAdDays(lastAd, d);
        const weekdayIndex = (lastWeekday + d) % 7;
        cells.push({
          bs,
          ad,
          weekdayIndex,
          isCurrentMonth: false,
          isSaturday: weekdayIndex === 6,
        });
      }
    } else {
      // Post-2100-12 spacers preserve complete trailing 7-column row alignment
      for (let d = 1; d <= trailingCount; d++) {
        const ad = addAdDays(lastAd, d);
        const weekdayIndex = (lastWeekday + d) % 7;
        cells.push({
          bs: { year: BS_MAX_YEAR, month: 12, day: 100 + d },
          ad,
          weekdayIndex,
          isCurrentMonth: false,
          isSaturday: weekdayIndex === 6,
          isOutOfRange: true,
        });
      }
    }
  }

  if (BASE_GRID_CACHE.size >= MAX_BASE_GRID_CACHE) {
    const oldest = BASE_GRID_CACHE.keys().next().value;
    if (oldest !== undefined) BASE_GRID_CACHE.delete(oldest);
  }
  BASE_GRID_CACHE.set(cacheKey, cells);
  return cells;
}

const EMPTY_HOLIDAYS: Holiday[] = [];
const EMPTY_BIRTHDAYS: UpcomingBirthday[] = [];

export function buildMonthGrid(
  year: number,
  month: number,
  todayBs: BsDate,
  holidays: Holiday[],
  upcomingBirthdays: UpcomingBirthday[],
  weekStartsOn: WeekStartDay = 0,
): CalendarCellData[] {
  const baseCells = getCachedBaseMonthGrid(year, month, weekStartsOn);
  const daysCount = daysInBsMonth(year, month);

  const holidaysByDay = new Array<Holiday[] | undefined>(daysCount + 1);
  for (let i = 0; i < holidays.length; i++) {
    const h = holidays[i];
    if (h.bsYear === year && h.bsMonth === month && h.bsDay >= 1 && h.bsDay <= daysCount) {
      let list = holidaysByDay[h.bsDay];
      if (!list) {
        list = [];
        holidaysByDay[h.bsDay] = list;
      }
      list.push(h);
    }
  }

  const birthdaysByDay = new Array<UpcomingBirthday[] | undefined>(daysCount + 1);
  for (let i = 0; i < upcomingBirthdays.length; i++) {
    const b = upcomingBirthdays[i];
    if (b.bsMonth === month) {
      const clampedDay = b.bsDay > daysCount ? daysCount : b.bsDay;
      let list = birthdaysByDay[clampedDay];
      if (!list) {
        list = [];
        birthdaysByDay[clampedDay] = list;
      }
      list.push(b);
    }
  }

  const todayMatchesMonth = todayBs.year === year && todayBs.month === month;
  const result = new Array<CalendarCellData>(baseCells.length);

  for (let i = 0; i < baseCells.length; i++) {
    const base = baseCells[i];
    if (base.isCurrentMonth) {
      const dayHolidays = holidaysByDay[base.bs.day] ?? EMPTY_HOLIDAYS;
      const dayBirthdays = birthdaysByDay[base.bs.day] ?? EMPTY_BIRTHDAYS;
      result[i] = {
        bs: base.bs,
        ad: base.ad,
        weekdayIndex: base.weekdayIndex,
        isCurrentMonth: true,
        isToday: todayMatchesMonth && base.bs.day === todayBs.day,
        isSaturday: base.isSaturday,
        isPublicHoliday: dayHolidays.some((h) => h.category === 'Public'),
        holidays: dayHolidays,
        birthdays: dayBirthdays,
      };
    } else {
      result[i] = {
        bs: base.bs,
        ad: base.ad,
        weekdayIndex: base.weekdayIndex,
        isCurrentMonth: false,
        isToday:
          !base.isOutOfRange &&
          base.bs.year === todayBs.year &&
          base.bs.month === todayBs.month &&
          base.bs.day === todayBs.day,
        isSaturday: base.isSaturday,
        isPublicHoliday: false,
        ...(base.isOutOfRange ? { isOutOfRange: true } : {}),
        holidays: EMPTY_HOLIDAYS,
        birthdays: EMPTY_BIRTHDAYS,
      };
    }
  }

  return result;
}
