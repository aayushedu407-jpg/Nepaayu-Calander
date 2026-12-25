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
  AutoBackupFrequency,
  BackupScope,
  BackupSections,
  Birthday,
  CustomReminder,
  DriveBackupMeta,
  Holiday,
} from '../types/calendar';
import { formatGoogleOperationError } from '../utils/googleAuthErrors';
import { DriveAuthExpiredError, uploadDriveBackup } from '../utils/googleDriveBackup';
import {
  triggerHapticError,
  triggerHapticSelection,
  triggerHapticSuccess,
} from '../utils/haptics';
import {
  clearDriveAccountMeta,
  createResolvedStructuredBackupPayload,
  downloadJsonFile,
  isAutoBackupDue,
  loadDriveBackupMeta,
  sanitizePreferences,
  saveDriveBackupMeta,
} from '../utils/storage';
import type { GoogleAuthController } from './useGoogleAuth';

export interface ImportBackupPayload {
  scope: BackupScope;
  sections?: BackupSections;
  birthdays: Birthday[];
  customHolidays: Holiday[];
  customReminders?: CustomReminder[];
  preferences?: Partial<AppPreferences>;
  mode: 'merge' | 'replace';
  sourceLabel?: string;
}

export function mergeBackupCollection<T extends { id: string }>(
  existing: T[],
  incoming: T[],
  mode: 'merge' | 'replace',
): T[] {
  if (mode === 'replace') return incoming;
  const map = new Map(existing.map((item) => [item.id, item]));
  for (const item of incoming) {
    map.set(item.id, item);
  }
  return Array.from(map.values());
}

export interface UseGoogleDriveBackupParams {
  auth: GoogleAuthController;
  birthdays: Birthday[];
  customHolidays: Holiday[];
  customReminders: CustomReminder[];
  preferences: AppPreferences;
  preferencesRef: MutableRefObject<AppPreferences>;
  nowKtmBsIso: string;
  setBirthdays: Dispatch<SetStateAction<Birthday[]>>;
  setCustomHolidays: Dispatch<SetStateAction<Holiday[]>>;
  setCustomReminders: Dispatch<SetStateAction<CustomReminder[]>>;
  setPreferences: Dispatch<SetStateAction<AppPreferences>>;
  isNativePlatform: boolean;
  reconcileAllNotifications: (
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
  ) => Promise<void>;
  showToast: (text: string, tone?: 'success' | 'info') => void;
}

