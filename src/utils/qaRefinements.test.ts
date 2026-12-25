import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeUpcomingBirthday,
  formatCountdownLabel,
  formatTurningAgeLabel,
  resolveBsBirthdayInYear,
} from './birthdays';
import { BS_MAX_YEAR, BS_MIN_YEAR, adToBs, bsToAd, daysInBsMonth } from './bsCalendar';
import {
  buildBirthdayFilterEmptyState,
  buildHolidayFilterEmptyState,
} from './filterEmptyState';
import {
  formatGoogleOperationError,
  getGoogleAuthSetupHelp,
} from './googleAuthErrors';
import { formatReminderTime } from './reminders';
import {
  clearRecentSearches,
  loadRecentSearches,
  removeRecentSearch,
  saveRecentSearch,
  splitMatchSegments,
} from './search';
import {
  buildShareBirthdayFilename,
  buildShareDateText,
  buildShareHolidayFilename,
  buildSingleDateShareContext,
} from './shareDateCard';
import {
  clearDriveAccountMeta,
  DEFAULT_DRIVE_BACKUP_META,
  DEFAULT_PREFERENCES,
  sanitizeDriveBackupMeta,
} from './storage';

describe('QA Priority 1-5 Pure Logic', () => {
  it('maps Google Auth/Sync/Drive errors cleanly and provides setup help', () => {
    const domainMsg = formatGoogleOperationError(
      { code: 'auth/unauthorized-domain' },
      'fallback',
      'ais-dev.example.run',
    );
    assert.match(domainMsg, /ais-dev\.example\.run/);
    assert.match(domainMsg, /Authorized domains/i);

    const sessionMsg = formatGoogleOperationError({ status: 401, message: 'UNAUTHENTICATED' });
    assert.match(sessionMsg, /session expired/i);

    const rawSdkMsg = formatGoogleOperationError(new Error('Firebase: Error (custom-internal).'));
    assert.equal(rawSdkMsg, 'Google operation could not complete. Your local data is safe.');

    const help = getGoogleAuthSetupHelp('custom.example.com');
    assert.equal(help.hostname, 'custom.example.com');
    assert.equal(help.projectId, 'gen-lang-client-0497929621');
    assert.equal(help.steps.length, 3);
  });

  it('preserves BS 1970-2100 roundtrip and birthday day clamping across variable BS months', () => {
    const minAd = bsToAd({ year: BS_MIN_YEAR, month: 1, day: 1 });
    assert.deepEqual(adToBs(minAd), { year: BS_MIN_YEAR, month: 1, day: 1 });

    const maxLastDay = daysInBsMonth(BS_MAX_YEAR, 12);
    const maxAd = bsToAd({ year: BS_MAX_YEAR, month: 12, day: maxLastDay });
    assert.deepEqual(adToBs(maxAd), { year: BS_MAX_YEAR, month: 12, day: maxLastDay });

    const clamped = resolveBsBirthdayInYear(1, 32, 2083);
    const days2083Baisakh = daysInBsMonth(2083, 1);
    assert.equal(clamped.bs.day, days2083Baisakh);
    assert.equal(clamped.wasClamped, days2083Baisakh < 32);

    const upcoming = computeUpcomingBirthday(
      {
        id: 'b-clamp',
        name: 'Aayush',
        bsBirthYear: 2055,
        bsMonth: 1,
        bsDay: 32,
        remindDaysBefore: 0,
        createdAt: '2025-01-01T00:00:00.000Z',
      },
      { year: 2083, month: 1, day: 1 },
      bsToAd({ year: 2083, month: 1, day: 1 }),
    );
    assert.equal(upcoming.nextBs.day, days2083Baisakh);
  });

  it('splits search query match segments cleanly without HTML injection', () => {
    const segments = splitMatchSegments('Dashain & Tihar 2083', 'dash 2083');
    assert.deepEqual(segments, [
      { text: 'Dash', matched: true },
      { text: 'ain & Tihar ', matched: false },
      { text: '2083', matched: true },
    ]);
  });

  it('manages recent searches safely when window.localStorage is stubbed', () => {
    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    };
    try {
      clearRecentSearches();
      assert.deepEqual(loadRecentSearches(), []);
      saveRecentSearch('Dashain');
      saveRecentSearch('Maghe Sankranti');
      assert.deepEqual(loadRecentSearches(), ['Maghe Sankranti', 'Dashain']);
      removeRecentSearch('Dashain');
      assert.deepEqual(loadRecentSearches(), ['Maghe Sankranti']);
      clearRecentSearches();
      assert.deepEqual(loadRecentSearches(), []);
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it('builds informative filter empty states with active chips and broaden actions', () => {
    const hEmpty = buildHolidayFilterEmptyState({
      year: 2083,
      selectedMonth: 6,
      categoryFilter: 'Public',
      searchQuery: 'dashain',
      digitScript: 'en',
    });
    assert.equal(hEmpty.activeChips.length, 3);
    assert.equal(hEmpty.suggestions.length, 3);

    const bEmpty = buildBirthdayFilterEmptyState({
      filter: 'thisMonth',
      searchQuery: 'ram',
      totalCount: 12,
    });
    assert.equal(bEmpty.activeChips[0]?.label, 'Search: "ram"');
    assert.equal(bEmpty.activeChips[1]?.label, 'View: This BS month');
    assert.match(bEmpty.suggestions[1]?.label ?? '', /12 birthdays/);
  });

  it('sanitizes local backup timestamps and preserves them on Google disconnect', () => {
    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    };
    try {
      const sanitized = sanitizeDriveBackupMeta({
        ...DEFAULT_DRIVE_BACKUP_META,
        lastAccountEmail: 'user@example.com',
        lastLocalBackupAt: '2083-01-01T10:00:00.000Z',
        lastLocalBackupRecordsCount: 42,
      });
      assert.equal(sanitized.lastLocalBackupAt, '2083-01-01T10:00:00.000Z');
      assert.equal(sanitized.lastLocalBackupRecordsCount, 42);

      const cleared = clearDriveAccountMeta(sanitized);
      assert.equal(cleared.lastAccountEmail, null);
      assert.equal(cleared.lastLocalBackupAt, '2083-01-01T10:00:00.000Z');
      assert.equal(cleared.lastLocalBackupRecordsCount, 42);
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it('formats Nepali Devanagari countdowns, ages, and reminder times consistently', () => {
    assert.equal(formatCountdownLabel(0, 'ne'), 'आज!');
    assert.equal(formatCountdownLabel(1, 'ne'), 'भोलि');
    assert.equal(formatCountdownLabel(5, 'ne'), '५ दिनमा');
    assert.equal(formatTurningAgeLabel(25, 'ne'), '२५ वर्ष पुग्दै');
    assert.equal(formatReminderTime('08:30', 'ne'), 'बिहान ८:३०');
    assert.equal(formatReminderTime('14:05', 'ne'), 'दिउँसो २:०५');
  });

  it('generates share context and text for focused Holiday and Birthday cards', () => {
    const bs = { year: 2083, month: 1, day: 1 };
    const ctx = buildSingleDateShareContext({
      bs,
      todayBs: bs,
      customHolidays: [],
      upcomingBirthdays: [],
      preferences: DEFAULT_PREFERENCES,
    });

    const holiday = {
      id: 'np-2083-new-year',
      bsYear: 2083,
      bsMonth: 1,
      bsDay: 1,
      titleEn: 'Nepali New Year 2083',
      titleNe: 'नयाँ वर्ष २०८३',
      category: 'Public' as const,
      description: 'First day of Bikram Sambat 2083.',
    };
    assert.equal(buildShareHolidayFilename(holiday, bs), 'nepaayu-nepali-new-year-2083-2083-01-01.png');
    const holidayText = buildShareDateText(
      {
        cell: ctx.cell,
        status: ctx.status,
        reminders: [],
        focusKind: 'holiday',
        highlightHoliday: holiday,
      },
      { script: 'en', includePanchanga: true, includeBirthdays: false, includeReminders: false },
    );
    assert.match(holidayText, /Nepali New Year 2083/);
    assert.match(holidayText, /Public Day Off/);

    const upcomingBday = computeUpcomingBirthday(
      {
        id: 'b-test',
        name: 'Sita Sharma',
        bsBirthYear: 2058,
        bsMonth: 1,
        bsDay: 1,
        remindDaysBefore: 0,
        createdAt: '2025-01-01T00:00:00.000Z',
      },
      bs,
      bsToAd(bs),
    );
    assert.equal(buildShareBirthdayFilename(upcomingBday), 'nepaayu-birthday-sita-sharma.png');
    const bdayText = buildShareDateText(
      {
        cell: ctx.cell,
        status: ctx.status,
        reminders: [],
        focusKind: 'birthday',
        highlightBirthday: upcomingBday,
      },
      { script: 'ne', includePanchanga: false, includeBirthdays: true, includeReminders: false },
    );
    assert.match(bdayText, /Sita Sharma/);
    assert.match(bdayText, /२५ वर्ष/);
  });
});
