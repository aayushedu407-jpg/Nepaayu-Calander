import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackupModal } from './components/BackupModal';
import { BirthdayModal } from './components/BirthdayModal';
import { BirthdaysView } from './components/BirthdaysView';
import { BottomNav } from './components/BottomNav';
import { CalendarView } from './components/CalendarView';
import { Header } from './components/Header';
import { HolidayModal } from './components/HolidayModal';
import { HolidaysView } from './components/HolidaysView';
import { PickerSheet, type PickerOption } from './components/PickerSheet';
import { ReminderAlertBanner, ReminderDetailSheet } from './components/ReminderAlertBanner';
import { ReminderModal } from './components/ReminderModal';
import { AlertsView } from './components/AlertsView';
import { SettingsView } from './components/SettingsView';
import { SplashScreen } from './components/SplashScreen';
import { Toast, type ToastMessage } from './components/Toast';
import { getMergedHolidaysForYear } from './data/nepalHolidays';
import type {
  AppPreferences,
  AutoBackupFrequency,
  BackupScope,
  BackupSections,
  Birthday,
  BsDate,
  CustomReminder,
  DigitScript,
  DriveBackupMeta,
  Holiday,
  ReminderLogEntry,
  TabId,
  UpcomingBirthday,
} from './types/calendar';
import {
  computeAllUpcomingBirthdays,
  formatCountdownLabel,
  getUnsentDueReminders,
  makeReminderLogKey,
} from './utils/birthdays';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BS_MONTHS,
  buildMonthGrid,
  formatDigit,
  getBsMonthName,
  getKathmanduDateTime,
  shiftBsMonth,
} from './utils/bsCalendar';
import {
  triggerHapticLight,
  triggerHapticSelection,
  triggerHapticSuccess,
} from './utils/haptics';
import {
  hasKathmanduMinuteChanged,
  pushTabHistory,
  resolveBackAction,
} from './utils/navigationStack';
import {
  cancelBirthdayNotification,
  getBrowserNotificationPermission,
  initNativeNotificationChannel,
  isNativeNotificationsSupported,
  requestUnifiedNotificationPermission,
  scheduleBirthdayNotification,
  sendTestNotification,
  syncAllBirthdayNotifications,
  type UnifiedNotificationPermission,
} from './utils/nativeNotifications';
import {
  clearDriveAccessToken,
  connectGoogleDrive,
  disconnectGoogleDrive,
  initGoogleAuth,
} from './utils/googleAuth';
import { DriveAuthExpiredError, uploadDriveBackup } from './utils/googleDriveBackup';
import { computeAllUpcomingReminders } from './utils/reminders';
import {
  clearDriveAccountMeta,
  createStructuredBackupPayload,
  downloadJsonFile,
  isAutoBackupDue,
  loadBirthdays,
  loadCustomHolidays,
  loadCustomReminders,
  loadDriveBackupMeta,
  loadPreferences,
  loadReminderLog,
  sanitizePreferences,
  saveBirthdays,
  saveCustomHolidays,
  saveCustomReminders,
  saveDriveBackupMeta,
  savePreferences,
  saveReminderLog,
} from './utils/storage';
import {
  detectActiveFestival,
  detectDynamicColorSupport,
  resolveFestivalTheme,
  resolveThemeMode,
} from './utils/themes';

type PickerMode = 'none' | 'calendarMonth' | 'calendarYear' | 'holidayYear' | 'holidayMonth';

const BS_YEAR_VALUES = Array.from(
  { length: BS_MAX_YEAR - BS_MIN_YEAR + 1 },
  (_, i) => BS_MIN_YEAR + i,
);

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// Ensures the cold-launch splash runs strictly once per app session and never replays on navigation.
let hasPlayedColdSplash = false;

