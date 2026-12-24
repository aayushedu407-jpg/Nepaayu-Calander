export type DigitScript = 'ne' | 'en';

export type TabId = 'calendar' | 'birthdays' | 'holidays';

export type HolidayCategory = 'Public' | 'Cultural' | 'Optional';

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

export interface AppPreferences {
  digitScript: DigitScript;
  notificationsEnabled: boolean;
}

export interface ReminderLogEntry {
  sentAt: string;
  birthdayName: string;
  daysUntil: number;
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
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  birthdays: Birthday[];
  customHolidays: Holiday[];
  preferences?: Partial<AppPreferences>;
}
