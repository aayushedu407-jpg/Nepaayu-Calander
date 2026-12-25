import type {
  AppPreferences,
  AutoBackupFrequency,
  BackupPayload,
  BackupScope,
  BackupSections,
  BackupSummary,
  Birthday,
  BirthdayDateSource,
  BirthdayPhotoPreference,
  ContactConflictStrategy,
  ContactSyncConflict,
  CustomReminder,
  DateDisplayMode,
  DriveBackupMeta,
  DriveBackupStatus,
  EventCategory,
  FestivalThemeId,
  GoogleContactsSyncMeta,
  GoogleContactsSyncState,
  HapticIntensity,
  Holiday,
  HolidayAccentStyle,
  HolidayColorPreset,
  NotificationSoundMode,
  PhotoSyncOverwritePreference,
  ReminderLeadDays,
  ReminderLogEntry,
  ReminderRepeat,
  ThemeMode,
  WeekStartDay,
  WeeklyHolidayProfile,
} from '../types/calendar';
import { BS_MAX_YEAR, BS_MIN_YEAR, formatAdDateFull, formatBsDateFull, getKathmanduDateTime } from './bsCalendar';
import { isSafeHttpOrDataPhotoUrl, isValidGregorianBirthdayDate } from './contactBirthdays';
import { DEFAULT_HOLIDAY_RULE_PREFS } from './holidayRules';
import {
  cachePhotoInMemory,
  fromIdbPhotoRef,
  isIdbPhotoRef,
  isIndexedDbAvailable,
  makeBirthdayCustomPhotoKey,
  makeBirthdayGooglePhotoKey,
  makeReminderPhotoKey,
  pruneUnusedPhotoBlobs,
  putPhotoBlob,
  resolveCachedPhotoValue,
  resolvePhotoValueAsync,
  toIdbPhotoRef,
} from './photoStore';

export const STORAGE_KEYS = {
  birthdays: 'np_patro_birthdays_v1',
  customHolidays: 'np_patro_custom_holidays_v1',
  customReminders: 'np_patro_custom_reminders_v1',
  preferences: 'np_patro_preferences_v1',
  reminderLog: 'np_patro_reminder_log_v1',
  seeded: 'np_patro_seeded_v1',
  driveMeta: 'np_patro_drive_meta_v1',
  contactsSyncMeta: 'np_patro_contacts_sync_meta_v1',
  contactsConflicts: 'np_patro_contacts_conflicts_v1',
} as const;

export const BACKUP_SCHEMA = 'nepali-patro-backup';
export const BACKUP_VERSION = 3;

export const DEFAULT_PREFERENCES: AppPreferences = {
  digitScript: 'ne',
  notificationsEnabled: true,
  birthdayNotificationsEnabled: true,
  holidayNotificationsEnabled: true,
  reminderNotificationsEnabled: true,
  hapticsEnabled: true,
  ...DEFAULT_HOLIDAY_RULE_PREFS,
  themeMode: 'light',
  pitchBlack: false,
  useDynamicColors: false,
  enableHolidayStyling: true,
  showDayOffLabel: true,
  holidayAccentStyle: 'soft-fill',
  holidayColorPreset: 'rose',
  festivalTheme: 'auto',
  festivalDecorationsEnabled: true,
  dateDisplayMode: 'bs-ad',
  weekStartsOn: 0,
  notificationSound: 'default',
  hapticIntensity: 'medium',
  dashboardShowBirthdays: true,
  dashboardShowHolidays: true,
  dashboardShowReminders: true,
};

const VALID_LEADS = new Set<number>([0, 1, 3, 7]);
const VALID_CATEGORIES = new Set<string>(['Public', 'Regional', 'Cultural', 'Optional', 'Personal']);
const VALID_SCOPES = new Set<string>(['national', 'kathmandu-valley', 'hills', 'terai', 'community', 'personal']);
const VALID_WEEKLY_PROFILES = new Set<WeeklyHolidayProfile>(['government', 'standard', 'custom']);
const VALID_THEME_MODES = new Set<ThemeMode>(['light', 'dark', 'system']);
const VALID_ACCENT_STYLES = new Set<HolidayAccentStyle>(['soft-fill', 'bordered', 'minimal-dot']);
const VALID_HOLIDAY_COLORS = new Set<HolidayColorPreset>(['rose', 'vermilion', 'plum', 'amber', 'teal']);
const VALID_DATE_MODES = new Set<DateDisplayMode>(['bs-ad', 'bs-only', 'ad-only']);
const VALID_SOUND_MODES = new Set<NotificationSoundMode>(['default', 'silent']);
const VALID_HAPTIC_INTENSITIES = new Set<HapticIntensity>(['light', 'medium', 'strong']);
const VALID_REPEATS = new Set<ReminderRepeat>(['none', 'daily', 'weekly', 'monthly', 'yearly']);
const VALID_EVENT_CATEGORIES = new Set<EventCategory>([
  'general',
  'work',
  'family',
  'festival',
  'health',
  'finance',
  'other',
]);
const VALID_FESTIVAL_THEMES = new Set<FestivalThemeId>([
  'auto',
  'none',
  'dashain',
  'tihar',
  'christmas',
  'holi',
  'newyear',
  'losar',
]);

