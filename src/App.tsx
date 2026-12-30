import { Bell, Cake, CalendarDays, Download, Plus, Sparkles } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertsView } from './components/AlertsView';
import { BirthdaysView, type BirthdayFilter } from './components/BirthdaysView';
import { BottomNav, type PrimaryTabId } from './components/BottomNav';
import { CalendarView } from './components/CalendarView';
import { CreationSheet } from './components/CreationSheet';
import { ExpandableActionMenu, type ExpandableActionItem } from './components/ExpandableActionMenu';
import { Header } from './components/Header';
import { HolidaysView, type HolidayCategoryFilter } from './components/HolidaysView';
import type { TabShortcutItem } from './components/LongPressShortcutMenu';
import { PickerSheet, type PickerOption, type PickerSheetLayout } from './components/PickerSheet';
import { ReminderAlertBanner, ReminderDetailSheet } from './components/ReminderAlertBanner';
import { SettingsView } from './components/SettingsView';
import { SplashScreen } from './components/SplashScreen';
import { SwipeBackContainer } from './components/SwipeBackContainer';
import { Toast } from './components/Toast';
import { YearlyOverviewView } from './components/YearlyOverviewView';
import { useBirthdaysAndReminders } from './hooks/useBirthdaysAndReminders';
import { useCalendarState } from './hooks/useCalendarState';
import { useGoogleAuth, type GoogleAuthUserSummary } from './hooks/useGoogleAuth';
import { useGoogleContactsSync } from './hooks/useGoogleContactsSync';
import { useGoogleDriveBackup } from './hooks/useGoogleDriveBackup';
import { useHolidays } from './hooks/useHolidays';
import { useKathmanduClock } from './hooks/useKathmanduClock';
import { useNavigation } from './hooks/useNavigation';
import { useNotifications } from './hooks/useNotifications';
import { useOverlayState } from './hooks/useOverlayState';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import type {
  AppPreferences,
  Birthday,
  DigitScript,
  FestivalThemeId,
  Holiday,
  TabId,
  UpcomingBirthday,
} from './types/calendar';
import {
  buildAlertsSnapshotKey,
  isAlertsBadgeVisible,
  loadLastSeenAlertsKey,
  saveLastSeenAlertsKey,
} from './utils/alertsBadge';
import { BS_MAX_YEAR, BS_MIN_YEAR, BS_MONTHS, formatDigit } from './utils/bsCalendar';
import { canOpenDateSheet } from './utils/dateSheet';
import { buildSingleDateShareContext } from './utils/shareDateCard';
import {
  configureHaptics,
  triggerHapticLight,
  triggerHapticSelection,
} from './utils/haptics';
import { hasAutostartParam, useVisualViewportCssVar } from './utils/motion';
import { resolvePrimaryTabSlideDirection, type TabSlideDirection } from './utils/navSwipe';
import {
  getBrowserNotificationPermission,
  isNativeNotificationsSupported,
  type UnifiedNotificationPermission,
} from './utils/nativeNotifications';
import {
  resolveNotificationTargetPresentation,
  type NotificationNavigationTarget,
} from './utils/notificationPlan';
import { loadPreferences, schedulePreferencesSave } from './utils/storage';
import { buildUpcomingDashboard } from './utils/upcomingDashboard';
import { syncAndroidWidgets } from './utils/widgetBridge';


const SearchModal = lazy(() =>
  import('./components/SearchModal').then((m) => ({ default: m.SearchModal })),
);
const DateConverterSheet = lazy(() =>
  import('./components/DateConverterSheet').then((m) => ({ default: m.DateConverterSheet })),
);
const BirthdayModal = lazy(() =>
  import('./components/BirthdayModal').then((m) => ({ default: m.BirthdayModal })),
);
const ReminderModal = lazy(() =>
  import('./components/ReminderModal').then((m) => ({ default: m.ReminderModal })),
);
const HolidayModal = lazy(() =>
  import('./components/HolidayModal').then((m) => ({ default: m.HolidayModal })),
);
const BackupModal = lazy(() =>
  import('./components/BackupModal').then((m) => ({ default: m.BackupModal })),
);
const ContactProfileModal = lazy(() =>
  import('./components/ContactProfileModal').then((m) => ({ default: m.ContactProfileModal })),
);
const GoogleContactsImportModal = lazy(() =>
  import('./components/GoogleContactsImportModal').then((m) => ({
    default: m.GoogleContactsImportModal,
  })),
);
const ConflictResolutionModal = lazy(() =>
  import('./components/ConflictResolutionModal').then((m) => ({
    default: m.ConflictResolutionModal,
  })),
);
const LinkGoogleContactModal = lazy(() =>
  import('./components/LinkGoogleContactModal').then((m) => ({ default: m.LinkGoogleContactModal })),
);
const ShareCardModal = lazy(() =>
  import('./components/ShareCardModal').then((m) => ({ default: m.ShareCardModal })),
);

const BS_YEAR_VALUES = Array.from(
  { length: BS_MAX_YEAR - BS_MIN_YEAR + 1 },
  (_, i) => BS_MIN_YEAR + i,
);

// Keeps a lazy modal mounted once first opened so closing exit animations still play cleanly.
function useMountOnce(open: boolean): boolean {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);
  return mounted;
}


// Ensures the cold-launch splash runs strictly once per app session and never replays on navigation.
let hasPlayedColdSplash = false;

