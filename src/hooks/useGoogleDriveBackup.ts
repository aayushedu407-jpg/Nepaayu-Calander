import {
  useCallback,
  useEffect,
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
import { DriveAuthExpiredError, uploadDriveBackup } from '../utils/googleDriveBackup';
import {
  triggerHapticError,
  triggerHapticSelection,
  triggerHapticSuccess,
} from '../utils/haptics';
import {
  clearDriveAccountMeta,
  createStructuredBackupPayload,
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
    (sections: BackupSections) => {
      const payload = createStructuredBackupPayload({
        birthdays,
        customHolidays,
        customReminders,
        preferences,
        sections,
      });
      const suffix =
        payload.scope === 'birthdays'
          ? 'birthdays'
          : payload.scope === 'holidays'
            ? 'custom-holidays'
            : 'full-backup';
      downloadJsonFile(`nepaayu-calendar-${suffix}-${nowKtmBsIso}.json`, payload);
      triggerHapticSuccess(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast('Local JSON backup saved.');
    },
    [birthdays, customHolidays, customReminders, nowKtmBsIso, preferences, preferencesRef, showToast],
  );

  const {
    driveAccessToken,
    setDriveAuthError,
    handleDriveSessionExpired,
  } = auth;

  const handleBackupToDrive = useCallback(
    async (sections: BackupSections, existingFileId: string | null): Promise<boolean> => {
      if (!driveAccessToken) {
        setDriveAuthError('Please connect your Google account first.');
        return false;
      }
      const payload = createStructuredBackupPayload({
        birthdays,
        customHolidays,
        customReminders,
        preferences,
        sections,
      });
      try {
        const uploaded = await uploadDriveBackup({
          accessToken: driveAccessToken,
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
        const message =
          err instanceof Error ? err.message : 'Google Drive backup failed. Please try again.';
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
      birthdays,
      customHolidays,
      customReminders,
      driveAccessToken,
      handleDriveSessionExpired,
      persistDriveMeta,
      preferences,
      preferencesRef,
      setDriveAuthError,
      showToast,
    ],
  );

  // Run scheduled automatic Google Drive backup when token becomes active.
  useEffect(() => {
    if (!auth.driveAccessToken) return;
    if (isAutoBackupDue(driveMeta)) {
      void handleBackupToDrive(
        { birthdays: true, holidays: true, reminders: true, preferences: true },
        driveMeta.lastBackupFileId,
      );
    }
    // Run only when session token becomes active
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.driveAccessToken]);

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

      let nextBirthdays = birthdays;
      let nextHolidays = customHolidays;
      let nextReminders = customReminders;
      let nextPrefs = preferences;

      if (includeBirthdays) {
        if (payload.mode === 'replace') {
          nextBirthdays = payload.birthdays;
        } else {
          const bMap = new Map(birthdays.map((item) => [item.id, item]));
          for (const item of payload.birthdays) bMap.set(item.id, item);
          nextBirthdays = Array.from(bMap.values());
        }
        setBirthdays(nextBirthdays);
      }

      if (includeHolidays) {
        if (payload.mode === 'replace') {
          nextHolidays = payload.customHolidays;
        } else {
          const hMap = new Map(customHolidays.map((item) => [item.id, item]));
          for (const item of payload.customHolidays) hMap.set(item.id, item);
          nextHolidays = Array.from(hMap.values());
        }
        setCustomHolidays(nextHolidays);
      }

      if (includeReminders && Array.isArray(payload.customReminders)) {
        if (payload.mode === 'replace') {
          nextReminders = payload.customReminders;
        } else {
          const rMap = new Map(customReminders.map((item) => [item.id, item]));
          for (const item of payload.customReminders) rMap.set(item.id, item);
          nextReminders = Array.from(rMap.values());
        }
        setCustomReminders(nextReminders);
      }

      if (includePrefs && payload.preferences) {
        nextPrefs = sanitizePreferences(payload.preferences, preferences);
        setPreferences(nextPrefs);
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
      birthdays,
      customHolidays,
      customReminders,
      isNativePlatform,
      preferences,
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
    handleBackupToDrive,
    handleImportBackup,
  };
}
