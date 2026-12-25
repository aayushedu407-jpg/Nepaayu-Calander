export type DigitScript = 'ne' | 'en';

export type TabId = 'calendar' | 'yearly' | 'birthdays' | 'holidays' | 'alerts' | 'settings';

export type HolidayCategory = 'Public' | 'Regional' | 'Cultural' | 'Optional' | 'Personal';

export type HolidayScope =
  | 'national'
  | 'kathmandu-valley'
  | 'hills'
  | 'terai'
  | 'community'
  | 'personal';

export type WeeklyHolidayProfile = 'government' | 'standard' | 'custom';

export type ThemeMode = 'light' | 'dark' | 'system';

export type HolidayAccentStyle = 'soft-fill' | 'bordered' | 'minimal-dot';

export type HolidayColorPreset = 'rose' | 'vermilion' | 'plum' | 'amber' | 'teal';

export type DateDisplayMode = 'bs-ad' | 'bs-only' | 'ad-only';

export type WeekStartDay = 0 | 1; // 0 = Sunday, 1 = Monday

export type NotificationSoundMode = 'default' | 'silent';

export type HapticIntensity = 'light' | 'medium' | 'strong';

export type FestivalThemeId =
  | 'auto'
  | 'none'
  | 'dashain'
  | 'tihar'
  | 'christmas'
  | 'holi'
  | 'newyear'
  | 'losar';

export type ResolvedFestivalId = Exclude<FestivalThemeId, 'auto' | 'none'> | 'none';

export type ReminderLeadDays = 0 | 1 | 3 | 7;

export type ReminderRepeat = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';

export type EventCategory =
  | 'general'
  | 'work'
  | 'family'
  | 'festival'
  | 'health'
  | 'finance'
  | 'other';

export interface BsDate {
  year: number;
  month: number; // 1-12 (Baisakh = 1, Chaitra = 12)
  day: number; // 1-32
}

export interface AdDate {
  year: number;
  month: number; // 1-12 (Jan = 1, Dec = 12)
  day: number; // 1-31
}

export interface KathmanduDateTime {
  ad: AdDate;
  bs: BsDate;
  weekdayIndex: number; // 0 = Sunday, 6 = Saturday
  hours: number;
  minutes: number;
  seconds: number;
  adIso: string; // YYYY-MM-DD
  bsIso: string; // YYYY-MM-DD
}

export interface Holiday {
  id: string;
  bsYear: number;
  bsMonth: number; // 1-12
  bsDay: number; // 1-32
  titleEn: string;
  titleNe: string;
  category: HolidayCategory;
  scope?: HolidayScope;
  description?: string;
  isCustom?: boolean;
  isProjected?: boolean;
}

export type BirthdayDateSource = 'bs' | 'ad-imported';

export type BirthdayPhotoPreference = 'google' | 'custom' | 'initials';

export type ContactSyncStatus =
  | 'local'
  | 'synced'
  | 'pending-push'
  | 'conflict'
  | 'missing-remote'
  | 'missing-birthday'
  | 'error';

export interface GregorianBirthdayDate {
  year?: number | null;
  month: number; // 1-12
  day: number; // 1-31
}

export interface BsBirthdayDateSnapshot {
  year?: number | null;
  month: number;
  day: number;
}

export interface GoogleContactLink {
  resourceName: string; // e.g. "people/c123456789"
  etag?: string;
  lastSyncedAt?: string;
  lastSyncedName?: string;
  lastSyncedNote?: string;
  lastSyncedAdDate?: GregorianBirthdayDate | null;
  lastSyncedBsDate?: BsBirthdayDateSnapshot;
  lastSyncedPhotoKey?: string;
  syncStatus?: ContactSyncStatus;
  lastError?: string;
}

