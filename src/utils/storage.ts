import type { AppPreferences, BackupPayload, Birthday, Holiday, ReminderLeadDays, ReminderLogEntry } from '../types/calendar';
import { BS_MAX_YEAR, BS_MIN_YEAR } from './bsCalendar';

const STORAGE_KEYS = {
  birthdays: 'np_patro_birthdays_v1',
  customHolidays: 'np_patro_custom_holidays_v1',
  preferences: 'np_patro_preferences_v1',
  reminderLog: 'np_patro_reminder_log_v1',
  seeded: 'np_patro_seeded_v1',
} as const;

export const DEFAULT_PREFERENCES: AppPreferences = {
  digitScript: 'ne',
  notificationsEnabled: true,
};

/**
 * Thoughtful initial sample birthdays so the calendar, upcoming countdowns,
 * and day-32 clamping indicator work immediately on first visit.
 * All entries are fully editable and removable by the user.
 */
export function getSeedBirthdays(): Birthday[] {
  return [
    {
      id: 'seed-aayush-shrestha',
      name: 'Aayush Shrestha',
      bsBirthYear: 2055,
      bsMonth: 9,
      bsDay: 12,
      note: 'Brother · Bring sel roti',
      remindDaysBefore: 3,
      createdAt: '2026-04-14T00:00:00.000Z',
    },
    {
      id: 'seed-sita-gurung',
      name: 'Sita Gurung',
      bsBirthYear: 2052,
      bsMonth: 9,
      bsDay: 9,
      note: 'Close friend · Dinner plan',
      remindDaysBefore: 0,
      createdAt: '2026-04-14T00:00:00.000Z',
    },
    {
      id: 'seed-priya-adhikari',
      name: 'Priya Adhikari',
      bsBirthYear: 2058,
      bsMonth: 10,
      bsDay: 5,
      note: 'Colleague',
      remindDaysBefore: 7,
      createdAt: '2026-04-14T00:00:00.000Z',
    },
    {
      id: 'seed-rohan-thapa',
      name: 'Rohan Thapa',
      bsBirthYear: 2056,
      bsMonth: 3,
      bsDay: 32,
      note: 'Cousin · Born on Asar 32 (clamps automatically in 31-day years)',
      remindDaysBefore: 1,
      createdAt: '2026-04-14T00:00:00.000Z',
    },
  ];
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable
  }
}

export function loadBirthdays(): Birthday[] {
  const alreadySeeded = window.localStorage.getItem(STORAGE_KEYS.seeded) === '1';
  if (!alreadySeeded) {
    const seed = getSeedBirthdays();
    safeWriteJson(STORAGE_KEYS.birthdays, seed);
    window.localStorage.setItem(STORAGE_KEYS.seeded, '1');
    return seed;
  }
  const data = safeReadJson<unknown>(STORAGE_KEYS.birthdays, []);
  return Array.isArray(data) ? data.filter(isValidBirthdayRecord) : [];
}

export function saveBirthdays(birthdays: Birthday[]): void {
  safeWriteJson(STORAGE_KEYS.birthdays, birthdays);
}

export function loadCustomHolidays(): Holiday[] {
  const data = safeReadJson<unknown>(STORAGE_KEYS.customHolidays, []);
  return Array.isArray(data) ? data.filter(isValidHolidayRecord) : [];
}

export function saveCustomHolidays(holidays: Holiday[]): void {
  safeWriteJson(STORAGE_KEYS.customHolidays, holidays);
}

export function loadPreferences(): AppPreferences {
  const raw = safeReadJson<Partial<AppPreferences>>(STORAGE_KEYS.preferences, {});
  return {
    digitScript: raw.digitScript === 'en' ? 'en' : 'ne',
    notificationsEnabled: typeof raw.notificationsEnabled === 'boolean' ? raw.notificationsEnabled : true,
  };
}

export function savePreferences(prefs: AppPreferences): void {
  safeWriteJson(STORAGE_KEYS.preferences, prefs);
}

