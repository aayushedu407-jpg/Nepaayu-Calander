import type {
  AdDate,
  Birthday,
  BsBirthdayDateSnapshot,
  BsDate,
  ContactConflictStrategy,
  ContactSyncConflict,
  PhotoSyncOverwritePreference,
} from '../types/calendar';
import { adToBs, formatAdDateFull } from './bsCalendar';
import {
  convertGoogleAdBirthdayToBs,
  convertNepaayuBirthdayToGoogleAd,
  formatBsSnapshotLabel,
  formatGregorianBirthdayLabel,
  sameBsBirthdaySnapshot,
  sameGregorianBirthdayDate,
} from './contactBirthdays';
import {
  ContactsAuthExpiredError,
  ContactsPreconditionError,
  cacheGooglePhotoAsDataUrl,
  createGoogleContact,
  fetchGoogleContactsConnections,
  getGoogleContact,
  extractGoogleContactSummary,
  updateGoogleContactBirthdayAndDetails,
  type GoogleContactSummary,
} from './googleContactsApi';

function toBsSnapshot(b: Pick<Birthday, 'bsBirthYear' | 'bsMonth' | 'bsDay'>): BsBirthdayDateSnapshot {
  return {
    year: b.bsBirthYear ?? null,
    month: b.bsMonth,
    day: b.bsDay,
  };
}