export interface Birthday {
  id: string;
  name: string;
  bsBirthYear?: number | null; // 1970-2100 or null/undefined if unknown
  bsMonth: number; // 1-12
  bsDay: number; // 1-32
  note?: string;
  phone?: string;
  relationship?: string;
  remindDaysBefore: ReminderLeadDays;
  photoPreference?: BirthdayPhotoPreference;
  customPhotoDataUrl?: string;
  googlePhotoDataUrl?: string;
  googlePhotoUrl?: string;
  googlePhotoDefault?: boolean;
  dateSource?: BirthdayDateSource;
  originalAdBirthdate?: GregorianBirthdayDate;
  bsConversionVerified?: boolean;
  bsConversionNote?: string;
  googleContact?: GoogleContactLink;
  createdAt: string;
  updatedAt?: string;
}

export interface UpcomingBirthday extends Birthday {
  nextBs: BsDate;
  nextAd: AdDate;
  nextAdIso: string;
  nextWeekdayIndex: number;
  daysUntil: number;
  turningAge: number | null; // Strictly null when bsBirthYear is unknown
  wasClamped: boolean;
  isReminderDueToday: boolean;
}

export type ContactConflictStrategy = 'ask' | 'prefer-nepaayu' | 'prefer-google';
export type PhotoSyncOverwritePreference = 'ask' | 'prefer-google' | 'prefer-custom';
export type GoogleContactsSyncState = 'idle' | 'syncing' | 'success' | 'partial' | 'error';

export interface GoogleContactsSyncMeta {
  autoSyncEnabled: boolean;
  conflictStrategy: ContactConflictStrategy;
  photoOverwritePreference: PhotoSyncOverwritePreference;
  lastSyncAt: string | null;
  lastSyncStatus: GoogleContactsSyncState;
  lastSyncError: string | null;
  lastSyncSummary: string | null;
  lastAccountEmail: string | null;
  lastAccountName: string | null;
  nextSyncToken: string | null;
}

export interface ContactSyncConflict {
  id: string;
  birthdayId: string;
  resourceName: string;
  contactName: string;
  kind: 'birthday' | 'photo' | 'missing-remote' | 'missing-remote-birthday';
  detectedAt: string;
  nepaayuSummary: string;
  googleSummary: string;
  nepaayuBsDate?: BsBirthdayDateSnapshot;
  nepaayuPhotoUrl?: string;
  googleAdDate?: GregorianBirthdayDate | null;
  googleBsConverted?: {
    bsBirthYear: number | null;
    bsMonth: number;
    bsDay: number;
    verified: boolean;
    note?: string;
  } | null;
  googlePhotoUrl?: string;
  googlePhotoDefault?: boolean;
  googleEtag?: string;
  googleName?: string;
  googlePhone?: string;
}

export interface HolidayRulePreferences {
  weeklyProfile: WeeklyHolidayProfile;
  customSaturdayOff: boolean;
  customSundayOff: boolean;
  showRegionalHolidays: boolean;
}

export interface AppearancePreferences {
  themeMode: ThemeMode;
  pitchBlack: boolean;
  useDynamicColors: boolean;
  enableHolidayStyling: boolean;
  showDayOffLabel: boolean;
  holidayAccentStyle: HolidayAccentStyle;
  holidayColorPreset: HolidayColorPreset;
  festivalTheme: FestivalThemeId;
  festivalDecorationsEnabled: boolean;
}

export interface PersonalizationPreferences {
  dateDisplayMode: DateDisplayMode;
  weekStartsOn: WeekStartDay;
  notificationSound: NotificationSoundMode;
  hapticIntensity: HapticIntensity;
  dashboardShowBirthdays: boolean;
  dashboardShowHolidays: boolean;
  dashboardShowReminders: boolean;
}

export interface AppPreferences
  extends HolidayRulePreferences,
    AppearancePreferences,
    PersonalizationPreferences {
  digitScript: DigitScript;
  notificationsEnabled: boolean;
  birthdayNotificationsEnabled: boolean;
  holidayNotificationsEnabled: boolean;
  reminderNotificationsEnabled: boolean;
  hapticsEnabled: boolean;
}

export interface ReminderLogEntry {
  sentAt: string;
  birthdayName: string;
  daysUntil: number;
}

