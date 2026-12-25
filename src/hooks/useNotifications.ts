import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import { getMergedHolidaysForYear } from '../data/nepalHolidays';
import type {
  AppPreferences,
  Birthday,
  CustomReminder,
  Holiday,
  KathmanduDateTime,
  ReminderLogEntry,
  UpcomingBirthday,
} from '../types/calendar';
import {
  computeAllUpcomingBirthdays,
  formatCountdownLabel,
  getUnsentDueReminders,
  makeReminderLogKey,
} from '../utils/birthdays';
import { getBsMonthName, getKathmanduDateTime, BS_MAX_YEAR } from '../utils/bsCalendar';
import {
  triggerHapticError,
  triggerHapticLight,
  triggerHapticSuccess,
} from '../utils/haptics';
import {
  checkUnifiedNotificationPermission,
  getBrowserNotificationPermission,
  getPendingNativeNotificationCount,
  initNativeNotificationChannel,
  requestUnifiedNotificationPermission,
  sendTestNotification,
  syncAllNotifications,
  type NotificationSyncResult,
  type UnifiedNotificationPermission,
} from '../utils/nativeNotifications';
import {
  parseNotificationTarget,
  type NotificationNavigationTarget,
} from '../utils/notificationPlan';
import { loadReminderLog, scheduleReminderLogSave } from '../utils/storage';

export interface UseNotificationsParams {
  isNativePlatform: boolean;
  birthdays: Birthday[];
  birthdaysRef: MutableRefObject<Birthday[]>;
  customHolidays: Holiday[];
  customReminders: CustomReminder[];
  customRemindersRef: MutableRefObject<CustomReminder[]>;
  preferences: AppPreferences;
  preferencesRef: MutableRefObject<AppPreferences>;
  setCustomReminders: Dispatch<SetStateAction<CustomReminder[]>>;
  dueBirthdays: UpcomingBirthday[];
  upcomingBirthdays: UpcomingBirthday[];
  nowKtm: KathmanduDateTime;
  onOpenNotificationTarget?: (target: NotificationNavigationTarget) => void;
  showToast: (text: string, tone?: 'success' | 'info') => void;
}

function getDeviceTimeZoneSafe(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown';
  } catch {
    return 'unknown';
  }
}