export function loadReminderLog(): Record<string, ReminderLogEntry> {
  const raw = safeReadJson<unknown>(STORAGE_KEYS.reminderLog, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw as Record<string, ReminderLogEntry>;
}

export function saveReminderLog(log: Record<string, ReminderLogEntry>): void {
  // Prune log entries older than ~60 entries to keep storage tidy
  const entries = Object.entries(log);
  const trimmed = entries.length > 100 ? Object.fromEntries(entries.slice(-100)) : log;
  safeWriteJson(STORAGE_KEYS.reminderLog, trimmed);
}

const VALID_LEADS = new Set<number>([0, 1, 3, 7]);
const VALID_CATEGORIES = new Set<string>(['Public', 'Cultural', 'Optional']);

export function isValidBirthdayRecord(item: unknown): item is Birthday {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    r.id.trim().length > 0 &&
    typeof r.name === 'string' &&
    r.name.trim().length > 0 &&
    typeof r.bsBirthYear === 'number' &&
    Number.isInteger(r.bsBirthYear) &&
    r.bsBirthYear >= BS_MIN_YEAR &&
    r.bsBirthYear <= BS_MAX_YEAR &&
    typeof r.bsMonth === 'number' &&
    Number.isInteger(r.bsMonth) &&
    r.bsMonth >= 1 &&
    r.bsMonth <= 12 &&
    typeof r.bsDay === 'number' &&
    Number.isInteger(r.bsDay) &&
    r.bsDay >= 1 &&
    r.bsDay <= 32 &&
    typeof r.remindDaysBefore === 'number' &&
    VALID_LEADS.has(r.remindDaysBefore as ReminderLeadDays)
  );
}

export function isValidHolidayRecord(item: unknown): item is Holiday {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    r.id.trim().length > 0 &&
    typeof r.bsYear === 'number' &&
    Number.isInteger(r.bsYear) &&
    r.bsYear >= BS_MIN_YEAR &&
    r.bsYear <= BS_MAX_YEAR &&
    typeof r.bsMonth === 'number' &&
    Number.isInteger(r.bsMonth) &&
    r.bsMonth >= 1 &&
    r.bsMonth <= 12 &&
    typeof r.bsDay === 'number' &&
    Number.isInteger(r.bsDay) &&
    r.bsDay >= 1 &&
    r.bsDay <= 32 &&
    typeof r.titleEn === 'string' &&
    r.titleEn.trim().length > 0 &&
    typeof r.category === 'string' &&
    VALID_CATEGORIES.has(r.category)
  );
}

export function createBackupPayload(
  birthdays: Birthday[],
  customHolidays: Holiday[],
  preferences: AppPreferences,
): BackupPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    birthdays,
    customHolidays,
    preferences,
  };
}

export function parseBackupJson(rawText: string): {
  ok: boolean;
  error?: string;
  birthdays: Birthday[];
  customHolidays: Holiday[];
  preferences?: Partial<AppPreferences>;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Invalid JSON format. Please check the file contents.', birthdays: [], customHolidays: [] };
  }

  // Also allow importing a raw array of holidays or birthdays smoothly
  if (Array.isArray(parsed)) {
    const birthdays = parsed.filter(isValidBirthdayRecord);
    const holidays = parsed.filter(isValidHolidayRecord).map((h) => ({ ...h, isCustom: true }));
    if (birthdays.length === 0 && holidays.length === 0) {
      return { ok: false, error: 'No valid birthdays or holidays were found in the JSON array.', birthdays: [], customHolidays: [] };
    }
    return { ok: true, birthdays, customHolidays: holidays };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Backup JSON must be an object or array.', birthdays: [], customHolidays: [] };
  }

  const obj = parsed as Record<string, unknown>;
  const rawBirthdays = Array.isArray(obj.birthdays) ? obj.birthdays : [];
  const rawHolidays = Array.isArray(obj.customHolidays)
    ? obj.customHolidays
    : Array.isArray(obj.holidays)
      ? obj.holidays
      : [];

  const birthdays = rawBirthdays.filter(isValidBirthdayRecord);
  const customHolidays = rawHolidays.filter(isValidHolidayRecord).map((h) => ({ ...h, isCustom: true }));

  if (birthdays.length === 0 && customHolidays.length === 0 && rawBirthdays.length + rawHolidays.length > 0) {
    return { ok: false, error: 'Entries did not match the expected BS date schema.', birthdays: [], customHolidays: [] };
  }

  return {
    ok: true,
    birthdays,
    customHolidays,
    preferences: obj.preferences && typeof obj.preferences === 'object' ? (obj.preferences as Partial<AppPreferences>) : undefined,
  };
}

export function downloadJsonFile(filename: string, payload: unknown): void {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