function normalizeNameForMatch(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function findDuplicateBirthdayForGoogleContact(
  localBirthdays: Birthday[],
  contact: GoogleContactSummary,
  todayAd: AdDate,
): Birthday | null {
  const byResource = localBirthdays.find(
    (b) => b.googleContact?.resourceName === contact.resourceName,
  );
  if (byResource) return byResource;

  const targetName = normalizeNameForMatch(contact.name);
  if (!targetName) return null;

  if (contact.birthday) {
    const converted = convertGoogleAdBirthdayToBs(contact.birthday, todayAd);
    const byNameAndDate = localBirthdays.find((b) => {
      if (normalizeNameForMatch(b.name) !== targetName) return false;
      return b.bsMonth === converted.bsMonth && b.bsDay === converted.bsDay;
    });
    if (byNameAndDate) return byNameAndDate;
  }

  return (
    localBirthdays.find(
      (b) =>
        !b.googleContact &&
        normalizeNameForMatch(b.name) === targetName &&
        (!contact.phone || !b.phone || b.phone.replace(/\D/g, '') === contact.phone.replace(/\D/g, '')),
    ) ?? null
  );
}

export async function importGoogleContactsIntoBirthdays(params: {
  selectedContacts: GoogleContactSummary[];
  existingBirthdays: Birthday[];
  todayBs: BsDate;
  todayAd: AdDate;
  cachePhotos?: boolean;
}): Promise<{
  nextBirthdays: Birthday[];
  importedCount: number;
  updatedCount: number;
  skippedNoBirthdayCount: number;
}> {
  const {
    selectedContacts,
    existingBirthdays,
    todayBs,
    todayAd,
    cachePhotos = true,
  } = params;

  const nextList = existingBirthdays.map((b) => ({ ...b }));
  const nowIso = new Date().toISOString();
  let importedCount = 0;
  let updatedCount = 0;
  let skippedNoBirthdayCount = 0;

  for (const contact of selectedContacts) {
    const existingIdx = nextList.findIndex(
      (b) => b.googleContact?.resourceName === contact.resourceName,
    );

    const photoDataUrl =
      cachePhotos && !contact.photoDefault && contact.photoUrl
        ? await cacheGooglePhotoAsDataUrl(contact.photoUrl)
        : undefined;

    if (existingIdx >= 0) {
      const current = nextList[existingIdx];
      const converted = contact.birthday
        ? convertGoogleAdBirthdayToBs(contact.birthday, todayAd)
        : null;
      const keepOriginalBs = current.dateSource !== 'ad-imported';

      const updated: Birthday = {
        ...current,
        phone: current.phone || contact.phone,
        relationship: current.relationship || contact.relationship,
        googlePhotoUrl: !contact.photoDefault ? contact.photoUrl : undefined,
        googlePhotoDataUrl: !contact.photoDefault
          ? photoDataUrl ?? current.googlePhotoDataUrl
          : undefined,
        googlePhotoDefault: contact.photoDefault,
        photoPreference: current.photoPreference ?? (contact.photoDefault ? 'initials' : 'google'),
        ...(converted && !keepOriginalBs
          ? {
              bsBirthYear: converted.bsBirthYear,
              bsMonth: converted.bsMonth,
              bsDay: converted.bsDay,
              originalAdBirthdate: contact.birthday ?? undefined,
              bsConversionVerified: converted.verified,
              bsConversionNote: converted.note,
            }
          : {}),
        googleContact: {
          ...current.googleContact,
          resourceName: contact.resourceName,
          etag: contact.etag,
          lastSyncedAt: nowIso,
          lastSyncedName: current.name,
          lastSyncedNote: current.note,
          lastSyncedAdDate: contact.birthday,
          lastSyncedBsDate: toBsSnapshot(
            converted && !keepOriginalBs
              ? {
                  bsBirthYear: converted.bsBirthYear,
                  bsMonth: converted.bsMonth,
                  bsDay: converted.bsDay,
                }
              : current,
          ),
          lastSyncedPhotoKey: contact.photoKey,
          syncStatus: 'synced',
          lastError: undefined,
        },
        updatedAt: nowIso,
      };
      nextList[existingIdx] = updated;
      updatedCount += 1;
      continue;
    }

    // Check duplicate by name + date/phone before inserting
    const dup = findDuplicateBirthdayForGoogleContact(nextList, contact, todayAd);
    if (dup) {
      const dupIdx = nextList.findIndex((b) => b.id === dup.id);
      if (dupIdx >= 0) {
        const current = nextList[dupIdx];
        nextList[dupIdx] = {
          ...current,
          phone: current.phone || contact.phone,
          relationship: current.relationship || contact.relationship,
          googlePhotoUrl: !contact.photoDefault ? contact.photoUrl : undefined,
          googlePhotoDataUrl: !contact.photoDefault ? photoDataUrl : undefined,
          googlePhotoDefault: contact.photoDefault,
          photoPreference:
            current.photoPreference ??
            (current.customPhotoDataUrl ? 'custom' : contact.photoDefault ? 'initials' : 'google'),
          googleContact: {
            resourceName: contact.resourceName,
            etag: contact.etag,
            lastSyncedAt: nowIso,
            lastSyncedName: current.name,
            lastSyncedNote: current.note,
            lastSyncedAdDate: contact.birthday,
            lastSyncedBsDate: toBsSnapshot(current),
            lastSyncedPhotoKey: contact.photoKey,
            syncStatus: 'synced',
          },
          updatedAt: nowIso,
        };
        updatedCount += 1;
        continue;
      }
    }

    // Create new Birthday record from Google contact
    const converted = contact.birthday
      ? convertGoogleAdBirthdayToBs(contact.birthday, todayAd)
      : {
          bsBirthYear: null,
          bsMonth: todayBs.month,
          bsDay: todayBs.day,
          verified: false,
          note: 'No birthday saved in Google Contacts — set and verify the BS birthday.',
        };

    if (!contact.birthday) {
      skippedNoBirthdayCount += 1;
    }

    const newRecord: Birthday = {
      id: `gc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: contact.name,
      bsBirthYear: converted.bsBirthYear,
      bsMonth: converted.bsMonth,
      bsDay: converted.bsDay,
      note: contact.note,
      phone: contact.phone,
      relationship: contact.relationship,
      remindDaysBefore: 1,
      photoPreference: contact.photoDefault ? 'initials' : 'google',
      googlePhotoUrl: !contact.photoDefault ? contact.photoUrl : undefined,
      googlePhotoDataUrl: !contact.photoDefault ? photoDataUrl : undefined,
      googlePhotoDefault: contact.photoDefault,
      dateSource: 'ad-imported',
      originalAdBirthdate: contact.birthday ?? undefined,
      bsConversionVerified: converted.verified,
      bsConversionNote: converted.note,
      googleContact: {
        resourceName: contact.resourceName,
        etag: contact.etag,
        lastSyncedAt: nowIso,
        lastSyncedName: contact.name,
        lastSyncedNote: contact.note,
        lastSyncedAdDate: contact.birthday,
        lastSyncedBsDate: {
          year: converted.bsBirthYear,
          month: converted.bsMonth,
          day: converted.bsDay,
        },
        lastSyncedPhotoKey: contact.photoKey,
        syncStatus: contact.birthday ? 'synced' : 'missing-birthday',
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    nextList.push(newRecord);
    importedCount += 1;
  }

  return {
    nextBirthdays: nextList,
    importedCount,
    updatedCount,
    skippedNoBirthdayCount,
  };
}

export interface TwoWaySyncResult {
  birthdays: Birthday[];
  conflicts: ContactSyncConflict[];
  nextSyncToken: string | null;
  availableUnlinkedBirthdays: GoogleContactSummary[];
  stats: {
    pulledUpdates: number;
    pushedUpdates: number;
    photosRefreshed: number;
    conflictsDetected: number;
    errorsCount: number;
  };
  errors: string[];
  summaryMessage: string;
}

function buildBirthdayConflict(params: {
  birthday: Birthday;
  remote: GoogleContactSummary;
  todayAd: AdDate;
  nowIso: string;
}): ContactSyncConflict {
  const { birthday, remote, todayAd, nowIso } = params;
  const converted = remote.birthday ? convertGoogleAdBirthdayToBs(remote.birthday, todayAd) : null;
  return {
    id: `conflict::bday::${birthday.id}`,
    birthdayId: birthday.id,
    resourceName: remote.resourceName,
    contactName: birthday.name,
    kind: remote.birthday ? 'birthday' : 'missing-remote-birthday',
    detectedAt: nowIso,
    nepaayuSummary: formatBsSnapshotLabel(toBsSnapshot(birthday)),
    googleSummary: remote.birthday
      ? formatGregorianBirthdayLabel(remote.birthday)
      : 'Birthday removed in Google Contacts',
    nepaayuBsDate: toBsSnapshot(birthday),
    googleAdDate: remote.birthday,
    googleBsConverted: converted,
    googlePhotoUrl: remote.photoUrl,
    googlePhotoDefault: remote.photoDefault,
    googleEtag: remote.etag,
    googleName: remote.name,
    googlePhone: remote.phone,
  };
}

export async function runTwoWayContactsSync(params: {
  accessToken: string;
  birthdays: Birthday[];
  existingConflicts: ContactSyncConflict[];
  syncToken: string | null;
  conflictStrategy: ContactConflictStrategy;
  photoOverwritePreference: PhotoSyncOverwritePreference;
  todayBs: BsDate;
  todayAd: AdDate;
  forceFullFetch?: boolean;
}): Promise<TwoWaySyncResult> {
  const {
    accessToken,
    birthdays,
    existingConflicts,
    syncToken,
    conflictStrategy,
    photoOverwritePreference,
    todayBs,
    todayAd,
    forceFullFetch = false,
  } = params;

  const { contacts, nextSyncToken, isIncremental } = await fetchGoogleContactsConnections({
    accessToken,
    syncToken: forceFullFetch ? null : syncToken,
  });

  const remoteMap = new Map<string, GoogleContactSummary>();
  for (const c of contacts) {
    remoteMap.set(c.resourceName, c);
  }

  const nowIso = new Date().toISOString();
  const nextBirthdays: Birthday[] = [];
  const nextConflictsMap = new Map<string, ContactSyncConflict>();
  for (const c of existingConflicts) {
    // Keep existing photo conflicts unless updated cleanly below
    nextConflictsMap.set(c.id, c);
  }

  const errors: string[] = [];
  const seenResources = new Set<string>();
  let pulledUpdates = 0;
  let pushedUpdates = 0;
  let photosRefreshed = 0;

  // Deduplicate linked resourceNames first (preserve record with freshest update)
  for (const rawBday of birthdays) {
    const resName = rawBday.googleContact?.resourceName;
    if (resName) {
      if (seenResources.has(resName)) {
        continue;
      }
      seenResources.add(resName);
    }
    nextBirthdays.push({ ...rawBday });
  }

  // Sequential loop so mutations never run concurrently against the same Google account
  for (let i = 0; i < nextBirthdays.length; i++) {
    const bday = nextBirthdays[i];
    const link = bday.googleContact;
    if (!link?.resourceName) continue;

    let remote = remoteMap.get(link.resourceName);

    // On full fetch (isIncremental === false), absence from connections means contact was deleted/unlisted.
    // Confirm via single GET if not present during incremental/full to avoid false-positive deletion on partial syncs.
    if (!remote && !isIncremental) {
      nextBirthdays[i] = {
        ...bday,
        googleContact: {
          ...link,
          syncStatus: 'missing-remote',
          lastError: 'Contact was not found in Google Contacts.',
        },
      };
      nextConflictsMap.set(`conflict::missing::${bday.id}`, {
        id: `conflict::missing::${bday.id}`,
        birthdayId: bday.id,
        resourceName: link.resourceName,
        contactName: bday.name,
        kind: 'missing-remote',
        detectedAt: nowIso,
        nepaayuSummary: `${bday.name} · ${formatBsSnapshotLabel(toBsSnapshot(bday))}`,
        googleSummary: 'Contact deleted or removed in Google Contacts',
        nepaayuBsDate: toBsSnapshot(bday),
      });
      continue;
    }

    if (!remote) {
      // No delta returned in incremental sync, check if local pending-push needs uploading
      if (link.syncStatus === 'pending-push') {
        try {
          const freshRemotePerson = await getGoogleContact(accessToken, link.resourceName);
          const freshSummary = extractGoogleContactSummary(freshRemotePerson);
          if (freshSummary) {
            remote = freshSummary;
          }
        } catch (err) {
          if (err instanceof ContactsAuthExpiredError) throw err;
          errors.push(`${bday.name}: ${err instanceof Error ? err.message : 'Unable to check contact.'}`);
          continue;
        }
      } else {
        continue;
      }
    }

    if (!remote) continue;

    if (remote.deleted) {
      nextBirthdays[i] = {
        ...bday,
        googleContact: {
          ...link,
          syncStatus: 'missing-remote',
          lastError: 'Contact was deleted in Google Contacts.',
        },
      };
      nextConflictsMap.set(`conflict::missing::${bday.id}`, {
        id: `conflict::missing::${bday.id}`,
        birthdayId: bday.id,
        resourceName: link.resourceName,
        contactName: bday.name,
        kind: 'missing-remote',
        detectedAt: nowIso,
        nepaayuSummary: `${bday.name} · ${formatBsSnapshotLabel(toBsSnapshot(bday))}`,
        googleSummary: 'Contact deleted in Google Contacts',
        nepaayuBsDate: toBsSnapshot(bday),
      });
      continue;
    }

    // Clear missing-remote conflict if contact reappeared
    nextConflictsMap.delete(`conflict::missing::${bday.id}`);

    let updated = { ...bday };
    let nextLink = { ...link };

    // 1. Photo synchronization (with overwrite guard)
    const remoteHasCustomPhoto = Boolean(!remote.photoDefault && remote.photoUrl);
    if (remoteHasCustomPhoto && remote.photoKey !== link.lastSyncedPhotoKey) {
      const hasCustomLocal =
        updated.photoPreference === 'custom' && Boolean(updated.customPhotoDataUrl);
      if (hasCustomLocal) {
        if (photoOverwritePreference === 'prefer-google') {
          const cached = await cacheGooglePhotoAsDataUrl(remote.photoUrl);
          updated.googlePhotoUrl = remote.photoUrl;
          updated.googlePhotoDataUrl = cached ?? updated.googlePhotoDataUrl;
          updated.googlePhotoDefault = false;
          updated.photoPreference = 'google';
          nextLink.lastSyncedPhotoKey = remote.photoKey;
          photosRefreshed += 1;
        } else if (photoOverwritePreference === 'prefer-custom') {
          updated.googlePhotoUrl = remote.photoUrl;
          updated.googlePhotoDefault = false;
          nextLink.lastSyncedPhotoKey = remote.photoKey;
        } else {
          nextConflictsMap.set(`conflict::photo::${bday.id}`, {
            id: `conflict::photo::${bday.id}`,
            birthdayId: bday.id,
            resourceName: remote.resourceName,
            contactName: updated.name,
            kind: 'photo',
            detectedAt: nowIso,
            nepaayuSummary: 'Custom local photo in Nepaayu',
            googleSummary: 'Updated profile photo in Google Contacts',
            nepaayuPhotoUrl: updated.customPhotoDataUrl,
            googlePhotoUrl: remote.photoUrl,
            googlePhotoDefault: remote.photoDefault,
          });
        }
      } else {
        const cached = await cacheGooglePhotoAsDataUrl(remote.photoUrl);
        updated.googlePhotoUrl = remote.photoUrl;
        updated.googlePhotoDataUrl = cached ?? updated.googlePhotoDataUrl;
        updated.googlePhotoDefault = false;
        if (!updated.photoPreference || updated.photoPreference === 'initials') {
          updated.photoPreference = 'google';
        }
        nextLink.lastSyncedPhotoKey = remote.photoKey;
        photosRefreshed += 1;
      }
    } else if (remote.photoDefault && link.lastSyncedPhotoKey !== 'default') {
      updated.googlePhotoUrl = undefined;
      updated.googlePhotoDataUrl = undefined;
      updated.googlePhotoDefault = true;
      if (updated.photoPreference === 'google') {
        updated.photoPreference = updated.customPhotoDataUrl ? 'custom' : 'initials';
      }
      nextLink.lastSyncedPhotoKey = 'default';
    }

    // 2. Phone & relationship enrichment
    if (remote.phone && (!updated.phone || (link.lastSyncedName && updated.phone !== remote.phone && link.syncStatus !== 'pending-push'))) {
      updated.phone = remote.phone;
    }
    if (remote.relationship && !updated.relationship) {
      updated.relationship = remote.relationship;
    }

    // 3. Birthday two-way diff & BS source-of-truth protection
    const currentBs = toBsSnapshot(updated);
    const localBirthdayChanged =
      link.syncStatus === 'pending-push' ||
      (link.lastSyncedBsDate ? !sameBsBirthdaySnapshot(currentBs, link.lastSyncedBsDate) : false);
    const localDetailsChanged =
      link.syncStatus === 'pending-push' ||
      (link.lastSyncedName !== undefined && link.lastSyncedName !== updated.name) ||
      (link.lastSyncedNote !== undefined && (link.lastSyncedNote ?? '') !== (updated.note ?? ''));
    const remoteBirthdayChanged = !sameGregorianBirthdayDate(remote.birthday, link.lastSyncedAdDate);

    // Handle missing remote birthday cleanly
    if (remote.birthday === null) {
      if (localBirthdayChanged || conflictStrategy === 'prefer-nepaayu') {
        try {
          const adToPush = convertNepaayuBirthdayToGoogleAd(updated, todayBs, todayAd);
          const pushed = await updateGoogleContactBirthdayAndDetails({
            accessToken,
            resourceName: remote.resourceName,
            name: updated.name,
            birthday: adToPush,
            phone: updated.phone,
            note: updated.note,
          });
          nextLink = {
            ...nextLink,
            etag: pushed.etag,
            lastSyncedAt: nowIso,
            lastSyncedName: updated.name,
            lastSyncedNote: updated.note,
            lastSyncedAdDate: pushed.birthday,
            lastSyncedBsDate: toBsSnapshot(updated),
            syncStatus: 'synced',
            lastError: undefined,
          };
          nextConflictsMap.delete(`conflict::bday::${updated.id}`);
          pushedUpdates += 1;
        } catch (err) {
          if (err instanceof ContactsAuthExpiredError) throw err;
          const msg = err instanceof Error ? err.message : 'Failed to update Google Contact.';
          errors.push(`${updated.name}: ${msg}`);
          nextLink = { ...nextLink, syncStatus: 'error', lastError: msg };
        }
      } else if (link.lastSyncedAdDate) {
        nextLink = {
          ...nextLink,
          etag: remote.etag,
          syncStatus: 'missing-birthday',
          lastError: 'Birthday was removed in Google Contacts.',
        };
        nextConflictsMap.set(
          `conflict::bday::${updated.id}`,
          buildBirthdayConflict({ birthday: updated, remote, todayAd, nowIso }),
        );
      } else {
        nextLink = {
          ...nextLink,
          etag: remote.etag,
          lastSyncedAt: nowIso,
          syncStatus: 'synced',
        };
      }

      nextBirthdays[i] = { ...updated, googleContact: nextLink, updatedAt: nowIso };
      continue;
    }

    // Remote has a valid birthday
    if (!localBirthdayChanged && !remoteBirthdayChanged && !localDetailsChanged) {
      nextLink = {
        ...nextLink,
        etag: remote.etag,
        lastSyncedAt: nowIso,
        syncStatus: 'synced',
        lastError: undefined,
      };
      nextBirthdays[i] = { ...updated, googleContact: nextLink };
      continue;
    }

    const shouldPushLocalOnly =
      (localBirthdayChanged || localDetailsChanged) && !remoteBirthdayChanged;
    const shouldPullRemoteOnly =
      !localBirthdayChanged && remoteBirthdayChanged;

    if (shouldPushLocalOnly) {
      try {
        const adToPush = convertNepaayuBirthdayToGoogleAd(updated, todayBs, todayAd);
        const pushed = await updateGoogleContactBirthdayAndDetails({
          accessToken,
          resourceName: remote.resourceName,
          name: updated.name,
          birthday: adToPush,
          phone: updated.phone,
          note: updated.note,
        });
        nextLink = {
          ...nextLink,
          etag: pushed.etag,
          lastSyncedAt: nowIso,
          lastSyncedName: updated.name,
          lastSyncedNote: updated.note,
          lastSyncedAdDate: pushed.birthday,
          lastSyncedBsDate: toBsSnapshot(updated),
          syncStatus: 'synced',
          lastError: undefined,
        };
        nextConflictsMap.delete(`conflict::bday::${updated.id}`);
        pushedUpdates += 1;
      } catch (err) {
        if (err instanceof ContactsAuthExpiredError) throw err;
        if (err instanceof ContactsPreconditionError) {
          nextLink = { ...nextLink, syncStatus: 'conflict', lastError: err.message };
          nextConflictsMap.set(
            `conflict::bday::${updated.id}`,
            buildBirthdayConflict({ birthday: updated, remote, todayAd, nowIso }),
          );
        } else {
          const msg = err instanceof Error ? err.message : 'Failed to push birthday to Google Contacts.';
          errors.push(`${updated.name}: ${msg}`);
          nextLink = { ...nextLink, syncStatus: 'error', lastError: msg };
        }
      }
    } else if (shouldPullRemoteOnly) {
      const isNativeBs = updated.dateSource !== 'ad-imported';
      if (isNativeBs && conflictStrategy !== 'prefer-google') {
        if (conflictStrategy === 'prefer-nepaayu') {
          try {
            const adToPush = convertNepaayuBirthdayToGoogleAd(updated, todayBs, todayAd);
            const pushed = await updateGoogleContactBirthdayAndDetails({
              accessToken,
              resourceName: remote.resourceName,
              birthday: adToPush,
            });
            nextLink = {
              ...nextLink,
              etag: pushed.etag,
              lastSyncedAt: nowIso,
              lastSyncedAdDate: pushed.birthday,
              lastSyncedBsDate: toBsSnapshot(updated),
              syncStatus: 'synced',
              lastError: undefined,
            };
            pushedUpdates += 1;
          } catch (err) {
            if (err instanceof ContactsAuthExpiredError) throw err;
            const msg = err instanceof Error ? err.message : 'Failed to keep Nepaayu date on Google.';
            errors.push(`${updated.name}: ${msg}`);
            nextLink = { ...nextLink, syncStatus: 'error', lastError: msg };
          }
        } else {
          // Protect BS source-of-truth with conflict dialog
          nextLink = {
            ...nextLink,
            etag: remote.etag,
            syncStatus: 'conflict',
          };
          nextConflictsMap.set(
            `conflict::bday::${updated.id}`,
            buildBirthdayConflict({ birthday: updated, remote, todayAd, nowIso }),
          );
        }
      } else {
        const converted = convertGoogleAdBirthdayToBs(remote.birthday, todayAd);
        updated = {
          ...updated,
          name: remote.name || updated.name,
          bsBirthYear: converted.bsBirthYear,
          bsMonth: converted.bsMonth,
          bsDay: converted.bsDay,
          originalAdBirthdate: remote.birthday,
          bsConversionVerified: converted.verified,
          bsConversionNote: converted.note,
          dateSource: 'ad-imported',
          updatedAt: nowIso,
        };
        nextLink = {
          ...nextLink,
          etag: remote.etag,
          lastSyncedAt: nowIso,
          lastSyncedName: updated.name,
          lastSyncedNote: updated.note,
          lastSyncedAdDate: remote.birthday,
          lastSyncedBsDate: toBsSnapshot(updated),
          syncStatus: 'synced',
          lastError: undefined,
        };
        nextConflictsMap.delete(`conflict::bday::${updated.id}`);
        pulledUpdates += 1;
      }
    } else {
      // Both local & remote changed -> handle according to conflictStrategy
      if (conflictStrategy === 'prefer-nepaayu') {
        try {
          const adToPush = convertNepaayuBirthdayToGoogleAd(updated, todayBs, todayAd);
          const pushed = await updateGoogleContactBirthdayAndDetails({
            accessToken,
            resourceName: remote.resourceName,
            name: updated.name,
            birthday: adToPush,
            phone: updated.phone,
            note: updated.note,
          });
          nextLink = {
            ...nextLink,
            etag: pushed.etag,
            lastSyncedAt: nowIso,
            lastSyncedName: updated.name,
            lastSyncedNote: updated.note,
            lastSyncedAdDate: pushed.birthday,
            lastSyncedBsDate: toBsSnapshot(updated),
            syncStatus: 'synced',
            lastError: undefined,
          };
          nextConflictsMap.delete(`conflict::bday::${updated.id}`);
          pushedUpdates += 1;
        } catch (err) {
          if (err instanceof ContactsAuthExpiredError) throw err;
          const msg = err instanceof Error ? err.message : 'Failed to push birthday.';
          errors.push(`${updated.name}: ${msg}`);
          nextLink = { ...nextLink, syncStatus: 'error', lastError: msg };
        }
      } else if (conflictStrategy === 'prefer-google') {
        const converted = convertGoogleAdBirthdayToBs(remote.birthday, todayAd);
        updated = {
          ...updated,
          name: remote.name || updated.name,
          bsBirthYear: converted.bsBirthYear,
          bsMonth: converted.bsMonth,
          bsDay: converted.bsDay,
          originalAdBirthdate: remote.birthday,
          bsConversionVerified: converted.verified,
          bsConversionNote: converted.note,
          dateSource: 'ad-imported',
          updatedAt: nowIso,
        };
        nextLink = {
          ...nextLink,
          etag: remote.etag,
          lastSyncedAt: nowIso,
          lastSyncedName: updated.name,
          lastSyncedNote: updated.note,
          lastSyncedAdDate: remote.birthday,
          lastSyncedBsDate: toBsSnapshot(updated),
          syncStatus: 'synced',
          lastError: undefined,
        };
        nextConflictsMap.delete(`conflict::bday::${updated.id}`);
        pulledUpdates += 1;
      } else {
        nextLink = {
          ...nextLink,
          etag: remote.etag,
          syncStatus: 'conflict',
        };
        nextConflictsMap.set(
          `conflict::bday::${updated.id}`,
          buildBirthdayConflict({ birthday: updated, remote, todayAd, nowIso }),
        );
      }
    }

    nextBirthdays[i] = {
      ...updated,
      googleContact: nextLink,
      updatedAt: nowIso,
    };
  }

  const linkedResources = new Set(
    nextBirthdays.map((b) => b.googleContact?.resourceName).filter(Boolean) as string[],
  );
  const availableUnlinkedBirthdays = contacts.filter(
    (c) => !c.deleted && c.birthday !== null && !linkedResources.has(c.resourceName),
  );

  // Drop conflicts whose birthdayId no longer exists
  const activeBirthdayIds = new Set(nextBirthdays.map((b) => b.id));
  const conflicts = Array.from(nextConflictsMap.values()).filter((c) =>
    activeBirthdayIds.has(c.birthdayId),
  );

  const parts: string[] = [];
  if (pulledUpdates > 0) parts.push(`${pulledUpdates} updated from Google`);
  if (pushedUpdates > 0) parts.push(`${pushedUpdates} pushed to Google`);
  if (photosRefreshed > 0) parts.push(`${photosRefreshed} photo${photosRefreshed === 1 ? '' : 's'} refreshed`);
  if (conflicts.length > 0) parts.push(`${conflicts.length} conflict${conflicts.length === 1 ? '' : 's'} need review`);
  if (parts.length === 0) {
    parts.push(
      availableUnlinkedBirthdays.length > 0
        ? `Up to date · ${availableUnlinkedBirthdays.length} Google birthday${availableUnlinkedBirthdays.length === 1 ? '' : 's'} ready to import`
        : 'All linked contacts are up to date',
    );
  }

  return {
    birthdays: nextBirthdays,
    conflicts,
    nextSyncToken: nextSyncToken ?? syncToken,
    availableUnlinkedBirthdays,
    stats: {
      pulledUpdates,
      pushedUpdates,
      photosRefreshed,
      conflictsDetected: conflicts.length,
      errorsCount: errors.length,
    },
    errors,
    summaryMessage: parts.join(' · '),
  };
}

export async function exportBirthdayAsNewGoogleContact(params: {
  accessToken: string;
  birthday: Birthday;
  todayBs: BsDate;
  todayAd: AdDate;
}): Promise<Birthday> {
  const { accessToken, birthday, todayBs, todayAd } = params;
  const adDate = convertNepaayuBirthdayToGoogleAd(birthday, todayBs, todayAd);
  const created = await createGoogleContact({
    accessToken,
    name: birthday.name,
    birthday: adDate,
    phone: birthday.phone,
    note: birthday.note,
  });
  const nowIso = new Date().toISOString();
  return {
    ...birthday,
    googlePhotoUrl: !created.photoDefault ? created.photoUrl : birthday.googlePhotoUrl,
    googlePhotoDefault: created.photoDefault,
    googleContact: {
      resourceName: created.resourceName,
      etag: created.etag,
      lastSyncedAt: nowIso,
      lastSyncedName: birthday.name,
      lastSyncedNote: birthday.note,
      lastSyncedAdDate: created.birthday,
      lastSyncedBsDate: toBsSnapshot(birthday),
      lastSyncedPhotoKey: created.photoKey,
      syncStatus: 'synced',
      lastError: undefined,
    },
    updatedAt: nowIso,
  };
}

export async function linkBirthdayToExistingGoogleContact(params: {
  accessToken: string;
  birthday: Birthday;
  contact: GoogleContactSummary;
  direction: 'push-nepaayu' | 'use-google' | 'link-keep-nepaayu';
  todayBs: BsDate;
  todayAd: AdDate;
}): Promise<Birthday> {
  const { accessToken, birthday, contact, direction, todayBs, todayAd } = params;
  const nowIso = new Date().toISOString();
  const cachedPhoto =
    !contact.photoDefault && contact.photoUrl
      ? await cacheGooglePhotoAsDataUrl(contact.photoUrl)
      : undefined;

  if (direction === 'push-nepaayu') {
    const adToPush = convertNepaayuBirthdayToGoogleAd(birthday, todayBs, todayAd);
    const updatedRemote = await updateGoogleContactBirthdayAndDetails({
      accessToken,
      resourceName: contact.resourceName,
      name: birthday.name,
      birthday: adToPush,
      phone: birthday.phone || contact.phone,
      note: birthday.note ?? contact.note,
    });
    return {
      ...birthday,
      phone: birthday.phone || updatedRemote.phone,
      relationship: birthday.relationship || updatedRemote.relationship,
      googlePhotoUrl: !updatedRemote.photoDefault ? updatedRemote.photoUrl : undefined,
      googlePhotoDataUrl: cachedPhoto ?? birthday.googlePhotoDataUrl,
      googlePhotoDefault: updatedRemote.photoDefault,
      photoPreference:
        birthday.photoPreference ??
        (birthday.customPhotoDataUrl ? 'custom' : updatedRemote.photoDefault ? 'initials' : 'google'),
      googleContact: {
        resourceName: updatedRemote.resourceName,
        etag: updatedRemote.etag,
        lastSyncedAt: nowIso,
        lastSyncedName: birthday.name,
        lastSyncedNote: birthday.note,
        lastSyncedAdDate: updatedRemote.birthday,
        lastSyncedBsDate: toBsSnapshot(birthday),
        lastSyncedPhotoKey: updatedRemote.photoKey,
        syncStatus: 'synced',
      },
      updatedAt: nowIso,
    };
  }

  if (direction === 'use-google' && contact.birthday) {
    const converted = convertGoogleAdBirthdayToBs(contact.birthday, todayAd);
    return {
      ...birthday,
      bsBirthYear: converted.bsBirthYear,
      bsMonth: converted.bsMonth,
      bsDay: converted.bsDay,
      phone: birthday.phone || contact.phone,
      relationship: birthday.relationship || contact.relationship,
      dateSource: 'ad-imported',
      originalAdBirthdate: contact.birthday,
      bsConversionVerified: converted.verified,
      bsConversionNote: converted.note,
      googlePhotoUrl: !contact.photoDefault ? contact.photoUrl : undefined,
      googlePhotoDataUrl: cachedPhoto ?? birthday.googlePhotoDataUrl,
      googlePhotoDefault: contact.photoDefault,
      photoPreference:
        birthday.photoPreference ??
        (birthday.customPhotoDataUrl ? 'custom' : contact.photoDefault ? 'initials' : 'google'),
      googleContact: {
        resourceName: contact.resourceName,
        etag: contact.etag,
        lastSyncedAt: nowIso,
        lastSyncedName: birthday.name,
        lastSyncedNote: birthday.note,
        lastSyncedAdDate: contact.birthday,
        lastSyncedBsDate: {
          year: converted.bsBirthYear,
          month: converted.bsMonth,
          day: converted.bsDay,
        },
        lastSyncedPhotoKey: contact.photoKey,
        syncStatus: 'synced',
      },
      updatedAt: nowIso,
    };
  }

  // link-keep-nepaayu
  return {
    ...birthday,
    phone: birthday.phone || contact.phone,
    relationship: birthday.relationship || contact.relationship,
    googlePhotoUrl: !contact.photoDefault ? contact.photoUrl : undefined,
    googlePhotoDataUrl: cachedPhoto ?? birthday.googlePhotoDataUrl,
    googlePhotoDefault: contact.photoDefault,
    photoPreference:
      birthday.photoPreference ??
      (birthday.customPhotoDataUrl ? 'custom' : contact.photoDefault ? 'initials' : 'google'),
    googleContact: {
      resourceName: contact.resourceName,
      etag: contact.etag,
      lastSyncedAt: nowIso,
      lastSyncedName: birthday.name,
      lastSyncedNote: birthday.note,
      lastSyncedAdDate: contact.birthday,
      lastSyncedBsDate: toBsSnapshot(birthday),
      lastSyncedPhotoKey: contact.photoKey,
      syncStatus:
        contact.birthday === null ? 'pending-push' : 'synced',
    },
    updatedAt: nowIso,
  };
}

export async function pushSingleBirthdayToGoogle(params: {
  accessToken: string;
  birthday: Birthday;
  todayBs: BsDate;
  todayAd: AdDate;
}): Promise<Birthday> {
  const { accessToken, birthday, todayBs, todayAd } = params;
  if (!birthday.googleContact?.resourceName) {
    throw new Error('This birthday is not linked to a Google Contact yet.');
  }
  const adToPush = convertNepaayuBirthdayToGoogleAd(birthday, todayBs, todayAd);
  const pushed = await updateGoogleContactBirthdayAndDetails({
    accessToken,
    resourceName: birthday.googleContact.resourceName,
    name: birthday.name,
    birthday: adToPush,
    phone: birthday.phone,
    note: birthday.note,
  });
  const nowIso = new Date().toISOString();
  return {
    ...birthday,
    googleContact: {
      ...birthday.googleContact,
      etag: pushed.etag,
      lastSyncedAt: nowIso,
      lastSyncedName: birthday.name,
      lastSyncedNote: birthday.note,
      lastSyncedAdDate: pushed.birthday,
      lastSyncedBsDate: toBsSnapshot(birthday),
      syncStatus: 'synced',
      lastError: undefined,
    },
    updatedAt: nowIso,
  };
}

export async function resolveContactConflictAction(params: {
  accessToken: string | null;
  birthday: Birthday;
  conflict: ContactSyncConflict;
  choice: 'keep-nepaayu' | 'use-google' | 'unlink';
  todayBs: BsDate;
  todayAd: AdDate;
}): Promise<Birthday> {
  const { accessToken, birthday, conflict, choice, todayBs, todayAd } = params;
  const nowIso = new Date().toISOString();

  if (choice === 'unlink') {
    const next = { ...birthday, updatedAt: nowIso };
    delete next.googleContact;
    return next;
  }

  if (conflict.kind === 'photo') {
    if (choice === 'use-google') {
      const cached = conflict.googlePhotoUrl
        ? await cacheGooglePhotoAsDataUrl(conflict.googlePhotoUrl)
        : undefined;
      return {
        ...birthday,
        googlePhotoUrl: conflict.googlePhotoUrl,
        googlePhotoDataUrl: cached ?? birthday.googlePhotoDataUrl,
        googlePhotoDefault: conflict.googlePhotoDefault ?? false,
        photoPreference: 'google',
        googleContact: birthday.googleContact
          ? {
              ...birthday.googleContact,
              lastSyncedPhotoKey: conflict.googlePhotoUrl ?? 'default',
              lastSyncedAt: nowIso,
              syncStatus: 'synced',
            }
          : undefined,
        updatedAt: nowIso,
      };
    }
    return {
      ...birthday,
      photoPreference: 'custom',
      googleContact: birthday.googleContact
        ? {
            ...birthday.googleContact,
            lastSyncedPhotoKey: conflict.googlePhotoUrl ?? birthday.googleContact.lastSyncedPhotoKey,
            lastSyncedAt: nowIso,
            syncStatus: 'synced',
          }
        : undefined,
      updatedAt: nowIso,
    };
  }

  if (conflict.kind === 'missing-remote') {
    if (choice === 'keep-nepaayu') {
      const next = { ...birthday, updatedAt: nowIso };
      delete next.googleContact;
      return next;
    }
    if (!accessToken) {
      throw new Error('Reconnect Google Account to re-create this contact in Google Contacts.');
    }
    return await exportBirthdayAsNewGoogleContact({
      accessToken,
      birthday,
      todayBs,
      todayAd,
    });
  }

  // birthday or missing-remote-birthday conflict
  if (choice === 'use-google') {
    if (!conflict.googleAdDate) {
      const next = { ...birthday, updatedAt: nowIso };
      delete next.googleContact;
      return next;
    }
    const converted = convertGoogleAdBirthdayToBs(conflict.googleAdDate, todayAd);
    return {
      ...birthday,
      bsBirthYear: converted.bsBirthYear,
      bsMonth: converted.bsMonth,
      bsDay: converted.bsDay,
      dateSource: 'ad-imported',
      originalAdBirthdate: conflict.googleAdDate,
      bsConversionVerified: converted.verified,
      bsConversionNote: converted.note,
      googleContact: birthday.googleContact
        ? {
            ...birthday.googleContact,
            etag: conflict.googleEtag ?? birthday.googleContact.etag,
            lastSyncedAt: nowIso,
            lastSyncedAdDate: conflict.googleAdDate,
            lastSyncedBsDate: {
              year: converted.bsBirthYear,
              month: converted.bsMonth,
              day: converted.bsDay,
            },
            syncStatus: 'synced',
            lastError: undefined,
          }
        : undefined,
      updatedAt: nowIso,
    };
  }

  // keep-nepaayu -> push Nepaayu BS date back to Google
  if (!accessToken) {
    throw new Error('Connect Google Account to push this birthday to Google Contacts.');
  }
  return await pushSingleBirthdayToGoogle({
    accessToken,
    birthday,
    todayBs,
    todayAd,
  });
}

export function clearGoogleLinksPreservingBirthdays(birthdays: Birthday[]): Birthday[] {
  return birthdays.map((b) => {
    if (!b.googleContact && !b.googlePhotoUrl && !b.googlePhotoDataUrl) return b;
    const next: Birthday = {
      ...b,
      googlePhotoUrl: undefined,
      googlePhotoDataUrl: undefined,
      googlePhotoDefault: undefined,
      photoPreference:
        b.photoPreference === 'google'
          ? b.customPhotoDataUrl
            ? 'custom'
            : 'initials'
          : b.photoPreference,
    };
    delete next.googleContact;
    return next;
  });
}

export function formatBsDateFromAdForPreview(ad: AdDate | null | undefined): string {
  if (!ad) return '—';
  try {
    const bs = adToBs(ad);
    return `${formatBsSnapshotLabel(bs)} (${formatAdDateFull(ad)})`;
  } catch {
    return formatAdDateFull(ad);
  }
}