export default function App() {
  const skipSplashOnBoot = hasPlayedColdSplash || hasAutostartParam();
  const [showSplash, setShowSplash] = useState(() => !skipSplashOnBoot);
  const [appRevealed, setAppRevealed] = useState(() => skipSplashOnBoot);
  const appInteractive = !showSplash;
  const appShellRef = useRef<HTMLDivElement | null>(null);
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const tabViewStateRef = useRef<{
    birthdays: { search: string; filter: BirthdayFilter };
    holidays: { search: string; categoryFilter: HolidayCategoryFilter };
  }>({
    birthdays: { search: '', filter: 'all' },
    holidays: { search: '', categoryFilter: 'All' },
  });
  const [collapsedHeaderTitle, setCollapsedHeaderTitle] = useState<string | null>(null);
  const [lastSeenAlertsKey, setLastSeenAlertsKey] = useState<string | null>(() =>
    loadLastSeenAlertsKey(),
  );
  const [settingsFocusSection, setSettingsFocusSection] = useState<
    'prefs' | 'dashboard' | 'contacts' | null
  >(null);
  const [previewFestivalTheme, setPreviewFestivalTheme] = useState<FestivalThemeId | null>(null);
  const [rootShareTarget, setRootShareTarget] = useState<
    | { kind: 'holiday'; holiday: Holiday }
    | { kind: 'birthday'; birthday: UpcomingBirthday }
    | null
  >(null);

  const { toast, showToast, dismissToast } = useToast();
  const { nowKtm, nowKtmRef, refreshNowKtm } = useKathmanduClock();
  useVisualViewportCssVar();

  const [preferences, setPreferences] = useState<AppPreferences>(() => loadPreferences());
  const preferencesRef = useRef<AppPreferences>(preferences);
  preferencesRef.current = preferences;
  configureHaptics(preferences.hapticsEnabled, preferences.hapticIntensity);
  const didMountPreferencesRef = useRef(false);

  useEffect(() => {
    configureHaptics(preferences.hapticsEnabled, preferences.hapticIntensity);
    if (!didMountPreferencesRef.current) {
      didMountPreferencesRef.current = true;
      return;
    }
    schedulePreferencesSave(preferences);
  }, [preferences]);

  useEffect(() => {
    const el = appShellRef.current;
    if (el) {
      el.inert = !appInteractive;
    }
  }, [appInteractive]);

  useEffect(() => {
    if (!showSplash && typeof document !== 'undefined') {
      document.getElementById('boot-splash')?.remove();
    }
  }, [showSplash]);

  const isNativePlatform = useMemo(() => isNativeNotificationsSupported(), []);

  // Ref bridges to break cross-hook callback cycles without duplicating state.
  const notifPermissionRef = useRef<UnifiedNotificationPermission>(
    getBrowserNotificationPermission(),
  );
  const onBirthdaySavedQueuePushRef = useRef<((saved: Birthday) => void) | null>(null);
  const onBirthdayDeletedRef = useRef<((birthdayId: string) => void) | null>(null);
  const onGoogleConnectedRef = useRef<((user: GoogleAuthUserSummary) => void) | null>(null);
  const onGoogleDisconnectRef = useRef<(() => void) | null>(null);
  const onOpenNotificationTargetRef = useRef<((target: NotificationNavigationTarget) => void) | null>(null);
  const onRetapAtTopRef = useRef<((tab: TabId) => void) | null>(null);
  const handleDispatchNotificationTarget = useCallback((target: NotificationNavigationTarget) => {
    onOpenNotificationTargetRef.current?.(target);
  }, []);
  const handleRetapAtTop = useCallback((tab: TabId) => {
    onRetapAtTopRef.current?.(tab);
  }, []);

  const holidays = useHolidays({
    initialYear: nowKtm.bs.year,
    preferencesRef,
    showToast,
  });

  const records = useBirthdaysAndReminders({
    nowKtm,
    preferencesRef,
    isNativePlatform,
    notifPermissionRef,
    showToast,
    onBirthdaySavedQueuePushRef,
    onBirthdayDeletedRef,
  });

  const notifications = useNotifications({
    isNativePlatform,
    birthdays: records.birthdays,
    birthdaysRef: records.birthdaysRef,
    customHolidays: holidays.customHolidays,
    customReminders: records.customReminders,
    customRemindersRef: records.customRemindersRef,
    preferences,
    preferencesRef,
    setCustomReminders: records.setCustomReminders,
    dueBirthdays: records.dueBirthdays,
    upcomingBirthdays: records.upcomingBirthdays,
    nowKtm,
    onAppResume: refreshNowKtm,
    onOpenNotificationTarget: handleDispatchNotificationTarget,
    showToast,
  });
  notifPermissionRef.current = notifications.notifPermission;

  const overlays = useOverlayState({
    preferencesRef,
    birthdaysRef: records.birthdaysRef,
    interactive: appInteractive,
  });

  const { setSearchOpen, setMobileSheetOpen, setSelectedProfileBirthdayId, overlaysRef } = overlays;
  const handleCloseSearch = useCallback(() => setSearchOpen(false), [setSearchOpen]);
  const handleOpenMobileSheet = useCallback(() => {
    const action = canOpenDateSheet(overlaysRef.current);
    if (action === 'open') {
      setMobileSheetOpen(true);
    }
  }, [overlaysRef, setMobileSheetOpen]);

  const navigation = useNavigation({
    preferencesRef,
    overlaysRef: overlays.overlaysRef,
    onDismissOverlay: overlays.dismissOverlay,
    onCloseSearch: handleCloseSearch,
    onRetapAtTop: handleRetapAtTop,
    showToast,
    interactive: appInteractive,
  });

  const prevPrimaryTabRef = useRef<TabId>(navigation.activeTab);
  const lastPrimarySlideDirRef = useRef<TabSlideDirection>('none');
  const activeTabSlideDir =
    prevPrimaryTabRef.current !== navigation.activeTab
      ? resolvePrimaryTabSlideDirection(prevPrimaryTabRef.current, navigation.activeTab)
      : lastPrimarySlideDirRef.current;

  useEffect(() => {
    if (prevPrimaryTabRef.current !== navigation.activeTab) {
      lastPrimarySlideDirRef.current = resolvePrimaryTabSlideDirection(
        prevPrimaryTabRef.current,
        navigation.activeTab,
      );
      prevPrimaryTabRef.current = navigation.activeTab;
    }
  }, [navigation.activeTab]);

  const primaryTabAnimClass =
    activeTabSlideDir === 'next'
      ? 'animate-view-slide-next'
      : activeTabSlideDir === 'prev'
        ? 'animate-view-slide-prev'
        : 'animate-view-enter';

  const calendar = useCalendarState({
    nowKtm,
    refreshNowKtm,
    customHolidays: holidays.customHolidays,
    upcomingBirthdays: records.upcomingBirthdays,
    preferences,
    preferencesRef,
    activeTabRef: navigation.activeTabRef,
    navigateToTab: navigation.navigateToTab,
    onCloseSearch: handleCloseSearch,
    onOpenMobileSheet: handleOpenMobileSheet,
  });

  onRetapAtTopRef.current = (tab) => {
    if (tab === 'calendar') {
      calendar.handleJumpToday();
    }
  };

  useEffect(() => {
    setCollapsedHeaderTitle(null);
    if (navigation.activeTab !== 'settings' && previewFestivalTheme !== null) {
      setPreviewFestivalTheme(null);
    }
  }, [navigation.activeTab, previewFestivalTheme]);

  useEffect(() => {
    if (!appRevealed || typeof window === 'undefined') return;
    const timer = window.setTimeout(() => {
      void import('./components/SearchModal');
      void import('./components/DateConverterSheet');
      void import('./components/BirthdayModal');
      void import('./components/ReminderModal');
      void import('./components/HolidayModal');
    }, 350);
    return () => window.clearTimeout(timer);
  }, [appRevealed]);

  const theme = useTheme({
    preferences,
    nowKtm,
    currentYearHolidays: calendar.currentYearHolidays,
    previewFestivalTheme,
    splashActive: showSplash,
  });

  const auth = useGoogleAuth({
    showToast,
    onConnectedRef: onGoogleConnectedRef,
    onDisconnectRef: onGoogleDisconnectRef,
  });

  const drive = useGoogleDriveBackup({
    auth,
    birthdays: records.birthdays,
    customHolidays: holidays.customHolidays,
    customReminders: records.customReminders,
    preferences,
    preferencesRef,
    nowKtmBsIso: nowKtm.bsIso,
    setBirthdays: records.setBirthdays,
    setCustomHolidays: holidays.setCustomHolidays,
    setCustomReminders: records.setCustomReminders,
    setPreferences,
    isNativePlatform,
    reconcileAllNotifications: notifications.reconcileAllNotifications,
    showToast,
  });

  const contacts = useGoogleContactsSync({
    auth,
    birthdaysRef: records.birthdaysRef,
    setBirthdays: records.setBirthdays,
    nowKtmRef,
    preferencesRef,
    isNativePlatform,
    showToast,
  });

  // Wire cross-hook bridge refs cleanly each render.
  onBirthdaySavedQueuePushRef.current = contacts.queueAutoPushBirthday;
  onBirthdayDeletedRef.current = (birthdayId: string) => {
    setSelectedProfileBirthdayId((prev) => (prev === birthdayId ? null : prev));
    contacts.removeConflictsForBirthday(birthdayId);
  };
  onGoogleConnectedRef.current = (user: GoogleAuthUserSummary) => {
    drive.persistDriveMeta((prev) => ({
      ...prev,
      lastAccountEmail: user.email ?? prev.lastAccountEmail,
      lastAccountName: user.displayName ?? prev.lastAccountName,
    }));
    contacts.persistContactsSyncMeta((prev) => ({
      ...prev,
      lastAccountEmail: user.email ?? prev.lastAccountEmail,
      lastAccountName: user.displayName ?? prev.lastAccountName,
    }));
  };
  onGoogleDisconnectRef.current = () => {
    drive.clearDriveMetaOnDisconnect();
    contacts.clearContactsOnDisconnect();
  };
  onOpenNotificationTargetRef.current = (target: NotificationNavigationTarget) => {
    const isDesktopViewport =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(min-width: 1024px)').matches;
    const birthdayExists = Boolean(
      target.birthdayId && records.birthdaysRef.current.some((b) => b.id === target.birthdayId),
    );
    const presentation = resolveNotificationTargetPresentation({
      target,
      isDesktopViewport,
      birthdayExists,
    });
    calendar.handleOpenDate(presentation.openDate);
    if (presentation.openBirthdayProfileId) {
      setSelectedProfileBirthdayId(presentation.openBirthdayProfileId);
      return;
    }
    if (presentation.openMobileSheet) {
      setMobileSheetOpen(true);
      return;
    }
    if (presentation.focusDailyAgenda && typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        const panel = document.getElementById('daily-agenda-panel');
        if (panel instanceof HTMLElement) {
          panel.scrollIntoView({ behavior: 'auto', block: 'nearest' });
          panel.focus({ preventScroll: true });
        }
      });
    }
  };

  const upcomingDashboard = useMemo(
    () =>
      buildUpcomingDashboard({
        todayBs: nowKtm.bs,
        todayAd: nowKtm.ad,
        customHolidays: holidays.customHolidays,
        upcomingBirthdays: records.upcomingBirthdays,
        upcomingReminders: records.upcomingReminders,
        preferences,
      }),
    [
      nowKtm.bs,
      nowKtm.ad,
      holidays.customHolidays,
      records.upcomingBirthdays,
      records.upcomingReminders,
      preferences,
    ],
  );

  // Sync Android Home Screen Widgets whenever visible data or theme changes
  useEffect(() => {
    void syncAndroidWidgets({
      nowKtm,
      upcomingBirthdays: records.upcomingBirthdays,
      upcomingDashboard,
      preferences,
      resolvedMode: theme.resolvedMode,
    });
  }, [nowKtm, records.upcomingBirthdays, upcomingDashboard, preferences, theme.resolvedMode]);

  const handleUpdatePreferences = useCallback((patch: Partial<AppPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleChangeDigitScript = useCallback((script: DigitScript) => {
    setPreferences((prev) => ({ ...prev, digitScript: script }));
  }, []);

  const handleToggleNotifications = useCallback((enabled: boolean) => {
    setPreferences((prev) => ({ ...prev, notificationsEnabled: enabled }));
  }, []);

  const handleToggleCategoryNotification = useCallback(
    (category: 'birthday' | 'holiday' | 'reminder', enabled: boolean) => {
      setPreferences((prev) => {
        if (category === 'birthday') return { ...prev, birthdayNotificationsEnabled: enabled };
        if (category === 'holiday') return { ...prev, holidayNotificationsEnabled: enabled };
        return { ...prev, reminderNotificationsEnabled: enabled };
      });
    },
    [],
  );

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
      overlays.selectedProfileBirthdayId
        ? records.upcomingBirthdays.find((b) => b.id === overlays.selectedProfileBirthdayId) ?? null
        : null,
    [overlays.selectedProfileBirthdayId, records.upcomingBirthdays],
  );

  const {
    pickerMode,
    setPickerMode,
  } = overlays;
  const {
    viewYear,
    viewMonth,
    handleChangeMonthYear,
    setYearlyViewYear,
    yearlyViewYear,
  } = calendar;
  const {
    holidayYear,
    setHolidayYear,
    holidayMonthFilter,
    setHolidayMonthFilter,
  } = holidays;

  const pickerConfig = useMemo<{
    title: string;
    subtitle: string;
    layout: PickerSheetLayout;
    options: PickerOption<number>[];
    selectedValue: number;
    onSelect: (value: number) => void;
  } | null>(() => {
    const script = preferences.digitScript;
    if (pickerMode === 'calendarMonth') {
      return {
        title: 'Select Nepali Month',
        subtitle: `Bikram Sambat ${formatDigit(viewYear, script)}`,
        layout: 'month-grid',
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
        layout: 'year-grid',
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
        layout: 'month-grid',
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
    setHolidayYear,
    setYearlyViewYear,
    setHolidayMonthFilter,
  ]);

  const lastPickerConfigRef = useRef<typeof pickerConfig>(null);
  if (pickerConfig) {
    lastPickerConfigRef.current = pickerConfig;
  }
  const activePickerConfig = pickerConfig ?? lastPickerConfigRef.current;

  const activeDueBirthdays = useMemo(
    () =>
      preferences.notificationsEnabled && preferences.birthdayNotificationsEnabled
        ? records.dueBirthdays
        : [],
    [preferences.notificationsEnabled, preferences.birthdayNotificationsEnabled, records.dueBirthdays],
  );
  const activeTodayDueReminders = useMemo(
    () =>
      preferences.notificationsEnabled && preferences.reminderNotificationsEnabled
        ? records.todayDueReminders
        : [],
    [
      preferences.notificationsEnabled,
      preferences.reminderNotificationsEnabled,
      records.todayDueReminders,
    ],
  );
  const dueTodayAlertsCount = useMemo(
    () => activeDueBirthdays.length + activeTodayDueReminders.length,
    [activeDueBirthdays.length, activeTodayDueReminders.length],
  );
  const alertsSnapshotKey = useMemo(
    () =>
      buildAlertsSnapshotKey(
        `${nowKtm.bs.year}-${nowKtm.bs.month}-${nowKtm.bs.day}`,
        activeDueBirthdays.map((b) => b.id),
        activeTodayDueReminders.map((r) => r.id),
      ),
    [nowKtm.bs.year, nowKtm.bs.month, nowKtm.bs.day, activeDueBirthdays, activeTodayDueReminders],
  );
  const visibleAlertsBadgeCount = isAlertsBadgeVisible(
    dueTodayAlertsCount,
    alertsSnapshotKey,
    lastSeenAlertsKey,
  )
    ? dueTodayAlertsCount
    : 0;

  useEffect(() => {
    if (navigation.activeTab === 'alerts' && alertsSnapshotKey !== lastSeenAlertsKey) {
      saveLastSeenAlertsKey(alertsSnapshotKey);
      setLastSeenAlertsKey(alertsSnapshotKey);
    }
  }, [navigation.activeTab, alertsSnapshotKey, lastSeenAlertsKey]);

  const {
    setActionMenuOpen,
    setTabShortcutMenuOpen,
    setDateConverterOpen,
    setReminderDetailOpen,
    setBirthdayModalOpen,
    setReminderModalOpen,
    setHolidayModalOpen,
    setBackupOpen,
    setImportContactsOpen,
    setConflictsModalOpen,
    setLinkContactTarget,
    setCreationSheetOpen,
    handleOpenAddBirthday,
    handleOpenAddReminder,
    handleOpenAddHoliday,
    handleOpenCreationSheet,
    handleOpenBackup,
  } = overlays;
  const { navigateToTab } = navigation;
  const { handleOpenDate, handleJumpToday, handleOpenYearlyOverview, selectedDate } = calendar;
  const { birthdaysRef } = records;

  const handleToggleActionMenu = useCallback(() => {
    setActionMenuOpen((prev) => !prev);
  }, [setActionMenuOpen]);

  const handleCloseActionMenu = useCallback(() => {
    setActionMenuOpen(false);
  }, [setActionMenuOpen]);

  const handleBirthdaysFilterStateChange = useCallback(
    (state: { search: string; filter: BirthdayFilter }) => {
      tabViewStateRef.current.birthdays = state;
    },
    [],
  );

  const handleHolidaysFilterStateChange = useCallback(
    (state: { search: string; categoryFilter: HolidayCategoryFilter }) => {
      tabViewStateRef.current.holidays = state;
    },
    [],
  );

  const quickCreateActions = useMemo<ExpandableActionItem[]>(
    () => [
      {
        id: 'birthday',
        label: 'BS Birthday',
        description: 'Add a Bikram Sambat birthday',
        icon: Cake,
        iconContainerClass: 'bg-[var(--birthday-soft)] text-[var(--birthday-ink)]',
        testId: 'action-menu-birthday',
        onSelect: () => handleOpenAddBirthday(selectedDate),
      },
      {
        id: 'reminder',
        label: 'Reminder or Note',
        description: 'Schedule alert or personal note',
        icon: Bell,
        iconContainerClass: 'bg-[var(--personal-soft)] text-[var(--personal-ink)]',
        testId: 'action-menu-reminder',
        onSelect: () => handleOpenAddReminder(selectedDate),
      },
      {
        id: 'holiday',
        label: 'Personal Holiday',
        description: 'Save a custom event or day off',
        icon: Sparkles,
        iconContainerClass: 'bg-[var(--holiday-soft)] text-[var(--holiday-ink)]',
        testId: 'action-menu-holiday',
        onSelect: () => handleOpenAddHoliday(selectedDate),
      },
    ],
    [selectedDate, handleOpenAddBirthday, handleOpenAddReminder, handleOpenAddHoliday],
  );

  const tabShortcuts = useMemo<Partial<Record<PrimaryTabId, TabShortcutItem[]>>>(
    () => ({
      calendar: [
        {
          id: 'today',
          label: 'Jump to Today',
          icon: CalendarDays,
          onSelect: () => {
            navigateToTab('calendar');
            handleJumpToday();
          },
        },
        {
          id: 'yearly',
          label: 'Year Overview',
          icon: CalendarDays,
          onSelect: () => handleOpenYearlyOverview(),
        },
        {
          id: 'converter',
          label: 'BS ↔ AD Converter',
          icon: Plus,
          onSelect: () => setDateConverterOpen(true),
        },
      ],
      birthdays: [
        {
          id: 'add-birthday',
          label: 'Add Birthday',
          icon: Cake,
          onSelect: () => handleOpenAddBirthday(null),
        },
        {
          id: 'import-google',
          label: 'Import Google Contacts',
          icon: Download,
          onSelect: () => setImportContactsOpen(true),
        },
      ],
      holidays: [
        {
          id: 'add-holiday',
          label: 'Add Holiday',
          icon: Sparkles,
          onSelect: () => handleOpenAddHoliday(selectedDate),
        },
        {
          id: 'current-year',
          label: `View ${nowKtm.bs.year} BS`,
          icon: CalendarDays,
          onSelect: () => {
            setHolidayYear(nowKtm.bs.year);
            setHolidayMonthFilter(0);
            navigateToTab('holidays');
          },
        },
      ],
    }),
    [
      navigateToTab,
      handleJumpToday,
      handleOpenYearlyOverview,
      setDateConverterOpen,
      handleOpenAddBirthday,
      setImportContactsOpen,
      handleOpenAddHoliday,
      selectedDate,
      nowKtm.bs.year,
      setHolidayYear,
      setHolidayMonthFilter,
    ],
  );

  const handleOpenSearchOverlay = useCallback(() => {
    setSearchOpen(true);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [setSearchOpen]);

  const handleOpenConverterOverlay = useCallback(() => {
    setDateConverterOpen(true);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [setDateConverterOpen]);

  const handleOpenAlertsTab = useCallback(() => navigateToTab('alerts'), [navigateToTab]);
  const handleQuickAddBirthday = useCallback(
    () => handleOpenAddBirthday(null),
    [handleOpenAddBirthday],
  );
  const handleOpenCreateSheet = useCallback(
    () => handleOpenCreationSheet(selectedDate),
    [handleOpenCreationSheet, selectedDate],
  );
  const handleOpenBackupOverlay = useCallback(() => {
    handleOpenBackup();
  }, [handleOpenBackup]);
  const handleOpenReminderDetail = useCallback(() => {
    setReminderDetailOpen(true);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [setReminderDetailOpen]);

  const handleCloseMobileSheet = useCallback(() => {
    setMobileSheetOpen(false);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [setMobileSheetOpen]);

  const handleCloseMobileSheetSilent = useCallback(() => {
    setMobileSheetOpen(false);
  }, [setMobileSheetOpen]);

  const handleOpenCalendarMonthPicker = useCallback(() => {
    setPickerMode('calendarMonth');
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [setPickerMode]);

  const handleOpenCalendarYearPicker = useCallback(() => {
    setPickerMode('calendarYear');
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [setPickerMode]);

  const handleOpenPersonalizationSettings = useCallback(() => {
    setSettingsFocusSection('dashboard');
    navigateToTab('settings');
  }, [navigateToTab]);

  const handleOpenBirthdayProfile = useCallback(
    (b: UpcomingBirthday) => setSelectedProfileBirthdayId(b.id),
    [setSelectedProfileBirthdayId],
  );

  const handleCloseSearchModal = useCallback(() => {
    setSearchOpen(false);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [setSearchOpen]);

  const handleSelectDateAndOpenSheet = useCallback(
    (bs: { year: number; month: number; day: number }) => {
      handleOpenDate(bs);
      setMobileSheetOpen(true);
    },
    [handleOpenDate, setMobileSheetOpen],
  );

  const handleCloseConverterModal = useCallback(() => {
    setDateConverterOpen(false);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [setDateConverterOpen]);

  const handleCloseBirthdayModal = useCallback(() => {
    setBirthdayModalOpen(false);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [setBirthdayModalOpen]);

  const handleCloseReminderModal = useCallback(() => {
    setReminderModalOpen(false);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [setReminderModalOpen]);

  const handleCloseHolidayModal = useCallback(() => {
    setHolidayModalOpen(false);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [setHolidayModalOpen]);

  const handleCloseReminderDetailModal = useCallback(() => {
    setReminderDetailOpen(false);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [setReminderDetailOpen]);

  const handleCloseBackupModal = useCallback(() => {
    setBackupOpen(false);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [setBackupOpen]);

  const handleCloseContactProfile = useCallback(
    () => setSelectedProfileBirthdayId(null),
    [setSelectedProfileBirthdayId],
  );
  const handleOpenProfileDate = useCallback(
    (b: UpcomingBirthday) => handleOpenDate(b.nextBs),
    [handleOpenDate],
  );
  const handleLinkGoogleTarget = useCallback(
    (b: UpcomingBirthday) => {
      const fullRecord = birthdaysRef.current.find((item) => item.id === b.id) ?? b;
      setLinkContactTarget(fullRecord);
    },
    [birthdaysRef, setLinkContactTarget],
  );

  const searchMounted = useMountOnce(overlays.searchOpen);
  const converterMounted = useMountOnce(overlays.dateConverterOpen);
  const birthdayModalMounted = useMountOnce(overlays.birthdayModalOpen);
  const reminderModalMounted = useMountOnce(overlays.reminderModalOpen);
  const holidayModalMounted = useMountOnce(overlays.holidayModalOpen);
  const reminderDetailMounted = useMountOnce(overlays.reminderDetailOpen);
  const backupMounted = useMountOnce(overlays.backupOpen);
  const contactProfileMounted = useMountOnce(overlays.contactProfileOpen);
  const importContactsMounted = useMountOnce(overlays.importContactsOpen);
  const conflictsMounted = useMountOnce(overlays.conflictsModalOpen);
  const linkContactMounted = useMountOnce(overlays.linkContactOpen);

  const shareCardMounted = useMountOnce(Boolean(rootShareTarget));

  const rootSharePayload = useMemo(() => {
    if (!rootShareTarget) return null;
    const bs =
      rootShareTarget.kind === 'holiday'
        ? {
            year: rootShareTarget.holiday.bsYear,
            month: rootShareTarget.holiday.bsMonth,
            day: rootShareTarget.holiday.bsDay,
          }
        : rootShareTarget.birthday.nextBs;
    const { cell, status } = buildSingleDateShareContext({
      bs,
      todayBs: nowKtm.bs,
      customHolidays: holidays.customHolidays,
      upcomingBirthdays: records.upcomingBirthdays,
      preferences,
    });
    return {
      cell,
      status,
      focusKind: rootShareTarget.kind,
      highlightHoliday: rootShareTarget.kind === 'holiday' ? rootShareTarget.holiday : null,
      highlightBirthday: rootShareTarget.kind === 'birthday' ? rootShareTarget.birthday : null,
    };
  }, [rootShareTarget, nowKtm.bs, holidays.customHolidays, records.upcomingBirthdays, preferences]);

  return (
    <>
      <div
        ref={appShellRef}
        data-testid="app-shell"
        className={`flex min-h-screen flex-col text-[var(--text-ink)] ${
          navigation.activeTab === 'calendar' ? 'home-canvas' : ''
        } ${
          appRevealed ? 'app-shell-revealed' : 'app-shell-hidden'
        }`}
        aria-hidden={!appRevealed || undefined}
      >
        <Header
          activeTab={navigation.activeTab}
          onSelectTab={navigateToTab}
          dueReminderCount={visibleAlertsBadgeCount}
          onOpenSearch={handleOpenSearchOverlay}
          onOpenConverter={handleOpenConverterOverlay}
          onOpenReminders={handleOpenAlertsTab}
          onAddBirthday={handleQuickAddBirthday}
          onOpenCreate={handleOpenCreateSheet}
          onOpenBackup={handleOpenBackupOverlay}
          isHomepage={navigation.activeTab === 'calendar'}
          collapsedTitle={navigation.activeTab === 'calendar' ? null : collapsedHeaderTitle}
        />

        {navigation.activeTab === 'calendar' &&
          (activeDueBirthdays.length > 0 || activeTodayDueReminders.length > 0) && (
            <ReminderAlertBanner
              birthdays={activeDueBirthdays}
              dueReminders={activeTodayDueReminders}
              digitScript={preferences.digitScript}
              onOpenDetail={handleOpenReminderDetail}
              onViewAll={handleOpenAlertsTab}
            />
          )}

        <main className={`flex-1 ${navigation.activeTab === 'calendar' ? 'home-main-pad' : 'safe-main-pad'}`}>
          {navigation.activeTab === 'calendar' && (
            <div key="tab-calendar" className={appRevealed ? primaryTabAnimClass : ''}>
              <CalendarView
                viewYear={calendar.viewYear}
                viewMonth={calendar.viewMonth}
                monthDirection={calendar.monthDirection}
                enteredFromYearly={calendar.enteredFromYearly}
                cells={calendar.calendarCells}
                todayBs={nowKtm.bs}
                todayAd={nowKtm.ad}
                todayWeekdayIndex={nowKtm.weekdayIndex}
                todayHolidays={calendar.todayHolidays}
                selectedDate={calendar.selectedDate}
                preferences={preferences}
                isDarkTheme={theme.resolvedMode === 'dark'}
                activeFestival={theme.activeFestival}
                customHolidays={holidays.customHolidays}
                upcomingBirthdays={records.upcomingBirthdays}
                upcomingReminders={records.upcomingReminders}
                upcomingDashboard={upcomingDashboard}
                mobileSheetOpen={overlays.mobileSheetOpen}
                onCloseMobileSheet={handleCloseMobileSheet}
                onCloseMobileSheetSilent={handleCloseMobileSheetSilent}
                onChangeDigitScript={handleChangeDigitScript}
                onShowToast={showToast}
                onSelectDate={calendar.handleSelectDate}
                onPrevMonth={calendar.handlePrevMonth}
                onNextMonth={calendar.handleNextMonth}
                onOpenMonthPicker={handleOpenCalendarMonthPicker}
                onOpenYearPicker={handleOpenCalendarYearPicker}
                onOpenYearlyOverview={calendar.handleOpenYearlyOverview}
                onOpenAlerts={handleOpenAlertsTab}
                onOpenPersonalizationSettings={handleOpenPersonalizationSettings}
                onJumpToday={calendar.handleJumpToday}
                onAddBirthday={handleOpenAddBirthday}
                onEditBirthday={overlays.handleOpenEditBirthday}
                onDeleteBirthday={records.handleDeleteBirthday}
                onOpenBirthdayProfile={handleOpenBirthdayProfile}
                onAddReminder={overlays.handleOpenAddReminder}
                onEditReminder={overlays.handleOpenEditReminder}
                onDeleteReminder={records.handleDeleteReminder}
                onToggleReminderComplete={records.handleToggleReminderComplete}
                onSnoozeReminder={records.handleSnoozeReminder}
                onAddHoliday={overlays.handleOpenAddHoliday}
                onEditHoliday={overlays.handleOpenEditHoliday}
                onDeleteHoliday={holidays.handleDeleteHoliday}
              />
            </div>
          )}

          {navigation.activeTab === 'yearly' && (
            <SwipeBackContainer
              key="tab-yearly"
              enabled={true}
              onBack={navigation.handleSystemBack}
              hapticsEnabled={preferences.hapticsEnabled}
              hapticIntensity={preferences.hapticIntensity}
            >
              <div className="animate-view-enter">
                <YearlyOverviewView
                  year={calendar.yearlyViewYear}
                  todayBs={nowKtm.bs}
                  customHolidays={holidays.customHolidays}
                  upcomingBirthdays={records.upcomingBirthdays}
                  upcomingReminders={records.upcomingReminders}
                  preferences={preferences}
                  onChangeYear={calendar.handleChangeYearlyViewYear}
                  onOpenYearPicker={() => {
                    setPickerMode('yearlyYear');
                    triggerHapticLight(
                      preferencesRef.current.hapticsEnabled,
                      preferencesRef.current.hapticIntensity,
                    );
                  }}
                  onSelectMonth={calendar.handleSelectYearlyMonth}
                  onBackToCalendar={() => navigateToTab('calendar')}
                  onHeaderCollapseChange={setCollapsedHeaderTitle}
                />
              </div>
            </SwipeBackContainer>
          )}

          {navigation.activeTab === 'birthdays' && (
            <div key="tab-birthdays" className={primaryTabAnimClass}>
              <BirthdaysView
                birthdays={records.upcomingBirthdays}
                todayBs={nowKtm.bs}
                digitScript={preferences.digitScript}
                googleConnected={Boolean(auth.driveAccessToken)}
                googleAccountEmail={contacts.contactsSyncMeta.lastAccountEmail}
                isConnectingGoogle={auth.isConnectingDrive}
                isSyncingContacts={contacts.isSyncingContacts}
                conflictsCount={contacts.contactsConflicts.length}
                onAdd={handleQuickAddBirthday}
                onLoadSampleData={records.handleLoadSampleBirthdays}
                onOpenImportGoogle={() => setImportContactsOpen(true)}
                onReconnectGoogle={() => void auth.handleConnectDrive()}
                onSyncContacts={() => void contacts.handleSyncContacts()}
                onOpenConflicts={() => setConflictsModalOpen(true)}
                onOpenProfile={handleOpenBirthdayProfile}
                onEdit={overlays.handleOpenEditBirthday}
                onDelete={records.handleDeleteBirthday}
                onOpenDate={handleOpenDate}
                onShareBirthday={(b) => setRootShareTarget({ kind: 'birthday', birthday: b })}
                initialSearch={tabViewStateRef.current.birthdays.search}
                initialFilter={tabViewStateRef.current.birthdays.filter}
                onFilterStateChange={handleBirthdaysFilterStateChange}
                onHeaderCollapseChange={setCollapsedHeaderTitle}
              />
            </div>
          )}

              {navigation.activeTab === 'holidays' && (
                <div key="tab-holidays" className={primaryTabAnimClass}>
                  <HolidaysView
                    selectedYear={holidays.holidayYear}
                    selectedMonth={holidays.holidayMonthFilter}
                    todayBs={nowKtm.bs}
                    holidays={holidays.holidayViewList}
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
                      overlays.handleOpenAddHoliday({
                        year: holidays.holidayYear,
                        month:
                          holidays.holidayMonthFilter > 0
                            ? holidays.holidayMonthFilter
                            : holidays.holidayYear === nowKtm.bs.year
                              ? nowKtm.bs.month
                              : calendar.viewMonth,
                        day: 1,
                      })
                    }
                    onEditHoliday={overlays.handleOpenEditHoliday}
                    onDeleteHoliday={holidays.handleDeleteHoliday}
                    onOpenDate={handleOpenDate}
                    onShareHoliday={(h) => setRootShareTarget({ kind: 'holiday', holiday: h })}
                    initialSearch={tabViewStateRef.current.holidays.search}
                    initialCategoryFilter={tabViewStateRef.current.holidays.categoryFilter}
                    onFilterStateChange={handleHolidaysFilterStateChange}
                    onHeaderCollapseChange={setCollapsedHeaderTitle}
                  />
                </div>
              )}

              {navigation.activeTab === 'alerts' && (
                <SwipeBackContainer
                  key="tab-alerts"
                  enabled={true}
                  onBack={navigation.handleSystemBack}
                  hapticsEnabled={preferences.hapticsEnabled}
                  hapticIntensity={preferences.hapticIntensity}
                >
                  <div className="animate-view-enter">
                    <AlertsView
                      isNativePlatform={isNativePlatform}
                      permission={notifications.notifPermission}
                      notificationsEnabled={preferences.notificationsEnabled}
                      birthdayNotificationsEnabled={preferences.birthdayNotificationsEnabled}
                      holidayNotificationsEnabled={preferences.holidayNotificationsEnabled}
                      reminderNotificationsEnabled={preferences.reminderNotificationsEnabled}
                      notificationSound={preferences.notificationSound}
                      syncResult={notifications.notificationSyncResult}
                      pendingNativeCount={notifications.pendingNativeCount}
                      dueBirthdays={records.dueBirthdays}
                      upcomingSoon={records.upcomingSoon}
                      customReminders={records.upcomingReminders}
                      reminderLog={notifications.reminderLog}
                      digitScript={preferences.digitScript}
                      onToggleNotifications={handleToggleNotifications}
                      onToggleCategoryNotification={handleToggleCategoryNotification}
                      onRequestPermission={notifications.handleRequestNotificationPermission}
                      onTestNotification={notifications.handleTestNotification}
                      onAddReminder={() => overlays.handleOpenAddReminder(nowKtm.bs)}
                      onOpenDate={handleOpenDate}
                      onEditReminder={overlays.handleOpenEditReminder}
                      onDeleteReminder={records.handleDeleteReminder}
                      onToggleReminderComplete={records.handleToggleReminderComplete}
                      onSnoozeReminder={records.handleSnoozeReminder}
                      onClearPastLog={notifications.handleClearReminderLog}
                      onHeaderCollapseChange={setCollapsedHeaderTitle}
                    />
                  </div>
                </SwipeBackContainer>
              )}

              {navigation.activeTab === 'settings' && (
                <SwipeBackContainer
                  key="tab-settings"
                  enabled={true}
                  onBack={navigation.handleSystemBack}
                  hapticsEnabled={preferences.hapticsEnabled}
                  hapticIntensity={preferences.hapticIntensity}
                >
                  <div className="animate-view-enter">
                    <SettingsView
                      preferences={preferences}
                      detectedFestival={theme.detectedFestival}
                      activeFestival={theme.activeFestival}
                      dynamicColorSupported={theme.dynamicColorSupported}
                      birthdaysCount={records.birthdays.length}
                      linkedContactsCount={records.linkedContactsCount}
                      customHolidaysCount={holidays.customHolidays.length}
                      customRemindersCount={records.customReminders.length}
                      driveBackupSummary={
                        auth.driveAccessToken
                          ? 'Drive connected'
                          : drive.driveMeta.lastBackupAt
                            ? 'Drive synced'
                            : 'Local & Drive'
                      }
                      isNativePlatform={isNativePlatform}
                      notifPermission={notifications.notifPermission}
                      googleConnected={Boolean(auth.driveAccessToken)}
                      googleUserEmail={auth.driveUserEmail}
                      googleUserName={auth.driveUserName}
                      googleAuthError={auth.driveAuthError}
                      isConnectingGoogle={auth.isConnectingDrive}
                      contactsSyncMeta={contacts.contactsSyncMeta}
                      isSyncingContacts={contacts.isSyncingContacts}
                      contactsConflictsCount={contacts.contactsConflicts.length}
                      onConnectGoogle={auth.handleConnectDrive}
                      onDisconnectGoogle={auth.handleDisconnectDrive}
                      onSyncContactsNow={() => contacts.handleSyncContacts()}
                      onOpenImportGoogleContacts={() => setImportContactsOpen(true)}
                      onOpenContactsConflicts={() => setConflictsModalOpen(true)}
                      onUpdateContactsSyncMeta={contacts.handleUpdateContactsSyncMeta}
                      focusSection={settingsFocusSection}
                      onFocusHandled={() => setSettingsFocusSection(null)}
                      onUpdatePreferences={handleUpdatePreferences}
                      onToggleNotifications={handleToggleNotifications}
                      onRequestNotificationPermission={notifications.handleRequestNotificationPermission}
                      onTestNotification={notifications.handleTestNotification}
                      onOpenBackup={overlays.handleOpenBackup}
                      previewFestivalTheme={previewFestivalTheme}
                      onPreviewFestivalTheme={setPreviewFestivalTheme}
                      onHeaderCollapseChange={setCollapsedHeaderTitle}
                    />
                  </div>
                </SwipeBackContainer>
              )}
        </main>

        <footer className="hidden border-t border-[var(--border-hairline)] bg-[var(--bg-secondary)] py-5 md:block">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:px-6">
            <p>
              आयुषिक · Bikram Sambat (1970–2100 BS) anchored to Asia/Kathmandu (UTC+05:45)
            </p>
            <p>All birthdays, custom holidays, reminders, and settings stay stored locally on your device.</p>
          </div>
        </footer>

        <BottomNav
          activeTab={navigation.activeTab}
          onSelectTab={navigateToTab}
          onAddBirthday={handleQuickAddBirthday}
          onOpenCreate={handleOpenCreateSheet}
          onOpenSearch={handleOpenSearchOverlay}
          actionMenuOpen={overlays.actionMenuOpen}
          onToggleActionMenu={handleToggleActionMenu}
          fabRef={fabRef}
          tabShortcuts={tabShortcuts}
          shortcutMenuOpen={overlays.tabShortcutMenuOpen}
          onShortcutMenuOpenChange={setTabShortcutMenuOpen}
          hiddenForOverlay={overlays.anyOverlayOpen}
          hapticsEnabled={preferences.hapticsEnabled}
          hapticIntensity={preferences.hapticIntensity}
          isHomepage={navigation.activeTab === 'calendar'}
        />

        <ExpandableActionMenu
          open={overlays.actionMenuOpen && !overlays.anyOverlayOpen}
          anchorRef={fabRef}
          actions={quickCreateActions}
          onClose={handleCloseActionMenu}
          hapticsEnabled={preferences.hapticsEnabled}
          hapticIntensity={preferences.hapticIntensity}
        />

        <CreationSheet
          open={overlays.creationSheetOpen}
          targetDate={overlays.creationInitialDate ?? calendar.selectedDate}
          digitScript={preferences.digitScript}
          onClose={() => setCreationSheetOpen(false)}
          onAddBirthday={(d) => overlays.handleOpenAddBirthday(d)}
          onAddReminder={(d) => overlays.handleOpenAddReminder(d)}
          onAddPersonalEvent={(d) => overlays.handleOpenAddHoliday(d)}
        />

        <Suspense fallback={null}>
          {searchMounted && (
            <SearchModal
              open={overlays.searchOpen}
              activeYear={calendar.viewYear}
              customHolidays={holidays.customHolidays}
              upcomingBirthdays={records.upcomingBirthdays}
              upcomingReminders={records.upcomingReminders}
              digitScript={preferences.digitScript}
              onClose={handleCloseSearchModal}
              onSelectDate={handleSelectDateAndOpenSheet}
              onOpenConverter={() => {
                setSearchOpen(false);
                setDateConverterOpen(true);
              }}
            />
          )}

          {converterMounted && (
            <DateConverterSheet
              open={overlays.dateConverterOpen}
              todayBs={nowKtm.bs}
              todayAd={nowKtm.ad}
              digitScript={preferences.digitScript}
              onClose={handleCloseConverterModal}
              onOpenDate={handleSelectDateAndOpenSheet}
              onCreateEvent={(bs) => {
                calendar.handleOpenDate(bs);
                handleOpenCreationSheet(bs);
              }}
            />
          )}

          {birthdayModalMounted && (
            <BirthdayModal
              open={overlays.birthdayModalOpen}
              editingBirthday={overlays.editingBirthday}
              initialBsDate={overlays.birthdayInitialDate}
              todayBs={nowKtm.bs}
              todayAd={nowKtm.ad}
              onClose={handleCloseBirthdayModal}
              onSave={records.handleSaveBirthday}
              onDelete={(b) => {
                const match = records.upcomingBirthdays.find((u) => u.id === b.id);
                if (match) records.handleDeleteBirthday(match);
              }}
            />
          )}

          {reminderModalMounted && (
            <ReminderModal
              open={overlays.reminderModalOpen}
              editingReminder={overlays.editingReminder}
              initialBsDate={overlays.reminderInitialDate}
              defaultBsDate={calendar.selectedDate}
              existingReminders={records.customReminders}
              onClose={handleCloseReminderModal}
              onSave={records.handleSaveReminder}
            />
          )}

          {holidayModalMounted && (
            <HolidayModal
              open={overlays.holidayModalOpen}
              editingHoliday={overlays.editingHoliday}
              initialBsDate={overlays.holidayInitialDate}
              defaultYear={holidays.holidayYear}
              onClose={handleCloseHolidayModal}
              onSave={holidays.handleSaveHoliday}
            />
          )}

          {reminderDetailMounted && (
            <ReminderDetailSheet
              open={overlays.reminderDetailOpen}
              birthdays={records.dueBirthdays}
              dueReminders={records.todayDueReminders}
              digitScript={preferences.digitScript}
              onClose={handleCloseReminderDetailModal}
              onOpenDate={handleOpenDate}
              onViewAll={handleOpenAlertsTab}
            />
          )}

          {backupMounted && (
            <BackupModal
              open={overlays.backupOpen}
              initialScope={overlays.backupInitialScope}
              birthdaysCount={records.birthdays.length}
              customHolidaysCount={holidays.customHolidays.length}
              customRemindersCount={records.customReminders.length}
              driveConnected={Boolean(auth.driveAccessToken)}
              driveAccessToken={auth.driveAccessToken}
              driveUserEmail={auth.driveUserEmail}
              driveUserName={auth.driveUserName}
              driveMeta={drive.driveMeta}
              isConnectingDrive={auth.isConnectingDrive}
              driveAuthError={auth.driveAuthError}
              onClose={handleCloseBackupModal}
              onExportLocal={drive.handleExportLocalBackup}
              onShareLocal={drive.handleShareLocalBackup}
              onConnectDrive={auth.handleConnectDrive}
              onDisconnectDrive={auth.handleDisconnectDrive}
              onBackupToDrive={drive.handleBackupToDrive}
              onUpdateAutoBackupFrequency={drive.handleUpdateAutoBackupFrequency}
              onDriveSessionExpired={auth.handleDriveSessionExpired}
              onImport={drive.handleImportBackup}
            />
          )}

          {contactProfileMounted && (
            <ContactProfileModal
              open={overlays.contactProfileOpen}
              birthday={selectedProfileBirthday}
              digitScript={preferences.digitScript}
              googleConnected={Boolean(auth.driveAccessToken)}
              onClose={handleCloseContactProfile}
              onEdit={overlays.handleOpenEditBirthday}
              onDelete={records.handleDeleteBirthday}
              onOpenDate={handleOpenProfileDate}
              onShareBirthday={(b) => setRootShareTarget({ kind: 'birthday', birthday: b })}
              onUpdateBirthday={records.handleUpdateBirthdayPartial}
              onLinkGoogle={handleLinkGoogleTarget}
              onUnlinkGoogle={contacts.handleUnlinkGoogleContact}
              onSyncSingleContact={contacts.handleSyncSingleContact}
              onUploadPhotoToGoogle={contacts.handleUploadPhotoToGoogle}
              onDeletePhotoFromGoogle={contacts.handleDeletePhotoFromGoogle}
            />
          )}

          {importContactsMounted && (
            <GoogleContactsImportModal
              open={overlays.importContactsOpen}
              accessToken={auth.driveAccessToken}
              authError={auth.driveAuthError}
              existingBirthdays={records.birthdays}
              todayBs={nowKtm.bs}
              todayAd={nowKtm.ad}
              onClose={() => setImportContactsOpen(false)}
              onConnectGoogle={auth.handleConnectDrive}
              onImported={contacts.handleContactsImported}
            />
          )}

          {conflictsMounted && (
            <ConflictResolutionModal
              open={overlays.conflictsModalOpen}
              conflicts={contacts.contactsConflicts}
              googleConnected={Boolean(auth.driveAccessToken)}
              onClose={() => setConflictsModalOpen(false)}
              onConnectGoogle={auth.handleConnectDrive}
              onResolve={contacts.handleResolveConflict}
            />
          )}

          {linkContactMounted && (
            <LinkGoogleContactModal
              open={overlays.linkContactOpen}
              birthday={overlays.linkContactTarget}
              accessToken={auth.driveAccessToken}
              todayBs={nowKtm.bs}
              todayAd={nowKtm.ad}
              onClose={() => setLinkContactTarget(null)}
              onConnectGoogle={auth.handleConnectDrive}
              onLinked={(updated, message) => {
                records.setBirthdays((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
                showToast(message);
              }}
            />
          )}

          {shareCardMounted && (
            <ShareCardModal
              open={Boolean(rootShareTarget)}
              cell={rootSharePayload?.cell ?? null}
              status={rootSharePayload?.status ?? null}
              reminders={[]}
              focusKind={rootSharePayload?.focusKind}
              highlightHoliday={rootSharePayload?.highlightHoliday}
              highlightBirthday={rootSharePayload?.highlightBirthday}
              digitScript={preferences.digitScript}
              isDarkTheme={theme.resolvedMode === 'dark'}
              onClose={() => setRootShareTarget(null)}
              onToast={showToast}
            />
          )}
        </Suspense>

        {activePickerConfig && (
          <PickerSheet
            open={overlays.pickerSheetOpen}
            title={activePickerConfig.title}
            subtitle={activePickerConfig.subtitle}
            layout={activePickerConfig.layout}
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

        <Toast toast={toast} onDismiss={dismissToast} />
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
