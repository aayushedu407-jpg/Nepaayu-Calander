import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type {
  AppPreferences,
  Birthday,
  CustomReminder,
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
import { getBsMonthName, getKathmanduDateTime } from '../utils/bsCalendar';
import {
  triggerHapticError,
  triggerHapticLight,
  triggerHapticSuccess,
} from '../utils/haptics';
import {
  getBrowserNotificationPermission,
  getPendingNativeNotificationCount,
  initNativeNotificationChannel,
  requestUnifiedNotificationPermission,
  sendTestNotification,
  syncAllNotifications,
  type NotificationSyncResult,
  type UnifiedNotificationPermission,
} from '../utils/nativeNotifications';
import { loadReminderLog, scheduleReminderLogSave } from '../utils/storage';

export interface UseNotificationsParams {
  isNativePlatform: boolean;
  birthdays: Birthday[];
  birthdaysRef: MutableRefObject<Birthday[]>;
  customReminders: CustomReminder[];
  customRemindersRef: MutableRefObject<CustomReminder[]>;
  preferences: AppPreferences;
  preferencesRef: MutableRefObject<AppPreferences>;
  setCustomReminders: Dispatch<SetStateAction<CustomReminder[]>>;
  dueBirthdays: UpcomingBirthday[];
  upcomingBirthdays: UpcomingBirthday[];
  nowKtm: KathmanduDateTime;
  showToast: (text: string, tone?: 'success' | 'info') => void;
}

export function useNotifications({
  isNativePlatform,
  birthdays,
  birthdaysRef,
  customReminders,
  customRemindersRef,
  preferences,
  preferencesRef,
  setCustomReminders,
  dueBirthdays,
  upcomingBirthdays,
  nowKtm,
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
  notifPermissionRef.current = notifPermission;
  reminderLogRef.current = reminderLog;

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
    ) => {
      if (!isNativePlatform) return;
      const seq = ++notifSyncSeqRef.current;
      const res = await syncAllNotifications({
        birthdays: nextBirthdays,
        reminders: nextReminders,
        enabled,
        soundMode,
      });
      if (seq !== notifSyncSeqRef.current) return;
      setNotificationSyncResult(res);
      const count = await getPendingNativeNotificationCount();
      if (seq !== notifSyncSeqRef.current) return;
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
        if (isActive) {
          void reconcileAllNotifications(
            birthdaysRef.current,
            customRemindersRef.current,
            preferencesRef.current.notificationsEnabled,
            preferencesRef.current.notificationSound,
          );
        }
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

  // Sync notifications truthfully (debounced) whenever data or sound/enabled settings change
  useEffect(() => {
    if (!isNativePlatform) return;
    const timer = window.setTimeout(() => {
      void reconcileAllNotifications(
        birthdays,
        customReminders,
        preferences.notificationsEnabled,
        preferences.notificationSound,
      );
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    isNativePlatform,
    birthdays,
    customReminders,
    preferences.notificationsEnabled,
    preferences.notificationSound,
    reconcileAllNotifications,
  ]);

  // Automatic birthday reminder check on load, resume & 15-min visible timer
  const checkAndDispatchReminders = useCallback(() => {
    if (!preferences.notificationsEnabled) return;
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
          new Notification(`BS Birthday Reminder: ${b.name}`, {
            body: `${formatCountdownLabel(b.daysUntil)} — ${b.nextBs.day} ${getBsMonthName(b.nextBs.month, 'en')} ${b.nextBs.year} BS${b.turningAge !== null && b.turningAge > 0 ? ` (Turning ${b.turningAge})` : ''}.`,
          });
        } catch {
          // Ignore browser notification errors in restricted contexts
        }
      }
    }

    setReminderLog(updatedLog);
  }, [birthdays, isNativePlatform, preferences.notificationsEnabled]);

  useEffect(() => {
    checkAndDispatchReminders();
    const timer = window.setInterval(checkAndDispatchReminders, 15 * 60 * 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        checkAndDispatchReminders();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [checkAndDispatchReminders]);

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
      showToast('Notifications blocked. In-app alerts will still show.', 'info');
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
    triggerHapticSuccess(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
    if (channel === 'native') {
      showToast('Test local notification scheduled.');
    } else if (channel === 'browser') {
      showToast('Test browser notification sent.');
    } else {
      showToast(`Test alert: Reminder for ${sampleName} (${sampleDate}).`, 'info');
    }
  }, [dueBirthdays, nowKtm.bs, preferencesRef, showToast, upcomingBirthdays]);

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
