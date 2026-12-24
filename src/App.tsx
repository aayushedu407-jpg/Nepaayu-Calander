import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackupModal } from './components/BackupModal';
import { BirthdayModal } from './components/BirthdayModal';
import { BirthdaysView } from './components/BirthdaysView';
import { BottomNav } from './components/BottomNav';
import { CalendarView } from './components/CalendarView';
import { Header } from './components/Header';
import { HolidayModal } from './components/HolidayModal';
import { HolidaysView } from './components/HolidaysView';
import { ReminderAlertBanner } from './components/ReminderAlertBanner';
import { RemindersDrawer } from './components/RemindersDrawer';
import { Toast, type ToastMessage } from './components/Toast';
import { TodayBanner } from './components/TodayBanner';
import { getMergedHolidaysForYear } from './data/nepalHolidays';
import type {
  AppPreferences,
  Birthday,
  BsDate,
  DigitScript,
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
  buildMonthGrid,
  getBsMonthName,
  getKathmanduDateTime,
  shiftBsMonth,
} from './utils/bsCalendar';
import { downloadBirthdayIcs } from './utils/icsExport';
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
  createBackupPayload,
  downloadJsonFile,
  loadBirthdays,
  loadCustomHolidays,
  loadPreferences,
  loadReminderLog,
  saveBirthdays,
  saveCustomHolidays,
  savePreferences,
  saveReminderLog,
} from './utils/storage';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [nowKtm, setNowKtm] = useState(() => getKathmanduDateTime());
  const [activeTab, setActiveTab] = useState<TabId>('calendar');

  const [birthdays, setBirthdays] = useState<Birthday[]>(() => loadBirthdays());
  const [customHolidays, setCustomHolidays] = useState<Holiday[]>(() => loadCustomHolidays());
  const [preferences, setPreferences] = useState<AppPreferences>(() => loadPreferences());
  const [reminderLog, setReminderLog] = useState<Record<string, ReminderLogEntry>>(() =>
    loadReminderLog(),
  );

  const [viewYear, setViewYear] = useState(() => getKathmanduDateTime().bs.year);
  const [viewMonth, setViewMonth] = useState(() => getKathmanduDateTime().bs.month);
  const [selectedDate, setSelectedDate] = useState<BsDate>(() => getKathmanduDateTime().bs);
  const [holidayYear, setHolidayYear] = useState(() => getKathmanduDateTime().bs.year);

  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const [birthdayModalOpen, setBirthdayModalOpen] = useState(false);
  const [editingBirthday, setEditingBirthday] = useState<Birthday | null>(null);
  const [birthdayInitialDate, setBirthdayInitialDate] = useState<BsDate | null>(null);

  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<Holiday | null>(null);
  const [holidayInitialDate, setHolidayInitialDate] = useState<BsDate | null>(null);

  const [remindersOpen, setRemindersOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);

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

  // Cleanup toast timer
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Refresh Kathmandu clock every 30s & on tab focus
  useEffect(() => {
    const refresh = () => setNowKtm(getKathmanduDateTime());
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

  const calendarHolidays = useMemo(
    () => getMergedHolidaysForYear(viewYear, customHolidays),
    [viewYear, customHolidays],
  );

  const holidayViewList = useMemo(
    () => getMergedHolidaysForYear(holidayYear, customHolidays),
    [holidayYear, customHolidays],
  );

  const todayHolidays = useMemo(() => {
    const list =
      viewYear === nowKtm.bs.year
        ? calendarHolidays
        : getMergedHolidaysForYear(nowKtm.bs.year, customHolidays);
    return list.filter(
      (h) => h.bsMonth === nowKtm.bs.month && h.bsDay === nowKtm.bs.day,
    );
  }, [calendarHolidays, customHolidays, nowKtm.bs.day, nowKtm.bs.month, nowKtm.bs.year, viewYear]);

  const todayBirthdays = useMemo(
    () => upcomingBirthdays.filter((b) => b.daysUntil === 0),
    [upcomingBirthdays],
  );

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

  // Automatic birthday reminder check on load & periodic timer (no duplicates per Kathmandu day)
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
    setBannerDismissed(false);
  }, [birthdays, isNativePlatform, preferences.notificationsEnabled, reminderLog]);

  useEffect(() => {
    checkAndDispatchReminders();
    const timer = window.setInterval(checkAndDispatchReminders, 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [checkAndDispatchReminders]);

  // Handlers
  const handleJumpToday = () => {
    const fresh = getKathmanduDateTime();
    setNowKtm(fresh);
    setViewYear(fresh.bs.year);
    setViewMonth(fresh.bs.month);
    setSelectedDate(fresh.bs);
    setActiveTab('calendar');
  };

  const handleOpenDate = (bs: BsDate) => {
    setViewYear(bs.year);
    setViewMonth(bs.month);
    setSelectedDate(bs);
    setActiveTab('calendar');
  };

  const handleSelectDate = (bs: BsDate, openSheetOnMobile = false) => {
    setSelectedDate(bs);
    if (bs.year !== viewYear || bs.month !== viewMonth) {
      setViewYear(bs.year);
      setViewMonth(bs.month);
    }
    if (openSheetOnMobile && typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  };

  const handlePrevMonth = () => {
    const next = shiftBsMonth(viewYear, viewMonth, -1);
    setViewYear(next.year);
    setViewMonth(next.month);
  };

  const handleNextMonth = () => {
    const next = shiftBsMonth(viewYear, viewMonth, 1);
    setViewYear(next.year);
    setViewMonth(next.month);
  };

  const handleChangeMonthYear = (year: number, month: number) => {
    setViewYear(year);
    setViewMonth(month);
  };

  const handleChangeDigitScript = (script: DigitScript) => {
    setPreferences((prev) => ({ ...prev, digitScript: script }));
  };

  const handleOpenAddBirthday = (initialDate: BsDate | null = null) => {
    setEditingBirthday(null);
    setBirthdayInitialDate(initialDate);
    setBirthdayModalOpen(true);
  };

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
      setBirthdays((prev) =>
        prev.map((item) => (item.id === existingId ? saved : item)),
      );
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

    if (isNativePlatform && preferences.notificationsEnabled) {
      void scheduleBirthdayNotification(saved);
    }
  };

  const handleDeleteBirthday = (b: UpcomingBirthday) => {
    setBirthdays((prev) => prev.filter((item) => item.id !== b.id));
    if (isNativePlatform) {
      void cancelBirthdayNotification(b.id);
    }
    showToast(`Removed ${b.name}'s birthday.`, 'info');
  };

  const handleExportBirthdayIcs = (b: UpcomingBirthday) => {
    downloadBirthdayIcs(b);
    showToast(`Downloaded calendar reminder (.ics) for ${b.name}.`);
  };

  const handleOpenAddHoliday = (initialDate: BsDate | null = null) => {
    setEditingHoliday(null);
    setHolidayInitialDate(initialDate);
    setHolidayModalOpen(true);
  };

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
      showToast(`Added custom holiday "${data.titleEn}".`);
    }
  };

  const handleDeleteHoliday = (h: Holiday) => {
    setCustomHolidays((prev) => prev.filter((item) => item.id !== h.id));
    showToast(`Removed custom holiday "${h.titleEn}".`, 'info');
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
      showToast(`Test in-app alert: Reminder for ${sampleName} (${sampleDate}).`, 'info');
    }
  };

  const handleToggleNotifications = (enabled: boolean) => {
    setPreferences((prev) => ({ ...prev, notificationsEnabled: enabled }));
    if (isNativePlatform) {
      void syncAllBirthdayNotifications(birthdays, enabled);
    }
  };

  const handleExportBackup = () => {
    const payload = createBackupPayload(birthdays, customHolidays, preferences);
    downloadJsonFile(`nepali-patro-backup-${nowKtm.bsIso}.json`, payload);
    showToast('Backup JSON downloaded.');
  };

  const handleImportBackup = (payload: {
    birthdays: Birthday[];
    customHolidays: Holiday[];
    preferences?: Partial<AppPreferences>;
    mode: 'merge' | 'replace';
  }) => {
    let nextBirthdays: Birthday[];
    if (payload.mode === 'replace') {
      nextBirthdays = payload.birthdays;
      setBirthdays(nextBirthdays);
      setCustomHolidays(payload.customHolidays);
    } else {
      const bMap = new Map(birthdays.map((item) => [item.id, item]));
      for (const item of payload.birthdays) bMap.set(item.id, item);
      nextBirthdays = Array.from(bMap.values());
      setBirthdays(nextBirthdays);

      if (payload.customHolidays.length > 0) {
        setCustomHolidays((prev) => {
          const map = new Map(prev.map((item) => [item.id, item]));
          for (const item of payload.customHolidays) map.set(item.id, item);
          return Array.from(map.values());
        });
      }
    }

    const nextEnabled =
      typeof payload.preferences?.notificationsEnabled === 'boolean'
        ? payload.preferences.notificationsEnabled
        : preferences.notificationsEnabled;

    if (payload.preferences) {
      setPreferences((prev) => ({
        digitScript:
          payload.preferences?.digitScript === 'en' || payload.preferences?.digitScript === 'ne'
            ? payload.preferences.digitScript
            : prev.digitScript,
        notificationsEnabled: nextEnabled,
      }));
    }

    if (isNativePlatform) {
      void syncAllBirthdayNotifications(nextBirthdays, nextEnabled);
    }

    showToast(
      `Imported ${payload.birthdays.length} birthday${payload.birthdays.length === 1 ? '' : 's'} and ${payload.customHolidays.length} custom holiday${payload.customHolidays.length === 1 ? '' : 's'}.`,
    );
  };

  return (
    <div className="flex min-h-screen flex-col text-[#11240A]">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        dueReminderCount={dueBirthdays.length}
        onOpenReminders={() => setRemindersOpen(true)}
        onOpenBackup={() => setBackupOpen(true)}
        onAddBirthday={() => handleOpenAddBirthday(null)}
      />

      <TodayBanner
        nowKtm={nowKtm}
        digitScript={preferences.digitScript}
        onChangeDigitScript={handleChangeDigitScript}
        todayHolidays={todayHolidays}
        todayBirthdays={todayBirthdays}
        onAddBirthday={() => handleOpenAddBirthday(null)}
        onJumpToday={handleJumpToday}
        showQuickAdd={activeTab === 'calendar'}
      />

      {!bannerDismissed && preferences.notificationsEnabled && dueBirthdays.length > 0 && (
        <ReminderAlertBanner
          birthdays={dueBirthdays}
          digitScript={preferences.digitScript}
          onDismiss={() => setBannerDismissed(true)}
          onViewBirthdays={() => setActiveTab('birthdays')}
          onExportIcs={handleExportBirthdayIcs}
        />
      )}

      <main className="safe-main-pad flex-1">
        {activeTab === 'calendar' && (
          <CalendarView
            viewYear={viewYear}
            viewMonth={viewMonth}
            cells={calendarCells}
            selectedDate={selectedDate}
            digitScript={preferences.digitScript}
            mobileSheetOpen={mobileSheetOpen}
            onCloseMobileSheet={() => setMobileSheetOpen(false)}
            onSelectDate={handleSelectDate}
            onPrevMonth={handlePrevMonth}
            onNextMonth={handleNextMonth}
            onChangeMonthYear={handleChangeMonthYear}
            onJumpToday={handleJumpToday}
            onAddBirthday={(bs) => handleOpenAddBirthday(bs)}
            onEditBirthday={handleOpenEditBirthday}
            onDeleteBirthday={handleDeleteBirthday}
            onExportBirthdayIcs={handleExportBirthdayIcs}
            onAddHoliday={(bs) => handleOpenAddHoliday(bs)}
            onEditHoliday={handleOpenEditHoliday}
            onDeleteHoliday={handleDeleteHoliday}
          />
        )}

        {activeTab === 'birthdays' && (
          <BirthdaysView
            birthdays={upcomingBirthdays}
            todayBs={nowKtm.bs}
            digitScript={preferences.digitScript}
            onAdd={() => handleOpenAddBirthday(null)}
            onEdit={handleOpenEditBirthday}
            onDelete={handleDeleteBirthday}
            onExportIcs={handleExportBirthdayIcs}
            onOpenDate={handleOpenDate}
          />
        )}

        {activeTab === 'holidays' && (
          <HolidaysView
            selectedYear={holidayYear}
            holidays={holidayViewList}
            digitScript={preferences.digitScript}
            onChangeYear={setHolidayYear}
            onAddHoliday={() => handleOpenAddHoliday({ year: holidayYear, month: viewMonth, day: 1 })}
            onEditHoliday={handleOpenEditHoliday}
            onDeleteHoliday={handleDeleteHoliday}
            onImportJson={() => setBackupOpen(true)}
            onOpenDate={handleOpenDate}
          />
        )}
      </main>

      <footer className="hidden border-t border-[#E3E9DE]/80 bg-white/60 py-5 md:block">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 text-xs text-[#566450] sm:flex-row sm:items-center sm:px-6">
          <p>
            Nepali Patro · Bikram Sambat (1970–2100 BS) anchored to Asia/Kathmandu (UTC+05:45)
          </p>
          <p>All birthdays, custom holidays, and settings stay stored locally on your device.</p>
        </div>
      </footer>

      <BottomNav
        activeTab={activeTab}
        dueReminderCount={dueBirthdays.length}
        remindersOpen={remindersOpen}
        onSelectTab={(tab) => {
          setRemindersOpen(false);
          setActiveTab(tab);
        }}
        onOpenReminders={() => setRemindersOpen(true)}
        onAddBirthday={() => handleOpenAddBirthday(null)}
      />

      <BirthdayModal
        open={birthdayModalOpen}
        editingBirthday={editingBirthday}
        initialBsDate={birthdayInitialDate}
        todayBs={nowKtm.bs}
        todayAd={nowKtm.ad}
        onClose={() => setBirthdayModalOpen(false)}
        onSave={handleSaveBirthday}
      />

      <HolidayModal
        open={holidayModalOpen}
        editingHoliday={editingHoliday}
        initialBsDate={holidayInitialDate}
        defaultYear={holidayYear}
        onClose={() => setHolidayModalOpen(false)}
        onSave={handleSaveHoliday}
      />

      <RemindersDrawer
        open={remindersOpen}
        isNativePlatform={isNativePlatform}
        permission={notifPermission}
        notificationsEnabled={preferences.notificationsEnabled}
        dueBirthdays={dueBirthdays}
        upcomingSoon={upcomingSoon}
        digitScript={preferences.digitScript}
        onClose={() => setRemindersOpen(false)}
        onRequestPermission={handleRequestNotificationPermission}
        onTestNotification={handleTestNotification}
        onToggleNotifications={handleToggleNotifications}
        onExportIcs={handleExportBirthdayIcs}
      />

      <BackupModal
        open={backupOpen}
        birthdaysCount={birthdays.length}
        customHolidaysCount={customHolidays.length}
        onClose={() => setBackupOpen(false)}
        onExport={handleExportBackup}
        onImport={handleImportBackup}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
