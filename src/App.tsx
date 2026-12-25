import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertsView } from './components/AlertsView';
import { BackupModal } from './components/BackupModal';
import { BirthdayModal } from './components/BirthdayModal';
import { BirthdaysView } from './components/BirthdaysView';
import { BottomNav } from './components/BottomNav';
import { CalendarView } from './components/CalendarView';
import { ConflictResolutionModal } from './components/ConflictResolutionModal';
import { ContactProfileModal } from './components/ContactProfileModal';
import { DateConverterSheet } from './components/DateConverterSheet';
import { GoogleContactsImportModal } from './components/GoogleContactsImportModal';
import { Header } from './components/Header';
import { HolidayModal } from './components/HolidayModal';
import { HolidaysView } from './components/HolidaysView';
import { LinkGoogleContactModal } from './components/LinkGoogleContactModal';
import { PickerSheet, type PickerOption } from './components/PickerSheet';
import { ReminderAlertBanner, ReminderDetailSheet } from './components/ReminderAlertBanner';
import { ReminderModal } from './components/ReminderModal';
import { SearchModal } from './components/SearchModal';
import { SettingsView } from './components/SettingsView';
import { SplashScreen } from './components/SplashScreen';
import { Toast, type ToastMessage } from './components/Toast';
import { YearlyOverviewView } from './components/YearlyOverviewView';
import { getMergedHolidaysForYear } from './data/nepalHolidays';
import type {
  AppPreferences,
  AutoBackupFrequency,
  BackupScope,
  BackupSections,
  Birthday,
  BsDate,
  ContactSyncConflict,
  CustomReminder,
  DigitScript,
  DriveBackupMeta,
  GoogleContactsSyncMeta,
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
  configureNativeContactsPeriodicSync,
  consumePendingNativeContactsSync,
} from './utils/contactsBridge';
import { DriveAuthExpiredError, uploadDriveBackup } from './utils/googleDriveBackup';
import {
  clearDriveAccessToken,
  connectGoogleDrive,
  disconnectGoogleAccount,
  formatGoogleAuthError,
  initGoogleAuth,
} from './utils/googleAuth';
import {
  ContactsAuthExpiredError,
  deleteGoogleContactPhoto,
  updateGoogleContactPhoto,
} from './utils/googleContactsApi';
import {
  clearGoogleLinksPreservingBirthdays,
  pushSingleBirthdayToGoogle,
  resolveContactConflictAction,
  runTwoWayContactsSync,
} from './utils/googleContactsSync';
import {
  triggerHapticLight,
  triggerHapticSelection,
  triggerHapticSuccess,
} from './utils/haptics';
import {
  cancelBirthdayNotification,
  cancelCustomReminderNotification,
  getBrowserNotificationPermission,
  getPendingNativeNotificationCount,
  initNativeNotificationChannel,
  isNativeNotificationsSupported,
  requestUnifiedNotificationPermission,
  sendTestNotification,
  syncAllNotifications,
  type NotificationSyncResult,
  type UnifiedNotificationPermission,
} from './utils/nativeNotifications';
import {
  hasKathmanduMinuteChanged,
  pushTabHistory,
  resolveBackAction,
} from './utils/navigationStack';
import { computeAllUpcomingReminders } from './utils/reminders';
import {
  clearContactsSyncAccountMeta,
  clearDriveAccountMeta,
  createStructuredBackupPayload,
  downloadJsonFile,
  isAutoBackupDue,
  loadBirthdays,
  loadContactsConflicts,
  loadContactsSyncMeta,
  loadCustomHolidays,
  loadCustomReminders,
  loadDriveBackupMeta,
  loadPreferences,
  loadReminderLog,
  sanitizePreferences,
  saveBirthdays,
  saveContactsConflicts,
  saveContactsSyncMeta,
  saveCustomHolidays,
  saveCustomReminders,
  saveDriveBackupMeta,
  savePreferences,
  saveReminderLog,
} from './utils/storage';
import {
  detectActiveFestival,
  detectDynamicColorSupport,
  getHolidayColorTokens,
  resolveFestivalTheme,
  resolveThemeMode,
} from './utils/themes';
import { buildUpcomingDashboard } from './utils/upcomingDashboard';
import { syncAndroidWidgets } from './utils/widgetBridge';

