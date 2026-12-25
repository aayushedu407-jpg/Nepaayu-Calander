import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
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
  ContactSyncConflict,
  GoogleContactsSyncMeta,
  KathmanduDateTime,
  UpcomingBirthday,
} from '../types/calendar';
import {
  configureNativeContactsPeriodicSync,
  consumePendingNativeContactsSync,
} from '../utils/contactsBridge';
import {
  ContactsAuthExpiredError,
  deleteGoogleContactPhoto,
  updateGoogleContactPhoto,
} from '../utils/googleContactsApi';
import {
  clearGoogleLinksPreservingBirthdays,
  pushSingleBirthdayToGoogle,
  resolveContactConflictAction,
  runTwoWayContactsSync,
} from '../utils/googleContactsSync';
import {
  triggerHapticError,
  triggerHapticLight,
  triggerHapticSuccess,
} from '../utils/haptics';
import {
  clearContactsSyncAccountMeta,
  loadContactsConflicts,
  loadContactsSyncMeta,
  saveContactsConflicts,
  saveContactsSyncMeta,
} from '../utils/storage';
import type { GoogleAuthController } from './useGoogleAuth';

export interface UseGoogleContactsSyncParams {
  auth: GoogleAuthController;
  birthdaysRef: MutableRefObject<Birthday[]>;
  setBirthdays: Dispatch<SetStateAction<Birthday[]>>;
  nowKtmRef: MutableRefObject<KathmanduDateTime>;
  preferencesRef: MutableRefObject<AppPreferences>;
  isNativePlatform: boolean;
  showToast: (text: string, tone?: 'success' | 'info') => void;
}