export function useGoogleDriveBackup({
  auth,
  birthdays,
  customHolidays,
  customReminders,
  preferences,
  preferencesRef,
  nowKtmBsIso,
  setBirthdays,
  setCustomHolidays,
  setCustomReminders,
  setPreferences,
  isNativePlatform,
  reconcileAllNotifications,
  showToast,
}: UseGoogleDriveBackupParams) {
  const [driveMeta, setDriveMeta] = useState<DriveBackupMeta>(() => loadDriveBackupMeta());

  // Always keep latest collections in refs so backup/restore callbacks never read stale closures.
  const birthdaysRef = useRef(birthdays);
  const customHolidaysRef = useRef(customHolidays);
  const customRemindersRef = useRef(customReminders);
  const nowKtmBsIsoRef = useRef(nowKtmBsIso);
  birthdaysRef.current = birthdays;
  customHolidaysRef.current = customHolidays;
  customRemindersRef.current = customReminders;
  nowKtmBsIsoRef.current = nowKtmBsIso;

  const persistDriveMeta = useCallback((updater: (prev: DriveBackupMeta) => DriveBackupMeta) => {
    setDriveMeta((prev) => {
      const next = updater(prev);
      saveDriveBackupMeta(next);
      return next;
    });
  }, []);

  const clearDriveMetaOnDisconnect = useCallback(() => {
    setDriveMeta((prev) => clearDriveAccountMeta(prev));
  }, []);

  const handleUpdateAutoBackupFrequency = useCallback(
    (freq: AutoBackupFrequency) => {
      persistDriveMeta((prev) => ({ ...prev, autoBackupFrequency: freq }));
      triggerHapticSelection(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
    },
    [persistDriveMeta, preferencesRef],
  );

  const handleExportLocalBackup = useCallback(
    async (sections: BackupSections) => {
      try {
        const payload = await createResolvedStructuredBackupPayload({
          birthdays: birthdaysRef.current,
          customHolidays: customHolidaysRef.current,
          customReminders: customRemindersRef.current,
          preferences: preferencesRef.current,
          sections,
        });
        const suffix =
          payload.scope === 'birthdays'
            ? 'birthdays'
            : payload.scope === 'holidays'
              ? 'custom-holidays'
              : 'full-backup';
        downloadJsonFile(`nepaayu-calendar-${suffix}-${nowKtmBsIsoRef.current}.json`, payload);
        const totalRecords =
          (payload.birthdays?.length ?? 0) +
          (payload.customHolidays?.length ?? 0) +
          (payload.customReminders?.length ?? 0);
        persistDriveMeta((prev) => ({
          ...prev,
          lastLocalBackupAt: new Date().toISOString(),
          lastLocalBackupRecordsCount: totalRecords,
        }));
        triggerHapticSuccess(
          preferencesRef.current.hapticsEnabled,
          preferencesRef.current.hapticIntensity,
        );
        showToast('Local JSON backup saved.');
      } catch {
        triggerHapticError(
          preferencesRef.current.hapticsEnabled,
          preferencesRef.current.hapticIntensity,
        );
        showToast('Could not create local JSON backup.', 'info');
      }
    },
    [persistDriveMeta, preferencesRef, showToast],
  );

  const handleShareLocalBackup = useCallback(
    async (sections: BackupSections) => {
      try {
        const payload = await createResolvedStructuredBackupPayload({
          birthdays: birthdaysRef.current,
          customHolidays: customHolidaysRef.current,
          customReminders: customRemindersRef.current,
          preferences: preferencesRef.current,
          sections,
        });
        const suffix =
          payload.scope === 'birthdays'
            ? 'birthdays'
            : payload.scope === 'holidays'
              ? 'custom-holidays'
              : 'full-backup';
        const filename = `nepaayu-calendar-${suffix}-${nowKtmBsIsoRef.current}.json`;
        const json = JSON.stringify(payload, null, 2);
        const file = new File([json], filename, { type: 'application/json' });
        const nav = typeof navigator !== 'undefined' ? navigator : undefined;
        let shared = false;
        if (nav && typeof nav.share === 'function') {
          const canShareFiles =
            typeof nav.canShare !== 'function' || nav.canShare({ files: [file] });
          if (canShareFiles) {
            await nav.share({
              title: 'Nepaayu Calendar Backup',
              text: `Nepaayu Calendar backup (${nowKtmBsIsoRef.current} BS)`,
              files: [file],
            });
            shared = true;
          }
        }
        if (!shared) {
          downloadJsonFile(filename, payload);
        }
        const totalRecords =
          (payload.birthdays?.length ?? 0) +
          (payload.customHolidays?.length ?? 0) +
          (payload.customReminders?.length ?? 0);
        persistDriveMeta((prev) => ({
          ...prev,
          lastLocalBackupAt: new Date().toISOString(),
          lastLocalBackupRecordsCount: totalRecords,
        }));
        triggerHapticSuccess(
          preferencesRef.current.hapticsEnabled,
          preferencesRef.current.hapticIntensity,
        );
        showToast(shared ? 'Backup ready to share.' : 'Local JSON backup saved.');
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        triggerHapticError(
          preferencesRef.current.hapticsEnabled,
          preferencesRef.current.hapticIntensity,
        );
        showToast('Could not share JSON backup.', 'info');
      }
    },
    [persistDriveMeta, preferencesRef, showToast],
  );

  const {
    driveAccessToken,
    driveAccessTokenRef,
    setDriveAuthError,
    handleDriveSessionExpired,
  } = auth;

  const handleBackupToDrive = useCallback(
    async (sections: BackupSections, existingFileId: string | null): Promise<boolean> => {
      const token = driveAccessTokenRef.current;
      if (!token) {
        setDriveAuthError('Please connect your Google account first.');
        return false;
      }
      const payload = await createResolvedStructuredBackupPayload({
        birthdays: birthdaysRef.current,
        customHolidays: customHolidaysRef.current,
        customReminders: customRemindersRef.current,
        preferences: preferencesRef.current,
        sections,
      });
      try {
        const uploaded = await uploadDriveBackup({
          accessToken: token,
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
        triggerHapticSuccess(
          preferencesRef.current.hapticsEnabled,
          preferencesRef.current.hapticIntensity,
        );
        showToast('Backup saved to Google Drive.');
        return true;
      } catch (err) {
        const message = formatGoogleOperationError(
          err,
          'Google Drive backup failed. Please try again.',
        );
        if (err instanceof DriveAuthExpiredError) {
          handleDriveSessionExpired();
          setDriveAuthError(message);
        }
        persistDriveMeta((prev) => ({
          ...prev,
          lastBackupStatus: 'error',
          lastBackupError: message,
        }));
        triggerHapticError(
          preferencesRef.current.hapticsEnabled,
          preferencesRef.current.hapticIntensity,
        );
        showToast(message, 'info');
        return false;
      }
    },
    [
      driveAccessTokenRef,
      handleDriveSessionExpired,
      persistDriveMeta,
      preferencesRef,
      setDriveAuthError,
      showToast,
    ],
  );

  // Run scheduled automatic Google Drive backup when token becomes active.
  useEffect(() => {
    if (!driveAccessToken) return;
    if (isAutoBackupDue(driveMeta)) {
      void handleBackupToDrive(
        { birthdays: true, holidays: true, reminders: true, preferences: true },
        driveMeta.lastBackupFileId,
      );
    }
    // Run only when session token becomes active
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driveAccessToken]);

  const handleImportBackup = useCallback(
    (payload: ImportBackupPayload) => {
      const includeBirthdays =
        payload.sections?.birthdays ?? (payload.scope === 'birthdays' || payload.scope === 'full');
      const includeHolidays =
        payload.sections?.holidays ?? (payload.scope === 'holidays' || payload.scope === 'full');
      const includeReminders =
        payload.sections?.reminders ??
        (payload.scope === 'full' && Array.isArray(payload.customReminders));
      const includePrefs =
        payload.sections?.preferences ?? (payload.scope === 'full' && Boolean(payload.preferences));

      let nextBirthdays = includeBirthdays
        ? mergeBackupCollection(birthdaysRef.current, payload.birthdays, payload.mode)
        : birthdaysRef.current;
      let nextHolidays = includeHolidays
        ? mergeBackupCollection(customHolidaysRef.current, payload.customHolidays, payload.mode)
        : customHolidaysRef.current;
      let nextReminders =
        includeReminders && Array.isArray(payload.customReminders)
          ? mergeBackupCollection(customRemindersRef.current, payload.customReminders, payload.mode)
          : customRemindersRef.current;
      let nextPrefs =
        includePrefs && payload.preferences
          ? sanitizePreferences(payload.preferences, preferencesRef.current)
          : preferencesRef.current;

      if (includeBirthdays) {
        setBirthdays((prev) => {
          const merged = mergeBackupCollection(prev, payload.birthdays, payload.mode);
          nextBirthdays = merged;
          return merged;
        });
      }

      if (includeHolidays) {
        setCustomHolidays((prev) => {
          const merged = mergeBackupCollection(prev, payload.customHolidays, payload.mode);
          nextHolidays = merged;
          return merged;
        });
      }

      if (includeReminders && Array.isArray(payload.customReminders)) {
        const incomingReminders = payload.customReminders;
        setCustomReminders((prev) => {
          const merged = mergeBackupCollection(prev, incomingReminders, payload.mode);
          nextReminders = merged;
          return merged;
        });
      }

      if (includePrefs && payload.preferences) {
        const incomingPrefs = payload.preferences;
        setPreferences((prev) => {
          const sanitized = sanitizePreferences(incomingPrefs, prev);
          nextPrefs = sanitized;
          return sanitized;
        });
      }

      if (isNativePlatform && (includeBirthdays || includeHolidays || includeReminders || includePrefs)) {
        void reconcileAllNotifications(
          nextBirthdays,
          nextReminders,
          nextPrefs.notificationsEnabled,
          nextPrefs.notificationSound,
          {
            customHolidays: nextHolidays,
            birthdaysEnabled: nextPrefs.birthdayNotificationsEnabled,
            holidaysEnabled: nextPrefs.holidayNotificationsEnabled,
            remindersEnabled: nextPrefs.reminderNotificationsEnabled,
            showRegionalHolidays: nextPrefs.showRegionalHolidays,
          },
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
      triggerHapticSuccess(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(
        `${payload.mode === 'replace' ? 'Restored' : 'Merged'} ${parts.join(', ')}${payload.sourceLabel ? ` from ${payload.sourceLabel}` : ''}.`,
      );
    },
    [
      isNativePlatform,
      preferencesRef,
      reconcileAllNotifications,
      setBirthdays,
      setCustomHolidays,
      setCustomReminders,
      setPreferences,
      showToast,
    ],
  );

  return {
    driveMeta,
    persistDriveMeta,
    clearDriveMetaOnDisconnect,
    handleUpdateAutoBackupFrequency,
    handleExportLocalBackup,
    handleShareLocalBackup,
    handleBackupToDrive,
    handleImportBackup,
  };
}
