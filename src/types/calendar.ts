export type DigitScript = 'ne' | 'en';

export type TabId = 'calendar' | 'birthdays' | 'holidays' | 'alerts' | 'settings';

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

export interface Birthday {
  id: string;
  name: string;
  bsBirthYear: number; // 1970-2100
  bsMonth: number; // 1-12
  bsDay: number; // 1-32
  note?: string;
  remindDaysBefore: ReminderLeadDays;
  createdAt: string;
}

export interface UpcomingBirthday extends Birthday {
  nextBs: BsDate;
  nextAd: AdDate;
  nextAdIso: string;
  nextWeekdayIndex: number;
  daysUntil: number;
  turningAge: number;
  wasClamped: boolean;
  isReminderDueToday: boolean;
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
  festivalTheme: FestivalThemeId;
  festivalDecorationsEnabled: boolean;
}

export interface AppPreferences extends HolidayRulePreferences, AppearancePreferences {
  digitScript: DigitScript;
  notificationsEnabled: boolean;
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
  time?: string; // HH:mm
  note?: string;
  createdAt: string;
}

export interface UpcomingReminder extends CustomReminder {
  ad: AdDate;
  adIso: string;
  weekdayIndex: number;
  daysUntil: number;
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
}

export interface DriveBackupFileInfo {
  id: string;
  name: string;
  modifiedTime: string;
  sizeBytes: number | null;
  appProperties?: Record<string, string>;
}