/**
 * Opt-in sample birthdays showcasing Bikram Sambat dates and day-32 clamping.
 * Never auto-seeded on fresh installs; users can explicitly load samples from the Birthdays empty state.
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

export const getSampleBirthdays = getSeedBirthdays;

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

interface PendingStorageWrite {
  timerId: number;
  serialize: () => unknown;
  onResult?: (ok: boolean) => void;
}

const pendingStorageWrites = new Map<string, PendingStorageWrite>();
let flushListenersAttached = false;

export function flushPendingStorageWrites(): void {
  if (pendingStorageWrites.size === 0 || typeof window === 'undefined') return;
  const entries = Array.from(pendingStorageWrites.entries());
  pendingStorageWrites.clear();
  for (const [key, entry] of entries) {
    window.clearTimeout(entry.timerId);
    const ok = safeWriteJson(key, entry.serialize());
    entry.onResult?.(ok);
  }
}

function ensureFlushListeners(): void {
  if (flushListenersAttached || typeof window === 'undefined') return;
  flushListenersAttached = true;
  window.addEventListener('pagehide', flushPendingStorageWrites);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushPendingStorageWrites();
      }
    });
  }
}

function cancelScheduledWrite(key: string): void {
  const existing = pendingStorageWrites.get(key);
  if (existing && typeof window !== 'undefined') {
    window.clearTimeout(existing.timerId);
    pendingStorageWrites.delete(key);
  }
}

function scheduleStorageWrite(
  key: string,
  serialize: () => unknown,
  delayMs = 300,
  onResult?: (ok: boolean) => void,
): void {
  if (typeof window === 'undefined') return;
  ensureFlushListeners();
  cancelScheduledWrite(key);
  const timerId = window.setTimeout(() => {
    pendingStorageWrites.delete(key);
    const ok = safeWriteJson(key, serialize());
    onResult?.(ok);
  }, delayMs);
  pendingStorageWrites.set(key, { timerId, serialize, onResult });
}

export function offloadBirthdaysPhotosForStorage(
  birthdays: Birthday[],
  persistBlob: (key: string, dataUrl: string) => void = (k, v) => {
    void putPhotoBlob(k, v);
  },
  canOffload: boolean = isIndexedDbAvailable(),
): { slimBirthdays: Birthday[]; activeKeys: Set<string>; offloadedAny: boolean } {
  const activeKeys = new Set<string>();
  let offloadedAny = false;

  const slimBirthdays = birthdays.map((b) => {
    let changed = false;
    let nextCustom = b.customPhotoDataUrl;
    let nextGoogle = b.googlePhotoDataUrl;

    if (nextCustom) {
      if (isIdbPhotoRef(nextCustom)) {
        activeKeys.add(fromIdbPhotoRef(nextCustom));
      } else if (isSafePhotoDataUrl(nextCustom)) {
        const key = makeBirthdayCustomPhotoKey(b.id);
        cachePhotoInMemory(key, nextCustom);
        if (canOffload) {
          persistBlob(key, nextCustom);
          nextCustom = toIdbPhotoRef(key);
          activeKeys.add(key);
          changed = true;
          offloadedAny = true;
        }
      }
    }

    if (nextGoogle) {
      if (isIdbPhotoRef(nextGoogle)) {
        activeKeys.add(fromIdbPhotoRef(nextGoogle));
      } else if (isSafePhotoDataUrl(nextGoogle)) {
        const key = makeBirthdayGooglePhotoKey(b.id);
        cachePhotoInMemory(key, nextGoogle);
        if (canOffload) {
          persistBlob(key, nextGoogle);
          nextGoogle = toIdbPhotoRef(key);
          activeKeys.add(key);
          changed = true;
          offloadedAny = true;
        }
      }
    }

    return changed
      ? {
          ...b,
          customPhotoDataUrl: nextCustom,
          googlePhotoDataUrl: nextGoogle,
        }
      : b;
  });

  return { slimBirthdays, activeKeys, offloadedAny };
}

export function offloadRemindersPhotosForStorage(
  reminders: CustomReminder[],
  persistBlob: (key: string, dataUrl: string) => void = (k, v) => {
    void putPhotoBlob(k, v);
  },
  canOffload: boolean = isIndexedDbAvailable(),
): { slimReminders: CustomReminder[]; activeKeys: Set<string>; offloadedAny: boolean } {
  const activeKeys = new Set<string>();
  let offloadedAny = false;

  const slimReminders = reminders.map((r) => {
    const photo = r.photoDataUrl;
    if (!photo) return r;
    if (isIdbPhotoRef(photo)) {
      activeKeys.add(fromIdbPhotoRef(photo));
      return r;
    }
    if (isSafePhotoDataUrl(photo)) {
      const key = makeReminderPhotoKey(r.id);
      cachePhotoInMemory(key, photo);
      if (canOffload) {
        persistBlob(key, photo);
        activeKeys.add(key);
        offloadedAny = true;
        return { ...r, photoDataUrl: toIdbPhotoRef(key) };
      }
    }
    return r;
  });

  return { slimReminders, activeKeys, offloadedAny };
}

function serializeBirthdaysForStorage(birthdays: Birthday[]): Birthday[] {
  const { slimBirthdays, activeKeys } = offloadBirthdaysPhotosForStorage(birthdays);
  if (isIndexedDbAvailable()) {
    void pruneUnusedPhotoBlobs('bday:', activeKeys);
  }
  return slimBirthdays;
}

function serializeRemindersForStorage(reminders: CustomReminder[]): CustomReminder[] {
  const { slimReminders, activeKeys } = offloadRemindersPhotosForStorage(reminders);
  if (isIndexedDbAvailable()) {
    void pruneUnusedPhotoBlobs('rem:', activeKeys);
  }
  return slimReminders;
}

export async function hydrateBirthdaysPhotos(birthdays: Birthday[]): Promise<{
  birthdays: Birthday[];
  changed: boolean;
}> {
  let changed = false;
  const hydrated = await Promise.all(
    birthdays.map(async (b) => {
      let nextCustom = b.customPhotoDataUrl;
      let nextGoogle = b.googlePhotoDataUrl;
      let recordChanged = false;

      if (isIdbPhotoRef(nextCustom)) {
        const resolved = await resolvePhotoValueAsync(nextCustom);
        nextCustom = resolved && isSafePhotoDataUrl(resolved) ? resolved : undefined;
        recordChanged = true;
      }
      if (isIdbPhotoRef(nextGoogle)) {
        const resolved = await resolvePhotoValueAsync(nextGoogle);
        nextGoogle = resolved && isSafePhotoDataUrl(resolved) ? resolved : undefined;
        recordChanged = true;
      }

      if (recordChanged) changed = true;
      return recordChanged
        ? { ...b, customPhotoDataUrl: nextCustom, googlePhotoDataUrl: nextGoogle }
        : b;
    }),
  );
  return { birthdays: changed ? hydrated : birthdays, changed };
}

export async function hydrateRemindersPhotos(reminders: CustomReminder[]): Promise<{
  reminders: CustomReminder[];
  changed: boolean;
}> {
  let changed = false;
  const hydrated = await Promise.all(
    reminders.map(async (r) => {
      if (!isIdbPhotoRef(r.photoDataUrl)) return r;
      const resolved = await resolvePhotoValueAsync(r.photoDataUrl);
      const nextPhoto = resolved && isSafePhotoDataUrl(resolved) ? resolved : undefined;
      changed = true;
      return { ...r, photoDataUrl: nextPhoto };
    }),
  );
  return { reminders: changed ? hydrated : reminders, changed };
}

export function hasPendingIdbPhotoRefs(
  birthdays: Birthday[],
  reminders: CustomReminder[],
): boolean {
  return (
    birthdays.some((b) => isIdbPhotoRef(b.customPhotoDataUrl) || isIdbPhotoRef(b.googlePhotoDataUrl)) ||
    reminders.some((r) => isIdbPhotoRef(r.photoDataUrl))
  );
}

export function loadBirthdays(): Birthday[] {
  let rawStored: string | null = null;
  let alreadySeeded = false;
  try {
    alreadySeeded = window.localStorage.getItem(STORAGE_KEYS.seeded) === '1';
    rawStored = window.localStorage.getItem(STORAGE_KEYS.birthdays);
  } catch {
    return [];
  }

  if (!alreadySeeded && !rawStored) {
    try {
      window.localStorage.setItem(STORAGE_KEYS.seeded, '1');
    } catch {
      // Ignore storage refusal in read-only/private contexts.
    }
    return [];
  }

  if (!rawStored) return [];
  try {
    const data = JSON.parse(rawStored) as unknown;
    const list = Array.isArray(data)
      ? data.filter((item): item is Birthday => isValidBirthdayRecord(item, { allowIdbRefs: true }))
      : [];
    if (isIndexedDbAvailable()) {
      const { slimBirthdays, activeKeys, offloadedAny } = offloadBirthdaysPhotosForStorage(list);
      if (offloadedAny) {
        safeWriteJson(STORAGE_KEYS.birthdays, slimBirthdays);
        void pruneUnusedPhotoBlobs('bday:', activeKeys);
      }
    }
    return list;
  } catch {
    return [];
  }
}

export function saveBirthdays(birthdays: Birthday[]): boolean {
  cancelScheduledWrite(STORAGE_KEYS.birthdays);
  return safeWriteJson(STORAGE_KEYS.birthdays, serializeBirthdaysForStorage(birthdays));
}

export function scheduleBirthdaysSave(
  birthdays: Birthday[],
  onResult?: (ok: boolean) => void,
): void {
  scheduleStorageWrite(
    STORAGE_KEYS.birthdays,
    () => serializeBirthdaysForStorage(birthdays),
    320,
    onResult,
  );
}

export function loadCustomHolidays(): Holiday[] {
  const data = safeReadJson<unknown>(STORAGE_KEYS.customHolidays, []);
  return Array.isArray(data) ? data.filter(isValidHolidayRecord) : [];
}

export function saveCustomHolidays(holidays: Holiday[]): boolean {
  cancelScheduledWrite(STORAGE_KEYS.customHolidays);
  return safeWriteJson(STORAGE_KEYS.customHolidays, holidays);
}

export function scheduleCustomHolidaysSave(
  holidays: Holiday[],
  onResult?: (ok: boolean) => void,
): void {
  scheduleStorageWrite(STORAGE_KEYS.customHolidays, () => holidays, 320, onResult);
}

export function loadCustomReminders(): CustomReminder[] {
  const data = safeReadJson<unknown>(STORAGE_KEYS.customReminders, []);
  const list = Array.isArray(data)
    ? data.filter((item): item is CustomReminder =>
        isValidReminderRecord(item, { allowIdbRefs: true }),
      )
    : [];
  if (isIndexedDbAvailable()) {
    const { slimReminders, activeKeys, offloadedAny } = offloadRemindersPhotosForStorage(list);
    if (offloadedAny) {
      safeWriteJson(STORAGE_KEYS.customReminders, slimReminders);
      void pruneUnusedPhotoBlobs('rem:', activeKeys);
    }
  }
  return list;
}

export function saveCustomReminders(reminders: CustomReminder[]): boolean {
  cancelScheduledWrite(STORAGE_KEYS.customReminders);
  return safeWriteJson(STORAGE_KEYS.customReminders, serializeRemindersForStorage(reminders));
}

export function scheduleCustomRemindersSave(
  reminders: CustomReminder[],
  onResult?: (ok: boolean) => void,
): void {
  scheduleStorageWrite(
    STORAGE_KEYS.customReminders,
    () => serializeRemindersForStorage(reminders),
    320,
    onResult,
  );
}

export function sanitizePreferences(raw: unknown, base: AppPreferences): AppPreferences {
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  return {
    digitScript: r.digitScript === 'en' ? 'en' : r.digitScript === 'ne' ? 'ne' : base.digitScript,
    notificationsEnabled:
      typeof r.notificationsEnabled === 'boolean' ? r.notificationsEnabled : base.notificationsEnabled,
    birthdayNotificationsEnabled:
      typeof r.birthdayNotificationsEnabled === 'boolean'
        ? r.birthdayNotificationsEnabled
        : base.birthdayNotificationsEnabled,
    holidayNotificationsEnabled:
      typeof r.holidayNotificationsEnabled === 'boolean'
        ? r.holidayNotificationsEnabled
        : base.holidayNotificationsEnabled,
    reminderNotificationsEnabled:
      typeof r.reminderNotificationsEnabled === 'boolean'
        ? r.reminderNotificationsEnabled
        : base.reminderNotificationsEnabled,
    hapticsEnabled:
      typeof r.hapticsEnabled === 'boolean' ? r.hapticsEnabled : base.hapticsEnabled,
    weeklyProfile:
      typeof r.weeklyProfile === 'string' && VALID_WEEKLY_PROFILES.has(r.weeklyProfile as WeeklyHolidayProfile)
        ? (r.weeklyProfile as WeeklyHolidayProfile)
        : base.weeklyProfile,
    customSaturdayOff:
      typeof r.customSaturdayOff === 'boolean' ? r.customSaturdayOff : base.customSaturdayOff,
    customSundayOff:
      typeof r.customSundayOff === 'boolean' ? r.customSundayOff : base.customSundayOff,
    showRegionalHolidays:
      typeof r.showRegionalHolidays === 'boolean' ? r.showRegionalHolidays : base.showRegionalHolidays,
    themeMode:
      typeof r.themeMode === 'string' && VALID_THEME_MODES.has(r.themeMode as ThemeMode)
        ? (r.themeMode as ThemeMode)
        : base.themeMode,
    pitchBlack: typeof r.pitchBlack === 'boolean' ? r.pitchBlack : base.pitchBlack,
    useDynamicColors:
      typeof r.useDynamicColors === 'boolean' ? r.useDynamicColors : base.useDynamicColors,
    enableHolidayStyling:
      typeof r.enableHolidayStyling === 'boolean' ? r.enableHolidayStyling : base.enableHolidayStyling,
    showDayOffLabel:
      typeof r.showDayOffLabel === 'boolean' ? r.showDayOffLabel : base.showDayOffLabel,
    holidayAccentStyle:
      typeof r.holidayAccentStyle === 'string' &&
      VALID_ACCENT_STYLES.has(r.holidayAccentStyle as HolidayAccentStyle)
        ? (r.holidayAccentStyle as HolidayAccentStyle)
        : base.holidayAccentStyle,
    holidayColorPreset:
      typeof r.holidayColorPreset === 'string' &&
      VALID_HOLIDAY_COLORS.has(r.holidayColorPreset as HolidayColorPreset)
        ? (r.holidayColorPreset as HolidayColorPreset)
        : base.holidayColorPreset,
    festivalTheme:
      typeof r.festivalTheme === 'string' &&
      VALID_FESTIVAL_THEMES.has(r.festivalTheme as FestivalThemeId)
        ? (r.festivalTheme as FestivalThemeId)
        : base.festivalTheme,
    festivalDecorationsEnabled:
      typeof r.festivalDecorationsEnabled === 'boolean'
        ? r.festivalDecorationsEnabled
        : base.festivalDecorationsEnabled,
    dateDisplayMode:
      typeof r.dateDisplayMode === 'string' &&
      VALID_DATE_MODES.has(r.dateDisplayMode as DateDisplayMode)
        ? (r.dateDisplayMode as DateDisplayMode)
        : base.dateDisplayMode,
    weekStartsOn: r.weekStartsOn === 1 ? 1 : r.weekStartsOn === 0 ? (0 as WeekStartDay) : base.weekStartsOn,
    notificationSound:
      typeof r.notificationSound === 'string' &&
      VALID_SOUND_MODES.has(r.notificationSound as NotificationSoundMode)
        ? (r.notificationSound as NotificationSoundMode)
        : base.notificationSound,
    hapticIntensity:
      typeof r.hapticIntensity === 'string' &&
      VALID_HAPTIC_INTENSITIES.has(r.hapticIntensity as HapticIntensity)
        ? (r.hapticIntensity as HapticIntensity)
        : base.hapticIntensity,
    dashboardShowBirthdays:
      typeof r.dashboardShowBirthdays === 'boolean'
        ? r.dashboardShowBirthdays
        : base.dashboardShowBirthdays,
    dashboardShowHolidays:
      typeof r.dashboardShowHolidays === 'boolean'
        ? r.dashboardShowHolidays
        : base.dashboardShowHolidays,
    dashboardShowReminders:
      typeof r.dashboardShowReminders === 'boolean'
        ? r.dashboardShowReminders
        : base.dashboardShowReminders,
  };
}

export function loadPreferences(): AppPreferences {
  const raw = safeReadJson<unknown>(STORAGE_KEYS.preferences, {});
  return sanitizePreferences(raw, DEFAULT_PREFERENCES);
}

export function savePreferences(prefs: AppPreferences): boolean {
  cancelScheduledWrite(STORAGE_KEYS.preferences);
  return safeWriteJson(STORAGE_KEYS.preferences, prefs);
}

export function schedulePreferencesSave(prefs: AppPreferences): void {
  scheduleStorageWrite(STORAGE_KEYS.preferences, () => prefs, 240);
}

export function loadReminderLog(): Record<string, ReminderLogEntry> {
  const raw = safeReadJson<unknown>(STORAGE_KEYS.reminderLog, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw as Record<string, ReminderLogEntry>;
}

export function saveReminderLog(log: Record<string, ReminderLogEntry>): boolean {
  cancelScheduledWrite(STORAGE_KEYS.reminderLog);
  const entries = Object.entries(log);
  const trimmed = entries.length > 100 ? Object.fromEntries(entries.slice(-100)) : log;
  return safeWriteJson(STORAGE_KEYS.reminderLog, trimmed);
}

export function scheduleReminderLogSave(log: Record<string, ReminderLogEntry>): void {
  scheduleStorageWrite(
    STORAGE_KEYS.reminderLog,
    () => {
      const entries = Object.entries(log);
      return entries.length > 100 ? Object.fromEntries(entries.slice(-100)) : log;
    },
    350,
  );
}

const VALID_PHOTO_PREFS = new Set<BirthdayPhotoPreference>(['google', 'custom', 'initials']);
const VALID_DATE_SOURCES = new Set<BirthdayDateSource>(['bs', 'ad-imported']);

export function isValidBirthdayRecord(
  item: unknown,
  options?: { allowIdbRefs?: boolean },
): item is Birthday {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  const allowIdbRefs = Boolean(options?.allowIdbRefs);
  const validBirthYear =
    r.bsBirthYear === undefined ||
    r.bsBirthYear === null ||
    (typeof r.bsBirthYear === 'number' &&
      Number.isInteger(r.bsBirthYear) &&
      r.bsBirthYear >= BS_MIN_YEAR &&
      r.bsBirthYear <= BS_MAX_YEAR);

  const validStrings =
    (r.note === undefined || typeof r.note === 'string') &&
    (r.phone === undefined || typeof r.phone === 'string') &&
    (r.relationship === undefined || typeof r.relationship === 'string') &&
    (r.bsConversionNote === undefined || typeof r.bsConversionNote === 'string') &&
    (r.updatedAt === undefined || typeof r.updatedAt === 'string');

  const validPhotoPref =
    r.photoPreference === undefined ||
    (typeof r.photoPreference === 'string' &&
      VALID_PHOTO_PREFS.has(r.photoPreference as BirthdayPhotoPreference));
  const validDateSource =
    r.dateSource === undefined ||
    (typeof r.dateSource === 'string' && VALID_DATE_SOURCES.has(r.dateSource as BirthdayDateSource));
  const validCustomPhoto =
    r.customPhotoDataUrl === undefined ||
    isSafePhotoDataUrl(r.customPhotoDataUrl) ||
    (allowIdbRefs && isIdbPhotoRef(r.customPhotoDataUrl));
  const validGooglePhotoData =
    r.googlePhotoDataUrl === undefined ||
    isSafePhotoDataUrl(r.googlePhotoDataUrl) ||
    (allowIdbRefs && isIdbPhotoRef(r.googlePhotoDataUrl));
  const validGooglePhotoUrl =
    r.googlePhotoUrl === undefined || isSafeHttpOrDataPhotoUrl(r.googlePhotoUrl);
  const validGooglePhotoDefault =
    r.googlePhotoDefault === undefined || typeof r.googlePhotoDefault === 'boolean';
  const validVerified =
    r.bsConversionVerified === undefined || typeof r.bsConversionVerified === 'boolean';
  const validOriginalAd =
    r.originalAdBirthdate === undefined ||
    (typeof r.originalAdBirthdate === 'object' &&
      r.originalAdBirthdate !== null &&
      isValidGregorianBirthdayDate(r.originalAdBirthdate as Birthday['originalAdBirthdate']));
  const validGoogleContact =
    r.googleContact === undefined ||
    (typeof r.googleContact === 'object' &&
      r.googleContact !== null &&
      typeof (r.googleContact as Record<string, unknown>).resourceName === 'string' &&
      ((r.googleContact as Record<string, unknown>).resourceName as string).startsWith('people/'));

  return (
    typeof r.id === 'string' &&
    r.id.trim().length > 0 &&
    typeof r.name === 'string' &&
    r.name.trim().length > 0 &&
    validBirthYear &&
    typeof r.bsMonth === 'number' &&
    Number.isInteger(r.bsMonth) &&
    r.bsMonth >= 1 &&
    r.bsMonth <= 12 &&
    typeof r.bsDay === 'number' &&
    Number.isInteger(r.bsDay) &&
    r.bsDay >= 1 &&
    r.bsDay <= 32 &&
    typeof r.remindDaysBefore === 'number' &&
    VALID_LEADS.has(r.remindDaysBefore as ReminderLeadDays) &&
    validStrings &&
    validPhotoPref &&
    validDateSource &&
    validCustomPhoto &&
    validGooglePhotoData &&
    validGooglePhotoUrl &&
    validGooglePhotoDefault &&
    validVerified &&
    validOriginalAd &&
    validGoogleContact
  );
}

export function isValidHolidayRecord(item: unknown): item is Holiday {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  const validScope = r.scope === undefined || (typeof r.scope === 'string' && VALID_SCOPES.has(r.scope));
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
    VALID_CATEGORIES.has(r.category) &&
    validScope
  );
}

export function isSafePhotoDataUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  if (val.length > 260_000) return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val);
}

export function isValidReminderRecord(
  item: unknown,
  options?: { allowIdbRefs?: boolean },
): item is CustomReminder {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  const allowIdbRefs = Boolean(options?.allowIdbRefs);
  const validTime =
    r.time === undefined ||
    (typeof r.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time));
  const validAdvance =
    r.advanceDays === undefined ||
    (typeof r.advanceDays === 'number' &&
      Number.isInteger(r.advanceDays) &&
      r.advanceDays >= 0 &&
      r.advanceDays <= 60);
  const validRepeat =
    r.repeat === undefined ||
    (typeof r.repeat === 'string' && VALID_REPEATS.has(r.repeat as ReminderRepeat));
  const validCategory =
    r.category === undefined ||
    (typeof r.category === 'string' && VALID_EVENT_CATEGORIES.has(r.category as EventCategory));
  const validPhoto =
    r.photoDataUrl === undefined ||
    isSafePhotoDataUrl(r.photoDataUrl) ||
    (allowIdbRefs && isIdbPhotoRef(r.photoDataUrl));
  const validStrings =
    (r.note === undefined || typeof r.note === 'string') &&
    (r.location === undefined || typeof r.location === 'string') &&
    (r.contactName === undefined || typeof r.contactName === 'string') &&
    (r.contactPhone === undefined || typeof r.contactPhone === 'string') &&
    (r.completedAt === undefined || r.completedAt === null || typeof r.completedAt === 'string') &&
    (r.snoozedUntil === undefined || r.snoozedUntil === null || typeof r.snoozedUntil === 'string');

  return (
    typeof r.id === 'string' &&
    r.id.trim().length > 0 &&
    typeof r.title === 'string' &&
    r.title.trim().length > 0 &&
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
    validTime &&
    validAdvance &&
    validRepeat &&
    validCategory &&
    validPhoto &&
    validStrings
  );
}

export const DEFAULT_DRIVE_BACKUP_META: DriveBackupMeta = {
  autoBackupFrequency: 'off',
  lastBackupAt: null,
  lastBackupStatus: 'idle',
  lastBackupError: null,
  lastBackupSizeBytes: null,
  lastBackupFileId: null,
  lastAccountEmail: null,
  lastAccountName: null,
  lastLocalBackupAt: null,
  lastLocalBackupRecordsCount: null,
};

const VALID_AUTO_FREQUENCIES = new Set<AutoBackupFrequency>(['off', 'daily', 'weekly']);
const VALID_DRIVE_STATUSES = new Set<DriveBackupStatus>(['idle', 'success', 'error']);

export function sanitizeDriveBackupMeta(raw: unknown): DriveBackupMeta {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_DRIVE_BACKUP_META };
  const r = raw as Record<string, unknown>;
  return {
    autoBackupFrequency:
      typeof r.autoBackupFrequency === 'string' &&
      VALID_AUTO_FREQUENCIES.has(r.autoBackupFrequency as AutoBackupFrequency)
        ? (r.autoBackupFrequency as AutoBackupFrequency)
        : 'off',
    lastBackupAt: typeof r.lastBackupAt === 'string' ? r.lastBackupAt : null,
    lastBackupStatus:
      typeof r.lastBackupStatus === 'string' &&
      VALID_DRIVE_STATUSES.has(r.lastBackupStatus as DriveBackupStatus)
        ? (r.lastBackupStatus as DriveBackupStatus)
        : 'idle',
    lastBackupError: typeof r.lastBackupError === 'string' ? r.lastBackupError : null,
    lastBackupSizeBytes:
      typeof r.lastBackupSizeBytes === 'number' && Number.isFinite(r.lastBackupSizeBytes)
        ? r.lastBackupSizeBytes
        : null,
    lastBackupFileId: typeof r.lastBackupFileId === 'string' ? r.lastBackupFileId : null,
    lastAccountEmail: typeof r.lastAccountEmail === 'string' ? r.lastAccountEmail : null,
    lastAccountName: typeof r.lastAccountName === 'string' ? r.lastAccountName : null,
    lastLocalBackupAt: typeof r.lastLocalBackupAt === 'string' ? r.lastLocalBackupAt : null,
    lastLocalBackupRecordsCount:
      typeof r.lastLocalBackupRecordsCount === 'number' &&
      Number.isFinite(r.lastLocalBackupRecordsCount)
        ? r.lastLocalBackupRecordsCount
        : null,
  };
}

export function loadDriveBackupMeta(): DriveBackupMeta {
  return sanitizeDriveBackupMeta(safeReadJson<unknown>(STORAGE_KEYS.driveMeta, {}));
}

export function saveDriveBackupMeta(meta: DriveBackupMeta): boolean {
  return safeWriteJson(STORAGE_KEYS.driveMeta, meta);
}

export function clearDriveAccountMeta(meta: DriveBackupMeta): DriveBackupMeta {
  const next: DriveBackupMeta = {
    ...meta,
    lastAccountEmail: null,
    lastAccountName: null,
    lastBackupFileId: null,
    autoBackupFrequency: 'off',
  };
  saveDriveBackupMeta(next);
  return next;
}

export function isAutoBackupDue(meta: DriveBackupMeta, nowMs: number = Date.now()): boolean {
  if (meta.autoBackupFrequency === 'off') return false;
  if (!meta.lastBackupAt) return true;
  const lastMs = Date.parse(meta.lastBackupAt);
  if (!Number.isFinite(lastMs)) return true;
  const elapsedMs = nowMs - lastMs;
  const intervalMs =
    meta.autoBackupFrequency === 'daily' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
  return elapsedMs >= intervalMs;
}

export const DEFAULT_CONTACTS_SYNC_META: GoogleContactsSyncMeta = {
  autoSyncEnabled: false,
  conflictStrategy: 'ask',
  photoOverwritePreference: 'ask',
  lastSyncAt: null,
  lastSyncStatus: 'idle',
  lastSyncError: null,
  lastSyncSummary: null,
  lastAccountEmail: null,
  lastAccountName: null,
  nextSyncToken: null,
};

const VALID_CONFLICT_STRATEGIES = new Set<ContactConflictStrategy>([
  'ask',
  'prefer-nepaayu',
  'prefer-google',
]);
const VALID_PHOTO_OVERWRITES = new Set<PhotoSyncOverwritePreference>([
  'ask',
  'prefer-google',
  'prefer-custom',
]);
const VALID_SYNC_STATES = new Set<GoogleContactsSyncState>([
  'idle',
  'syncing',
  'success',
  'partial',
  'error',
]);

export function sanitizeContactsSyncMeta(raw: unknown): GoogleContactsSyncMeta {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CONTACTS_SYNC_META };
  const r = raw as Record<string, unknown>;
  return {
    autoSyncEnabled:
      typeof r.autoSyncEnabled === 'boolean' ? r.autoSyncEnabled : DEFAULT_CONTACTS_SYNC_META.autoSyncEnabled,
    conflictStrategy:
      typeof r.conflictStrategy === 'string' &&
      VALID_CONFLICT_STRATEGIES.has(r.conflictStrategy as ContactConflictStrategy)
        ? (r.conflictStrategy as ContactConflictStrategy)
        : DEFAULT_CONTACTS_SYNC_META.conflictStrategy,
    photoOverwritePreference:
      typeof r.photoOverwritePreference === 'string' &&
      VALID_PHOTO_OVERWRITES.has(r.photoOverwritePreference as PhotoSyncOverwritePreference)
        ? (r.photoOverwritePreference as PhotoSyncOverwritePreference)
        : DEFAULT_CONTACTS_SYNC_META.photoOverwritePreference,
    lastSyncAt: typeof r.lastSyncAt === 'string' ? r.lastSyncAt : null,
    lastSyncStatus:
      typeof r.lastSyncStatus === 'string' &&
      VALID_SYNC_STATES.has(r.lastSyncStatus as GoogleContactsSyncState)
        ? (r.lastSyncStatus as GoogleContactsSyncState)
        : 'idle',
    lastSyncError: typeof r.lastSyncError === 'string' ? r.lastSyncError : null,
    lastSyncSummary: typeof r.lastSyncSummary === 'string' ? r.lastSyncSummary : null,
    lastAccountEmail: typeof r.lastAccountEmail === 'string' ? r.lastAccountEmail : null,
    lastAccountName: typeof r.lastAccountName === 'string' ? r.lastAccountName : null,
    nextSyncToken: typeof r.nextSyncToken === 'string' ? r.nextSyncToken : null,
  };
}

export function loadContactsSyncMeta(): GoogleContactsSyncMeta {
  return sanitizeContactsSyncMeta(safeReadJson<unknown>(STORAGE_KEYS.contactsSyncMeta, {}));
}

export function saveContactsSyncMeta(meta: GoogleContactsSyncMeta): boolean {
  return safeWriteJson(STORAGE_KEYS.contactsSyncMeta, meta);
}

export function clearContactsSyncAccountMeta(meta: GoogleContactsSyncMeta): GoogleContactsSyncMeta {
  const next: GoogleContactsSyncMeta = {
    ...meta,
    autoSyncEnabled: false,
    lastAccountEmail: null,
    lastAccountName: null,
    nextSyncToken: null,
    lastSyncStatus: 'idle',
    lastSyncError: null,
  };
  saveContactsSyncMeta(next);
  return next;
}

export function loadContactsConflicts(): ContactSyncConflict[] {
  const raw = safeReadJson<unknown>(STORAGE_KEYS.contactsConflicts, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is ContactSyncConflict =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as ContactSyncConflict).id === 'string' &&
      typeof (item as ContactSyncConflict).birthdayId === 'string' &&
      typeof (item as ContactSyncConflict).resourceName === 'string',
  );
}

export function saveContactsConflicts(conflicts: ContactSyncConflict[]): boolean {
  return safeWriteJson(STORAGE_KEYS.contactsConflicts, conflicts);
}

function resolveBirthdaysForBackupSync(birthdays: Birthday[]): Birthday[] {
  return birthdays.map((b) => {
    const custom = isIdbPhotoRef(b.customPhotoDataUrl)
      ? resolveCachedPhotoValue(b.customPhotoDataUrl) ?? undefined
      : b.customPhotoDataUrl;
    const google = isIdbPhotoRef(b.googlePhotoDataUrl)
      ? resolveCachedPhotoValue(b.googlePhotoDataUrl) ?? undefined
      : b.googlePhotoDataUrl;
    if (custom === b.customPhotoDataUrl && google === b.googlePhotoDataUrl) return b;
    return { ...b, customPhotoDataUrl: custom, googlePhotoDataUrl: google };
  });
}

function resolveRemindersForBackupSync(reminders: CustomReminder[]): CustomReminder[] {
  return reminders.map((r) => {
    if (!isIdbPhotoRef(r.photoDataUrl)) return r;
    const resolved = resolveCachedPhotoValue(r.photoDataUrl) ?? undefined;
    return { ...r, photoDataUrl: resolved };
  });
}

export async function createResolvedStructuredBackupPayload(params: {
  birthdays: Birthday[];
  customHolidays: Holiday[];
  customReminders: CustomReminder[];
  preferences: AppPreferences;
  sections: BackupSections;
  now?: Date;
}): Promise<BackupPayload> {
  const [{ birthdays }, { reminders }] = await Promise.all([
    params.sections.birthdays
      ? hydrateBirthdaysPhotos(params.birthdays)
      : Promise.resolve({ birthdays: params.birthdays, changed: false }),
    params.sections.reminders
      ? hydrateRemindersPhotos(params.customReminders)
      : Promise.resolve({ reminders: params.customReminders, changed: false }),
  ]);
  return createStructuredBackupPayload({
    ...params,
    birthdays,
    customReminders: reminders,
  });
}

export async function readEmergencyBackupPayload(): Promise<BackupPayload> {
  const rawBirthdays = loadBirthdays();
  const rawHolidays = loadCustomHolidays();
  const rawReminders = loadCustomReminders();
  const preferences = loadPreferences();
  return createResolvedStructuredBackupPayload({
    birthdays: rawBirthdays,
    customHolidays: rawHolidays,
    customReminders: rawReminders,
    preferences,
    sections: { birthdays: true, holidays: true, reminders: true, preferences: true },
  });
}

export function createStructuredBackupPayload(params: {
  birthdays: Birthday[];
  customHolidays: Holiday[];
  customReminders: CustomReminder[];
  preferences: AppPreferences;
  sections: BackupSections;
  now?: Date;
}): BackupPayload {
  const { birthdays, customHolidays, customReminders, preferences, sections, now } = params;
  const ktm = getKathmanduDateTime(now ?? new Date());
  const onlyBirthdays =
    sections.birthdays && !sections.holidays && !sections.reminders && !sections.preferences;
  const onlyHolidays =
    !sections.birthdays && sections.holidays && !sections.reminders && !sections.preferences;
  const scope: BackupScope = onlyBirthdays ? 'birthdays' : onlyHolidays ? 'holidays' : 'full';

  const payload: BackupPayload = {
    appName: 'Nepaayu Calendar',
    schema: BACKUP_SCHEMA,
    version: BACKUP_VERSION,
    scope,
    sections: { ...sections },
    exportedAt: (now ?? new Date()).toISOString(),
    exportedAtBs: `${formatBsDateFull(ktm.bs, 'en')} BS (${ktm.bsIso})`,
    exportedAtAd: `${formatAdDateFull(ktm.ad)} (${ktm.adIso})`,
  };

  if (sections.birthdays) {
    payload.birthdays = resolveBirthdaysForBackupSync(birthdays);
  }
  if (sections.holidays) {
    payload.customHolidays = customHolidays.map((h) => ({ ...h, isCustom: true }));
  }
  if (sections.reminders) {
    payload.customReminders = resolveRemindersForBackupSync(customReminders);
  }
  if (sections.preferences) {
    payload.preferences = { ...preferences };
  }
  return payload;
}

export function createBackupPayload(
  birthdays: Birthday[],
  customHolidays: Holiday[],
  preferences: AppPreferences,
  scope: BackupScope = 'full',
  customReminders: CustomReminder[] = [],
): BackupPayload {
  const sections: BackupSections =
    scope === 'birthdays'
      ? { birthdays: true, holidays: false, reminders: false, preferences: false }
      : scope === 'holidays'
        ? { birthdays: false, holidays: true, reminders: false, preferences: false }
        : { birthdays: true, holidays: true, reminders: true, preferences: true };
  return createStructuredBackupPayload({
    birthdays,
    customHolidays,
    customReminders,
    preferences,
    sections,
  });
}

export function parseBackupJson(
  rawText: string,
  expectedScope?: BackupScope,
): {
  ok: boolean;
  error?: string;
  birthdays: Birthday[];
  customHolidays: Holiday[];
  customReminders?: CustomReminder[];
  preferences?: Partial<AppPreferences>;
  summary?: BackupSummary;
} {
  if (!rawText || !rawText.trim()) {
    return {
      ok: false,
      error: 'The selected file is empty.',
      birthdays: [],
      customHolidays: [],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'Invalid JSON syntax. Your existing data was not changed.',
      birthdays: [],
      customHolidays: [],
    };
  }

  const warnings: string[] = [];

  if (Array.isArray(parsed)) {
    const birthdays = parsed.filter((item): item is Birthday => isValidBirthdayRecord(item));
    const holidays = parsed.filter(isValidHolidayRecord).map((h) => ({ ...h, isCustom: true }));
    const skippedCount = Math.max(0, parsed.length - birthdays.length - holidays.length);

    if (expectedScope === 'birthdays' && birthdays.length === 0) {
      return {
        ok: false,
        error: 'No valid birthday records were found in this file.',
        birthdays: [],
        customHolidays: [],
      };
    }
    if (expectedScope === 'holidays' && holidays.length === 0) {
      return {
        ok: false,
        error: 'No valid holiday records were found in this file.',
        birthdays: [],
        customHolidays: [],
      };
    }
    if (birthdays.length === 0 && holidays.length === 0) {
      return {
        ok: false,
        error: 'No valid birthdays or holidays were found in the JSON array.',
        birthdays: [],
        customHolidays: [],
      };
    }

    if (skippedCount > 0) {
      warnings.push(`${skippedCount} unrecognized item${skippedCount === 1 ? '' : 's'} will be skipped.`);
    }

    const detectedScope: BackupScope =
      birthdays.length > 0 && holidays.length === 0
        ? 'birthdays'
        : holidays.length > 0 && birthdays.length === 0
          ? 'holidays'
          : 'full';

    return {
      ok: true,
      birthdays: expectedScope === 'holidays' ? [] : birthdays,
      customHolidays: expectedScope === 'birthdays' ? [] : holidays,
      summary: {
        schema: 'raw-array',
        version: 1,
        scope: expectedScope ?? detectedScope,
        birthdaysCount: expectedScope === 'holidays' ? 0 : birthdays.length,
        customHolidaysCount: expectedScope === 'birthdays' ? 0 : holidays.length,
        includesPreferences: false,
        skippedCount,
        warnings,
      },
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      error: 'Backup file must be a JSON object or array.',
      birthdays: [],
      customHolidays: [],
    };
  }

  const obj = parsed as Record<string, unknown>;
  const version = typeof obj.version === 'number' ? obj.version : 1;
  if (version > BACKUP_VERSION) {
    return {
      ok: false,
      error: `Backup version v${version} is newer than this app supports (v${BACKUP_VERSION}). Update Nepaayu Calendar before importing.`,
      birthdays: [],
      customHolidays: [],
    };
  }

  const schema = typeof obj.schema === 'string' ? obj.schema : 'legacy-v1';
  if (obj.schema !== undefined && obj.schema !== BACKUP_SCHEMA) {
    return {
      ok: false,
      error: 'This JSON file does not match the Nepaayu Calendar backup format.',
      birthdays: [],
      customHolidays: [],
    };
  }

  const fileScope: BackupScope =
    obj.scope === 'birthdays' || obj.scope === 'holidays' || obj.scope === 'full'
      ? obj.scope
      : 'full';

  const rawBirthdays = Array.isArray(obj.birthdays) ? obj.birthdays : [];
  const rawHolidays = Array.isArray(obj.customHolidays)
    ? obj.customHolidays
    : Array.isArray(obj.holidays)
      ? obj.holidays
      : [];
  const rawReminders = Array.isArray(obj.customReminders) ? obj.customReminders : [];

  const validBirthdays = rawBirthdays.filter((item): item is Birthday => isValidBirthdayRecord(item));
  const validHolidays = rawHolidays
    .filter(isValidHolidayRecord)
    .map((h) => ({ ...h, isCustom: true }));
  const validReminders = rawReminders.filter((item): item is CustomReminder =>
    isValidReminderRecord(item),
  );

  const skippedBirthdays = rawBirthdays.length - validBirthdays.length;
  const skippedHolidays = rawHolidays.length - validHolidays.length;
  const skippedReminders = rawReminders.length - validReminders.length;
  const skippedCount = skippedBirthdays + skippedHolidays + skippedReminders;

  const finalBirthdays = expectedScope === 'holidays' ? [] : validBirthdays;
  const finalHolidays = expectedScope === 'birthdays' ? [] : validHolidays;
  const finalReminders =
    expectedScope === 'birthdays' || expectedScope === 'holidays' ? undefined : validReminders;
  const finalPrefs =
    expectedScope === 'birthdays' || expectedScope === 'holidays'
      ? undefined
      : obj.preferences && typeof obj.preferences === 'object'
        ? (obj.preferences as Partial<AppPreferences>)
        : undefined;

  if (expectedScope === 'birthdays' && rawBirthdays.length === 0) {
    return {
      ok: false,
      error: 'This backup does not contain any birthday records.',
      birthdays: [],
      customHolidays: [],
    };
  }

  if (expectedScope === 'holidays' && rawHolidays.length === 0) {
    return {
      ok: false,
      error: 'This backup does not contain any custom holiday records.',
      birthdays: [],
      customHolidays: [],
    };
  }

  if (
    finalBirthdays.length === 0 &&
    finalHolidays.length === 0 &&
    (!finalReminders || finalReminders.length === 0) &&
    !finalPrefs &&
    rawBirthdays.length + rawHolidays.length + rawReminders.length > 0
  ) {
    return {
      ok: false,
      error: 'No valid entries matched the expected Bikram Sambat date schema.',
      birthdays: [],
      customHolidays: [],
    };
  }

  if (skippedBirthdays > 0) {
    warnings.push(`${skippedBirthdays} invalid birthday${skippedBirthdays === 1 ? '' : 's'} skipped.`);
  }
  if (skippedHolidays > 0) {
    warnings.push(`${skippedHolidays} invalid holiday${skippedHolidays === 1 ? '' : 's'} skipped.`);
  }
  if (skippedReminders > 0) {
    warnings.push(`${skippedReminders} invalid reminder${skippedReminders === 1 ? '' : 's'} skipped.`);
  }
  if (expectedScope && fileScope !== expectedScope && fileScope === 'full') {
    warnings.push(
      `Only ${expectedScope === 'birthdays' ? 'birthdays' : 'custom holidays'} will be imported from this full backup.`,
    );
  }

  return {
    ok: true,
    birthdays: finalBirthdays,
    customHolidays: finalHolidays,
    customReminders: finalReminders,
    preferences: finalPrefs,
    summary: {
      schema,
      version,
      scope: expectedScope ?? fileScope,
      appName: typeof obj.appName === 'string' ? obj.appName : undefined,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined,
      exportedAtBs: typeof obj.exportedAtBs === 'string' ? obj.exportedAtBs : undefined,
      exportedAtAd: typeof obj.exportedAtAd === 'string' ? obj.exportedAtAd : undefined,
      birthdaysCount: finalBirthdays.length,
      customHolidaysCount: finalHolidays.length,
      customRemindersCount: finalReminders ? finalReminders.length : 0,
      includesPreferences: Boolean(finalPrefs),
      skippedCount,
      warnings,
    },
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