export interface CustomReminder {
  id: string;
  title: string;
  bsYear: number;
  bsMonth: number; // 1-12
  bsDay: number; // 1-32
  time?: string; // HH:mm (24h NPT)
  note?: string;
  advanceDays?: number; // 0 = on date, 1 = 1 day before, 7 = 1 week before, or custom N days
  repeat?: ReminderRepeat;
  completedAt?: string | null;
  snoozedUntil?: string | null; // ISO UTC timestamp
  location?: string;
  category?: EventCategory;
  contactName?: string;
  contactPhone?: string;
  photoDataUrl?: string; // Compressed JPEG/WebP data URL stored locally
  createdAt: string;
}

export interface UpcomingReminder extends CustomReminder {
  occurrenceBs: BsDate;
  ad: AdDate;
  adIso: string;
  weekdayIndex: number;
  daysUntil: number;
  isCompleted: boolean;
  isSnoozed: boolean;
}

export type DayAccentKind =
  | 'none'
  | 'weekly-sat'
  | 'weekly-sun'
  | 'national'
  | 'regional'
  | 'cultural'
  | 'personal';

export interface DayOffClassification {
  isSaturdayOff: boolean;
  isSundayGovOff: boolean;
  isSundayRuleEligible: boolean;
  isNationalHoliday: boolean;
  isRegionalHoliday: boolean;
  isCulturalObservance: boolean;
  isPersonalHoliday: boolean;
  isDayOff: boolean;
  accentKind: DayAccentKind;
  shortLabel: string | null;
  reasonText: string | null;
}

export interface CalendarCellData {
  bs: BsDate;
  ad: AdDate;
  weekdayIndex: number; // 0 = Sun, 6 = Sat
  isCurrentMonth: boolean;
  isToday: boolean;
  isSaturday: boolean;
  isPublicHoliday: boolean;
  isOutOfRange?: boolean;
  holidays: Holiday[];
  birthdays: UpcomingBirthday[];
  reminders?: UpcomingReminder[];
}

export type BackupScope = 'full' | 'birthdays' | 'holidays';

export interface BackupSections {
  birthdays: boolean;
  holidays: boolean;
  reminders: boolean;
  preferences: boolean;
}

export interface BackupPayload {
  appName?: string;
  schema: 'nepali-patro-backup';
  version: number;
  scope: BackupScope;
  sections?: BackupSections;
  exportedAt: string;
  exportedAtBs?: string;
  exportedAtAd?: string;
  birthdays?: Birthday[];
  customHolidays?: Holiday[];
  customReminders?: CustomReminder[];
  preferences?: Partial<AppPreferences>;
}

export interface BackupSummary {
  schema: string;
  version: number;
  scope: BackupScope;
  appName?: string;
  exportedAt?: string;
  exportedAtBs?: string;
  exportedAtAd?: string;
  birthdaysCount: number;
  customHolidaysCount: number;
  customRemindersCount?: number;
  includesPreferences: boolean;
  skippedCount: number;
  warnings: string[];
}

export type AutoBackupFrequency = 'off' | 'daily' | 'weekly';
export type DriveBackupStatus = 'idle' | 'success' | 'error';

/**
 * Non-sensitive backup status metadata stored locally.
 * Access tokens and credentials are NEVER stored here.
 */
export interface DriveBackupMeta {
  autoBackupFrequency: AutoBackupFrequency;
  lastBackupAt: string | null;
  lastBackupStatus: DriveBackupStatus;
  lastBackupError: string | null;
  lastBackupSizeBytes: number | null;
  lastBackupFileId: string | null;
  lastAccountEmail: string | null;
  lastAccountName: string | null;
  lastLocalBackupAt?: string | null;
  lastLocalBackupRecordsCount?: number | null;
}

export interface DriveBackupFileInfo {
  id: string;
  name: string;
  modifiedTime: string;
  sizeBytes: number | null;
  appProperties?: Record<string, string>;
}
