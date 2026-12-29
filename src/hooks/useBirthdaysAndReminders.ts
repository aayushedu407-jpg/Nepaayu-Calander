import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import type {
  AppPreferences,
  Birthday,
  CustomReminder,
  KathmanduDateTime,
  UpcomingBirthday,
} from '../types/calendar';
import { computeAllUpcomingBirthdays } from '../utils/birthdays';
import { triggerHapticLight, triggerHapticSuccess } from '../utils/haptics';
import {
  cancelBirthdayNotification,
  cancelCustomReminderNotification,
  type UnifiedNotificationPermission,
} from '../utils/nativeNotifications';
import { isIdbPhotoRef } from '../utils/photoStore';
import { computeAllUpcomingReminders } from '../utils/reminders';
import {
  getSampleBirthdays,
  hydrateBirthdaysPhotos,
  hydrateRemindersPhotos,
  loadBirthdays,
  loadCustomReminders,
  scheduleBirthdaysSave,
  scheduleCustomRemindersSave,
} from '../utils/storage';

export interface UseBirthdaysAndRemindersParams {
  nowKtm: KathmanduDateTime;
  preferencesRef: MutableRefObject<AppPreferences>;
  isNativePlatform: boolean;
  notifPermissionRef: MutableRefObject<UnifiedNotificationPermission>;
  showToast: (
    text: string,
    tone?: 'success' | 'info',
    options?: { action?: { label: string; onClick: () => void }; durationMs?: number },
  ) => void;
  onBirthdaySavedQueuePushRef?: MutableRefObject<((saved: Birthday) => void) | null>;
  onBirthdayDeletedRef?: MutableRefObject<((birthdayId: string) => void) | null>;
}

