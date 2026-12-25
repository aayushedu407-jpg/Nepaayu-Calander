import type {
  Birthday,
  BsBirthdayDateSnapshot,
  BsDate,
  GregorianBirthdayDate,
} from '../types/calendar';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  adToBs,
  bsToAd,
  formatAdDateFull,
  formatBsDateFull,
  getBsMonthName,
} from './bsCalendar';
import { computeUpcomingBirthday, resolveBsBirthdayInYear } from './birthdays';
import { resolveCachedPhotoValue } from './photoStore';

export function isValidGregorianBirthdayDate(
  ad: GregorianBirthdayDate | null | undefined,
): ad is GregorianBirthdayDate {
  if (!ad) return false;
  if (!Number.isInteger(ad.month) || ad.month < 1 || ad.month > 12) return false;
  if (!Number.isInteger(ad.day) || ad.day < 1 || ad.day > 31) return false;
  const testYear =
    typeof ad.year === 'number' && Number.isInteger(ad.year) && ad.year >= 1 && ad.year <= 9999
      ? ad.year
      : 2024; // 2024 is leap so Feb 29 validates cleanly for yearless birthdays
  const check = new Date(Date.UTC(testYear, ad.month - 1, ad.day));
  return (
    check.getUTCFullYear() === testYear &&
    check.getUTCMonth() === ad.month - 1 &&
    check.getUTCDate() === ad.day
  );
}

export function formatGregorianBirthdayLabel(
  ad: GregorianBirthdayDate | null | undefined,
): string {
  if (!ad || !isValidGregorianBirthdayDate(ad)) return 'Unknown AD date';
  if (typeof ad.year === 'number' && Number.isInteger(ad.year) && ad.year > 0) {
    return formatAdDateFull({ year: ad.year, month: ad.month, day: ad.day });
  }
  const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  return `${monthNames[ad.month - 1] ?? ''} ${ad.day} (year unknown)`;
}

export interface AdToBsBirthdayResult {
  bsBirthYear: number | null;
  bsMonth: number;
  bsDay: number;
  verified: boolean;
  note?: string;
}

/**
 * Converts a Google Contacts Gregorian birthday to Nepaayu BS birthday carefully:
 * - Preserves year accuracy when AD year falls in 1913–2043 AD (1970–2100 BS).
 * - Never invents a BS birth year when Google Contacts omits birth year.
 * - Flags yearless, leap-day, or out-of-range dates as needing manual BS verification.
 */
export function convertGoogleAdBirthdayToBs(
  ad: GregorianBirthdayDate,
  todayAd: { year: number; month: number; day: number },
): AdToBsBirthdayResult {
  if (!isValidGregorianBirthdayDate(ad)) {
    const fallbackBs = adToBs(todayAd);
    return {
      bsBirthYear: null,
      bsMonth: fallbackBs.month,
      bsDay: fallbackBs.day,
      verified: false,
      note: 'Google contact had an invalid Gregorian date — please verify BS date manually.',
    };
  }

  const hasYear = typeof ad.year === 'number' && Number.isInteger(ad.year) && ad.year > 0;
  if (hasYear) {
    try {
      const converted = adToBs({ year: ad.year as number, month: ad.month, day: ad.day });
      return {
        bsBirthYear: converted.year,
        bsMonth: converted.month,
        bsDay: converted.day,
        verified: true,
        note: `Converted from ${formatAdDateFull({ year: ad.year as number, month: ad.month, day: ad.day })}`,
      };
    } catch {
      // Birth year outside 1970-2100 BS (1913-2043 AD): convert using reference year & omit BS birth year
      const refYear = Math.min(2042, Math.max(1914, todayAd.year));
      const useLeapRef = ad.month === 2 && ad.day === 29 ? 2024 : refYear;
      const approx = adToBs({ year: useLeapRef, month: ad.month, day: ad.day });
      return {
        bsBirthYear: null,
        bsMonth: approx.month,
        bsDay: approx.day,
        verified: false,
        note: `Original date (${formatGregorianBirthdayLabel(ad)}) is outside 1970–2100 BS; verify recurring BS day.`,
      };
    }
  }

  // Yearless Gregorian birthday (month + day only): cannot determine exact historic BS day across years
  const refYear =
    ad.month === 2 && ad.day === 29
      ? 2024
      : Math.min(2042, Math.max(1914, todayAd.year));
  const approx = adToBs({ year: refYear, month: ad.month, day: ad.day });
  return {
    bsBirthYear: null,
    bsMonth: approx.month,
    bsDay: approx.day,
    verified: false,
    note: `Google contact has no birth year (${formatGregorianBirthdayLabel(ad)}); BS date may shift by 1 day — tap to verify.`,
  };
}

/**
 * Converts a Nepaayu BS birthday into the Gregorian date to write to Google Contacts.
 * - If BS birth year is known (1970–2100), exports exact historical AD birth date.
 * - If BS birth year is unknown, exports recurring month/day for the current/upcoming BS celebration without inventing a birth year.
 */