type PickerMode =
  | 'none'
  | 'calendarMonth'
  | 'calendarYear'
  | 'holidayYear'
  | 'holidayMonth'
  | 'yearlyYear';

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
  const [contactsSyncMeta, setContactsSyncMeta] = useState<GoogleContactsSyncMeta>(() =>
    loadContactsSyncMeta(),
  );
  const [contactsConflicts, setContactsConflicts] = useState<ContactSyncConflict[]>(() =>
    loadContactsConflicts(),
  );
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [driveUserEmail, setDriveUserEmail] = useState<string | null>(null);
  const [driveUserName, setDriveUserName] = useState<string | null>(null);
  const [isConnectingDrive, setIsConnectingDrive] = useState(false);
  const [driveAuthError, setDriveAuthError] = useState<string | null>(null);
  const [isSyncingContacts, setIsSyncingContacts] = useState(false);

  const [viewYear, setViewYear] = useState(() => getKathmanduDateTime().bs.year);
  const [viewMonth, setViewMonth] = useState(() => getKathmanduDateTime().bs.month);
  const [monthDirection, setMonthDirection] = useState<'next' | 'prev' | 'none'>('none');
  const [selectedDate, setSelectedDate] = useState<BsDate>(() => getKathmanduDateTime().bs);
  const [holidayYear, setHolidayYear] = useState(() => getKathmanduDateTime().bs.year);
  const [holidayMonthFilter, setHolidayMonthFilter] = useState<number>(0);
  const [yearlyViewYear, setYearlyViewYear] = useState(() => getKathmanduDateTime().bs.year);
  const [settingsFocusSection, setSettingsFocusSection] = useState<
    'prefs' | 'dashboard' | 'contacts' | null
  >(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [dateConverterOpen, setDateConverterOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [reminderDetailOpen, setReminderDetailOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<PickerMode>('none');

  const [selectedProfileBirthdayId, setSelectedProfileBirthdayId] = useState<string | null>(null);
  const [importContactsOpen, setImportContactsOpen] = useState(false);
  const [conflictsModalOpen, setConflictsModalOpen] = useState(false);
  const [linkContactTarget, setLinkContactTarget] = useState<Birthday | null>(null);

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
  const [notificationSyncResult, setNotificationSyncResult] =
    useState<NotificationSyncResult | null>(null);
  const [pendingNativeCount, setPendingNativeCount] = useState<number | null>(null);

  const birthdaysRef = useRef(birthdays);
  const customRemindersRef = useRef(customReminders);
  const preferencesRef = useRef(preferences);
  const contactsSyncMetaRef = useRef(contactsSyncMeta);
  const contactsConflictsRef = useRef(contactsConflicts);
  const driveAccessTokenRef = useRef(driveAccessToken);
  const nowKtmRef = useRef(nowKtm);
  const isSyncingContactsRef = useRef(false);
  birthdaysRef.current = birthdays;
  customRemindersRef.current = customReminders;
  preferencesRef.current = preferences;
  contactsSyncMetaRef.current = contactsSyncMeta;
  contactsConflictsRef.current = contactsConflicts;
  driveAccessTokenRef.current = driveAccessToken;
  nowKtmRef.current = nowKtm;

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
  const contactProfileOpen = selectedProfileBirthdayId !== null;
  const linkContactOpen = linkContactTarget !== null;
  const overlaysRef = useRef({
    searchOpen,
    dateConverterOpen,
    backupOpen,
    holidayModalOpen,
    birthdayModalOpen,
    reminderModalOpen,
    contactProfileOpen,
    importContactsOpen,
    conflictsModalOpen,
    linkContactOpen,
    pickerSheetOpen,
    reminderDetailOpen,
    mobileSheetOpen,
  });
  activeTabRef.current = activeTab;
  navStackRef.current = navStack;
  overlaysRef.current = {
    searchOpen,
    dateConverterOpen,
    backupOpen,
    holidayModalOpen,
    birthdayModalOpen,
    reminderModalOpen,
    contactProfileOpen,
    importContactsOpen,
    conflictsModalOpen,
    linkContactOpen,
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
    triggerHapticSelection(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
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
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      switch (resolution.overlay) {
        case 'pickerSheet':
          setPickerMode('none');
          break;
        case 'linkContact':
          setLinkContactTarget(null);
          break;
        case 'conflictsModal':
          setConflictsModalOpen(false);
          break;
        case 'importContacts':
          setImportContactsOpen(false);
          break;
        case 'contactProfile':
          setSelectedProfileBirthdayId(null);
          break;
        case 'search':
          setSearchOpen(false);
          break;
        case 'dateConverter':
          setDateConverterOpen(false);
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

  // Reconcile native notification schedule & inspect actual pending alarms
  const reconcileAllNotifications = useCallback(
    async (
      nextBirthdays: Birthday[],
      nextReminders: CustomReminder[],
      enabled: boolean,
      soundMode: AppPreferences['notificationSound'],
    ) => {
      if (!isNativePlatform) return;
      const res = await syncAllNotifications({
        birthdays: nextBirthdays,
        reminders: nextReminders,
        enabled,
        soundMode,
      });
      setNotificationSyncResult(res);
      const count = await getPendingNativeNotificationCount();
      setPendingNativeCount(count);
    },
    [isNativePlatform],
  );

  // Initialize Capacitor Android notification channel, permission, action handlers & resume sync
  useEffect(() => {
    if (!isNativePlatform) {
      setNotifPermission(getBrowserNotificationPermission());
      return;
    }

    let cancelled = false;
    let actionListener: { remove: () => Promise<void> } | null = null;
    let resumeListener: { remove: () => Promise<void> } | null = null;

    (async () => {
      await initNativeNotificationChannel();
      const permission = await requestUnifiedNotificationPermission();
      if (cancelled) return;
      setNotifPermission(permission);
      if (permission === 'granted') {
        await reconcileAllNotifications(
          birthdaysRef.current,
          customRemindersRef.current,
          preferencesRef.current.notificationsEnabled,
          preferencesRef.current.notificationSound,
        );
      }
    })();

    void LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
      const reminderId = event.notification?.extra?.reminderId as string | undefined;
      if (!reminderId) return;
      if (event.actionId === 'snooze-15m') {
        const untilIso = new Date(Date.now() + 15 * 60_000).toISOString();
        setCustomReminders((prev) =>
          prev.map((item) =>
            item.id === reminderId ? { ...item, snoozedUntil: untilIso, completedAt: null } : item,
          ),
        );
        showToast('Snoozed reminder for 15 minutes.');
      } else if (event.actionId === 'mark-done') {
        const doneIso = new Date().toISOString();
        setCustomReminders((prev) =>
          prev.map((item) =>
            item.id === reminderId ? { ...item, completedAt: doneIso, snoozedUntil: null } : item,
          ),
        );
        showToast('Marked reminder as completed.');
      }
    }).then((listener) => {
      if (cancelled) {
        void listener.remove();
      } else {
        actionListener = listener;
      }
    });

    if (Capacitor.isPluginAvailable('App')) {
      void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void reconcileAllNotifications(
            birthdaysRef.current,
            customRemindersRef.current,
            preferencesRef.current.notificationsEnabled,
            preferencesRef.current.notificationSound,
          );
        }
      }).then((listener) => {
        if (cancelled) {
          void listener.remove();
        } else {
          resumeListener = listener;
        }
      });
    }

    return () => {
      cancelled = true;
      if (actionListener) void actionListener.remove();
      if (resumeListener) void resumeListener.remove();
    };
  }, [isNativePlatform, reconcileAllNotifications, showToast]);

  // Handle widget / notification deep links (nepaayu://open?tab=... or ?tab=...)
  useEffect(() => {
    const validTabs: TabId[] = ['calendar', 'yearly', 'birthdays', 'holidays', 'alerts', 'settings'];
    const handleDeepUrl = (rawUrl?: string | null) => {
      if (!rawUrl) return;
      try {
        const parsed = new URL(rawUrl, 'https://nepaayu.local');
        const tabParam = parsed.searchParams.get('tab') as TabId | null;
        if (tabParam && validTabs.includes(tabParam)) {
          setSearchOpen(false);
          navigateToTab(tabParam);
        }
      } catch {
        // Ignore invalid URL payloads
      }
    };

    handleDeepUrl(window.location.search);

    let isNative = false;
    try {
      isNative = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('App');
    } catch {
      isNative = false;
    }
    if (!isNative) return;

    let urlHandle: { remove: () => Promise<void> } | null = null;
    let cancelled = false;

    void CapacitorApp.getLaunchUrl().then((res) => {
      if (!cancelled && res?.url) handleDeepUrl(res.url);
    });

    void CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      handleDeepUrl(url);
    }).then((listener) => {
      if (cancelled) {
        void listener.remove();
      } else {
        urlHandle = listener;
      }
    });

    return () => {
      cancelled = true;
      if (urlHandle) void urlHandle.remove();
    };
  }, [navigateToTab]);

  // Global keyboard shortcut (`/` or Cmd/Ctrl+K) to open universal search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (!isInput && e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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

  // Sync theme mode, pitch-black AMOLED mode, festival theme, holiday color preset, dynamic color fallback, and theme-color meta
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

    const holidayPreset = getHolidayColorTokens(preferences.holidayColorPreset);
    const holidayPalette = isDark ? holidayPreset.dark : holidayPreset.light;
    root.style.setProperty('--holiday', holidayPalette.holiday);
    root.style.setProperty('--holiday-ink', holidayPalette.ink);
    root.style.setProperty('--holiday-soft', holidayPalette.soft);
    root.style.setProperty('--holiday-border', holidayPalette.border);

    if (preferences.useDynamicColors && dynamicColorInfo.supported && dynamicColorInfo.accentHex) {
      const hex = dynamicColorInfo.accentHex.trim().replace(/^#/, '');
      const fullHex = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
      root.style.setProperty('--accent', dynamicColorInfo.accentHex);
      root.style.setProperty('--accent-ink', dynamicColorInfo.accentHex);
      if (/^[0-9a-fA-F]{6}$/.test(fullHex)) {
        const r = parseInt(fullHex.slice(0, 2), 16);
        const g = parseInt(fullHex.slice(2, 4), 16);
        const b = parseInt(fullHex.slice(4, 6), 16);
        const toLinear = (v: number) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        };
        const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
        const whiteContrast = 1.05 / (lum + 0.05);
        const darkContrast = (lum + 0.05) / 0.0556;
        root.style.setProperty(
          '--accent-contrast',
          whiteContrast >= darkContrast ? '#ffffff' : '#111111',
        );
        root.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, ${isDark ? 0.16 : 0.11})`);
      } else {
        root.style.removeProperty('--accent-contrast');
        root.style.removeProperty('--accent-soft');
      }
    } else {
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-ink');
      root.style.removeProperty('--accent-contrast');
      root.style.removeProperty('--accent-soft');
    }

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      const bgCanvas = getComputedStyle(root).getPropertyValue('--bg-canvas').trim();
      if (bgCanvas) themeMeta.setAttribute('content', bgCanvas);
    }
  }, [
    resolvedMode,
    preferences.pitchBlack,
    preferences.holidayColorPreset,
    activeFestival,
    preferences.useDynamicColors,
    dynamicColorInfo,
  ]);

  const dueBirthdays = useMemo(
    () => upcomingBirthdays.filter((b) => b.isReminderDueToday),
    [upcomingBirthdays],
  );

  const todayDueReminders = useMemo(
    () => upcomingReminders.filter((r) => !r.isCompleted && r.daysUntil === 0),
    [upcomingReminders],
  );

  const upcomingSoon = useMemo(
    () => upcomingBirthdays.filter((b) => b.daysUntil <= 14),
    [upcomingBirthdays],
  );

  const upcomingDashboard = useMemo(
    () =>
      buildUpcomingDashboard({
        todayBs: nowKtm.bs,
        todayAd: nowKtm.ad,
        customHolidays,
        upcomingBirthdays,
        upcomingReminders,
        preferences,
      }),
    [nowKtm.bs, nowKtm.ad, customHolidays, upcomingBirthdays, upcomingReminders, preferences],
  );

  const calendarCells = useMemo(
    () =>
      buildMonthGrid(
        viewYear,
        viewMonth,
        nowKtm.bs,
        calendarHolidays,
        upcomingBirthdays,
        preferences.weekStartsOn,
      ),
    [viewYear, viewMonth, nowKtm.bs, calendarHolidays, upcomingBirthdays, preferences.weekStartsOn],
  );

  // Sync notifications truthfully whenever data or sound/enabled settings change
  useEffect(() => {
    if (!isNativePlatform) return;
    void reconcileAllNotifications(
      birthdays,
      customReminders,
      preferences.notificationsEnabled,
      preferences.notificationSound,
    );
  }, [
    isNativePlatform,
    birthdays,
    customReminders,
    preferences.notificationsEnabled,
    preferences.notificationSound,
    reconcileAllNotifications,
  ]);

  // Sync Android Home Screen Widgets whenever visible data or theme changes
  useEffect(() => {
    void syncAndroidWidgets({
      nowKtm,
      upcomingBirthdays,
      upcomingDashboard,
      preferences,
      resolvedMode,
    });
  }, [nowKtm, upcomingBirthdays, upcomingDashboard, preferences, resolvedMode]);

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
            body: `${formatCountdownLabel(b.daysUntil)} — ${b.nextBs.day} ${getBsMonthName(b.nextBs.month, 'en')} ${b.nextBs.year} BS${b.turningAge !== null && b.turningAge > 0 ? ` (Turning ${b.turningAge})` : ''}.`,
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
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
    if (activeTabRef.current !== 'calendar') {
      navigateToTab('calendar');
    }
  }, [navigateToTab]);

  const handleOpenDate = useCallback(
    (bs: BsDate) => {
      setSearchOpen(false);
      setMonthDirection('none');
      setViewYear(bs.year);
      setViewMonth(bs.month);
      setSelectedDate(bs);
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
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
    const fullRecord = birthdaysRef.current.find((item) => item.id === b.id);
    setEditingBirthday(
      fullRecord ?? {
        id: b.id,
        name: b.name,
        bsBirthYear: b.bsBirthYear,
        bsMonth: b.bsMonth,
        bsDay: b.bsDay,
        phone: b.phone,
        relationship: b.relationship,
        note: b.note,
        remindDaysBefore: b.remindDaysBefore,
        photoPreference: b.photoPreference,
        customPhotoDataUrl: b.customPhotoDataUrl,
        googlePhotoDataUrl: b.googlePhotoDataUrl,
        googlePhotoUrl: b.googlePhotoUrl,
        googlePhotoDefault: b.googlePhotoDefault,
        dateSource: b.dateSource,
        originalAdBirthdate: b.originalAdBirthdate,
        bsConversionVerified: b.bsConversionVerified,
        bsConversionNote: b.bsConversionNote,
        googleContact: b.googleContact,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
      },
    );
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
      const nextGoogleLink = existing?.googleContact
        ? {
            ...existing.googleContact,
            syncStatus: 'pending-push' as const,
          }
        : undefined;
      saved = {
        ...(existing ?? { id: existingId, createdAt: new Date().toISOString() }),
        ...data,
        id: existingId,
        googleContact: nextGoogleLink,
      };
      setBirthdays((prev) => prev.map((item) => (item.id === existingId ? saved : item)));
      showToast(
        nextGoogleLink
          ? `Updated ${data.name} · queued for Google Contacts sync.`
          : isNativePlatform && preferences.notificationsEnabled && notifPermission === 'granted'
            ? `Updated ${data.name} · reminder rescheduled for 8:00 AM NPT.`
            : `Updated birthday for ${data.name}.`,
      );
      if (
        nextGoogleLink &&
        contactsSyncMetaRef.current.autoSyncEnabled &&
        driveAccessTokenRef.current
      ) {
        void pushSingleBirthdayToGoogle({
          accessToken: driveAccessTokenRef.current,
          birthday: saved,
          todayBs: nowKtmRef.current.bs,
          todayAd: nowKtmRef.current.ad,
        })
          .then((pushed) => {
            setBirthdays((prev) => prev.map((item) => (item.id === pushed.id ? pushed : item)));
          })
          .catch(() => {
            // Leaves syncStatus as 'pending-push' for the next manual or scheduled sync
          });
      }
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

    triggerHapticSuccess(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  };

  const handleDeleteBirthday = (b: UpcomingBirthday) => {
    setBirthdays((prev) => prev.filter((item) => item.id !== b.id));
    setSelectedProfileBirthdayId((prev) => (prev === b.id ? null : prev));
    setContactsConflicts((prev) => {
      const next = prev.filter((c) => c.birthdayId !== b.id);
      if (next.length !== prev.length) saveContactsConflicts(next);
      return next;
    });
    if (isNativePlatform) {
      void cancelBirthdayNotification(b.id);
    }
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
    showToast(`Removed ${b.name}'s birthday.`, 'info');
  };

  const handleOpenAddReminder = useCallback((initialDate: BsDate | null = null) => {
    setEditingReminder(null);
    setReminderInitialDate(initialDate);
    setReminderModalOpen(true);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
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
    triggerHapticSuccess(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  };

  const handleDeleteReminder = (rem: CustomReminder) => {
    setCustomReminders((prev) => prev.filter((item) => item.id !== rem.id));
    if (isNativePlatform) {
      void cancelCustomReminderNotification(rem.id);
    }
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
    showToast(`Removed reminder "${rem.title}".`, 'info');
  };

  const handleToggleReminderComplete = useCallback(
    (rem: CustomReminder) => {
      const wasCompleted = Boolean(rem.completedAt);
      const completedAt = wasCompleted ? null : new Date().toISOString();
      setCustomReminders((prev) =>
        prev.map((item) =>
          item.id === rem.id ? { ...item, completedAt, snoozedUntil: null } : item,
        ),
      );
      triggerHapticSuccess(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(
        wasCompleted ? `Reopened "${rem.title}".` : `Completed "${rem.title}".`,
        wasCompleted ? 'info' : 'success',
      );
    },
    [showToast],
  );

  const handleSnoozeReminder = useCallback(
    (rem: CustomReminder, minutes: number) => {
      const snoozedUntil = new Date(Date.now() + minutes * 60_000).toISOString();
      setCustomReminders((prev) =>
        prev.map((item) =>
          item.id === rem.id ? { ...item, snoozedUntil, completedAt: null } : item,
        ),
      );
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(`Snoozed "${rem.title}" for ${minutes} min.`);
    },
    [showToast],
  );

  const handleOpenAddHoliday = useCallback((initialDate: BsDate | null = null) => {
    setEditingHoliday(null);
    setHolidayInitialDate(initialDate);
    setHolidayModalOpen(true);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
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
    triggerHapticSuccess(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  };

  const handleDeleteHoliday = (h: Holiday) => {
    setCustomHolidays((prev) => prev.filter((item) => item.id !== h.id));
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
    showToast(`Removed holiday "${h.titleEn}".`, 'info');
  };

  const handleRequestNotificationPermission = async () => {
    const result = await requestUnifiedNotificationPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      if (isNativePlatform) {
        await reconcileAllNotifications(
          birthdays,
          customReminders,
          preferences.notificationsEnabled,
          preferences.notificationSound,
        );
        showToast('Device notifications enabled (Kathmandu time).');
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

    const channel = await sendTestNotification(
      sampleName,
      sampleDate,
      preferences.notificationSound,
    );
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

  const persistContactsSyncMeta = useCallback(
    (updater: (prev: GoogleContactsSyncMeta) => GoogleContactsSyncMeta) => {
      setContactsSyncMeta((prev) => {
        const next = updater(prev);
        saveContactsSyncMeta(next);
        return next;
      });
    },
    [],
  );

  const persistContactsConflicts = useCallback(
    (updater: (prev: ContactSyncConflict[]) => ContactSyncConflict[]) => {
      setContactsConflicts((prev) => {
        const next = updater(prev);
        saveContactsConflicts(next);
        return next;
      });
    },
    [],
  );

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
      persistContactsSyncMeta((prev) => ({
        ...prev,
        lastAccountEmail: session.user.email ?? prev.lastAccountEmail,
        lastAccountName: session.user.displayName ?? prev.lastAccountName,
      }));
      showToast('Connected Google Account.');
      return session.accessToken;
    } catch (err) {
      setDriveAuthError(formatGoogleAuthError(err));
      return null;
    } finally {
      setIsConnectingDrive(false);
    }
  }, [persistContactsSyncMeta, persistDriveMeta, showToast]);

  const handleDisconnectDrive = useCallback(async () => {
    try {
      await disconnectGoogleAccount({ revokeToken: true });
    } catch {
      clearDriveAccessToken();
    }
    setDriveAccessToken(null);
    setDriveUserEmail(null);
    setDriveUserName(null);
    setDriveAuthError(null);
    setDriveMeta((prev) => clearDriveAccountMeta(prev));
    setContactsSyncMeta((prev) => clearContactsSyncAccountMeta(prev));
    persistContactsConflicts(() => []);
    setBirthdays((prev) => clearGoogleLinksPreservingBirthdays(prev));
    void configureNativeContactsPeriodicSync(false);
    showToast('Disconnected Google Account. Local birthdays and backups stay saved.', 'info');
  }, [persistContactsConflicts, showToast]);

  const handleSyncContacts = useCallback(
    async (tokenOverride?: string, forceFull = false): Promise<void> => {
      if (isSyncingContactsRef.current) return;
      const token = tokenOverride ?? driveAccessTokenRef.current;
      if (!token) {
        setDriveAuthError('Please connect your Google account first.');
        showToast('Connect your Google account to sync Google Contacts.', 'info');
        return;
      }

      isSyncingContactsRef.current = true;
      setIsSyncingContacts(true);
      persistContactsSyncMeta((prev) => ({
        ...prev,
        lastSyncStatus: 'syncing',
        lastSyncError: null,
      }));

      try {
        const currentMeta = contactsSyncMetaRef.current;
        const result = await runTwoWayContactsSync({
          accessToken: token,
          birthdays: birthdaysRef.current,
          existingConflicts: contactsConflictsRef.current,
          syncToken: currentMeta.nextSyncToken,
          conflictStrategy: currentMeta.conflictStrategy,
          photoOverwritePreference: currentMeta.photoOverwritePreference,
          todayBs: nowKtmRef.current.bs,
          todayAd: nowKtmRef.current.ad,
          forceFullFetch: forceFull,
        });

        setBirthdays(result.birthdays);
        persistContactsConflicts(() => result.conflicts);
        persistContactsSyncMeta((prev) => ({
          ...prev,
          lastSyncAt: new Date().toISOString(),
          lastSyncStatus:
            result.errors.length > 0 || result.conflicts.length > 0 ? 'partial' : 'success',
          lastSyncError: result.errors.length > 0 ? result.errors[0] : null,
          lastSyncSummary: result.summaryMessage,
          nextSyncToken: result.nextSyncToken,
        }));
        showToast(result.summaryMessage);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Google Contacts sync failed. Please try again.';
        if (err instanceof ContactsAuthExpiredError) {
          handleDriveSessionExpired();
          setDriveAuthError(message);
        }
        persistContactsSyncMeta((prev) => ({
          ...prev,
          lastSyncStatus: 'error',
          lastSyncError: message,
        }));
        showToast(message, 'info');
      } finally {
        isSyncingContactsRef.current = false;
        setIsSyncingContacts(false);
      }
    },
    [handleDriveSessionExpired, persistContactsConflicts, persistContactsSyncMeta, showToast],
  );

  const handleUpdateContactsSyncMeta = useCallback(
    (patch: Partial<GoogleContactsSyncMeta>) => {
      persistContactsSyncMeta((prev) => ({ ...prev, ...patch }));
      if (typeof patch.autoSyncEnabled === 'boolean') {
        void configureNativeContactsPeriodicSync(patch.autoSyncEnabled);
      }
    },
    [persistContactsSyncMeta],
  );

  const handleUpdateBirthdayPartial = useCallback((birthdayId: string, patch: Partial<Birthday>) => {
    setBirthdays((prev) =>
      prev.map((item) => {
        if (item.id !== birthdayId) return item;
        const touchedSyncedField =
          patch.name !== undefined ||
          patch.bsBirthYear !== undefined ||
          patch.bsMonth !== undefined ||
          patch.bsDay !== undefined ||
          patch.phone !== undefined ||
          patch.note !== undefined;
        const nextGoogleContact =
          patch.googleContact !== undefined
            ? patch.googleContact
            : item.googleContact && touchedSyncedField
              ? { ...item.googleContact, syncStatus: 'pending-push' as const }
              : item.googleContact;
        return {
          ...item,
          ...patch,
          googleContact: nextGoogleContact,
          updatedAt: new Date().toISOString(),
        };
      }),
    );
  }, []);

  const handleUnlinkGoogleContact = useCallback(
    (b: UpcomingBirthday) => {
      setBirthdays((prev) =>
        prev.map((item) => {
          if (item.id !== b.id) return item;
          const next: Birthday = {
            ...item,
            googlePhotoUrl: undefined,
            googlePhotoDataUrl: undefined,
            googlePhotoDefault: undefined,
            photoPreference:
              item.photoPreference === 'google'
                ? item.customPhotoDataUrl
                  ? 'custom'
                  : 'initials'
                : item.photoPreference,
            updatedAt: new Date().toISOString(),
          };
          delete next.googleContact;
          return next;
        }),
      );
      persistContactsConflicts((prev) => prev.filter((c) => c.birthdayId !== b.id));
      triggerHapticLight(preferencesRef.current.hapticsEnabled);
      showToast(`Unlinked ${b.name} from Google Contacts. Local birthday kept.`, 'info');
    },
    [persistContactsConflicts, showToast],
  );

  const handleSyncSingleContact = useCallback(
    async (b: UpcomingBirthday) => {
      const token = driveAccessTokenRef.current ?? (await handleConnectDrive());
      if (!token) return;
      const fullRecord = birthdaysRef.current.find((item) => item.id === b.id) ?? b;
      const updated = await pushSingleBirthdayToGoogle({
        accessToken: token,
        birthday: fullRecord,
        todayBs: nowKtmRef.current.bs,
        todayAd: nowKtmRef.current.ad,
      });
      setBirthdays((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      persistContactsConflicts((prev) => prev.filter((c) => c.birthdayId !== b.id));
      persistContactsSyncMeta((prev) => ({
        ...prev,
        lastSyncAt: new Date().toISOString(),
        lastSyncStatus: 'success',
        lastSyncError: null,
        lastSyncSummary: `Synced ${b.name} with Google Contacts`,
      }));
      showToast(`Synced ${b.name} with Google Contacts.`);
    },
    [handleConnectDrive, persistContactsConflicts, persistContactsSyncMeta, showToast],
  );

  const handleUploadPhotoToGoogle = useCallback(
    async (b: UpcomingBirthday, dataUrl: string) => {
      const token = driveAccessTokenRef.current ?? (await handleConnectDrive());
      if (!token) return;
      if (!b.googleContact?.resourceName) {
        throw new Error('Link this person to a Google Contact first.');
      }
      const remote = await updateGoogleContactPhoto({
        accessToken: token,
        resourceName: b.googleContact.resourceName,
        photoDataUrl: dataUrl,
      });
      const nowIso = new Date().toISOString();
      setBirthdays((prev) =>
        prev.map((item) =>
          item.id === b.id
            ? {
                ...item,
                googlePhotoUrl: !remote.photoDefault ? remote.photoUrl : item.googlePhotoUrl,
                googlePhotoDataUrl: dataUrl,
                googlePhotoDefault: false,
                photoPreference: 'google',
                googleContact: item.googleContact
                  ? {
                      ...item.googleContact,
                      etag: remote.etag,
                      lastSyncedPhotoKey: remote.photoKey,
                      lastSyncedAt: nowIso,
                    }
                  : undefined,
                updatedAt: nowIso,
              }
            : item,
        ),
      );
      showToast(`Updated Google Contact photo for ${b.name}.`);
    },
    [handleConnectDrive, showToast],
  );

  const handleDeletePhotoFromGoogle = useCallback(
    async (b: UpcomingBirthday) => {
      const token = driveAccessTokenRef.current ?? (await handleConnectDrive());
      if (!token) return;
      if (!b.googleContact?.resourceName) return;
      const remote = await deleteGoogleContactPhoto({
        accessToken: token,
        resourceName: b.googleContact.resourceName,
      });
      const nowIso = new Date().toISOString();
      setBirthdays((prev) =>
        prev.map((item) =>
          item.id === b.id
            ? {
                ...item,
                googlePhotoUrl: undefined,
                googlePhotoDataUrl: undefined,
                googlePhotoDefault: true,
                photoPreference: item.customPhotoDataUrl ? 'custom' : 'initials',
                googleContact: item.googleContact
                  ? {
                      ...item.googleContact,
                      etag: remote.etag,
                      lastSyncedPhotoKey: 'default',
                      lastSyncedAt: nowIso,
                    }
                  : undefined,
                updatedAt: nowIso,
              }
            : item,
        ),
      );
      showToast(`Removed Google Contact photo for ${b.name}.`, 'info');
    },
    [handleConnectDrive, showToast],
  );

  const handleResolveConflict = useCallback(
    async (conflict: ContactSyncConflict, choice: 'keep-nepaayu' | 'use-google' | 'unlink') => {
      const currentBday = birthdaysRef.current.find((b) => b.id === conflict.birthdayId);
      if (!currentBday) {
        persistContactsConflicts((prev) => prev.filter((c) => c.id !== conflict.id));
        return;
      }
      const needsToken =
        (choice === 'keep-nepaayu' &&
          conflict.kind !== 'photo' &&
          conflict.kind !== 'missing-remote') ||
        (choice === 'use-google' && conflict.kind === 'missing-remote');
      const token = needsToken
        ? driveAccessTokenRef.current ?? (await handleConnectDrive())
        : driveAccessTokenRef.current;
      if (needsToken && !token) return;

      const resolved = await resolveContactConflictAction({
        accessToken: token,
        birthday: currentBday,
        conflict,
        choice,
        todayBs: nowKtmRef.current.bs,
        todayAd: nowKtmRef.current.ad,
      });
      setBirthdays((prev) => prev.map((b) => (b.id === resolved.id ? resolved : b)));
      persistContactsConflicts((prev) => prev.filter((c) => c.id !== conflict.id));
      showToast(`Resolved conflict for ${conflict.contactName}.`);
    },
    [handleConnectDrive, persistContactsConflicts, showToast],
  );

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

  // Run scheduled automatic Google Drive backup & automatic two-way Contacts sync when token becomes active.
  useEffect(() => {
    if (!driveAccessToken) return;
    if (isAutoBackupDue(driveMeta)) {
      void handleBackupToDrive(
        { birthdays: true, holidays: true, reminders: true, preferences: true },
        driveMeta.lastBackupFileId,
      );
    }
    if (contactsSyncMetaRef.current.autoSyncEnabled) {
      void consumePendingNativeContactsSync().then(() => {
        void handleSyncContacts(driveAccessToken);
      });
    }
    // Run only when session token becomes active
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driveAccessToken]);

  // Also check Android JobScheduler pending sync flag when app resumes to foreground
  useEffect(() => {
    if (!isNativePlatform) return;
    let cancelled = false;
    let handle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isPluginAvailable('App')) {
      void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive || cancelled) return;
        if (contactsSyncMetaRef.current.autoSyncEnabled && driveAccessTokenRef.current) {
          void consumePendingNativeContactsSync().then((due) => {
            if (due || birthdaysRef.current.some((b) => b.googleContact?.syncStatus === 'pending-push')) {
              void handleSyncContacts(driveAccessTokenRef.current ?? undefined);
            }
          });
        }
      }).then((listener) => {
        if (cancelled) void listener.remove();
        else handle = listener;
      });
    }
    return () => {
      cancelled = true;
      if (handle) void handle.remove();
    };
  }, [handleSyncContacts, isNativePlatform]);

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

    if (isNativePlatform && (includeBirthdays || includeReminders || includePrefs)) {
      void reconcileAllNotifications(
        nextBirthdays,
        nextReminders,
        nextPrefs.notificationsEnabled,
        nextPrefs.notificationSound,
      );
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

  const selectedProfileBirthday = useMemo(
    () =>
      selectedProfileBirthdayId
        ? upcomingBirthdays.find((b) => b.id === selectedProfileBirthdayId) ?? null
        : null,
    [selectedProfileBirthdayId, upcomingBirthdays],
  );

  const linkedContactsCount = useMemo(
    () => birthdays.filter((b) => Boolean(b.googleContact?.resourceName)).length,
    [birthdays],
  );

  const anyOverlayOpen =
    searchOpen ||
    dateConverterOpen ||
    pickerSheetOpen ||
    backupOpen ||
    holidayModalOpen ||
    birthdayModalOpen ||
    reminderModalOpen ||
    contactProfileOpen ||
    importContactsOpen ||
    conflictsModalOpen ||
    linkContactOpen ||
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
          triggerHapticSelection(
            preferencesRef.current.hapticsEnabled,
            preferencesRef.current.hapticIntensity,
          );
        },
      };
    }
    if (
      pickerMode === 'calendarYear' ||
      pickerMode === 'holidayYear' ||
      pickerMode === 'yearlyYear'
    ) {
      const current =
        pickerMode === 'calendarYear'
          ? viewYear
          : pickerMode === 'holidayYear'
            ? holidayYear
            : yearlyViewYear;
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
          } else if (pickerMode === 'holidayYear') {
            setHolidayYear(val);
          } else {
            setYearlyViewYear(val);
          }
          triggerHapticSelection(
            preferencesRef.current.hapticsEnabled,
            preferencesRef.current.hapticIntensity,
          );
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
          triggerHapticSelection(
            preferencesRef.current.hapticsEnabled,
            preferencesRef.current.hapticIntensity,
          );
        },
      };
    }
    return null;
  }, [
    pickerMode,
    preferences.digitScript,
    viewYear,
    viewMonth,
    holidayYear,
    yearlyViewYear,
    holidayMonthFilter,
    handleChangeMonthYear,
  ]);

  const lastPickerConfigRef = useRef<typeof pickerConfig>(null);
  if (pickerConfig) {
    lastPickerConfigRef.current = pickerConfig;
  }
  const activePickerConfig = pickerConfig ?? lastPickerConfigRef.current;

  const dueTodayAlertsCount = useMemo(
    () => dueBirthdays.length + todayDueReminders.length,
    [dueBirthdays.length, todayDueReminders.length],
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
          onOpenSearch={() => {
            setSearchOpen(true);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onOpenConverter={() => {
            setDateConverterOpen(true);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onOpenReminders={() => navigateToTab('alerts')}
          onAddBirthday={() => handleOpenAddBirthday(null)}
        />

        {activeTab === 'calendar' &&
          preferences.notificationsEnabled &&
          (dueBirthdays.length > 0 || todayDueReminders.length > 0) && (
            <ReminderAlertBanner
              birthdays={dueBirthdays}
              dueReminders={todayDueReminders}
              digitScript={preferences.digitScript}
              onOpenDetail={() => {
                setReminderDetailOpen(true);
                triggerHapticLight(
                  preferencesRef.current.hapticsEnabled,
                  preferencesRef.current.hapticIntensity,
                );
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
                todayAd={nowKtm.ad}
                todayWeekdayIndex={nowKtm.weekdayIndex}
                todayHolidays={todayHolidays}
                selectedDate={selectedDate}
                preferences={preferences}
                activeFestival={activeFestival}
                customHolidays={customHolidays}
                upcomingBirthdays={upcomingBirthdays}
                upcomingReminders={upcomingReminders}
                upcomingDashboard={upcomingDashboard}
                mobileSheetOpen={mobileSheetOpen}
                onCloseMobileSheet={() => {
                  setMobileSheetOpen(false);
                  triggerHapticLight(
                    preferencesRef.current.hapticsEnabled,
                    preferencesRef.current.hapticIntensity,
                  );
                }}
                onChangeDigitScript={handleChangeDigitScript}
                onSelectDate={handleSelectDate}
                onPrevMonth={handlePrevMonth}
                onNextMonth={handleNextMonth}
                onOpenMonthPicker={() => {
                  setPickerMode('calendarMonth');
                  triggerHapticLight(
                    preferencesRef.current.hapticsEnabled,
                    preferencesRef.current.hapticIntensity,
                  );
                }}
                onOpenYearPicker={() => {
                  setPickerMode('calendarYear');
                  triggerHapticLight(
                    preferencesRef.current.hapticsEnabled,
                    preferencesRef.current.hapticIntensity,
                  );
                }}
                onOpenYearlyOverview={() => {
                  setYearlyViewYear(viewYear);
                  navigateToTab('yearly');
                }}
                onOpenAlerts={() => navigateToTab('alerts')}
                onOpenPersonalizationSettings={() => {
                  setSettingsFocusSection('dashboard');
                  navigateToTab('settings');
                }}
                onJumpToday={handleJumpToday}
                onAddBirthday={(bs) => handleOpenAddBirthday(bs)}
                onEditBirthday={handleOpenEditBirthday}
                onDeleteBirthday={handleDeleteBirthday}
                onOpenBirthdayProfile={(b) => setSelectedProfileBirthdayId(b.id)}
                onAddReminder={(bs) => handleOpenAddReminder(bs)}
                onEditReminder={handleOpenEditReminder}
                onDeleteReminder={handleDeleteReminder}
                onToggleReminderComplete={handleToggleReminderComplete}
                onSnoozeReminder={handleSnoozeReminder}
                onAddHoliday={(bs) => handleOpenAddHoliday(bs)}
                onEditHoliday={handleOpenEditHoliday}
                onDeleteHoliday={handleDeleteHoliday}
              />
            </div>
          )}

          {activeTab === 'yearly' && (
            <div key="tab-yearly" className="animate-view-enter">
              <YearlyOverviewView
                year={yearlyViewYear}
                todayBs={nowKtm.bs}
                customHolidays={customHolidays}
                upcomingBirthdays={upcomingBirthdays}
                upcomingReminders={upcomingReminders}
                preferences={preferences}
                onChangeYear={(nextYr) => {
                  setYearlyViewYear(nextYr);
                  triggerHapticSelection(
                    preferencesRef.current.hapticsEnabled,
                    preferencesRef.current.hapticIntensity,
                  );
                }}
                onOpenYearPicker={() => {
                  setPickerMode('yearlyYear');
                  triggerHapticLight(
                    preferencesRef.current.hapticsEnabled,
                    preferencesRef.current.hapticIntensity,
                  );
                }}
                onSelectMonth={(yr, mo) => {
                  setMonthDirection('none');
                  setViewYear(yr);
                  setViewMonth(mo);
                  setSelectedDate({ year: yr, month: mo, day: 1 });
                  navigateToTab('calendar');
                }}
                onBackToCalendar={() => navigateToTab('calendar')}
              />
            </div>
          )}

          {activeTab === 'birthdays' && (
            <div key="tab-birthdays" className="animate-view-enter">
              <BirthdaysView
                birthdays={upcomingBirthdays}
                todayBs={nowKtm.bs}
                digitScript={preferences.digitScript}
                googleConnected={Boolean(driveAccessToken)}
                isSyncingContacts={isSyncingContacts}
                conflictsCount={contactsConflicts.length}
                onAdd={() => handleOpenAddBirthday(null)}
                onOpenImportGoogle={() => setImportContactsOpen(true)}
                onSyncContacts={() => void handleSyncContacts()}
                onOpenConflicts={() => setConflictsModalOpen(true)}
                onOpenProfile={(b) => setSelectedProfileBirthdayId(b.id)}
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
                  triggerHapticLight(
                    preferencesRef.current.hapticsEnabled,
                    preferencesRef.current.hapticIntensity,
                  );
                }}
                onOpenMonthPicker={() => {
                  setPickerMode('holidayMonth');
                  triggerHapticLight(
                    preferencesRef.current.hapticsEnabled,
                    preferencesRef.current.hapticIntensity,
                  );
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
                notificationSound={preferences.notificationSound}
                syncResult={notificationSyncResult}
                pendingNativeCount={pendingNativeCount}
                dueBirthdays={dueBirthdays}
                upcomingSoon={upcomingSoon}
                customReminders={upcomingReminders}
                reminderLog={reminderLog}
                digitScript={preferences.digitScript}
                onToggleNotifications={handleToggleNotifications}
                onRequestPermission={handleRequestNotificationPermission}
                onTestNotification={handleTestNotification}
                onAddReminder={() => handleOpenAddReminder(nowKtm.bs)}
                onOpenDate={handleOpenDate}
                onEditReminder={handleOpenEditReminder}
                onDeleteReminder={handleDeleteReminder}
                onToggleReminderComplete={handleToggleReminderComplete}
                onSnoozeReminder={handleSnoozeReminder}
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
                linkedContactsCount={linkedContactsCount}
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
                googleConnected={Boolean(driveAccessToken)}
                googleUserEmail={driveUserEmail}
                googleUserName={driveUserName}
                googleAuthError={driveAuthError}
                isConnectingGoogle={isConnectingDrive}
                contactsSyncMeta={contactsSyncMeta}
                isSyncingContacts={isSyncingContacts}
                contactsConflictsCount={contactsConflicts.length}
                onConnectGoogle={handleConnectDrive}
                onDisconnectGoogle={handleDisconnectDrive}
                onSyncContactsNow={() => handleSyncContacts()}
                onOpenImportGoogleContacts={() => setImportContactsOpen(true)}
                onOpenContactsConflicts={() => setConflictsModalOpen(true)}
                onUpdateContactsSyncMeta={handleUpdateContactsSyncMeta}
                focusSection={settingsFocusSection}
                onFocusHandled={() => setSettingsFocusSection(null)}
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
            <p>All birthdays, custom holidays, reminders, and settings stay stored locally on your device.</p>
          </div>
        </footer>

        <BottomNav
          activeTab={activeTab}
          dueReminderCount={dueTodayAlertsCount}
          onSelectTab={navigateToTab}
          onAddBirthday={() => handleOpenAddBirthday(null)}
          forceVisible={anyOverlayOpen}
        />

        <SearchModal
          open={searchOpen}
          activeYear={viewYear}
          customHolidays={customHolidays}
          upcomingBirthdays={upcomingBirthdays}
          upcomingReminders={upcomingReminders}
          digitScript={preferences.digitScript}
          onClose={() => {
            setSearchOpen(false);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onSelectDate={(bs) => {
            handleOpenDate(bs);
            setMobileSheetOpen(true);
          }}
        />

        <DateConverterSheet
          open={dateConverterOpen}
          todayBs={nowKtm.bs}
          todayAd={nowKtm.ad}
          digitScript={preferences.digitScript}
          onClose={() => {
            setDateConverterOpen(false);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onOpenDate={(bs) => {
            handleOpenDate(bs);
            setMobileSheetOpen(true);
          }}
        />

        <BirthdayModal
          open={birthdayModalOpen}
          editingBirthday={editingBirthday}
          initialBsDate={birthdayInitialDate}
          todayBs={nowKtm.bs}
          todayAd={nowKtm.ad}
          onClose={() => {
            setBirthdayModalOpen(false);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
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
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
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
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onSave={handleSaveHoliday}
        />

        <ReminderDetailSheet
          open={reminderDetailOpen}
          birthdays={dueBirthdays}
          dueReminders={todayDueReminders}
          digitScript={preferences.digitScript}
          onClose={() => {
            setReminderDetailOpen(false);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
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
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onExportLocal={handleExportLocalBackup}
          onConnectDrive={handleConnectDrive}
          onDisconnectDrive={handleDisconnectDrive}
          onBackupToDrive={handleBackupToDrive}
          onUpdateAutoBackupFrequency={handleUpdateAutoBackupFrequency}
          onDriveSessionExpired={handleDriveSessionExpired}
          onImport={handleImportBackup}
        />

        <ContactProfileModal
          open={contactProfileOpen}
          birthday={selectedProfileBirthday}
          digitScript={preferences.digitScript}
          googleConnected={Boolean(driveAccessToken)}
          onClose={() => setSelectedProfileBirthdayId(null)}
          onEdit={handleOpenEditBirthday}
          onDelete={handleDeleteBirthday}
          onOpenDate={(b) => handleOpenDate(b.nextBs)}
          onUpdateBirthday={handleUpdateBirthdayPartial}
          onLinkGoogle={(b) => {
            const fullRecord = birthdaysRef.current.find((item) => item.id === b.id) ?? b;
            setLinkContactTarget(fullRecord);
          }}
          onUnlinkGoogle={handleUnlinkGoogleContact}
          onSyncSingleContact={handleSyncSingleContact}
          onUploadPhotoToGoogle={handleUploadPhotoToGoogle}
          onDeletePhotoFromGoogle={handleDeletePhotoFromGoogle}
        />

        <GoogleContactsImportModal
          open={importContactsOpen}
          accessToken={driveAccessToken}
          authError={driveAuthError}
          existingBirthdays={birthdays}
          todayBs={nowKtm.bs}
          todayAd={nowKtm.ad}
          onClose={() => setImportContactsOpen(false)}
          onConnectGoogle={handleConnectDrive}
          onImported={({ nextBirthdays, importedCount, updatedCount }) => {
            setBirthdays(nextBirthdays);
            const parts: string[] = [];
            if (importedCount > 0) parts.push(`${importedCount} imported`);
            if (updatedCount > 0) parts.push(`${updatedCount} linked/updated`);
            const summary =
              parts.length > 0
                ? `Google Contacts: ${parts.join(', ')}.`
                : 'No new birthdays selected.';
            persistContactsSyncMeta((prev) => ({
              ...prev,
              lastSyncAt: new Date().toISOString(),
              lastSyncStatus: 'success',
              lastSyncError: null,
              lastSyncSummary: summary,
            }));
            showToast(summary);
          }}
        />

        <ConflictResolutionModal
          open={conflictsModalOpen}
          conflicts={contactsConflicts}
          googleConnected={Boolean(driveAccessToken)}
          onClose={() => setConflictsModalOpen(false)}
          onConnectGoogle={handleConnectDrive}
          onResolve={handleResolveConflict}
        />

        <LinkGoogleContactModal
          open={linkContactOpen}
          birthday={linkContactTarget}
          accessToken={driveAccessToken}
          todayBs={nowKtm.bs}
          todayAd={nowKtm.ad}
          onClose={() => setLinkContactTarget(null)}
          onConnectGoogle={handleConnectDrive}
          onLinked={(updated, message) => {
            setBirthdays((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
            showToast(message);
          }}
        />

        {activePickerConfig && (
          <PickerSheet
            open={pickerSheetOpen}
            title={activePickerConfig.title}
            subtitle={activePickerConfig.subtitle}
            options={activePickerConfig.options}
            selectedValue={activePickerConfig.selectedValue}
            onSelect={activePickerConfig.onSelect}
            onClose={() => {
              setPickerMode('none');
              triggerHapticLight(
                preferencesRef.current.hapticsEnabled,
                preferencesRef.current.hapticIntensity,
              );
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
