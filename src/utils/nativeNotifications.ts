import { Capacitor, type PermissionState } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import type { Birthday, CustomReminder, Holiday, NotificationSoundMode } from '../types/calendar';
import { getKathmanduDateTime } from './bsCalendar';
import {
  birthdayNotificationId,
  buildBirthdayNotificationPlan,
  buildHolidayNotificationPlan,
  buildReminderNotificationPlan,
  buildUpcomingHolidayNotificationPlans,
  holidayNotificationId,
  reminderNotificationId,
} from './notificationPlan';

export const BIRTHDAY_NOTIFICATION_CHANNEL_ID = 'bs-birthday-reminders';
export const HOLIDAY_NOTIFICATION_CHANNEL_ID = 'nepaayu-holiday-reminders';
export const REMINDER_NOTIFICATION_CHANNEL_ID = 'nepaayu-custom-reminders';
export const SILENT_NOTIFICATION_CHANNEL_ID = 'nepaayu-reminders-silent';
export const REMINDER_ACTION_TYPE_ID = 'NEPAAYU_REMINDER_ACTIONS';
export const TEST_NOTIFICATION_ID = 2_100_000_001;

export type UnifiedNotificationPermission = NotificationPermission | 'unsupported';

export interface NotificationSyncResult {
  attempted: boolean;
  scheduledCount: number;
  skippedCount: number;
  failed: boolean;
  reason?: 'unsupported' | 'disabled' | 'permission-denied' | 'error';
  counts?: {
    birthdays: number;
    holidays: number;
    reminders: number;
  };
}

export function isNativeNotificationsSupported(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function mapCapacitorPermission(display: PermissionState | string): UnifiedNotificationPermission {
  if (display === 'granted') return 'granted';
  if (display === 'denied') return 'denied';
  return 'default';
}

export function getBrowserNotificationPermission(): UnifiedNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

function channelIdForCategory(
  category: 'birthday' | 'holiday' | 'reminder',
  soundMode: NotificationSoundMode,
): string {
  if (soundMode === 'silent') return SILENT_NOTIFICATION_CHANNEL_ID;
  if (category === 'holiday') return HOLIDAY_NOTIFICATION_CHANNEL_ID;
  if (category === 'reminder') return REMINDER_NOTIFICATION_CHANNEL_ID;
  return BIRTHDAY_NOTIFICATION_CHANNEL_ID;
}

export async function initNativeNotificationChannel(): Promise<void> {
  if (!isNativeNotificationsSupported()) return;
  try {
    if (Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({
        id: BIRTHDAY_NOTIFICATION_CHANNEL_ID,
        name: 'Birthday Reminders',
        description: 'Offline Bikram Sambat birthday alerts (Asia/Kathmandu).',
        importance: 4,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#123104',
      });
      await LocalNotifications.createChannel({
        id: HOLIDAY_NOTIFICATION_CHANNEL_ID,
        name: 'Holiday Notifications',
        description: 'Upcoming Nepal public, regional, and personal holiday alerts.',
        importance: 3,
        visibility: 1,
        vibration: false,
        lights: true,
        lightColor: '#C82348',
      });
      await LocalNotifications.createChannel({
        id: REMINDER_NOTIFICATION_CHANNEL_ID,
        name: 'Custom Event Reminders',
        description: 'Offline reminders for personal events and recurring tasks.',
        importance: 4,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#123104',
      });
      await LocalNotifications.createChannel({
        id: SILENT_NOTIFICATION_CHANNEL_ID,
        name: 'Silent Reminders',
        description: 'Visual-only alerts without sound or vibration.',
        importance: 2,
        visibility: 1,
        vibration: false,
      });
    }
    await LocalNotifications.registerActionTypes({
      types: [
        {
          id: REMINDER_ACTION_TYPE_ID,
          actions: [
            { id: 'snooze-15m', title: 'Snooze 15m' },
            { id: 'mark-done', title: 'Mark Done' },
          ],
        },
      ],
    });
  } catch {
    // Channels or action types may already exist or platform may not require channels.
  }
}

export async function checkUnifiedNotificationPermission(): Promise<UnifiedNotificationPermission> {
  if (isNativeNotificationsSupported()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      return mapCapacitorPermission(status.display);
    } catch {
      return 'unsupported';
    }
  }
  return getBrowserNotificationPermission();
}