export function useGoogleContactsSync({
  auth,
  birthdaysRef,
  setBirthdays,
  nowKtmRef,
  preferencesRef,
  isNativePlatform,
  showToast,
}: UseGoogleContactsSyncParams) {
  const [contactsSyncMeta, setContactsSyncMeta] = useState<GoogleContactsSyncMeta>(() =>
    loadContactsSyncMeta(),
  );
  const [contactsConflicts, setContactsConflicts] = useState<ContactSyncConflict[]>(() =>
    loadContactsConflicts(),
  );
  const [isSyncingContacts, setIsSyncingContacts] = useState(false);

  const contactsSyncMetaRef = useRef(contactsSyncMeta);
  const contactsConflictsRef = useRef(contactsConflicts);
  const isSyncingContactsRef = useRef(false);
  contactsSyncMetaRef.current = contactsSyncMeta;
  contactsConflictsRef.current = contactsConflicts;

  const persistContactsSyncMeta = useCallback(
    (updater: (prev: GoogleContactsSyncMeta) => GoogleContactsSyncMeta) => {
      setContactsSyncMeta((prev) => {
        const next = updater(prev);
        saveContactsSyncMeta(next);
        return next;
      });
    },
    [],
  );

  const persistContactsConflicts = useCallback(
    (updater: (prev: ContactSyncConflict[]) => ContactSyncConflict[]) => {
      setContactsConflicts((prev) => {
        const next = updater(prev);
        saveContactsConflicts(next);
        return next;
      });
    },
    [],
  );

  const clearContactsOnDisconnect = useCallback(() => {
    setContactsSyncMeta((prev) => clearContactsSyncAccountMeta(prev));
    persistContactsConflicts(() => []);
    setBirthdays((prev) => clearGoogleLinksPreservingBirthdays(prev));
    void configureNativeContactsPeriodicSync(false);
  }, [persistContactsConflicts, setBirthdays]);

  const removeConflictsForBirthday = useCallback((birthdayId: string) => {
    setContactsConflicts((prev) => {
      const next = prev.filter((c) => c.birthdayId !== birthdayId);
      if (next.length !== prev.length) saveContactsConflicts(next);
      return next;
    });
  }, []);

  const {
    driveAccessToken,
    driveAccessTokenRef,
    setDriveAuthError,
    handleDriveSessionExpired,
    handleConnectDrive,
  } = auth;

  const queueAutoPushBirthday = useCallback(
    (saved: Birthday) => {
      if (
        saved.googleContact &&
        contactsSyncMetaRef.current.autoSyncEnabled &&
        driveAccessTokenRef.current
      ) {
        void pushSingleBirthdayToGoogle({
          accessToken: driveAccessTokenRef.current,
          birthday: saved,
          todayBs: nowKtmRef.current.bs,
          todayAd: nowKtmRef.current.ad,
        })
          .then((pushed) => {
            setBirthdays((prev) => prev.map((item) => (item.id === pushed.id ? pushed : item)));
          })
          .catch(() => {
            // Leaves syncStatus as 'pending-push' for the next manual or scheduled sync
          });
      }
    },
    [driveAccessTokenRef, nowKtmRef, setBirthdays],
  );

  const handleSyncContacts = useCallback(
    async (tokenOverride?: string, forceFull = false): Promise<void> => {
      if (isSyncingContactsRef.current) return;
      const token = tokenOverride ?? driveAccessTokenRef.current;
      if (!token) {
        setDriveAuthError('Please connect your Google account first.');
        showToast('Connect your Google account to sync Google Contacts.', 'info');
        return;
      }

      isSyncingContactsRef.current = true;
      setIsSyncingContacts(true);
      persistContactsSyncMeta((prev) => ({
        ...prev,
        lastSyncStatus: 'syncing',
        lastSyncError: null,
      }));

      try {
        const currentMeta = contactsSyncMetaRef.current;
        const result = await runTwoWayContactsSync({
          accessToken: token,
          birthdays: birthdaysRef.current,
          existingConflicts: contactsConflictsRef.current,
          syncToken: currentMeta.nextSyncToken,
          conflictStrategy: currentMeta.conflictStrategy,
          photoOverwritePreference: currentMeta.photoOverwritePreference,
          todayBs: nowKtmRef.current.bs,
          todayAd: nowKtmRef.current.ad,
          forceFullFetch: forceFull,
        });

        setBirthdays(result.birthdays);
        persistContactsConflicts(() => result.conflicts);
        persistContactsSyncMeta((prev) => ({
          ...prev,
          lastSyncAt: new Date().toISOString(),
          lastSyncStatus:
            result.errors.length > 0 || result.conflicts.length > 0 ? 'partial' : 'success',
          lastSyncError: result.errors.length > 0 ? result.errors[0] : null,
          lastSyncSummary: result.summaryMessage,
          nextSyncToken: result.nextSyncToken,
        }));
        if (result.errors.length > 0) {
          triggerHapticError(
            preferencesRef.current.hapticsEnabled,
            preferencesRef.current.hapticIntensity,
          );
        } else {
          triggerHapticSuccess(
            preferencesRef.current.hapticsEnabled,
            preferencesRef.current.hapticIntensity,
          );
        }
        showToast(result.summaryMessage);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Google Contacts sync failed. Please try again.';
        if (err instanceof ContactsAuthExpiredError) {
          handleDriveSessionExpired();
          setDriveAuthError(message);
        }
        persistContactsSyncMeta((prev) => ({
          ...prev,
          lastSyncStatus: 'error',
          lastSyncError: message,
        }));
        triggerHapticError(
          preferencesRef.current.hapticsEnabled,
          preferencesRef.current.hapticIntensity,
        );
        showToast(message, 'info');
      } finally {
        isSyncingContactsRef.current = false;
        setIsSyncingContacts(false);
      }
    },
    [
      birthdaysRef,
      driveAccessTokenRef,
      handleDriveSessionExpired,
      nowKtmRef,
      persistContactsConflicts,
      persistContactsSyncMeta,
      preferencesRef,
      setBirthdays,
      setDriveAuthError,
      showToast,
    ],
  );

  // Run automatic two-way Contacts sync when session token becomes active.
  useEffect(() => {
    if (!driveAccessToken) return;
    if (contactsSyncMetaRef.current.autoSyncEnabled) {
      const sessionToken = driveAccessToken;
      void consumePendingNativeContactsSync().then(() => {
        if (
          driveAccessTokenRef.current === sessionToken &&
          contactsSyncMetaRef.current.autoSyncEnabled
        ) {
          void handleSyncContacts(sessionToken);
        }
      });
    }
    // Run only when session token becomes active
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driveAccessToken]);

  // Also check Android JobScheduler pending sync flag when app resumes to foreground
  useEffect(() => {
    if (!isNativePlatform) return;
    let cancelled = false;
    let handle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isPluginAvailable('App')) {
      void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive || cancelled) return;
        if (contactsSyncMetaRef.current.autoSyncEnabled && driveAccessTokenRef.current) {
          void consumePendingNativeContactsSync().then((due) => {
            if (
              due ||
              birthdaysRef.current.some((b) => b.googleContact?.syncStatus === 'pending-push')
            ) {
              void handleSyncContacts(driveAccessTokenRef.current ?? undefined);
            }
          });
        }
      })
        .then((listener) => {
          if (cancelled) void listener.remove();
          else handle = listener;
        })
        .catch(() => {
          // Ignore if appStateChange listener cannot attach.
        });
    }
    return () => {
      cancelled = true;
      if (handle) void handle.remove();
    };
  }, [birthdaysRef, driveAccessTokenRef, handleSyncContacts, isNativePlatform]);

  const handleUpdateContactsSyncMeta = useCallback(
    (patch: Partial<GoogleContactsSyncMeta>) => {
      persistContactsSyncMeta((prev) => ({ ...prev, ...patch }));
      if (typeof patch.autoSyncEnabled === 'boolean') {
        void configureNativeContactsPeriodicSync(patch.autoSyncEnabled);
      }
    },
    [persistContactsSyncMeta],
  );

  const handleUnlinkGoogleContact = useCallback(
    (b: UpcomingBirthday) => {
      setBirthdays((prev) =>
        prev.map((item) => {
          if (item.id !== b.id) return item;
          const next: Birthday = {
            ...item,
            googlePhotoUrl: undefined,
            googlePhotoDataUrl: undefined,
            googlePhotoDefault: undefined,
            photoPreference:
              item.photoPreference === 'google'
                ? item.customPhotoDataUrl
                  ? 'custom'
                  : 'initials'
                : item.photoPreference,
            updatedAt: new Date().toISOString(),
          };
          delete next.googleContact;
          return next;
        }),
      );
      persistContactsConflicts((prev) => prev.filter((c) => c.birthdayId !== b.id));
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(`Unlinked ${b.name} from Google Contacts. Local birthday kept.`, 'info');
    },
    [persistContactsConflicts, preferencesRef, setBirthdays, showToast],
  );

  const handleSyncSingleContact = useCallback(
    async (b: UpcomingBirthday) => {
      const token = driveAccessTokenRef.current ?? (await handleConnectDrive());
      if (!token) return;
      const fullRecord = birthdaysRef.current.find((item) => item.id === b.id) ?? b;
      const updated = await pushSingleBirthdayToGoogle({
        accessToken: token,
        birthday: fullRecord,
        todayBs: nowKtmRef.current.bs,
        todayAd: nowKtmRef.current.ad,
      });
      setBirthdays((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      persistContactsConflicts((prev) => prev.filter((c) => c.birthdayId !== b.id));
      persistContactsSyncMeta((prev) => ({
        ...prev,
        lastSyncAt: new Date().toISOString(),
        lastSyncStatus: 'success',
        lastSyncError: null,
        lastSyncSummary: `Synced ${b.name} with Google Contacts`,
      }));
      triggerHapticSuccess(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(`Synced ${b.name} with Google Contacts.`);
    },
    [
      birthdaysRef,
      driveAccessTokenRef,
      handleConnectDrive,
      nowKtmRef,
      persistContactsConflicts,
      persistContactsSyncMeta,
      preferencesRef,
      setBirthdays,
      showToast,
    ],
  );

  const handleUploadPhotoToGoogle = useCallback(
    async (b: UpcomingBirthday, dataUrl: string) => {
      const token = driveAccessTokenRef.current ?? (await handleConnectDrive());
      if (!token) return;
      if (!b.googleContact?.resourceName) {
        throw new Error('Link this person to a Google Contact first.');
      }
      const remote = await updateGoogleContactPhoto({
        accessToken: token,
        resourceName: b.googleContact.resourceName,
        photoDataUrl: dataUrl,
      });
      const nowIso = new Date().toISOString();
      setBirthdays((prev) =>
        prev.map((item) =>
          item.id === b.id
            ? {
                ...item,
                googlePhotoUrl: !remote.photoDefault ? remote.photoUrl : item.googlePhotoUrl,
                googlePhotoDataUrl: dataUrl,
                googlePhotoDefault: false,
                photoPreference: 'google',
                googleContact: item.googleContact
                  ? {
                      ...item.googleContact,
                      etag: remote.etag,
                      lastSyncedPhotoKey: remote.photoKey,
                      lastSyncedAt: nowIso,
                    }
                  : undefined,
                updatedAt: nowIso,
              }
            : item,
        ),
      );
      triggerHapticSuccess(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(`Updated Google Contact photo for ${b.name}.`);
    },
    [driveAccessTokenRef, handleConnectDrive, preferencesRef, setBirthdays, showToast],
  );

  const handleDeletePhotoFromGoogle = useCallback(
    async (b: UpcomingBirthday) => {
      const token = driveAccessTokenRef.current ?? (await handleConnectDrive());
      if (!token) return;
      if (!b.googleContact?.resourceName) return;
      const remote = await deleteGoogleContactPhoto({
        accessToken: token,
        resourceName: b.googleContact.resourceName,
      });
      const nowIso = new Date().toISOString();
      setBirthdays((prev) =>
        prev.map((item) =>
          item.id === b.id
            ? {
                ...item,
                googlePhotoUrl: undefined,
                googlePhotoDataUrl: undefined,
                googlePhotoDefault: true,
                photoPreference: item.customPhotoDataUrl ? 'custom' : 'initials',
                googleContact: item.googleContact
                  ? {
                      ...item.googleContact,
                      etag: remote.etag,
                      lastSyncedPhotoKey: 'default',
                      lastSyncedAt: nowIso,
                    }
                  : undefined,
                updatedAt: nowIso,
              }
            : item,
        ),
      );
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(`Removed Google Contact photo for ${b.name}.`, 'info');
    },
    [driveAccessTokenRef, handleConnectDrive, preferencesRef, setBirthdays, showToast],
  );

  const handleResolveConflict = useCallback(
    async (conflict: ContactSyncConflict, choice: 'keep-nepaayu' | 'use-google' | 'unlink') => {
      const currentBday = birthdaysRef.current.find((b) => b.id === conflict.birthdayId);
      if (!currentBday) {
        persistContactsConflicts((prev) => prev.filter((c) => c.id !== conflict.id));
        return;
      }
      const needsToken =
        (choice === 'keep-nepaayu' &&
          conflict.kind !== 'photo' &&
          conflict.kind !== 'missing-remote') ||
        (choice === 'use-google' && conflict.kind === 'missing-remote');
      const token = needsToken
        ? driveAccessTokenRef.current ?? (await handleConnectDrive())
        : driveAccessTokenRef.current;
      if (needsToken && !token) return;

      const resolved = await resolveContactConflictAction({
        accessToken: token,
        birthday: currentBday,
        conflict,
        choice,
        todayBs: nowKtmRef.current.bs,
        todayAd: nowKtmRef.current.ad,
      });
      setBirthdays((prev) => prev.map((b) => (b.id === resolved.id ? resolved : b)));
      persistContactsConflicts((prev) => prev.filter((c) => c.id !== conflict.id));
      triggerHapticSuccess(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(`Resolved conflict for ${conflict.contactName}.`);
    },
    [
      birthdaysRef,
      driveAccessTokenRef,
      handleConnectDrive,
      nowKtmRef,
      persistContactsConflicts,
      preferencesRef,
      setBirthdays,
      showToast,
    ],
  );

  const handleContactsImported = useCallback(
    ({
      nextBirthdays,
      importedCount,
      updatedCount,
    }: {
      nextBirthdays: Birthday[];
      importedCount: number;
      updatedCount: number;
    }) => {
      setBirthdays(nextBirthdays);
      const parts: string[] = [];
      if (importedCount > 0) parts.push(`${importedCount} imported`);
      if (updatedCount > 0) parts.push(`${updatedCount} linked/updated`);
      const summary =
        parts.length > 0 ? `Google Contacts: ${parts.join(', ')}.` : 'No new birthdays selected.';
      persistContactsSyncMeta((prev) => ({
        ...prev,
        lastSyncAt: new Date().toISOString(),
        lastSyncStatus: 'success',
        lastSyncError: null,
        lastSyncSummary: summary,
      }));
      triggerHapticSuccess(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(summary);
    },
    [persistContactsSyncMeta, preferencesRef, setBirthdays, showToast],
  );

  return {
    contactsSyncMeta,
    contactsConflicts,
    isSyncingContacts,
    persistContactsSyncMeta,
    clearContactsOnDisconnect,
    removeConflictsForBirthday,
    queueAutoPushBirthday,
    handleSyncContacts,
    handleUpdateContactsSyncMeta,
    handleUnlinkGoogleContact,
    handleSyncSingleContact,
    handleUploadPhotoToGoogle,
    handleDeletePhotoFromGoogle,
    handleResolveConflict,
    handleContactsImported,
  };
}