function makeRecordId(prefix: 'bday' | 'rem'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useBirthdaysAndReminders({
  nowKtm,
  preferencesRef,
  isNativePlatform,
  notifPermissionRef,
  showToast,
  onBirthdaySavedQueuePushRef,
  onBirthdayDeletedRef,
}: UseBirthdaysAndRemindersParams) {
  const [birthdays, setBirthdays] = useState<Birthday[]>(() => loadBirthdays());
  const [customReminders, setCustomReminders] = useState<CustomReminder[]>(() =>
    loadCustomReminders(),
  );

  const birthdaysRef = useRef<Birthday[]>(birthdays);
  const customRemindersRef = useRef<CustomReminder[]>(customReminders);
  const didMountBirthdaysRef = useRef(false);
  const didMountRemindersRef = useRef(false);
  const skipNextBirthdaySaveRef = useRef(false);
  const skipNextReminderSaveRef = useRef(false);
  birthdaysRef.current = birthdays;
  customRemindersRef.current = customReminders;

  useEffect(() => {
    let cancelled = false;
    const initialBirthdays = birthdaysRef.current;
    const initialReminders = customRemindersRef.current;
    const needsBirthdayHydration = initialBirthdays.some(
      (b) => isIdbPhotoRef(b.customPhotoDataUrl) || isIdbPhotoRef(b.googlePhotoDataUrl),
    );
    const needsReminderHydration = initialReminders.some((r) => isIdbPhotoRef(r.photoDataUrl));

    if (needsBirthdayHydration) {
      void hydrateBirthdaysPhotos(initialBirthdays).then(({ birthdays: hydrated, changed }) => {
        if (cancelled || !changed) return;
        const hydratedById = new Map(hydrated.map((item) => [item.id, item]));
        skipNextBirthdaySaveRef.current = true;
        setBirthdays((prev) =>
          prev.map((item) => {
            const match = hydratedById.get(item.id);
            if (!match) return item;
            return {
              ...item,
              customPhotoDataUrl: isIdbPhotoRef(item.customPhotoDataUrl)
                ? match.customPhotoDataUrl
                : item.customPhotoDataUrl,
              googlePhotoDataUrl: isIdbPhotoRef(item.googlePhotoDataUrl)
                ? match.googlePhotoDataUrl
                : item.googlePhotoDataUrl,
            };
          }),
        );
      });
    }

    if (needsReminderHydration) {
      void hydrateRemindersPhotos(initialReminders).then(({ reminders: hydrated, changed }) => {
        if (cancelled || !changed) return;
        const hydratedById = new Map(hydrated.map((item) => [item.id, item]));
        skipNextReminderSaveRef.current = true;
        setCustomReminders((prev) =>
          prev.map((item) => {
            const match = hydratedById.get(item.id);
            if (!match) return item;
            return isIdbPhotoRef(item.photoDataUrl)
              ? { ...item, photoDataUrl: match.photoDataUrl }
              : item;
          }),
        );
      });
    }

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!didMountBirthdaysRef.current) {
      didMountBirthdaysRef.current = true;
      return;
    }
    if (skipNextBirthdaySaveRef.current) {
      skipNextBirthdaySaveRef.current = false;
      return;
    }
    scheduleBirthdaysSave(birthdays, (ok) => {
      if (!ok) {
        showToast('Storage full: could not save birthday changes locally.', 'info');
      }
    });
  }, [birthdays, showToast]);

  useEffect(() => {
    if (!didMountRemindersRef.current) {
      didMountRemindersRef.current = true;
      return;
    }
    if (skipNextReminderSaveRef.current) {
      skipNextReminderSaveRef.current = false;
      return;
    }
    scheduleCustomRemindersSave(customReminders, (ok) => {
      if (!ok) {
        showToast('Storage full: could not save reminders locally.', 'info');
      }
    });
  }, [customReminders, showToast]);

  const upcomingBirthdays = useMemo(
    () => computeAllUpcomingBirthdays(birthdays, nowKtm.bs, nowKtm.ad),
    [birthdays, nowKtm.bs, nowKtm.ad],
  );

  const upcomingReminders = useMemo(
    () => computeAllUpcomingReminders(customReminders, nowKtm.ad),
    [customReminders, nowKtm.ad],
  );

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

  const linkedContactsCount = useMemo(
    () => birthdays.filter((b) => Boolean(b.googleContact?.resourceName)).length,
    [birthdays],
  );

  const handleSaveBirthday = useCallback(
    (data: Omit<Birthday, 'id' | 'createdAt'>, existingId?: string) => {
      let saved: Birthday;
      if (existingId) {
        const existing = birthdaysRef.current.find((item) => item.id === existingId);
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
            : isNativePlatform &&
                preferencesRef.current.notificationsEnabled &&
                preferencesRef.current.birthdayNotificationsEnabled &&
                notifPermissionRef.current === 'granted'
              ? `Updated ${data.name} · alert queued around 8:00 AM NPT.`
              : `Updated birthday for ${data.name}.`,
        );
        if (nextGoogleLink) {
          onBirthdaySavedQueuePushRef?.current?.(saved);
        }
      } else {
        saved = {
          ...data,
          id: makeRecordId('bday'),
          createdAt: new Date().toISOString(),
        };
        setBirthdays((prev) => [...prev, saved]);
        showToast(
          isNativePlatform &&
            preferencesRef.current.notificationsEnabled &&
            preferencesRef.current.birthdayNotificationsEnabled &&
            notifPermissionRef.current === 'granted'
            ? `Saved ${data.name} · alert queued around 8:00 AM NPT.`
            : `Saved birthday for ${data.name}.`,
        );
      }

      triggerHapticSuccess(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
    },
    [
      isNativePlatform,
      notifPermissionRef,
      onBirthdaySavedQueuePushRef,
      preferencesRef,
      showToast,
    ],
  );

  const handleDeleteBirthday = useCallback(
    (b: UpcomingBirthday) => {
      const snapshot = birthdaysRef.current.find((item) => item.id === b.id);
      setBirthdays((prev) => prev.filter((item) => item.id !== b.id));
      onBirthdayDeletedRef?.current?.(b.id);
      if (isNativePlatform) {
        void cancelBirthdayNotification(b.id);
      }
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(`Removed ${b.name}'s birthday.`, 'info', {
        durationMs: 5500,
        action: snapshot
          ? {
              label: 'Undo',
              onClick: () => {
                setBirthdays((prev) =>
                  prev.some((item) => item.id === snapshot.id) ? prev : [...prev, snapshot],
                );
                if (snapshot.googleContact?.resourceName) {
                  onBirthdaySavedQueuePushRef?.current?.(snapshot);
                }
                triggerHapticSuccess(
                  preferencesRef.current.hapticsEnabled,
                  preferencesRef.current.hapticIntensity,
                );
              },
            }
          : undefined,
      });
    },
    [
      isNativePlatform,
      onBirthdayDeletedRef,
      onBirthdaySavedQueuePushRef,
      preferencesRef,
      showToast,
    ],
  );

  const handleUpdateBirthdayPartial = useCallback(
    (birthdayId: string, patch: Partial<Birthday>) => {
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
    },
    [],
  );

  const handleSaveReminder = useCallback(
    (data: Omit<CustomReminder, 'id' | 'createdAt'>, existingId?: string) => {
      if (existingId) {
        setCustomReminders((prev) =>
          prev.map((item) => (item.id === existingId ? { ...item, ...data } : item)),
        );
        showToast(`Updated reminder "${data.title}".`);
      } else {
        const next: CustomReminder = {
          ...data,
          id: makeRecordId('rem'),
          createdAt: new Date().toISOString(),
        };
        setCustomReminders((prev) => [...prev, next]);
        showToast(`Saved reminder "${data.title}".`);
      }
      triggerHapticSuccess(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
    },
    [preferencesRef, showToast],
  );

  const handleDeleteReminder = useCallback(
    (rem: CustomReminder) => {
      setCustomReminders((prev) => prev.filter((item) => item.id !== rem.id));
      if (isNativePlatform) {
        void cancelCustomReminderNotification(rem.id);
      }
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(`Removed reminder "${rem.title}".`, 'info');
    },
    [isNativePlatform, preferencesRef, showToast],
  );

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
    [preferencesRef, showToast],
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
    [preferencesRef, showToast],
  );

  const handleLoadSampleBirthdays = useCallback(() => {
    const samples = getSampleBirthdays();
    setBirthdays((prev) => {
      const existingIds = new Set(prev.map((b) => b.id));
      const toAdd = samples.filter((s) => !existingIds.has(s.id));
      return toAdd.length > 0 ? [...prev, ...toAdd] : prev;
    });
    triggerHapticSuccess(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
    showToast(`Loaded ${samples.length} sample BS birthdays.`);
  }, [preferencesRef, showToast]);

  return {
    birthdays,
    setBirthdays,
    birthdaysRef,
    customReminders,
    setCustomReminders,
    customRemindersRef,
    upcomingBirthdays,
    upcomingReminders,
    dueBirthdays,
    todayDueReminders,
    upcomingSoon,
    linkedContactsCount,
    handleSaveBirthday,
    handleDeleteBirthday,
    handleUpdateBirthdayPartial,
    handleSaveReminder,
    handleDeleteReminder,
    handleToggleReminderComplete,
    handleSnoozeReminder,
    handleLoadSampleBirthdays,
  };
}
