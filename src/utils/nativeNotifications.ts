import { Capacitor, type PermissionState } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import type { Birthday, CustomReminder, NotificationSoundMode } from '../types/calendar';
import { getKathmanduDateTime } from './bsCalendar';
import {
  birthdayNotificationId,
  buildBirthdayNotificationPlan,
  buildReminderNotificationPlan,
  reminderNotificationId,
} from './notificationPlan';

export const BIRTHDAY_NOTIFICATION_CHANNEL_ID = 'bs-birthday-reminders';
export const SILENT_NOTIFICATION_CHANNEL_ID = 'nepaayu-reminders-silent';
export const REMINDER_ACTION_TYPE_ID = 'NEPAAYU_REMINDER_ACTIONS';
const TEST_NOTIFICATION_ID = 2_100_000_001;

export type UnifiedNotificationPermission = NotificationPermission | 'unsupported';

export interface NotificationSyncResult {
  attempted: boolean;
  scheduledCount: number;
  skippedCount: number;
  failed: boolean;
  reason?: 'unsupported' | 'disabled' | 'permission-denied' | 'error';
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

function channelIdForSound(soundMode: NotificationSoundMode): string {
  return soundMode === 'silent' ? SILENT_NOTIFICATION_CHANNEL_ID : BIRTHDAY_NOTIFICATION_CHANNEL_ID;
}

export async function initNativeNotificationChannel(): Promise<void> {
  if (!isNativeNotificationsSupported()) return;
  try {
    if (Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({
        id: BIRTHDAY_NOTIFICATION_CHANNEL_ID,
        name: 'Nepaayu Calendar Reminders',
        description: 'Offline Bikram Sambat birthday & smart reminder alerts (Asia/Kathmandu).',
        importance: 4,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#123104',
      });
      await LocalNotifications.createChannel({
        id: SILENT_NOTIFICATION_CHANNEL_ID,
        name: 'Nepaayu Silent Reminders',
        description: 'Visual-only Bikram Sambat alerts without notification sound.',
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
    // Channel or action types may already exist or platform may not require channels.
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
    channelId: channelIdForSound(soundMode),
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
    channelId: channelIdForSound(soundMode),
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

export async function cancelCustomReminderNotification(reminderId: string): Promise<void> {
  if (!isNativeNotificationsSupported()) return;
  try {
    const id = reminderNotificationId(reminderId);
    await LocalNotifications.cancel({ notifications: [{ id }] });
  } catch {
    // Ignore cancellation errors.
  }
}

/**
 * Reconciles all pending birthday + smart reminder notifications truthfully and returns counts.
 */
export async function syncAllNotifications(params: {
  birthdays: Birthday[];
  reminders: CustomReminder[];
  enabled: boolean;
  soundMode?: NotificationSoundMode;
  now?: Date;
}): Promise<NotificationSyncResult> {
  const { birthdays, reminders, enabled, soundMode = 'default', now = new Date() } = params;
  if (!isNativeNotificationsSupported()) {
    return { attempted: false, scheduledCount: 0, skippedCount: 0, failed: false, reason: 'unsupported' };
  }
  try {
    const pending = await LocalNotifications.getPending().catch(() => ({ notifications: [] }));
    const toCancel = pending.notifications
      .filter(
        (n) =>
          n.extra?.type === 'bs-birthday-reminder' || n.extra?.type === 'smart-reminder',
      )
      .map((n) => ({ id: n.id }));

    const currentIds = [
      ...birthdays.map((b) => ({ id: birthdayNotificationId(b.id) })),
      ...reminders.map((r) => ({ id: reminderNotificationId(r.id) })),
    ];
    const uniqueCancelMap = new Map<number, { id: number }>();
    for (const item of [...toCancel, ...currentIds]) {
      uniqueCancelMap.set(item.id, item);
    }
    if (uniqueCancelMap.size > 0) {
      await LocalNotifications.cancel({ notifications: Array.from(uniqueCancelMap.values()) }).catch(() => {});
    }

    if (!enabled) {
      return { attempted: true, scheduledCount: 0, skippedCount: birthdays.length + reminders.length, failed: false, reason: 'disabled' };
    }

    const permission = await checkUnifiedNotificationPermission();
    if (permission !== 'granted') {
      return { attempted: true, scheduledCount: 0, skippedCount: birthdays.length + reminders.length, failed: true, reason: 'permission-denied' };
    }

    const bSchemas = birthdays
      .map((b) => toBirthdaySchema(b, now, soundMode))
      .filter((s): s is LocalNotificationSchema => s !== null);
    const rSchemas = reminders
      .map((r) => toReminderSchema(r, now, soundMode))
      .filter((s): s is LocalNotificationSchema => s !== null);

    const allSchemas = [...bSchemas, ...rSchemas];
    const totalCandidates = birthdays.length + reminders.length;

    if (allSchemas.length > 0) {
      await LocalNotifications.schedule({ notifications: allSchemas });
    }
    return {
      attempted: true,
      scheduledCount: allSchemas.length,
      skippedCount: Math.max(0, totalCandidates - allSchemas.length),
      failed: false,
    };
  } catch {
    return { attempted: true, scheduledCount: 0, skippedCount: 0, failed: true, reason: 'error' };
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
): Promise<'native' | 'browser' | 'in-app'> {
  if (isNativeNotificationsSupported()) {
    try {
      const permission = await checkUnifiedNotificationPermission();
      if (permission === 'granted') {
        await LocalNotifications.cancel({ notifications: [{ id: TEST_NOTIFICATION_ID }] }).catch(() => {});
        await LocalNotifications.schedule({
          notifications: [
            {
              id: TEST_NOTIFICATION_ID,
              title: 'Nepaayu Calendar — Test Reminder',
              body: `Sample alert for ${sampleName} · Today is ${sampleDate} (Kathmandu).`,
              channelId: channelIdForSound(soundMode),
              autoCancel: true,
              foreground: true,
              isExactNotification: false,
              schedule: {
                at: new Date(Date.now() + 1000),
                allowWhileIdle: true,
              },
              extra: { type: 'bs-birthday-test' },
            },
          ],
        });
        return 'native';
      }
    } catch {
      // Fall through to browser / in-app alert
    }
  }

  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    try {
      new Notification('Nepaayu Calendar — Test Reminder', {
        body: `Sample alert for ${sampleName} · Today is ${sampleDate} (Kathmandu).`,
      });
      return 'browser';
    } catch {
      // Fall through to in-app toast
    }
  }

  return 'in-app';
}