export async function requestUnifiedNotificationPermission(): Promise<UnifiedNotificationPermission> {
  if (isNativeNotificationsSupported()) {
    try {
      const status = await LocalNotifications.requestPermissions();
      return mapCapacitorPermission(status.display);
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return getBrowserNotificationPermission();
  }
}

function toBirthdaySchema(
  birthday: Birthday,
  now: Date,
  soundMode: NotificationSoundMode,
): LocalNotificationSchema | null {
  const todayKtm = getKathmanduDateTime(now);
  const plan = buildBirthdayNotificationPlan(birthday, todayKtm.bs, now);
  if (plan.isPastSkipped) return null;

  return {
    id: plan.id,
    title: plan.title,
    body: plan.body,
    channelId: channelIdForCategory('birthday', soundMode),
    autoCancel: true,
    foreground: true,
    isExactNotification: false,
    schedule: {
      at: plan.scheduleAt,
      allowWhileIdle: true,
    },
    extra: {
      birthdayId: birthday.id,
      type: 'bs-birthday-reminder',
      bsYear: plan.nextBs.year,
      bsMonth: plan.nextBs.month,
      bsDay: plan.nextBs.day,
    },
  };
}

function toHolidaySchema(
  plan: ReturnType<typeof buildHolidayNotificationPlan>,
  soundMode: NotificationSoundMode,
): LocalNotificationSchema | null {
  if (plan.isPastSkipped) return null;

  return {
    id: plan.id,
    title: plan.title,
    body: plan.body,
    channelId: channelIdForCategory('holiday', soundMode),
    autoCancel: true,
    foreground: true,
    isExactNotification: false,
    schedule: {
      at: plan.scheduleAt,
      allowWhileIdle: true,
    },
    extra: {
      holidayId: plan.holidayId,
      type: 'holiday-reminder',
      bsYear: plan.bsDate.year,
      bsMonth: plan.bsDate.month,
      bsDay: plan.bsDate.day,
    },
  };
}

function toReminderSchema(
  reminder: CustomReminder,
  now: Date,
  soundMode: NotificationSoundMode,
): LocalNotificationSchema | null {
  const todayKtm = getKathmanduDateTime(now);
  const plan = buildReminderNotificationPlan(reminder, todayKtm.ad, now);
  if (plan.isPastSkipped) return null;

  return {
    id: plan.id,
    title: plan.title,
    body: plan.body,
    channelId: channelIdForCategory('reminder', soundMode),
    actionTypeId: REMINDER_ACTION_TYPE_ID,
    autoCancel: true,
    foreground: true,
    isExactNotification: false,
    schedule: {
      at: plan.scheduleAt,
      allowWhileIdle: true,
    },
    extra: {
      reminderId: reminder.id,
      type: 'smart-reminder',
      bsYear: plan.occurrenceBs.year,
      bsMonth: plan.occurrenceBs.month,
      bsDay: plan.occurrenceBs.day,
    },
  };
}

export async function scheduleBirthdayNotification(
  birthday: Birthday,
  soundMode: NotificationSoundMode = 'default',
  now: Date = new Date(),
): Promise<boolean> {
  if (!isNativeNotificationsSupported()) return false;
  try {
    const permission = await checkUnifiedNotificationPermission();
    if (permission !== 'granted') return false;

    const id = birthdayNotificationId(birthday.id);
    await LocalNotifications.cancel({ notifications: [{ id }] }).catch(() => {});

    const notification = toBirthdaySchema(birthday, now, soundMode);
    if (!notification) return false;

    await LocalNotifications.schedule({ notifications: [notification] });
    return true;
  } catch {
    return false;
  }
}

export async function scheduleCustomReminderNotification(
  reminder: CustomReminder,
  soundMode: NotificationSoundMode = 'default',
  now: Date = new Date(),
): Promise<{ scheduled: boolean; reason?: string }> {
  if (!isNativeNotificationsSupported()) {
    return { scheduled: false, reason: 'unsupported' };
  }
  try {
    const permission = await checkUnifiedNotificationPermission();
    if (permission !== 'granted') {
      return { scheduled: false, reason: 'permission-denied' };
    }

    const id = reminderNotificationId(reminder.id);
    await LocalNotifications.cancel({ notifications: [{ id }] }).catch(() => {});

    if (reminder.completedAt) {
      return { scheduled: false, reason: 'completed' };
    }

    const notification = toReminderSchema(reminder, now, soundMode);
    if (!notification) {
      return { scheduled: false, reason: 'in-past' };
    }

    await LocalNotifications.schedule({ notifications: [notification] });
    return { scheduled: true };
  } catch {
    return { scheduled: false, reason: 'error' };
  }
}

export async function cancelBirthdayNotification(birthdayId: string): Promise<void> {
  if (!isNativeNotificationsSupported()) return;
  try {
    const id = birthdayNotificationId(birthdayId);
    await LocalNotifications.cancel({ notifications: [{ id }] });
  } catch {
    // Ignore cancellation errors when notification was never scheduled.
  }
}

export async function cancelHolidayNotification(holidayId: string): Promise<void> {
  if (!isNativeNotificationsSupported()) return;
  try {
    const id = holidayNotificationId(holidayId);
    await LocalNotifications.cancel({ notifications: [{ id }] });
  } catch {
    // Ignore cancellation errors.
  }
}

export async function cancelCustomReminderNotification(reminderId: string): Promise<void> {
  if (!isNativeNotificationsSupported()) return;
  try {
    const id = reminderNotificationId(reminderId);
    await LocalNotifications.cancel({ notifications: [{ id }] });
  } catch {
    // Ignore cancellation errors.
  }
}

function isManagedNotificationType(type: unknown): boolean {
  return (
    type === 'bs-birthday-reminder' ||
    type === 'holiday-reminder' ||
    type === 'smart-reminder'
  );
}

/**
 * Reconciles all pending birthday, holiday, and smart reminder notifications truthfully
 * with deterministic IDs so edits, resaves, deletes, and category toggles never leave duplicates.
 */
export async function syncAllNotifications(params: {
  birthdays: Birthday[];
  holidays?: Holiday[];
  reminders: CustomReminder[];
  enabled: boolean;
  birthdaysEnabled?: boolean;
  holidaysEnabled?: boolean;
  remindersEnabled?: boolean;
  showRegionalHolidays?: boolean;
  soundMode?: NotificationSoundMode;
  now?: Date;
}): Promise<NotificationSyncResult> {
  const {
    birthdays,
    holidays = [],
    reminders,
    enabled,
    birthdaysEnabled = true,
    holidaysEnabled = true,
    remindersEnabled = true,
    showRegionalHolidays = true,
    soundMode = 'default',
    now = new Date(),
  } = params;

  if (!isNativeNotificationsSupported()) {
    return {
      attempted: false,
      scheduledCount: 0,
      skippedCount: 0,
      failed: false,
      reason: 'unsupported',
      counts: { birthdays: 0, holidays: 0, reminders: 0 },
    };
  }

  try {
    const pending = await LocalNotifications.getPending().catch(() => ({ notifications: [] }));
    const toCancel = pending.notifications
      .filter((n) => isManagedNotificationType(n.extra?.type))
      .map((n) => ({ id: n.id }));

    const currentIds = [
      ...birthdays.map((b) => ({ id: birthdayNotificationId(b.id) })),
      ...holidays.map((h) => ({ id: holidayNotificationId(h.id) })),
      ...reminders.map((r) => ({ id: reminderNotificationId(r.id) })),
    ];
    const uniqueCancelMap = new Map<number, { id: number }>();
    for (const item of [...toCancel, ...currentIds]) {
      uniqueCancelMap.set(item.id, item);
    }
    if (uniqueCancelMap.size > 0) {
      await LocalNotifications.cancel({
        notifications: Array.from(uniqueCancelMap.values()),
      }).catch(() => {});
    }

    const totalCandidates = birthdays.length + reminders.length;
    if (!enabled || (!birthdaysEnabled && !holidaysEnabled && !remindersEnabled)) {
      return {
        attempted: true,
        scheduledCount: 0,
        skippedCount: totalCandidates,
        failed: false,
        reason: 'disabled',
        counts: { birthdays: 0, holidays: 0, reminders: 0 },
      };
    }

    const permission = await checkUnifiedNotificationPermission();
    if (permission !== 'granted') {
      return {
        attempted: true,
        scheduledCount: 0,
        skippedCount: totalCandidates,
        failed: true,
        reason: 'permission-denied',
        counts: { birthdays: 0, holidays: 0, reminders: 0 },
      };
    }

    const todayKtm = getKathmanduDateTime(now);
    const bSchemas = birthdaysEnabled
      ? birthdays
          .map((b) => toBirthdaySchema(b, now, soundMode))
          .filter((s): s is LocalNotificationSchema => s !== null)
      : [];
    const hPlans = holidaysEnabled
      ? buildUpcomingHolidayNotificationPlans(holidays, todayKtm.ad, now, {
          showRegionalHolidays,
        })
      : [];
    const hSchemas = hPlans
      .map((plan) => toHolidaySchema(plan, soundMode))
      .filter((s): s is LocalNotificationSchema => s !== null);
    const rSchemas = remindersEnabled
      ? reminders
          .map((r) => toReminderSchema(r, now, soundMode))
          .filter((s): s is LocalNotificationSchema => s !== null)
      : [];

    const allSchemas = [...bSchemas, ...hSchemas, ...rSchemas];
    if (allSchemas.length > 0) {
      await LocalNotifications.schedule({ notifications: allSchemas });
    }

    const totalConsidered =
      (birthdaysEnabled ? birthdays.length : 0) +
      (holidaysEnabled ? hPlans.length : 0) +
      (remindersEnabled ? reminders.length : 0);

    return {
      attempted: true,
      scheduledCount: allSchemas.length,
      skippedCount: Math.max(0, totalConsidered - allSchemas.length),
      failed: false,
      counts: {
        birthdays: bSchemas.length,
        holidays: hSchemas.length,
        reminders: rSchemas.length,
      },
    };
  } catch {
    return {
      attempted: true,
      scheduledCount: 0,
      skippedCount: 0,
      failed: true,
      reason: 'error',
      counts: { birthdays: 0, holidays: 0, reminders: 0 },
    };
  }
}

export async function getPendingNativeNotificationCount(): Promise<number | null> {
  if (!isNativeNotificationsSupported()) return null;
  try {
    const res = await LocalNotifications.getPending();
    return res.notifications.length;
  } catch {
    return null;
  }
}

export async function sendTestNotification(
  sampleName: string,
  sampleDate: string,
  soundMode: NotificationSoundMode = 'default',
): Promise<'native' | 'browser' | 'denied' | 'in-app'> {
  if (isNativeNotificationsSupported()) {
    try {
      const permission = await checkUnifiedNotificationPermission();
      if (permission === 'denied') {
        return 'denied';
      }
      if (permission === 'granted') {
        await LocalNotifications.cancel({ notifications: [{ id: TEST_NOTIFICATION_ID }] }).catch(() => {});
        await LocalNotifications.schedule({
          notifications: [
            {
              id: TEST_NOTIFICATION_ID,
              title: 'Nepaayu Calendar — Test Alert',
              body: `Sample alert for ${sampleName} · Today is ${sampleDate} (Kathmandu). Delivery timing may vary with Android battery settings.`,
              channelId: channelIdForCategory('reminder', soundMode),
              autoCancel: true,
              foreground: true,
              isExactNotification: false,
              schedule: {
                at: new Date(Date.now() + 1500),
                allowWhileIdle: true,
              },
              extra: { type: 'bs-birthday-test' },
            },
          ],
        });
        return 'native';
      }
    } catch {
      return 'in-app';
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'denied') {
      return 'denied';
    }
    if (Notification.permission === 'granted') {
      try {
        new Notification('Nepaayu Calendar — Test Alert', {
          body: `Sample alert for ${sampleName} · Today is ${sampleDate} (Kathmandu).`,
        });
        return 'browser';
      } catch {
        // Fall through to in-app alert
      }
    }
  }

  return 'in-app';
}
