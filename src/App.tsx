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
import type { AppPreferences, Birthday, DigitScript } from './types/calendar';
import { BS_MAX_YEAR, BS_MIN_YEAR, BS_MONTHS, formatDigit } from './utils/bsCalendar';
import { triggerHapticLight, triggerHapticSelection } from './utils/haptics';
import {
  getBrowserNotificationPermission,
  isNativeNotificationsSupported,
  type UnifiedNotificationPermission,
} from './utils/nativeNotifications';
import { loadPreferences, savePreferences } from './utils/storage';
import { buildUpcomingDashboard } from './utils/upcomingDashboard';
import { syncAndroidWidgets } from './utils/widgetBridge';

const BS_YEAR_VALUES = Array.from(
  { length: BS_MAX_YEAR - BS_MIN_YEAR + 1 },
  (_, i) => BS_MIN_YEAR + i,
);

// Ensures the cold-launch splash runs strictly once per app session and never replays on navigation.
let hasPlayedColdSplash = false;

export default function App() {
  const [showSplash, setShowSplash] = useState(() => !hasPlayedColdSplash);
  const [appRevealed, setAppRevealed] = useState(() => hasPlayedColdSplash);
  const [settingsFocusSection, setSettingsFocusSection] = useState<
    'prefs' | 'dashboard' | 'contacts' | null
  >(null);

  const { toast, showToast, dismissToast } = useToast();
  const { nowKtm, nowKtmRef, refreshNowKtm } = useKathmanduClock();

  const [preferences, setPreferences] = useState<AppPreferences>(() => loadPreferences());
  const preferencesRef = useRef<AppPreferences>(preferences);
  preferencesRef.current = preferences;

  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  const isNativePlatform = useMemo(() => isNativeNotificationsSupported(), []);

  // Ref bridges to break cross-hook callback cycles without duplicating state.
  const notifPermissionRef = useRef<UnifiedNotificationPermission>(
    getBrowserNotificationPermission(),
  );
  const onBirthdaySavedQueuePushRef = useRef<((saved: Birthday) => void) | null>(null);
  const onBirthdayDeletedRef = useRef<((birthdayId: string) => void) | null>(null);
  const onGoogleConnectedRef = useRef<((user: GoogleAuthUserSummary) => void) | null>(null);
  const onGoogleDisconnectRef = useRef<(() => void) | null>(null);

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
    customReminders: records.customReminders,
    customRemindersRef: records.customRemindersRef,
    preferences,
    preferencesRef,
    setCustomReminders: records.setCustomReminders,
    dueBirthdays: records.dueBirthdays,
    upcomingBirthdays: records.upcomingBirthdays,
    nowKtm,
    showToast,
  });
  notifPermissionRef.current = notifications.notifPermission;

  const overlays = useOverlayState({
    preferencesRef,
    birthdaysRef: records.birthdaysRef,
  });

  const { setSearchOpen, setMobileSheetOpen, setSelectedProfileBirthdayId } = overlays;
  const handleCloseSearch = useCallback(() => setSearchOpen(false), [setSearchOpen]);
  const handleOpenMobileSheet = useCallback(() => setMobileSheetOpen(true), [setMobileSheetOpen]);

  const navigation = useNavigation({
    preferencesRef,
    overlaysRef: overlays.overlaysRef,
    onDismissOverlay: overlays.dismissOverlay,
    onCloseSearch: handleCloseSearch,
    showToast,
  });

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

  const theme = useTheme({
    preferences,
    nowKtm,
    currentYearHolidays: calendar.currentYearHolidays,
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
    setHolidayYear,
    setYearlyViewYear,
    setHolidayMonthFilter,
  ]);

  const lastPickerConfigRef = useRef<typeof pickerConfig>(null);
  if (pickerConfig) {
    lastPickerConfigRef.current = pickerConfig;
  }
  const activePickerConfig = pickerConfig ?? lastPickerConfigRef.current;

  const dueTodayAlertsCount = useMemo(
    () => records.dueBirthdays.length + records.todayDueReminders.length,
    [records.dueBirthdays.length, records.todayDueReminders.length],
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
          activeTab={navigation.activeTab}
          onSelectTab={navigation.navigateToTab}
          dueReminderCount={dueTodayAlertsCount}
          onOpenSearch={() => {
            overlays.setSearchOpen(true);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onOpenConverter={() => {
            overlays.setDateConverterOpen(true);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onOpenReminders={() => navigation.navigateToTab('alerts')}
          onAddBirthday={() => overlays.handleOpenAddBirthday(null)}
        />

        {navigation.activeTab === 'calendar' &&
          preferences.notificationsEnabled &&
          (records.dueBirthdays.length > 0 || records.todayDueReminders.length > 0) && (
            <ReminderAlertBanner
              birthdays={records.dueBirthdays}
              dueReminders={records.todayDueReminders}
              digitScript={preferences.digitScript}
              onOpenDetail={() => {
                overlays.setReminderDetailOpen(true);
                triggerHapticLight(
                  preferencesRef.current.hapticsEnabled,
                  preferencesRef.current.hapticIntensity,
                );
              }}
              onViewAll={() => navigation.navigateToTab('alerts')}
            />
          )}

        <main className="safe-main-pad flex-1">
          {navigation.activeTab === 'calendar' && (
            <div key="tab-calendar" className="animate-view-enter">
              <CalendarView
                viewYear={calendar.viewYear}
                viewMonth={calendar.viewMonth}
                monthDirection={calendar.monthDirection}
                cells={calendar.calendarCells}
                todayBs={nowKtm.bs}
                todayAd={nowKtm.ad}
                todayWeekdayIndex={nowKtm.weekdayIndex}
                todayHolidays={calendar.todayHolidays}
                selectedDate={calendar.selectedDate}
                preferences={preferences}
                activeFestival={theme.activeFestival}
                customHolidays={holidays.customHolidays}
                upcomingBirthdays={records.upcomingBirthdays}
                upcomingReminders={records.upcomingReminders}
                upcomingDashboard={upcomingDashboard}
                mobileSheetOpen={overlays.mobileSheetOpen}
                onCloseMobileSheet={() => {
                  overlays.setMobileSheetOpen(false);
                  triggerHapticLight(
                    preferencesRef.current.hapticsEnabled,
                    preferencesRef.current.hapticIntensity,
                  );
                }}
                onChangeDigitScript={handleChangeDigitScript}
                onSelectDate={calendar.handleSelectDate}
                onPrevMonth={calendar.handlePrevMonth}
                onNextMonth={calendar.handleNextMonth}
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
                onOpenYearlyOverview={calendar.handleOpenYearlyOverview}
                onOpenAlerts={() => navigation.navigateToTab('alerts')}
                onOpenPersonalizationSettings={() => {
                  setSettingsFocusSection('dashboard');
                  navigation.navigateToTab('settings');
                }}
                onJumpToday={calendar.handleJumpToday}
                onAddBirthday={(bs) => overlays.handleOpenAddBirthday(bs)}
                onEditBirthday={overlays.handleOpenEditBirthday}
                onDeleteBirthday={records.handleDeleteBirthday}
                onOpenBirthdayProfile={(b) => overlays.setSelectedProfileBirthdayId(b.id)}
                onAddReminder={(bs) => overlays.handleOpenAddReminder(bs)}
                onEditReminder={overlays.handleOpenEditReminder}
                onDeleteReminder={records.handleDeleteReminder}
                onToggleReminderComplete={records.handleToggleReminderComplete}
                onSnoozeReminder={records.handleSnoozeReminder}
                onAddHoliday={(bs) => overlays.handleOpenAddHoliday(bs)}
                onEditHoliday={overlays.handleOpenEditHoliday}
                onDeleteHoliday={holidays.handleDeleteHoliday}
              />
            </div>
          )}

          {navigation.activeTab === 'yearly' && (
            <div key="tab-yearly" className="animate-view-enter">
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
                onBackToCalendar={() => navigation.navigateToTab('calendar')}
              />
            </div>
          )}

          {navigation.activeTab === 'birthdays' && (
            <div key="tab-birthdays" className="animate-view-enter">
              <BirthdaysView
                birthdays={records.upcomingBirthdays}
                todayBs={nowKtm.bs}
                digitScript={preferences.digitScript}
                googleConnected={Boolean(auth.driveAccessToken)}
                isSyncingContacts={contacts.isSyncingContacts}
                conflictsCount={contacts.contactsConflicts.length}
                onAdd={() => overlays.handleOpenAddBirthday(null)}
                onOpenImportGoogle={() => overlays.setImportContactsOpen(true)}
                onSyncContacts={() => void contacts.handleSyncContacts()}
                onOpenConflicts={() => overlays.setConflictsModalOpen(true)}
                onOpenProfile={(b) => overlays.setSelectedProfileBirthdayId(b.id)}
                onEdit={overlays.handleOpenEditBirthday}
                onDelete={records.handleDeleteBirthday}
                onOpenDate={calendar.handleOpenDate}
              />
            </div>
          )}

          {navigation.activeTab === 'holidays' && (
            <div key="tab-holidays" className="animate-view-enter">
              <HolidaysView
                selectedYear={holidays.holidayYear}
                selectedMonth={holidays.holidayMonthFilter}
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
                    month: calendar.viewMonth,
                    day: 1,
                  })
                }
                onEditHoliday={overlays.handleOpenEditHoliday}
                onDeleteHoliday={holidays.handleDeleteHoliday}
                onOpenDate={calendar.handleOpenDate}
              />
            </div>
          )}

          {navigation.activeTab === 'alerts' && (
            <div key="tab-alerts" className="animate-view-enter">
              <AlertsView
                isNativePlatform={isNativePlatform}
                permission={notifications.notifPermission}
                notificationsEnabled={preferences.notificationsEnabled}
                notificationSound={preferences.notificationSound}
                syncResult={notifications.notificationSyncResult}
                pendingNativeCount={notifications.pendingNativeCount}
                dueBirthdays={records.dueBirthdays}
                upcomingSoon={records.upcomingSoon}
                customReminders={records.upcomingReminders}
                reminderLog={notifications.reminderLog}
                digitScript={preferences.digitScript}
                onToggleNotifications={handleToggleNotifications}
                onRequestPermission={notifications.handleRequestNotificationPermission}
                onTestNotification={notifications.handleTestNotification}
                onAddReminder={() => overlays.handleOpenAddReminder(nowKtm.bs)}
                onOpenDate={calendar.handleOpenDate}
                onEditReminder={overlays.handleOpenEditReminder}
                onDeleteReminder={records.handleDeleteReminder}
                onToggleReminderComplete={records.handleToggleReminderComplete}
                onSnoozeReminder={records.handleSnoozeReminder}
                onClearPastLog={notifications.handleClearReminderLog}
              />
            </div>
          )}

          {navigation.activeTab === 'settings' && (
            <div key="tab-settings" className="animate-view-enter">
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
                onOpenImportGoogleContacts={() => overlays.setImportContactsOpen(true)}
                onOpenContactsConflicts={() => overlays.setConflictsModalOpen(true)}
                onUpdateContactsSyncMeta={contacts.handleUpdateContactsSyncMeta}
                focusSection={settingsFocusSection}
                onFocusHandled={() => setSettingsFocusSection(null)}
                onUpdatePreferences={handleUpdatePreferences}
                onToggleNotifications={handleToggleNotifications}
                onRequestNotificationPermission={notifications.handleRequestNotificationPermission}
                onTestNotification={notifications.handleTestNotification}
                onOpenBackup={overlays.handleOpenBackup}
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
          activeTab={navigation.activeTab}
          dueReminderCount={dueTodayAlertsCount}
          onSelectTab={navigation.navigateToTab}
          onAddBirthday={() => overlays.handleOpenAddBirthday(null)}
          forceVisible={overlays.anyOverlayOpen}
          hapticsEnabled={preferences.hapticsEnabled}
          hapticIntensity={preferences.hapticIntensity}
        />

        <SearchModal
          open={overlays.searchOpen}
          activeYear={calendar.viewYear}
          customHolidays={holidays.customHolidays}
          upcomingBirthdays={records.upcomingBirthdays}
          upcomingReminders={records.upcomingReminders}
          digitScript={preferences.digitScript}
          onClose={() => {
            overlays.setSearchOpen(false);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onSelectDate={(bs) => {
            calendar.handleOpenDate(bs);
            overlays.setMobileSheetOpen(true);
          }}
        />

        <DateConverterSheet
          open={overlays.dateConverterOpen}
          todayBs={nowKtm.bs}
          todayAd={nowKtm.ad}
          digitScript={preferences.digitScript}
          onClose={() => {
            overlays.setDateConverterOpen(false);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onOpenDate={(bs) => {
            calendar.handleOpenDate(bs);
            overlays.setMobileSheetOpen(true);
          }}
        />

        <BirthdayModal
          open={overlays.birthdayModalOpen}
          editingBirthday={overlays.editingBirthday}
          initialBsDate={overlays.birthdayInitialDate}
          todayBs={nowKtm.bs}
          todayAd={nowKtm.ad}
          onClose={() => {
            overlays.setBirthdayModalOpen(false);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onSave={records.handleSaveBirthday}
        />

        <ReminderModal
          open={overlays.reminderModalOpen}
          editingReminder={overlays.editingReminder}
          initialBsDate={overlays.reminderInitialDate}
          defaultBsDate={calendar.selectedDate}
          existingReminders={records.customReminders}
          onClose={() => {
            overlays.setReminderModalOpen(false);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onSave={records.handleSaveReminder}
        />

        <HolidayModal
          open={overlays.holidayModalOpen}
          editingHoliday={overlays.editingHoliday}
          initialBsDate={overlays.holidayInitialDate}
          defaultYear={holidays.holidayYear}
          onClose={() => {
            overlays.setHolidayModalOpen(false);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onSave={holidays.handleSaveHoliday}
        />

        <ReminderDetailSheet
          open={overlays.reminderDetailOpen}
          birthdays={records.dueBirthdays}
          dueReminders={records.todayDueReminders}
          digitScript={preferences.digitScript}
          onClose={() => {
            overlays.setReminderDetailOpen(false);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onOpenDate={calendar.handleOpenDate}
          onViewAll={() => navigation.navigateToTab('alerts')}
        />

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
          onClose={() => {
            overlays.setBackupOpen(false);
            triggerHapticLight(
              preferencesRef.current.hapticsEnabled,
              preferencesRef.current.hapticIntensity,
            );
          }}
          onExportLocal={drive.handleExportLocalBackup}
          onConnectDrive={auth.handleConnectDrive}
          onDisconnectDrive={auth.handleDisconnectDrive}
          onBackupToDrive={drive.handleBackupToDrive}
          onUpdateAutoBackupFrequency={drive.handleUpdateAutoBackupFrequency}
          onDriveSessionExpired={auth.handleDriveSessionExpired}
          onImport={drive.handleImportBackup}
        />

        <ContactProfileModal
          open={overlays.contactProfileOpen}
          birthday={selectedProfileBirthday}
          digitScript={preferences.digitScript}
          googleConnected={Boolean(auth.driveAccessToken)}
          onClose={() => overlays.setSelectedProfileBirthdayId(null)}
          onEdit={overlays.handleOpenEditBirthday}
          onDelete={records.handleDeleteBirthday}
          onOpenDate={(b) => calendar.handleOpenDate(b.nextBs)}
          onUpdateBirthday={records.handleUpdateBirthdayPartial}
          onLinkGoogle={(b) => {
            const fullRecord = records.birthdaysRef.current.find((item) => item.id === b.id) ?? b;
            overlays.setLinkContactTarget(fullRecord);
          }}
          onUnlinkGoogle={contacts.handleUnlinkGoogleContact}
          onSyncSingleContact={contacts.handleSyncSingleContact}
          onUploadPhotoToGoogle={contacts.handleUploadPhotoToGoogle}
          onDeletePhotoFromGoogle={contacts.handleDeletePhotoFromGoogle}
        />

        <GoogleContactsImportModal
          open={overlays.importContactsOpen}
          accessToken={auth.driveAccessToken}
          authError={auth.driveAuthError}
          existingBirthdays={records.birthdays}
          todayBs={nowKtm.bs}
          todayAd={nowKtm.ad}
          onClose={() => overlays.setImportContactsOpen(false)}
          onConnectGoogle={auth.handleConnectDrive}
          onImported={contacts.handleContactsImported}
        />

        <ConflictResolutionModal
          open={overlays.conflictsModalOpen}
          conflicts={contacts.contactsConflicts}
          googleConnected={Boolean(auth.driveAccessToken)}
          onClose={() => overlays.setConflictsModalOpen(false)}
          onConnectGoogle={auth.handleConnectDrive}
          onResolve={contacts.handleResolveConflict}
        />

        <LinkGoogleContactModal
          open={overlays.linkContactOpen}
          birthday={overlays.linkContactTarget}
          accessToken={auth.driveAccessToken}
          todayBs={nowKtm.bs}
          todayAd={nowKtm.ad}
          onClose={() => overlays.setLinkContactTarget(null)}
          onConnectGoogle={auth.handleConnectDrive}
          onLinked={(updated, message) => {
            records.setBirthdays((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
            showToast(message);
          }}
        />

        {activePickerConfig && (
          <PickerSheet
            open={overlays.pickerSheetOpen}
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