export default function App() {
  const [showSplash, setShowSplash] = useState(() => !hasPlayedColdSplash);
  const [appRevealed, setAppRevealed] = useState(() => hasPlayedColdSplash);
  const [nowKtm, setNowKtm] = useState(() => getKathmanduDateTime());
  const [activeTab, setActiveTab] = useState<TabId>('calendar');
  const [navStack, setNavStack] = useState<TabId[]>([]);
  const scrollPositionsRef = useRef<Partial<Record<TabId, number>>>({});
  const pendingScrollRestoreRef = useRef<number | null>(null);
  const lastExitAttemptRef = useRef<number | null>(null);

  const [birthdays, setBirthdays] = useState<Birthday[]>(() => loadBirthdays());
  const [customHolidays, setCustomHolidays] = useState<Holiday[]>(() => loadCustomHolidays());
  const [customReminders, setCustomReminders] = useState<CustomReminder[]>(() =>
    loadCustomReminders(),
  );
  const [preferences, setPreferences] = useState<AppPreferences>(() => loadPreferences());
  const [reminderLog, setReminderLog] = useState<Record<string, ReminderLogEntry>>(() =>
    loadReminderLog(),
  );
  const [driveMeta, setDriveMeta] = useState<DriveBackupMeta>(() => loadDriveBackupMeta());
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [driveUserEmail, setDriveUserEmail] = useState<string | null>(null);
  const [driveUserName, setDriveUserName] = useState<string | null>(null);
  const [isConnectingDrive, setIsConnectingDrive] = useState(false);
  const [driveAuthError, setDriveAuthError] = useState<string | null>(null);

  const [viewYear, setViewYear] = useState(() => getKathmanduDateTime().bs.year);
  const [viewMonth, setViewMonth] = useState(() => getKathmanduDateTime().bs.month);
  const [monthDirection, setMonthDirection] = useState<'next' | 'prev' | 'none'>('none');
  const [selectedDate, setSelectedDate] = useState<BsDate>(() => getKathmanduDateTime().bs);
  const [holidayYear, setHolidayYear] = useState(() => getKathmanduDateTime().bs.year);
  const [holidayMonthFilter, setHolidayMonthFilter] = useState<number>(0);

  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [reminderDetailOpen, setReminderDetailOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<PickerMode>('none');

  const [birthdayModalOpen, setBirthdayModalOpen] = useState(false);
  const [editingBirthday, setEditingBirthday] = useState<Birthday | null>(null);
  const [birthdayInitialDate, setBirthdayInitialDate] = useState<BsDate | null>(null);

  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<CustomReminder | null>(null);
  const [reminderInitialDate, setReminderInitialDate] = useState<BsDate | null>(null);

  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<Holiday | null>(null);
  const [holidayInitialDate, setHolidayInitialDate] = useState<BsDate | null>(null);

  const [backupOpen, setBackupOpen] = useState(false);
  const [backupInitialScope, setBackupInitialScope] = useState<BackupScope>('full');

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const dynamicColorInfo = useMemo(() => detectDynamicColorSupport(), []);

  const isNativePlatform = useMemo(() => isNativeNotificationsSupported(), []);
  const [notifPermission, setNotifPermission] = useState<UnifiedNotificationPermission>(() =>
    getBrowserNotificationPermission(),
  );
  const birthdaysRef = useRef(birthdays);
  const preferencesRef = useRef(preferences);
  birthdaysRef.current = birthdays;
  preferencesRef.current = preferences;

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: 'success' | 'info' = 'success') => {
    setToast({ id: Date.now(), text, tone });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Listen to OS dark mode preference changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Live refs for native Android back button listener (avoids re-subscribing on every render)
  const activeTabRef = useRef(activeTab);
  const navStackRef = useRef(navStack);
  const pickerSheetOpen = pickerMode !== 'none';
  const overlaysRef = useRef({
    backupOpen,
    holidayModalOpen,
    birthdayModalOpen,
    reminderModalOpen,
    pickerSheetOpen,
    reminderDetailOpen,
    mobileSheetOpen,
  });
  activeTabRef.current = activeTab;
  navStackRef.current = navStack;
  overlaysRef.current = {
    backupOpen,
    holidayModalOpen,
    birthdayModalOpen,
    reminderModalOpen,
    pickerSheetOpen,
    reminderDetailOpen,
    mobileSheetOpen,
  };

  // Navigate forward while recording originating tab & scroll offset
  const navigateToTab = useCallback((nextTab: TabId) => {
    const current = activeTabRef.current;
    if (current === nextTab) return;
    scrollPositionsRef.current[current] = window.scrollY;
    setNavStack((prev) => pushTabHistory(prev, current, nextTab));
    pendingScrollRestoreRef.current = 0;
    lastExitAttemptRef.current = null;
    setActiveTab(nextTab);
    triggerHapticSelection(preferencesRef.current.hapticsEnabled);
  }, []);

  // Unified Back action handler for Android system Back button
  const handleSystemBack = useCallback(() => {
    const resolution = resolveBackAction({
      overlays: overlaysRef.current,
      activeTab: activeTabRef.current,
      navStack: navStackRef.current,
      scrollPositions: scrollPositionsRef.current,
      lastExitAttemptAt: lastExitAttemptRef.current,
      nowMs: Date.now(),
    });

    if (resolution.type === 'dismiss-overlay') {
      triggerHapticLight(preferencesRef.current.hapticsEnabled);
      switch (resolution.overlay) {
        case 'pickerSheet':
          setPickerMode('none');
          break;
        case 'backup':
          setBackupOpen(false);
          break;
        case 'holidayModal':
          setHolidayModalOpen(false);
          break;
        case 'birthdayModal':
          setBirthdayModalOpen(false);
          break;
        case 'reminderModal':
          setReminderModalOpen(false);
          break;
        case 'reminderDetail':
          setReminderDetailOpen(false);
          break;
        case 'mobileSheet':
          setMobileSheetOpen(false);
          break;
      }
      return;
    }

    if (resolution.type === 'pop-tab') {
      triggerHapticSelection(preferencesRef.current.hapticsEnabled);
      scrollPositionsRef.current[activeTabRef.current] = window.scrollY;
      pendingScrollRestoreRef.current = resolution.scrollY;
      lastExitAttemptRef.current = null;
      setNavStack(resolution.nextStack);
      setActiveTab(resolution.nextTab);
      return;
    }

    if (resolution.type === 'confirm-exit') {
      lastExitAttemptRef.current = resolution.timestamp;
      triggerHapticLight(preferencesRef.current.hapticsEnabled);
      showToast('Press Back again to exit', 'info');
      return;
    }

    if (resolution.type === 'exit') {
      try {
        void CapacitorApp.exitApp();
      } catch {
        // Not available on web
      }
    }
  }, [showToast]);

  // Register Capacitor Android hardware/gesture Back button listener
  useEffect(() => {
    let isNative = false;
    try {
      isNative = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('App');
    } catch {
      isNative = false;
    }
    if (!isNative) return;

    let handle: { remove: () => Promise<void> } | null = null;
    let cancelled = false;
    void CapacitorApp.addListener('backButton', () => {
      handleSystemBack();
    }).then((listener) => {
      if (cancelled) {
        void listener.remove();
      } else {
        handle = listener;
      }
    });

    return () => {
      cancelled = true;
      if (handle) void handle.remove();
    };
  }, [handleSystemBack]);

  // Restore saved scroll position (on Back) or scroll to top (on forward tab switch)
  useEffect(() => {
    const targetY = pendingScrollRestoreRef.current;
    if (targetY === null) return;
    pendingScrollRestoreRef.current = null;
    const raf = window.requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, left: 0, behavior: 'auto' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeTab]);

  // Refresh Kathmandu clock every 30s & on focus — only re-render when date/minute changes
  useEffect(() => {
    const refresh = () => {
      const fresh = getKathmanduDateTime();
      setNowKtm((prev) => (hasKathmanduMinuteChanged(prev, fresh) ? fresh : prev));
    };
    const interval = window.setInterval(refresh, 30_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Initialize Capacitor Android notification channel & request permission on startup
  useEffect(() => {
    if (!isNativePlatform) {
      setNotifPermission(getBrowserNotificationPermission());
      return;
    }

    let cancelled = false;
    (async () => {
      await initNativeNotificationChannel();
      const permission = await requestUnifiedNotificationPermission();
      if (cancelled) return;
      setNotifPermission(permission);
      if (permission === 'granted') {
        await syncAllBirthdayNotifications(
          birthdaysRef.current,
          preferencesRef.current.notificationsEnabled,
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isNativePlatform]);

  // Persist changes to localStorage
  useEffect(() => {
    saveBirthdays(birthdays);
  }, [birthdays]);

  useEffect(() => {
    saveCustomHolidays(customHolidays);
  }, [customHolidays]);

  useEffect(() => {
    saveCustomReminders(customReminders);
  }, [customReminders]);

  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    saveReminderLog(reminderLog);
  }, [reminderLog]);

  // Derived data
  const upcomingBirthdays = useMemo(
    () => computeAllUpcomingBirthdays(birthdays, nowKtm.bs, nowKtm.ad),
    [birthdays, nowKtm.bs, nowKtm.ad],
  );

  const upcomingReminders = useMemo(
    () => computeAllUpcomingReminders(customReminders, nowKtm.ad),
    [customReminders, nowKtm.ad],
  );

  const calendarHolidays = useMemo(
    () => getMergedHolidaysForYear(viewYear, customHolidays),
    [viewYear, customHolidays],
  );

  const currentYearHolidays = useMemo(
    () =>
      viewYear === nowKtm.bs.year
        ? calendarHolidays
        : getMergedHolidaysForYear(nowKtm.bs.year, customHolidays),
    [calendarHolidays, customHolidays, nowKtm.bs.year, viewYear],
  );

  const holidayViewList = useMemo(
    () => getMergedHolidaysForYear(holidayYear, customHolidays),
    [holidayYear, customHolidays],
  );

  const todayHolidays = useMemo(
    () =>
      currentYearHolidays.filter(
        (h) => h.bsMonth === nowKtm.bs.month && h.bsDay === nowKtm.bs.day,
      ),
    [currentYearHolidays, nowKtm.bs.day, nowKtm.bs.month],
  );

  const detectedFestival = useMemo(
    () => detectActiveFestival(nowKtm.bs, nowKtm.ad, currentYearHolidays),
    [nowKtm.bs, nowKtm.ad, currentYearHolidays],
  );

  const activeFestival = useMemo(
    () => resolveFestivalTheme(preferences.festivalTheme, nowKtm.bs, nowKtm.ad, currentYearHolidays),
    [preferences.festivalTheme, nowKtm.bs, nowKtm.ad, currentYearHolidays],
  );

  const resolvedMode = useMemo(
    () => resolveThemeMode(preferences.themeMode, systemPrefersDark),
    [preferences.themeMode, systemPrefersDark],
  );

  // Sync theme mode, pitch-black AMOLED mode, festival theme, dynamic color fallback, and browser theme-color meta
  useEffect(() => {
    const root = document.documentElement;
    const isDark = resolvedMode === 'dark';
    root.classList.toggle('dark', isDark);
    root.classList.toggle('pitch-black', isDark && preferences.pitchBlack);

    if (activeFestival !== 'none') {
      root.setAttribute('data-festival', activeFestival);
    } else {
      root.removeAttribute('data-festival');
    }

    if (preferences.useDynamicColors && dynamicColorInfo.supported && dynamicColorInfo.accentHex) {
      root.style.setProperty('--accent', dynamicColorInfo.accentHex);
      root.style.setProperty('--accent-ink', dynamicColorInfo.accentHex);
    } else {
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-ink');
    }

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      const bgCanvas = getComputedStyle(root).getPropertyValue('--bg-canvas').trim();
      if (bgCanvas) themeMeta.setAttribute('content', bgCanvas);
    }
  }, [
    resolvedMode,
    preferences.pitchBlack,
    activeFestival,
    preferences.useDynamicColors,
    dynamicColorInfo,
  ]);

  const dueBirthdays = useMemo(
    () => upcomingBirthdays.filter((b) => b.isReminderDueToday),
    [upcomingBirthdays],
  );

  const upcomingSoon = useMemo(
    () => upcomingBirthdays.filter((b) => b.daysUntil <= 14),
    [upcomingBirthdays],
  );

  const calendarCells = useMemo(
    () =>
      buildMonthGrid(
        viewYear,
        viewMonth,
        nowKtm.bs,
        calendarHolidays,
        upcomingBirthdays,
      ),
    [viewYear, viewMonth, nowKtm.bs, calendarHolidays, upcomingBirthdays],
  );

  // Automatic birthday reminder check on load & periodic timer
  const checkAndDispatchReminders = useCallback(() => {
    if (!preferences.notificationsEnabled) return;
    const currentKtm = getKathmanduDateTime();
    const upcomingNow = computeAllUpcomingBirthdays(birthdays, currentKtm.bs, currentKtm.ad);
    const unsent = getUnsentDueReminders(upcomingNow, currentKtm.adIso, reminderLog);
    if (unsent.length === 0) return;

    const updatedLog: Record<string, ReminderLogEntry> = { ...reminderLog };
    const canBrowserNotify =
      !isNativePlatform &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted';

    for (const b of unsent) {
      const key = makeReminderLogKey(currentKtm.adIso, b.id, b.remindDaysBefore);
      updatedLog[key] = {
        sentAt: new Date().toISOString(),
        birthdayName: b.name,
        daysUntil: b.daysUntil,
      };

      if (canBrowserNotify) {
        try {
          new Notification(`BS Birthday Reminder: ${b.name}`, {
            body: `${formatCountdownLabel(b.daysUntil)} — ${b.nextBs.day} ${getBsMonthName(b.nextBs.month, 'en')} ${b.nextBs.year} BS${b.turningAge > 0 ? ` (Turning ${b.turningAge})` : ''}.`,
          });
        } catch {
          // Ignore browser notification errors in restricted contexts
        }
      }
    }

    setReminderLog(updatedLog);
  }, [birthdays, isNativePlatform, preferences.notificationsEnabled, reminderLog]);

  useEffect(() => {
    checkAndDispatchReminders();
    const timer = window.setInterval(checkAndDispatchReminders, 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [checkAndDispatchReminders]);

  // Handlers
  const handleUpdatePreferences = (patch: Partial<AppPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  };

  const handleJumpToday = useCallback(() => {
    const fresh = getKathmanduDateTime();
    setNowKtm((prev) => (hasKathmanduMinuteChanged(prev, fresh) ? fresh : prev));
    setMonthDirection('none');
    setViewYear(fresh.bs.year);
    setViewMonth(fresh.bs.month);
    setSelectedDate(fresh.bs);
    triggerHapticLight(preferencesRef.current.hapticsEnabled);
    if (activeTabRef.current !== 'calendar') {
      navigateToTab('calendar');
    }
  }, [navigateToTab]);

  const handleOpenDate = useCallback(
    (bs: BsDate) => {
      setMonthDirection('none');
      setViewYear(bs.year);
      setViewMonth(bs.month);
      setSelectedDate(bs);
      triggerHapticLight(preferencesRef.current.hapticsEnabled);
      navigateToTab('calendar');
    },
    [navigateToTab],
  );

  const handleSelectDate = useCallback((bs: BsDate, openSheet = false) => {
    setSelectedDate(bs);
    triggerHapticLight(preferencesRef.current.hapticsEnabled);
    if (openSheet) {
      setMobileSheetOpen(true);
    }
  }, []);

  const handlePrevMonth = useCallback(() => {
    setMonthDirection('prev');
    setViewYear((prevYear) => {
      let nextYear = prevYear;
      setViewMonth((prevMonth) => {
        const next = shiftBsMonth(prevYear, prevMonth, -1);
        nextYear = next.year;
        return next.month;
      });
      return nextYear;
    });
    triggerHapticLight(preferencesRef.current.hapticsEnabled);
  }, []);

  const handleNextMonth = useCallback(() => {
    setMonthDirection('next');
    setViewYear((prevYear) => {
      let nextYear = prevYear;
      setViewMonth((prevMonth) => {
        const next = shiftBsMonth(prevYear, prevMonth, 1);
        nextYear = next.year;
        return next.month;
      });
      return nextYear;
    });
    triggerHapticLight(preferencesRef.current.hapticsEnabled);
  }, []);

  const handleChangeMonthYear = useCallback(
    (year: number, month: number) => {
      const goingForward = year > viewYear || (year === viewYear && month > viewMonth);
      setMonthDirection(goingForward ? 'next' : 'prev');
      setViewYear(year);
      setViewMonth(month);
    },
    [viewYear, viewMonth],
  );

  const handleChangeDigitScript = (script: DigitScript) => {
    setPreferences((prev) => ({ ...prev, digitScript: script }));
  };

  const handleOpenAddBirthday = useCallback((initialDate: BsDate | null = null) => {
    setEditingBirthday(null);
    setBirthdayInitialDate(initialDate);
    setBirthdayModalOpen(true);
    triggerHapticLight(preferencesRef.current.hapticsEnabled);
  }, []);

  const handleOpenEditBirthday = (b: UpcomingBirthday) => {
    setEditingBirthday({
      id: b.id,
      name: b.name,
      bsBirthYear: b.bsBirthYear,
      bsMonth: b.bsMonth,
      bsDay: b.bsDay,
      note: b.note,
      remindDaysBefore: b.remindDaysBefore,
      createdAt: b.createdAt,
    });
    setBirthdayInitialDate(null);
    setBirthdayModalOpen(true);
  };

  const handleSaveBirthday = (
    data: Omit<Birthday, 'id' | 'createdAt'>,
    existingId?: string,
  ) => {
    let saved: Birthday;
    if (existingId) {
      const existing = birthdays.find((item) => item.id === existingId);
      saved = {
        ...(existing ?? { id: existingId, createdAt: new Date().toISOString() }),
        ...data,
        id: existingId,
      };
      setBirthdays((prev) => prev.map((item) => (item.id === existingId ? saved : item)));
      showToast(
        isNativePlatform && preferences.notificationsEnabled && notifPermission === 'granted'
          ? `Updated ${data.name} · reminder rescheduled for 8:00 AM NPT.`
          : `Updated birthday for ${data.name}.`,
      );
    } else {
      saved = {
        ...data,
        id: makeId('bday'),
        createdAt: new Date().toISOString(),
      };
      setBirthdays((prev) => [...prev, saved]);
      showToast(
        isNativePlatform && preferences.notificationsEnabled && notifPermission === 'granted'
          ? `Saved ${data.name} · reminder set for 8:00 AM NPT.`
          : `Saved birthday for ${data.name}.`,
      );
    }

    triggerHapticSuccess(preferencesRef.current.hapticsEnabled);
    if (isNativePlatform && preferences.notificationsEnabled) {
      void scheduleBirthdayNotification(saved);
    }
  };

  const handleDeleteBirthday = (b: UpcomingBirthday) => {
    setBirthdays((prev) => prev.filter((item) => item.id !== b.id));
    if (isNativePlatform) {
      void cancelBirthdayNotification(b.id);
    }
    triggerHapticLight(preferencesRef.current.hapticsEnabled);
    showToast(`Removed ${b.name}'s birthday.`, 'info');
  };

  const handleOpenAddReminder = useCallback((initialDate: BsDate | null = null) => {
    setEditingReminder(null);
    setReminderInitialDate(initialDate);
    setReminderModalOpen(true);
    triggerHapticLight(preferencesRef.current.hapticsEnabled);
  }, []);

  const handleOpenEditReminder = useCallback((rem: CustomReminder) => {
    setEditingReminder(rem);
    setReminderInitialDate(null);
    setReminderModalOpen(true);
  }, []);

  const handleSaveReminder = (
    data: Omit<CustomReminder, 'id' | 'createdAt'>,
    existingId?: string,
  ) => {
    if (existingId) {
      setCustomReminders((prev) =>
        prev.map((item) => (item.id === existingId ? { ...item, ...data } : item)),
      );
      showToast(`Updated reminder "${data.title}".`);
    } else {
      const next: CustomReminder = {
        ...data,
        id: makeId('rem'),
        createdAt: new Date().toISOString(),
      };
      setCustomReminders((prev) => [...prev, next]);
      showToast(`Saved reminder "${data.title}".`);
    }
    triggerHapticSuccess(preferencesRef.current.hapticsEnabled);
  };

  const handleDeleteReminder = (rem: CustomReminder) => {
    setCustomReminders((prev) => prev.filter((item) => item.id !== rem.id));
    triggerHapticLight(preferencesRef.current.hapticsEnabled);
    showToast(`Removed reminder "${rem.title}".`, 'info');
  };

  const handleOpenAddHoliday = useCallback((initialDate: BsDate | null = null) => {
    setEditingHoliday(null);
    setHolidayInitialDate(initialDate);
    setHolidayModalOpen(true);
    triggerHapticLight(preferencesRef.current.hapticsEnabled);
  }, []);

  const handleOpenEditHoliday = (h: Holiday) => {
    setEditingHoliday(h);
    setHolidayInitialDate(null);
    setHolidayModalOpen(true);
  };

  const handleSaveHoliday = (
    data: Omit<Holiday, 'id' | 'isCustom'>,
    existingId?: string,
  ) => {
    if (existingId) {
      setCustomHolidays((prev) =>
        prev.map((h) => (h.id === existingId ? { ...h, ...data, isCustom: true } : h)),
      );
      showToast(`Updated holiday "${data.titleEn}".`);
    } else {
      const next: Holiday = {
        ...data,
        id: makeId('hol'),
        isCustom: true,
      };
      setCustomHolidays((prev) => [...prev, next]);
      setHolidayYear(data.bsYear);
      showToast(`Added holiday "${data.titleEn}".`);
    }
    triggerHapticSuccess(preferencesRef.current.hapticsEnabled);
  };

  const handleDeleteHoliday = (h: Holiday) => {
    setCustomHolidays((prev) => prev.filter((item) => item.id !== h.id));
    triggerHapticLight(preferencesRef.current.hapticsEnabled);
    showToast(`Removed holiday "${h.titleEn}".`, 'info');
  };

  const handleRequestNotificationPermission = async () => {
    const result = await requestUnifiedNotificationPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      if (isNativePlatform) {
        await syncAllBirthdayNotifications(birthdays, preferences.notificationsEnabled);
        showToast('Device notifications enabled (8:00 AM NPT).');
      } else {
        showToast('Browser notifications enabled.');
      }
    } else if (result === 'denied') {
      showToast('Notifications blocked. In-app alerts will still show.', 'info');
    } else if (result === 'unsupported') {
      showToast('System notifications are unavailable here. In-app banners are active.', 'info');
    }
  };

  const handleTestNotification = async () => {
    const sampleName = dueBirthdays[0]?.name ?? upcomingBirthdays[0]?.name ?? 'Friend';
    const sampleDate = `${nowKtm.bs.day} ${getBsMonthName(nowKtm.bs.month, 'en')} ${nowKtm.bs.year} BS`;

    const channel = await sendTestNotification(sampleName, sampleDate);
    if (channel === 'native') {
      showToast('Test local notification scheduled.');
    } else if (channel === 'browser') {
      showToast('Test browser notification sent.');
    } else {
      showToast(`Test alert: Reminder for ${sampleName} (${sampleDate}).`, 'info');
    }
  };

  const handleToggleNotifications = (enabled: boolean) => {
    setPreferences((prev) => ({ ...prev, notificationsEnabled: enabled }));
    if (isNativePlatform) {
      void syncAllBirthdayNotifications(birthdays, enabled);
    }
  };

  // Initialize Firebase Google Auth listener (token remains strictly in memory).
  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      ({ user, accessToken }) => {
        setDriveAccessToken(accessToken);
        setDriveUserEmail(user.email);
        setDriveUserName(user.displayName);
        setDriveAuthError(null);
      },
      () => {
        setDriveAccessToken(null);
        setDriveUserEmail(null);
        setDriveUserName(null);
      },
    );
    return unsubscribe;
  }, []);

  const persistDriveMeta = useCallback((updater: (prev: DriveBackupMeta) => DriveBackupMeta) => {
    setDriveMeta((prev) => {
      const next = updater(prev);
      saveDriveBackupMeta(next);
      return next;
    });
  }, []);

  const handleDriveSessionExpired = useCallback(() => {
    clearDriveAccessToken();
    setDriveAccessToken(null);
    setDriveUserEmail(null);
    setDriveUserName(null);
  }, []);

  const handleConnectDrive = useCallback(async (): Promise<string | null> => {
    setIsConnectingDrive(true);
    setDriveAuthError(null);
    try {
      const session = await connectGoogleDrive();
      setDriveAccessToken(session.accessToken);
      setDriveUserEmail(session.user.email);
      setDriveUserName(session.user.displayName);
      persistDriveMeta((prev) => ({
        ...prev,
        lastAccountEmail: session.user.email ?? prev.lastAccountEmail,
        lastAccountName: session.user.displayName ?? prev.lastAccountName,
      }));
      showToast('Connected to Google Drive.');
      return session.accessToken;
    } catch (err) {
      const msg =
        err instanceof Error && /popup|closed|cancel/i.test(err.message)
          ? 'Google sign-in was cancelled or blocked. Please allow pop-ups and try again.'
          : err instanceof Error
            ? err.message
            : 'Could not connect to Google Drive.';
      setDriveAuthError(msg);
      return null;
    } finally {
      setIsConnectingDrive(false);
    }
  }, [persistDriveMeta, showToast]);

  const handleDisconnectDrive = useCallback(async () => {
    try {
      await disconnectGoogleDrive();
    } catch {
      clearDriveAccessToken();
    }
    setDriveAccessToken(null);
    setDriveUserEmail(null);
    setDriveUserName(null);
    setDriveAuthError(null);
    setDriveMeta((prev) => clearDriveAccountMeta(prev));
    showToast('Disconnected Google Drive account.', 'info');
  }, [showToast]);

  const handleUpdateAutoBackupFrequency = useCallback(
    (freq: AutoBackupFrequency) => {
      persistDriveMeta((prev) => ({ ...prev, autoBackupFrequency: freq }));
      triggerHapticLight(preferencesRef.current.hapticsEnabled);
    },
    [persistDriveMeta],
  );

  const handleExportLocalBackup = (sections: BackupSections) => {
    const payload = createStructuredBackupPayload({
      birthdays,
      customHolidays,
      customReminders,
      preferences,
      sections,
    });
    const suffix =
      payload.scope === 'birthdays'
        ? 'birthdays'
        : payload.scope === 'holidays'
          ? 'custom-holidays'
          : 'full-backup';
    downloadJsonFile(`nepaayu-calendar-${suffix}-${nowKtm.bsIso}.json`, payload);
    showToast('Local JSON backup saved.');
  };

  const handleBackupToDrive = useCallback(
    async (sections: BackupSections, existingFileId: string | null): Promise<boolean> => {
      if (!driveAccessToken) {
        setDriveAuthError('Please connect your Google account first.');
        return false;
      }
      const payload = createStructuredBackupPayload({
        birthdays,
        customHolidays,
        customReminders,
        preferences,
        sections,
      });
      try {
        const uploaded = await uploadDriveBackup({
          accessToken: driveAccessToken,
          payload,
          existingFileId,
        });
        persistDriveMeta((prev) => ({
          ...prev,
          lastBackupAt: uploaded.modifiedTime || new Date().toISOString(),
          lastBackupStatus: 'success',
          lastBackupError: null,
          lastBackupSizeBytes: uploaded.sizeBytes,
          lastBackupFileId: uploaded.id,
        }));
        showToast('Backup saved to Google Drive.');
        return true;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Google Drive backup failed. Please try again.';
        if (err instanceof DriveAuthExpiredError) {
          handleDriveSessionExpired();
          setDriveAuthError(message);
        }
        persistDriveMeta((prev) => ({
          ...prev,
          lastBackupStatus: 'error',
          lastBackupError: message,
        }));
        showToast(message, 'info');
        return false;
      }
    },
    [
      birthdays,
      customHolidays,
      customReminders,
      driveAccessToken,
      handleDriveSessionExpired,
      persistDriveMeta,
      preferences,
      showToast,
    ],
  );

  // Run scheduled automatic Google Drive backup only when signed in with an active in-memory token.
  useEffect(() => {
    if (!driveAccessToken || !isAutoBackupDue(driveMeta)) return;
    void handleBackupToDrive(
      { birthdays: true, holidays: true, reminders: true, preferences: true },
      driveMeta.lastBackupFileId,
    );
    // Run only when session token becomes active
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driveAccessToken]);

  const handleOpenBackup = useCallback((scope: BackupScope = 'full') => {
    setBackupInitialScope(scope);
    setBackupOpen(true);
    triggerHapticLight(preferencesRef.current.hapticsEnabled);
  }, []);

  const handleClearReminderLog = useCallback(() => {
    setReminderLog({});
    triggerHapticLight(preferencesRef.current.hapticsEnabled);
    showToast('Cleared past reminder history.', 'info');
  }, [showToast]);

  const handleImportBackup = (payload: {
    scope: BackupScope;
    sections?: BackupSections;
    birthdays: Birthday[];
    customHolidays: Holiday[];
    customReminders?: CustomReminder[];
    preferences?: Partial<AppPreferences>;
    mode: 'merge' | 'replace';
    sourceLabel?: string;
  }) => {
    const includeBirthdays =
      payload.sections?.birthdays ?? (payload.scope === 'birthdays' || payload.scope === 'full');
    const includeHolidays =
      payload.sections?.holidays ?? (payload.scope === 'holidays' || payload.scope === 'full');
    const includeReminders =
      payload.sections?.reminders ??
      (payload.scope === 'full' && Array.isArray(payload.customReminders));
    const includePrefs =
      payload.sections?.preferences ?? (payload.scope === 'full' && Boolean(payload.preferences));

    let nextBirthdays = birthdays;
    let nextHolidays = customHolidays;
    let nextReminders = customReminders;
    let nextPrefs = preferences;

    if (includeBirthdays) {
      if (payload.mode === 'replace') {
        nextBirthdays = payload.birthdays;
      } else {
        const bMap = new Map(birthdays.map((item) => [item.id, item]));
        for (const item of payload.birthdays) bMap.set(item.id, item);
        nextBirthdays = Array.from(bMap.values());
      }
      setBirthdays(nextBirthdays);
    }

    if (includeHolidays) {
      if (payload.mode === 'replace') {
        nextHolidays = payload.customHolidays;
      } else {
        const hMap = new Map(customHolidays.map((item) => [item.id, item]));
        for (const item of payload.customHolidays) hMap.set(item.id, item);
        nextHolidays = Array.from(hMap.values());
      }
      setCustomHolidays(nextHolidays);
    }

    if (includeReminders && Array.isArray(payload.customReminders)) {
      if (payload.mode === 'replace') {
        nextReminders = payload.customReminders;
      } else {
        const rMap = new Map(customReminders.map((item) => [item.id, item]));
        for (const item of payload.customReminders) rMap.set(item.id, item);
        nextReminders = Array.from(rMap.values());
      }
      setCustomReminders(nextReminders);
    }

    if (includePrefs && payload.preferences) {
      nextPrefs = sanitizePreferences(payload.preferences, preferences);
      setPreferences(nextPrefs);
    }

    if (isNativePlatform && includeBirthdays) {
      void syncAllBirthdayNotifications(nextBirthdays, nextPrefs.notificationsEnabled);
    }

    const parts: string[] = [];
    if (includeBirthdays) {
      parts.push(`${payload.birthdays.length} birthday${payload.birthdays.length === 1 ? '' : 's'}`);
    }
    if (includeHolidays) {
      parts.push(
        `${payload.customHolidays.length} custom holiday${payload.customHolidays.length === 1 ? '' : 's'}`,
      );
    }
    if (includeReminders && payload.customReminders) {
      parts.push(
        `${payload.customReminders.length} reminder${payload.customReminders.length === 1 ? '' : 's'}`,
      );
    }
    if (includePrefs && payload.preferences) {
      parts.push('settings');
    }
    showToast(
      `${payload.mode === 'replace' ? 'Restored' : 'Merged'} ${parts.join(', ')}${payload.sourceLabel ? ` from ${payload.sourceLabel}` : ''}.`,
    );
  };

  const handleSplashExitStart = useCallback(() => {
    hasPlayedColdSplash = true;
    setAppRevealed(true);
  }, []);

  const handleSplashFinish = useCallback(() => {
    hasPlayedColdSplash = true;
    setShowSplash(false);
    setAppRevealed(true);
  }, []);

  const anyOverlayOpen =
    pickerSheetOpen ||
    backupOpen ||
    holidayModalOpen ||
    birthdayModalOpen ||
    reminderModalOpen ||
    reminderDetailOpen ||
    mobileSheetOpen;

  const pickerConfig = useMemo<{
    title: string;
    subtitle: string;
    options: PickerOption<number>[];
    selectedValue: number;
    onSelect: (value: number) => void;
  } | null>(() => {
    const script = preferences.digitScript;
    if (pickerMode === 'calendarMonth') {
      return {
        title: 'Select Nepali Month',
        subtitle: `Bikram Sambat ${formatDigit(viewYear, script)}`,
        options: BS_MONTHS.map((m) => ({
          value: m.index,
          label: script === 'ne' ? m.ne : m.en,
          sublabel: script === 'ne' ? m.en : m.ne,
        })),
        selectedValue: viewMonth,
        onSelect: (val) => {
          handleChangeMonthYear(viewYear, val);
          triggerHapticSelection(preferencesRef.current.hapticsEnabled);
        },
      };
    }
    if (pickerMode === 'calendarYear' || pickerMode === 'holidayYear') {
      const current = pickerMode === 'calendarYear' ? viewYear : holidayYear;
      return {
        title: 'Select Nepali Year',
        subtitle: `${formatDigit(BS_MIN_YEAR, script)}–${formatDigit(BS_MAX_YEAR, script)} BS`,
        options: BS_YEAR_VALUES.map((y) => ({
          value: y,
          label: `${formatDigit(y, script)} BS`,
          sublabel: script === 'ne' ? `${y}` : undefined,
        })),
        selectedValue: current,
        onSelect: (val) => {
          if (pickerMode === 'calendarYear') {
            handleChangeMonthYear(val, viewMonth);
          } else {
            setHolidayYear(val);
          }
          triggerHapticSelection(preferencesRef.current.hapticsEnabled);
        },
      };
    }
    if (pickerMode === 'holidayMonth') {
      return {
        title: 'Select Nepali Month',
        subtitle: 'Filter holidays by month',
        options: [
          { value: 0, label: 'All Months' },
          ...BS_MONTHS.map((m) => ({
            value: m.index,
            label: script === 'ne' ? m.ne : m.en,
            sublabel: script === 'ne' ? m.en : m.ne,
          })),
        ],
        selectedValue: holidayMonthFilter,
        onSelect: (val) => {
          setHolidayMonthFilter(val);
          triggerHapticSelection(preferencesRef.current.hapticsEnabled);
        },
      };
    }
    return null;
  }, [pickerMode, preferences.digitScript, viewYear, viewMonth, holidayYear, holidayMonthFilter, handleChangeMonthYear]);

  const dueTodayAlertsCount = useMemo(
    () =>
      dueBirthdays.length + upcomingReminders.filter((r) => r.daysUntil === 0).length,
    [dueBirthdays, upcomingReminders],
  );

  return (
    <>
      <div
        className={`flex min-h-screen flex-col text-[var(--text-ink)] ${
          appRevealed ? 'app-shell-revealed' : 'app-shell-hidden'
        }`}
        aria-hidden={!appRevealed || undefined}
      >
        <Header
          activeTab={activeTab}
          onSelectTab={navigateToTab}
          dueReminderCount={dueTodayAlertsCount}
          onOpenReminders={() => navigateToTab('alerts')}
          onAddBirthday={() => handleOpenAddBirthday(null)}
        />

        {activeTab === 'calendar' &&
          preferences.notificationsEnabled &&
          dueBirthdays.length > 0 && (
            <ReminderAlertBanner
              birthdays={dueBirthdays}
              digitScript={preferences.digitScript}
              onOpenDetail={() => {
                setReminderDetailOpen(true);
                triggerHapticLight(preferencesRef.current.hapticsEnabled);
              }}
              onViewAll={() => navigateToTab('alerts')}
            />
          )}

        <main className="safe-main-pad flex-1">
          {activeTab === 'calendar' && (
            <div key="tab-calendar" className="animate-view-enter">
              <CalendarView
                viewYear={viewYear}
                viewMonth={viewMonth}
                monthDirection={monthDirection}
                cells={calendarCells}
                todayBs={nowKtm.bs}
                selectedDate={selectedDate}
                preferences={preferences}
                activeFestival={activeFestival}
                customHolidays={customHolidays}
                upcomingBirthdays={upcomingBirthdays}
                upcomingReminders={upcomingReminders}
                mobileSheetOpen={mobileSheetOpen}
                onCloseMobileSheet={() => {
                  setMobileSheetOpen(false);
                  triggerHapticLight(preferencesRef.current.hapticsEnabled);
                }}
                onChangeDigitScript={handleChangeDigitScript}
                onSelectDate={handleSelectDate}
                onPrevMonth={handlePrevMonth}
                onNextMonth={handleNextMonth}
                onOpenMonthPicker={() => {
                  setPickerMode('calendarMonth');
                  triggerHapticLight(preferencesRef.current.hapticsEnabled);
                }}
                onOpenYearPicker={() => {
                  setPickerMode('calendarYear');
                  triggerHapticLight(preferencesRef.current.hapticsEnabled);
                }}
                onJumpToday={handleJumpToday}
                onAddBirthday={(bs) => handleOpenAddBirthday(bs)}
                onEditBirthday={handleOpenEditBirthday}
                onDeleteBirthday={handleDeleteBirthday}
                onAddReminder={(bs) => handleOpenAddReminder(bs)}
                onEditReminder={handleOpenEditReminder}
                onDeleteReminder={handleDeleteReminder}
                onAddHoliday={(bs) => handleOpenAddHoliday(bs)}
                onEditHoliday={handleOpenEditHoliday}
                onDeleteHoliday={handleDeleteHoliday}
              />
            </div>
          )}

          {activeTab === 'birthdays' && (
            <div key="tab-birthdays" className="animate-view-enter">
              <BirthdaysView
                birthdays={upcomingBirthdays}
                todayBs={nowKtm.bs}
                digitScript={preferences.digitScript}
                onAdd={() => handleOpenAddBirthday(null)}
                onEdit={handleOpenEditBirthday}
                onDelete={handleDeleteBirthday}
                onOpenDate={handleOpenDate}
              />
            </div>
          )}

          {activeTab === 'holidays' && (
            <div key="tab-holidays" className="animate-view-enter">
              <HolidaysView
                selectedYear={holidayYear}
                selectedMonth={holidayMonthFilter}
                holidays={holidayViewList}
                digitScript={preferences.digitScript}
                onOpenYearPicker={() => {
                  setPickerMode('holidayYear');
                  triggerHapticLight(preferencesRef.current.hapticsEnabled);
                }}
                onOpenMonthPicker={() => {
                  setPickerMode('holidayMonth');
                  triggerHapticLight(preferencesRef.current.hapticsEnabled);
                }}
                onResetMonth={() => setHolidayMonthFilter(0)}
                onAddHoliday={() =>
                  handleOpenAddHoliday({ year: holidayYear, month: viewMonth, day: 1 })
                }
                onEditHoliday={handleOpenEditHoliday}
                onDeleteHoliday={handleDeleteHoliday}
                onOpenDate={handleOpenDate}
              />
            </div>
          )}

          {activeTab === 'alerts' && (
            <div key="tab-alerts" className="animate-view-enter">
              <AlertsView
                isNativePlatform={isNativePlatform}
                permission={notifPermission}
                notificationsEnabled={preferences.notificationsEnabled}
                dueBirthdays={dueBirthdays}
                upcomingSoon={upcomingSoon}
                customReminders={upcomingReminders}
                reminderLog={reminderLog}
                digitScript={preferences.digitScript}
                onToggleNotifications={handleToggleNotifications}
                onRequestPermission={handleRequestNotificationPermission}
                onTestNotification={handleTestNotification}
                onOpenDate={handleOpenDate}
                onEditReminder={handleOpenEditReminder}
                onDeleteReminder={handleDeleteReminder}
                onClearPastLog={handleClearReminderLog}
              />
            </div>
          )}

          {activeTab === 'settings' && (
            <div key="tab-settings" className="animate-view-enter">
              <SettingsView
                preferences={preferences}
                detectedFestival={detectedFestival}
                activeFestival={activeFestival}
                dynamicColorSupported={dynamicColorInfo.supported}
                birthdaysCount={birthdays.length}
                customHolidaysCount={customHolidays.length}
                customRemindersCount={customReminders.length}
                driveBackupSummary={
                  driveAccessToken
                    ? 'Drive connected'
                    : driveMeta.lastBackupAt
                      ? 'Drive synced'
                      : 'Local & Drive'
                }
                isNativePlatform={isNativePlatform}
                notifPermission={notifPermission}
                onUpdatePreferences={handleUpdatePreferences}
                onToggleNotifications={handleToggleNotifications}
                onRequestNotificationPermission={handleRequestNotificationPermission}
                onTestNotification={handleTestNotification}
                onOpenBackup={handleOpenBackup}
              />
            </div>
          )}
        </main>

        <footer className="hidden border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/70 py-5 md:block">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:px-6">
            <p>
              Nepaayu Calendar · Bikram Sambat (1970–2100 BS) anchored to Asia/Kathmandu (UTC+05:45)
            </p>
            <p>All birthdays, custom holidays, and settings stay stored locally on your device.</p>
          </div>
        </footer>

        <BottomNav
          activeTab={activeTab}
          dueReminderCount={dueTodayAlertsCount}
          onSelectTab={navigateToTab}
          onAddBirthday={() => handleOpenAddBirthday(null)}
          forceVisible={anyOverlayOpen}
        />

        <BirthdayModal
          open={birthdayModalOpen}
          editingBirthday={editingBirthday}
          initialBsDate={birthdayInitialDate}
          todayBs={nowKtm.bs}
          todayAd={nowKtm.ad}
          onClose={() => {
            setBirthdayModalOpen(false);
            triggerHapticLight(preferencesRef.current.hapticsEnabled);
          }}
          onSave={handleSaveBirthday}
        />

        <ReminderModal
          open={reminderModalOpen}
          editingReminder={editingReminder}
          initialBsDate={reminderInitialDate}
          defaultBsDate={selectedDate}
          existingReminders={customReminders}
          onClose={() => {
            setReminderModalOpen(false);
            triggerHapticLight(preferencesRef.current.hapticsEnabled);
          }}
          onSave={handleSaveReminder}
        />

        <HolidayModal
          open={holidayModalOpen}
          editingHoliday={editingHoliday}
          initialBsDate={holidayInitialDate}
          defaultYear={holidayYear}
          onClose={() => {
            setHolidayModalOpen(false);
            triggerHapticLight(preferencesRef.current.hapticsEnabled);
          }}
          onSave={handleSaveHoliday}
        />

        <ReminderDetailSheet
          open={reminderDetailOpen}
          birthdays={dueBirthdays}
          digitScript={preferences.digitScript}
          onClose={() => {
            setReminderDetailOpen(false);
            triggerHapticLight(preferencesRef.current.hapticsEnabled);
          }}
          onOpenDate={handleOpenDate}
          onViewAll={() => navigateToTab('alerts')}
        />

        <BackupModal
          open={backupOpen}
          initialScope={backupInitialScope}
          birthdaysCount={birthdays.length}
          customHolidaysCount={customHolidays.length}
          customRemindersCount={customReminders.length}
          driveConnected={Boolean(driveAccessToken)}
          driveAccessToken={driveAccessToken}
          driveUserEmail={driveUserEmail}
          driveUserName={driveUserName}
          driveMeta={driveMeta}
          isConnectingDrive={isConnectingDrive}
          driveAuthError={driveAuthError}
          onClose={() => {
            setBackupOpen(false);
            triggerHapticLight(preferencesRef.current.hapticsEnabled);
          }}
          onExportLocal={handleExportLocalBackup}
          onConnectDrive={handleConnectDrive}
          onDisconnectDrive={handleDisconnectDrive}
          onBackupToDrive={handleBackupToDrive}
          onUpdateAutoBackupFrequency={handleUpdateAutoBackupFrequency}
          onDriveSessionExpired={handleDriveSessionExpired}
          onImport={handleImportBackup}
        />

        {pickerConfig && (
          <PickerSheet
            open={pickerSheetOpen}
            title={pickerConfig.title}
            subtitle={pickerConfig.subtitle}
            options={pickerConfig.options}
            selectedValue={pickerConfig.selectedValue}
            onSelect={pickerConfig.onSelect}
            onClose={() => {
              setPickerMode('none');
              triggerHapticLight(preferencesRef.current.hapticsEnabled);
            }}
          />
        )}

        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>

      {showSplash && (
        <SplashScreen
          onExitStart={handleSplashExitStart}
          onFinish={handleSplashFinish}
        />
      )}
    </>
  );
}