export function convertNepaayuBirthdayToGoogleAd(
  birthday: Pick<Birthday, 'id' | 'name' | 'bsBirthYear' | 'bsMonth' | 'bsDay' | 'remindDaysBefore' | 'createdAt'>,
  todayBs: BsDate,
  todayAd: { year: number; month: number; day: number },
): GregorianBirthdayDate {
  if (
    typeof birthday.bsBirthYear === 'number' &&
    Number.isInteger(birthday.bsBirthYear) &&
    birthday.bsBirthYear >= BS_MIN_YEAR &&
    birthday.bsBirthYear <= BS_MAX_YEAR
  ) {
    const clamped = resolveBsBirthdayInYear(birthday.bsMonth, birthday.bsDay, birthday.bsBirthYear);
    const ad = bsToAd(clamped.bs);
    return { year: ad.year, month: ad.month, day: ad.day };
  }

  const upcoming = computeUpcomingBirthday(
    {
      id: birthday.id,
      name: birthday.name,
      bsBirthYear: null,
      bsMonth: birthday.bsMonth,
      bsDay: birthday.bsDay,
      remindDaysBefore: birthday.remindDaysBefore,
      createdAt: birthday.createdAt,
    },
    todayBs,
    todayAd,
  );
  return {
    year: null,
    month: upcoming.nextAd.month,
    day: upcoming.nextAd.day,
  };
}

export function sameGregorianBirthdayDate(
  a: GregorianBirthdayDate | null | undefined,
  b: GregorianBirthdayDate | null | undefined,
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  const yrA = typeof a.year === 'number' && a.year > 0 ? a.year : null;
  const yrB = typeof b.year === 'number' && b.year > 0 ? b.year : null;
  return yrA === yrB && a.month === b.month && a.day === b.day;
}

export function sameBsBirthdaySnapshot(
  a: BsBirthdayDateSnapshot | null | undefined,
  b: BsBirthdayDateSnapshot | null | undefined,
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  const yrA = typeof a.year === 'number' && a.year > 0 ? a.year : null;
  const yrB = typeof b.year === 'number' && b.year > 0 ? b.year : null;
  return yrA === yrB && a.month === b.month && a.day === b.day;
}

export function formatBsSnapshotLabel(bs: BsBirthdayDateSnapshot | undefined): string {
  if (!bs) return 'Unknown BS date';
  if (typeof bs.year === 'number' && bs.year >= BS_MIN_YEAR && bs.year <= BS_MAX_YEAR) {
    return `${formatBsDateFull({ year: bs.year, month: bs.month, day: bs.day }, 'en')} BS`;
  }
  return `${bs.day} ${getBsMonthName(bs.month, 'en')}`;
}

export function isSafeHttpOrDataPhotoUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.trim()) return false;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(url)) {
    return url.length <= 260_000;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Resolves which avatar source should be shown according to the user's configured photo preference:
 * - 'initials': always initials fallback
 * - 'custom': local custom photo -> fallback to initials
 * - 'google': local cached Google photo -> HTTPS Google photo URL (if not default monogram) -> custom photo -> initials
 */
export function resolveBirthdayPhotoUrl(birthday: Partial<Birthday>): string | null {
  const pref = birthday.photoPreference ?? (birthday.googleContact ? 'google' : 'custom');
  if (pref === 'initials') return null;
  const customPhoto = resolveCachedPhotoValue(birthday.customPhotoDataUrl);
  const googlePhoto = resolveCachedPhotoValue(birthday.googlePhotoDataUrl);
  if (pref === 'custom') {
    return isSafeHttpOrDataPhotoUrl(customPhoto) ? customPhoto : null;
  }
  if (isSafeHttpOrDataPhotoUrl(googlePhoto)) {
    return googlePhoto;
  }
  if (!birthday.googlePhotoDefault && isSafeHttpOrDataPhotoUrl(birthday.googlePhotoUrl)) {
    return birthday.googlePhotoUrl;
  }
  if (isSafeHttpOrDataPhotoUrl(customPhoto)) {
    return customPhoto;
  }
  return null;
}

export function sanitizePhoneNumber(phone: string | undefined): string {
  if (!phone) return '';
  return phone.replace(/[^+\d\s()-]/g, '').trim();
}

export function buildTelHref(phone: string | undefined): string | null {
  const cleaned = (phone ?? '').replace(/[^+\d]/g, '');
  return cleaned.length >= 3 ? `tel:${cleaned}` : null;
}

export function buildSmsHref(phone: string | undefined): string | null {
  const cleaned = (phone ?? '').replace(/[^+\d]/g, '');
  return cleaned.length >= 3 ? `sms:${cleaned}` : null;
}

export function buildGoogleContactWebUrl(resourceName: string | undefined): string | null {
  if (!resourceName || !/^people\/[a-zA-Z0-9._-]+$/.test(resourceName)) return null;
  const id = resourceName.slice('people/'.length);
  return `https://contacts.google.com/person/${encodeURIComponent(id)}`;
}