export function useNotifications({
  isNativePlatform,
  birthdays,
  birthdaysRef,
  customHolidays,
  customReminders,
  customRemindersRef,
  preferences,
  preferencesRef,
  setCustomReminders,
  dueBirthdays,
  upcomingBirthdays,
  nowKtm,
  onOpenNotificationTarget,
  showToast,
}: UseNotificationsParams) {
  const [reminderLog, setReminderLog] = useState<Record<string, ReminderLogEntry>>(() =>
    loadReminderLog(),
  );
  const [notifPermission, setNotifPermission] = useState<UnifiedNotificationPermission>(() =>
    getBrowserNotificationPermission(),
  );
  const [notificationSyncResult, setNotificationSyncResult] =
    useState<NotificationSyncResult | null>(null);
  const [pendingNativeCount, setPendingNativeCount] = useState<number | null>(null);

  const notifSyncSeqRef = useRef(0);
  const notifPermissionRef = useRef<UnifiedNotificationPermission>(notifPermission);
  const reminderLogRef = useRef<Record<string, ReminderLogEntry>>(reminderLog);
  const didMountReminderLogRef = useRef(false);
  const lastTimezoneRef = useRef<string>(getDeviceTimeZoneSafe());
  const onOpenNotificationTargetRef = useRef(onOpenNotificationTarget);
  const customHolidaysRef = useRef<Holiday[]>(customHolidays);
  notifPermissionRef.current = notifPermission;
  reminderLogRef.current = reminderLog;
  onOpenNotificationTargetRef.current = onOpenNotificationTarget;
  customHolidaysRef.current = customHolidays;

  // Gather current and next BS year's merged holidays so holiday notifications cross Nepali New Year seamlessly.
  const holidayCandidates = useMemo(() => {
    const years = [nowKtm.bs.year];
    if (nowKtm.bs.year < BS_MAX_YEAR) years.push(nowKtm.bs.year + 1);
    const merged: Holiday[] = [];
    for (const year of years) {
      merged.push(...getMergedHolidaysForYear(year, customHolidays));
    }
    return merged;
  }, [nowKtm.bs.year, customHolidays]);

  const holidayCandidatesRef = useRef<Holiday[]>(holidayCandidates);
  holidayCandidatesRef.current = holidayCandidates;

  const getHolidayCandidatesForNow = useCallback((overrideCustomHolidays?: Holiday[]) => {
    const ktm = getKathmanduDateTime();
    const list = overrideCustomHolidays ?? customHolidaysRef.current;
    const years = [ktm.bs.year];
    if (ktm.bs.year < BS_MAX_YEAR) years.push(ktm.bs.year + 1);
    const merged: Holiday[] = [];
    for (const year of years) {
      merged.push(...getMergedHolidaysForYear(year, list));
    }
    return merged;
  }, [customHolidaysRef]);

  useEffect(() => {
    if (!didMountReminderLogRef.current) {
      didMountReminderLogRef.current = true;
      return;
    }
    scheduleReminderLogSave(reminderLog);
  }, [reminderLog]);

  // Reconcile native notification schedule & inspect actual pending alarms
  const reconcileAllNotifications = useCallback(
    async (
      nextBirthdays: Birthday[],
      nextReminders: CustomReminder[],
      enabled: boolean,
      soundMode: AppPreferences['notificationSound'],
      options?: {
        customHolidays?: Holiday[];
        birthdaysEnabled?: boolean;
        holidaysEnabled?: boolean;
        remindersEnabled?: boolean;
        showRegionalHolidays?: boolean;
      },
    ) => {
      if (!isNativePlatform) return;
      const seq = ++notifSyncSeqRef.current;
      const prefs = preferencesRef.current;
      const holidaysToSchedule = options?.customHolidays
        ? getHolidayCandidatesForNow(options.customHolidays)
        : holidayCandidatesRef.current;

      const res = await syncAllNotifications({
        birthdays: nextBirthdays,
        holidays: holidaysToSchedule,
        reminders: nextReminders,
        enabled,
        birthdaysEnabled: options?.birthdaysEnabled ?? prefs.birthdayNotificationsEnabled,
        holidaysEnabled: options?.holidaysEnabled ?? prefs.holidayNotificationsEnabled,
        remindersEnabled: options?.remindersEnabled ?? prefs.reminderNotificationsEnabled,
        showRegionalHolidays: options?.showRegionalHolidays ?? prefs.showRegionalHolidays,
        soundMode,
      });
      if (seq !== notifSyncSeqRef.current) return;
      setNotificationSyncResult(res);
      const count = await getPendingNativeNotificationCount();
      if (seq !== notifSyncSeqRef.current) return;
      setPendingNativeCount(count);
    },
    [getHolidayCandidatesForNow, isNativePlatform, preferencesRef],
  );

  // Initialize Capacitor Android notification channels, permission (check-first), action handlers & resume sync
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
      const existingPermission = await checkUnifiedNotificationPermission();
      const permission =
        existingPermission === 'default'
          ? await requestUnifiedNotificationPermission()
          : existingPermission;
      if (cancelled) return;
      setNotifPermission(permission);
      await reconcileAllNotifications(
        birthdaysRef.current,
        customRemindersRef.current,
        preferencesRef.current.notificationsEnabled,
        preferencesRef.current.notificationSound,
      );
    })();

    void LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
      const extra = event.notification?.extra;
      const reminderId =
        extra && typeof extra.reminderId === 'string' ? extra.reminderId : undefined;

      if (reminderId && event.actionId === 'snooze-15m') {
        const exists = customRemindersRef.current.some((item) => item.id === reminderId);
        if (!exists) return;
        const untilIso = new Date(Date.now() + 15 * 60_000).toISOString();
        setCustomReminders((prev) =>
          prev.map((item) =>
            item.id === reminderId ? { ...item, snoozedUntil: untilIso, completedAt: null } : item,
          ),
        );
        showToast('Snoozed reminder for 15 minutes.');
        return;
      }

      if (reminderId && event.actionId === 'mark-done') {
        const exists = customRemindersRef.current.some((item) => item.id === reminderId);
        if (!exists) return;
        const doneIso = new Date().toISOString();
        setCustomReminders((prev) =>
          prev.map((item) =>
            item.id === reminderId ? { ...item, completedAt: doneIso, snoozedUntil: null } : item,
          ),
        );
        showToast('Marked reminder as completed.');
        return;
      }

      // Handle notification body tap (actionId === 'tap' or default) to open the exact date or event
      const target = parseNotificationTarget(extra);
      if (target) {
        onOpenNotificationTargetRef.current?.(target);
      }
    })
      .then((listener) => {
        if (cancelled) {
          void listener.remove();
        } else {
          actionListener = listener;
        }
      })
      .catch(() => {
        // Ignore if notification action listener cannot attach.
      });

    if (Capacitor.isPluginAvailable('App')) {
      void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) return;
        lastTimezoneRef.current = getDeviceTimeZoneSafe();
        void checkUnifiedNotificationPermission().then((perm) => {
          if (cancelled) return;
          setNotifPermission(perm);
          void reconcileAllNotifications(
            birthdaysRef.current,
            customRemindersRef.current,
            preferencesRef.current.notificationsEnabled,
            preferencesRef.current.notificationSound,
          );
        });
      })
        .then((listener) => {
          if (cancelled) {
            void listener.remove();
          } else {
            resumeListener = listener;
          }
        })
        .catch(() => {
          // Ignore if appStateChange listener cannot attach.
        });
    }

    return () => {
      cancelled = true;
      if (actionListener) void actionListener.remove();
      if (resumeListener) void resumeListener.remove();
    };
  }, [
    birthdaysRef,
    customRemindersRef,
    isNativePlatform,
    preferencesRef,
    reconcileAllNotifications,
    setCustomReminders,
    showToast,
  ]);

  // Sync notifications truthfully (debounced) whenever data, date rollover, or preferences change
  useEffect(() => {
    if (!isNativePlatform) return;
    const timer = window.setTimeout(() => {
      void reconcileAllNotifications(
        birthdays,
        customReminders,
        preferences.notificationsEnabled,
        preferences.notificationSound,
        {
          customHolidays,
          birthdaysEnabled: preferences.birthdayNotificationsEnabled,
          holidaysEnabled: preferences.holidayNotificationsEnabled,
          remindersEnabled: preferences.reminderNotificationsEnabled,
          showRegionalHolidays: preferences.showRegionalHolidays,
        },
      );
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    isNativePlatform,
    birthdays,
    customHolidays,
    customReminders,
    nowKtm.adIso,
    preferences.notificationsEnabled,
    preferences.birthdayNotificationsEnabled,
    preferences.holidayNotificationsEnabled,
    preferences.reminderNotificationsEnabled,
    preferences.showRegionalHolidays,
    preferences.notificationSound,
    reconcileAllNotifications,
  ]);

  // Automatic birthday reminder check on load, resume, midnight rollover & 15-min visible timer
  const checkAndDispatchReminders = useCallback(() => {
    if (
      !preferences.notificationsEnabled ||
      !preferences.birthdayNotificationsEnabled
    ) {
      return;
    }
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const currentKtm = getKathmanduDateTime();
    const upcomingNow = computeAllUpcomingBirthdays(birthdays, currentKtm.bs, currentKtm.ad);
    const currentLog = reminderLogRef.current;
    const unsent = getUnsentDueReminders(upcomingNow, currentKtm.adIso, currentLog);
    if (unsent.length === 0) return;

    const updatedLog: Record<string, ReminderLogEntry> = { ...currentLog };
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
          const notif = new Notification(`BS Birthday Reminder: ${b.name}`, {
            body: `${formatCountdownLabel(b.daysUntil)} — ${b.nextBs.day} ${getBsMonthName(b.nextBs.month, 'en')} ${b.nextBs.year} BS${b.turningAge !== null && b.turningAge > 0 ? ` (Turning ${b.turningAge})` : ''}.`,
          });
          notif.onclick = () => {
            window.focus?.();
            onOpenNotificationTargetRef.current?.({
              type: 'bs-birthday-reminder',
              bsDate: b.nextBs,
              birthdayId: b.id,
            });
          };
        } catch {
          // Ignore browser notification errors in restricted contexts
        }
      }
    }

    setReminderLog(updatedLog);
  }, [
    birthdays,
    isNativePlatform,
    preferences.notificationsEnabled,
    preferences.birthdayNotificationsEnabled,
  ]);

  useEffect(() => {
    checkAndDispatchReminders();
    const timer = window.setInterval(() => {
      const nextTz = getDeviceTimeZoneSafe();
      if (nextTz !== lastTimezoneRef.current) {
        lastTimezoneRef.current = nextTz;
        if (isNativePlatform) {
          void reconcileAllNotifications(
            birthdaysRef.current,
            customRemindersRef.current,
            preferencesRef.current.notificationsEnabled,
            preferencesRef.current.notificationSound,
          );
        }
      }
      checkAndDispatchReminders();
    }, 15 * 60 * 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        const nextTz = getDeviceTimeZoneSafe();
        if (nextTz !== lastTimezoneRef.current) {
          lastTimezoneRef.current = nextTz;
          if (isNativePlatform) {
            void reconcileAllNotifications(
              birthdaysRef.current,
              customRemindersRef.current,
              preferencesRef.current.notificationsEnabled,
              preferencesRef.current.notificationSound,
            );
          }
        }
        checkAndDispatchReminders();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [
    birthdaysRef,
    checkAndDispatchReminders,
    customRemindersRef,
    isNativePlatform,
    preferencesRef,
    reconcileAllNotifications,
  ]);

  const handleRequestNotificationPermission = useCallback(async () => {
    const result = await requestUnifiedNotificationPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      triggerHapticSuccess(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      if (isNativePlatform) {
        await reconcileAllNotifications(
          birthdaysRef.current,
          customRemindersRef.current,
          preferencesRef.current.notificationsEnabled,
          preferencesRef.current.notificationSound,
        );
        showToast('Device notifications enabled (Kathmandu time).');
      } else {
        showToast('Browser notifications enabled.');
      }
    } else if (result === 'denied') {
      triggerHapticError(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(
        isNativePlatform
          ? 'Notifications blocked. Enable them in Android App Info; in-app alerts remain active.'
          : 'Notifications blocked in browser settings. In-app alerts remain active.',
        'info',
      );
    } else if (result === 'unsupported') {
      showToast('System notifications are unavailable here. In-app banners are active.', 'info');
    }
  }, [
    birthdaysRef,
    customRemindersRef,
    isNativePlatform,
    preferencesRef,
    reconcileAllNotifications,
    showToast,
  ]);

  const handleTestNotification = useCallback(async () => {
    const sampleName = dueBirthdays[0]?.name ?? upcomingBirthdays[0]?.name ?? 'Friend';
    const sampleDate = `${nowKtm.bs.day} ${getBsMonthName(nowKtm.bs.month, 'en')} ${nowKtm.bs.year} BS`;

    const channel = await sendTestNotification(
      sampleName,
      sampleDate,
      preferencesRef.current.notificationSound,
    );
    if (channel === 'denied') {
      triggerHapticError(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(
        isNativePlatform
          ? 'Notifications are blocked in Android App Info. Showing in-app alerts only.'
          : 'Notifications are blocked in browser settings. Showing in-app alerts only.',
        'info',
      );
      return;
    }

    triggerHapticSuccess(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
    if (channel === 'native') {
      showToast('Test local notification queued (timing depends on Android battery settings).');
    } else if (channel === 'browser') {
      showToast('Test browser notification sent.');
    } else {
      showToast(`Test alert: Reminder for ${sampleName} (${sampleDate}).`, 'info');
    }
  }, [dueBirthdays, isNativePlatform, nowKtm.bs, preferencesRef, showToast, upcomingBirthdays]);

  const handleClearReminderLog = useCallback(() => {
    setReminderLog({});
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
    showToast('Cleared past reminder history.', 'info');
  }, [preferencesRef, showToast]);

  return {
    reminderLog,
    notifPermission,
    notifPermissionRef,
    notificationSyncResult,
    pendingNativeCount,
    reconcileAllNotifications,
    handleRequestNotificationPermission,
    handleTestNotification,
    handleClearReminderLog,
  };
}
