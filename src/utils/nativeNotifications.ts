import { Capacitor, type PermissionState } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import type { Birthday } from '../types/calendar';
import { getKathmanduDateTime } from './bsCalendar';
import { birthdayNotificationId, buildBirthdayNotificationPlan } from './notificationPlan';

export const BIRTHDAY_NOTIFICATION_CHANNEL_ID = 'bs-birthday-reminders';
const TEST_NOTIFICATION_ID = 2_100_000_001;

export type UnifiedNotificationPermission = NotificationPermission | 'unsupported';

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

export async function initNativeNotificationChannel(): Promise<void> {
  if (!isNativeNotificationsSupported()) return;
  try {
    if (Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({
        id: BIRTHDAY_NOTIFICATION_CHANNEL_ID,
        name: 'BS Birthday Reminders',
        description: 'Offline Bikram Sambat birthday alerts at 8:00 AM NPT (Asia/Kathmandu).',
        importance: 4,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#DC143C',
      });
    }
  } catch {
    // Channel may already exist or platform may not require channels.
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

function toNotificationSchema(birthday: Birthday, now: Date): LocalNotificationSchema | null {
  const todayKtm = getKathmanduDateTime(now);
  const plan = buildBirthdayNotificationPlan(birthday, todayKtm.bs, now);
  if (plan.isPastSkipped) return null;

  return {
    id: plan.id,
    title: plan.title,
    body: plan.body,
    channelId: BIRTHDAY_NOTIFICATION_CHANNEL_ID,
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

/**
 * Schedules (or reschedules) a single birthday's next local notification at 8:00 AM NPT.
 * Safe no-op on web browsers where native notifications are unavailable.
 */
export async function scheduleBirthdayNotification(
  birthday: Birthday,
  now: Date = new Date(),
): Promise<boolean> {
  if (!isNativeNotificationsSupported()) return false;
  try {
    const permission = await checkUnifiedNotificationPermission();
    if (permission !== 'granted') return false;

    const id = birthdayNotificationId(birthday.id);
    await LocalNotifications.cancel({ notifications: [{ id }] }).catch(() => {});

    const notification = toNotificationSchema(birthday, now);
    if (!notification) return false;

    await LocalNotifications.schedule({ notifications: [notification] });
    return true;
  } catch {
    return false;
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

/**
 * Reconciles all pending birthday notifications with the current localStorage birthday list.
 * Cancels stale/orphaned reminders and schedules all upcoming birthdays at 8:00 AM NPT.
 */
export async function syncAllBirthdayNotifications(
  birthdays: Birthday[],
  enabled: boolean,
  now: Date = new Date(),
): Promise<void> {
  if (!isNativeNotificationsSupported()) return;
  try {
    const pending = await LocalNotifications.getPending().catch(() => ({ notifications: [] }));
    const toCancel = pending.notifications
      .filter((n) => n.extra?.type === 'bs-birthday-reminder')
      .map((n) => ({ id: n.id }));

    const currentIds = birthdays.map((b) => ({ id: birthdayNotificationId(b.id) }));
    const uniqueCancelMap = new Map<number, { id: number }>();
    for (const item of [...toCancel, ...currentIds]) {
      uniqueCancelMap.set(item.id, item);
    }
    if (uniqueCancelMap.size > 0) {
      await LocalNotifications.cancel({ notifications: Array.from(uniqueCancelMap.values()) }).catch(() => {});
    }

    if (!enabled || birthdays.length === 0) return;

    const permission = await checkUnifiedNotificationPermission();
    if (permission !== 'granted') return;

    const schemas = birthdays
      .map((b) => toNotificationSchema(b, now))
      .filter((s): s is LocalNotificationSchema => s !== null);

    if (schemas.length > 0) {
      await LocalNotifications.schedule({ notifications: schemas });
    }
  } catch {
    // Keep offline app resilient if native scheduling fails.
  }
}

export async function sendTestNotification(
  sampleName: string,
  sampleDate: string,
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
              channelId: BIRTHDAY_NOTIFICATION_CHANNEL_ID,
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
