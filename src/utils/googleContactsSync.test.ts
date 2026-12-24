import assert from 'node:assert/strict';
import test from 'node:test';
import type { Birthday, ContactSyncConflict } from '../types/calendar';
import { adToBs, bsToAd } from './bsCalendar';
import {
  buildGoogleContactWebUrl,
  buildSmsHref,
  buildTelHref,
  convertGoogleAdBirthdayToBs,
  convertNepaayuBirthdayToGoogleAd,
  formatGregorianBirthdayLabel,
  isValidGregorianBirthdayDate,
  resolveBirthdayPhotoUrl,
} from './contactBirthdays';
import {
  clearGoogleLinksPreservingBirthdays,
  exportBirthdayAsNewGoogleContact,
  findDuplicateBirthdayForGoogleContact,
  importGoogleContactsIntoBirthdays,
  linkBirthdayToExistingGoogleContact,
  resolveContactConflictAction,
  runTwoWayContactsSync,
} from './googleContactsSync';
import { BACKUP_VERSION, DEFAULT_PREFERENCES, createStructuredBackupPayload, isValidBirthdayRecord, parseBackupJson } from './storage';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('Gregorian AD <-> Bikram Sambat conversion preserves accuracy and flags yearless / leap-day / out-of-range dates safely', () => {
  const todayAd = { year: 2026, month: 6, day: 15 };

  // 1. Exact AD year within supported 1970-2100 BS range
  const exactAd = bsToAd({ year: 2055, month: 9, day: 12 });
  const convertedExact = convertGoogleAdBirthdayToBs(
    { year: exactAd.year, month: exactAd.month, day: exactAd.day },
    todayAd,
  );
  assert.equal(convertedExact.bsBirthYear, 2055);
  assert.equal(convertedExact.bsMonth, 9);
  assert.equal(convertedExact.bsDay, 12);
  assert.equal(convertedExact.verified, true);

  // 2. Yearless birthday from Google Contacts -> preserves unknown year (never fabricates age)
  const yearless = convertGoogleAdBirthdayToBs({ year: null, month: 8, day: 5 }, todayAd);
  assert.equal(yearless.bsBirthYear, null);
  assert.equal(yearless.verified, false);
  assert.ok(yearless.note && yearless.note.toLowerCase().includes('year'));

  // 3. Feb 29 leap-day without reliable year -> safe & flagged for review
  const leapYearless = convertGoogleAdBirthdayToBs({ year: null, month: 2, day: 29 }, todayAd);
  assert.equal(leapYearless.bsBirthYear, null);
  assert.equal(leapYearless.verified, false);
  assert.equal(isValidGregorianBirthdayDate({ year: null, month: 2, day: 29 }), true);
  assert.equal(isValidGregorianBirthdayDate({ year: 2025, month: 2, day: 29 }), false);

  // 4. Out-of-range AD year (e.g. 1905) -> does not fabricate BS birth year
  const ancient = convertGoogleAdBirthdayToBs({ year: 1905, month: 5, day: 10 }, todayAd);
  assert.equal(ancient.bsBirthYear, null);
  assert.equal(ancient.verified, false);

  // 5. Nepaayu -> Google conversion respects known vs unknown BS birth year
  const knownLocal: Birthday = {
    id: 'b-known',
    name: 'Aayush',
    bsBirthYear: 2055,
    bsMonth: 9,
    bsDay: 12,
    remindDaysBefore: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const pushedKnown = convertNepaayuBirthdayToGoogleAd(
    knownLocal,
    adToBs(todayAd),
    todayAd,
  );
  assert.deepEqual(pushedKnown, exactAd);

  const unknownLocal: Birthday = {
    ...knownLocal,
    id: 'b-unknown',
    bsBirthYear: null,
  };
  const pushedUnknown = convertNepaayuBirthdayToGoogleAd(
    unknownLocal,
    adToBs(todayAd),
    todayAd,
  );
  assert.equal(pushedUnknown.year, null);
  assert.ok(pushedUnknown.month >= 1 && pushedUnknown.month <= 12);
  assert.equal(formatGregorianBirthdayLabel({ year: null, month: 1, day: 15 }), 'January 15 (year unknown)');
});

test('Safe dialer, SMS, Google Contacts URLs, and photo priority helpers sanitize inputs', () => {
  assert.equal(buildTelHref('+977 98-0123-4567'), 'tel:+9779801234567');
  assert.equal(buildTelHref('javascript:alert(1)'), null);
  assert.equal(buildSmsHref('+977 9801234567'), 'sms:+9779801234567');
  assert.equal(buildGoogleContactWebUrl('people/c12345'), 'https://contacts.google.com/person/c12345');
  assert.equal(buildGoogleContactWebUrl('https://evil.example/x'), null);

  // Photo URL priority & unsafe scheme rejection
  assert.equal(
    resolveBirthdayPhotoUrl({
      name: 'Test',
      photoPreference: 'google',
      googlePhotoUrl: 'javascript:alert(1)',
      googlePhotoDataUrl: 'data:image/jpeg;base64,ABC',
      googlePhotoDefault: false,
    }),
    'data:image/jpeg;base64,ABC',
  );
  assert.equal(
    resolveBirthdayPhotoUrl({
      name: 'Test',
      photoPreference: 'initials',
      customPhotoDataUrl: 'data:image/jpeg;base64,CUSTOM',
      googlePhotoUrl: 'https://lh3.googleusercontent.com/photo',
    }),
    null,
  );
});

test('Selective Google Contacts import deduplicates existing links & local matches while preserving BS source-of-truth', async () => {
  const todayBs = { year: 2083, month: 3, day: 1 };
  const todayAd = bsToAd(todayBs);

  const existing: Birthday[] = [
    {
      id: 'local-sita',
      name: 'Sita Gurung',
      bsBirthYear: 2052,
      bsMonth: 9,
      bsDay: 9,
      dateSource: 'bs',
      phone: '+9779800000001',
      remindDaysBefore: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const sitaContact = {
    resourceName: 'people/c100',
    etag: 'etag-100',
    deleted: false,
    name: 'Sita Gurung',
    phone: '+9779800000001',
    birthday: { year: 1995, month: 12, day: 24 },
    photoDefault: true,
    photoKey: 'default',
  };

  const newContact = {
    resourceName: 'people/c200',
    etag: 'etag-200',
    deleted: false,
    name: 'Kiran Rai',
    phone: '+9779811111111',
    birthday: { year: null, month: 7, day: 20 },
    photoUrl: 'https://lh3.googleusercontent.com/kiran.jpg',
    photoDefault: false,
    photoKey: 'https://lh3.googleusercontent.com/kiran.jpg',
  };

  assert.equal(findDuplicateBirthdayForGoogleContact(existing, sitaContact, todayAd)?.id, 'local-sita');

  const res = await importGoogleContactsIntoBirthdays({
    selectedContacts: [sitaContact, newContact],
    existingBirthdays: existing,
    todayBs,
    todayAd,
    cachePhotos: false,
  });

  assert.equal(res.nextBirthdays.length, 2);
  assert.equal(res.updatedCount, 1);
  assert.equal(res.importedCount, 1);

  const sitaUpdated = res.nextBirthdays.find((b) => b.id === 'local-sita')!;
  assert.equal(sitaUpdated.bsBirthYear, 2052);
  assert.equal(sitaUpdated.bsMonth, 9);
  assert.equal(sitaUpdated.bsDay, 9);
  assert.equal(sitaUpdated.googleContact?.resourceName, 'people/c100');

  const kiran = res.nextBirthdays.find((b) => b.googleContact?.resourceName === 'people/c200')!;
  assert.equal(kiran.bsBirthYear, null);
  assert.equal(kiran.bsConversionVerified, false);
  assert.equal(kiran.dateSource, 'ad-imported');
  assert.equal(kiran.photoPreference, 'google');
});

test('Two-way sync handles incremental token, 410 full-fetch recovery, BS source-of-truth protection, sequential pushes, and deleted contacts', async () => {
  const originalFetch = globalThis.fetch;
  const todayBs = { year: 2083, month: 3, day: 1 };
  const todayAd = bsToAd(todayBs);

  const origMayaAd = bsToAd({ year: 2054, month: 1, day: 1 });
  const originalBsAd = bsToAd({ year: 2055, month: 5, day: 10 });
  const pushTargetAd = bsToAd({ year: 2057, month: 2, day: 14 });

  const localBirthdays: Birthday[] = [
    {
      id: 'b-ad-update',
      name: 'Maya Tamang',
      bsBirthYear: 2054,
      bsMonth: 1,
      bsDay: 1,
      dateSource: 'ad-imported',
      originalAdBirthdate: { year: origMayaAd.year, month: origMayaAd.month, day: origMayaAd.day },
      remindDaysBefore: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      googleContact: {
        resourceName: 'people/c-maya',
        etag: 'etag-m1',
        lastSyncedAdDate: { year: origMayaAd.year, month: origMayaAd.month, day: origMayaAd.day },
        lastSyncedBsDate: { year: 2054, month: 1, day: 1 },
        lastSyncedPhotoKey: 'default',
        syncStatus: 'synced',
      },
    },
    {
      id: 'b-bs-protected',
      name: 'Sita Gurung',
      bsBirthYear: 2055,
      bsMonth: 5,
      bsDay: 10,
      dateSource: 'bs',
      photoPreference: 'custom',
      customPhotoDataUrl: 'data:image/jpeg;base64,/9j/LOCAL',
      remindDaysBefore: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      googleContact: {
        resourceName: 'people/c-sita',
        etag: 'etag-s1',
        lastSyncedAdDate: { year: originalBsAd.year, month: originalBsAd.month, day: originalBsAd.day },
        lastSyncedBsDate: { year: 2055, month: 5, day: 10 },
        lastSyncedPhotoKey: 'default',
        syncStatus: 'synced',
      },
    },
    {
      id: 'b-push-1',
      name: 'Rohan Thapa',
      bsBirthYear: 2057,
      bsMonth: 2,
      bsDay: 14,
      dateSource: 'bs',
      remindDaysBefore: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      googleContact: {
        resourceName: 'people/c-rohan',
        etag: 'etag-r1',
        lastSyncedName: 'Rohan Old',
        lastSyncedAdDate: { year: 2000, month: 1, day: 1 },
        lastSyncedBsDate: { year: 2057, month: 2, day: 10 },
        lastSyncedPhotoKey: 'default',
        syncStatus: 'pending-push',
      },
    },
    {
      id: 'b-deleted-remote',
      name: 'Bikash Lama',
      bsBirthYear: 2053,
      bsMonth: 6,
      bsDay: 12,
      dateSource: 'bs',
      remindDaysBefore: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      googleContact: {
        resourceName: 'people/c-bikash',
        etag: 'etag-b1',
        lastSyncedAdDate: { year: 1996, month: 9, day: 28 },
        lastSyncedBsDate: { year: 2053, month: 6, day: 12 },
        syncStatus: 'synced',
      },
    },
  ];

  const callOrder: string[] = [];
  let inFlightPatches = 0;
  let maxConcurrentPatches = 0;
  const newMayaAd = bsToAd({ year: 2054, month: 1, day: 2 });

  globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    const method = init?.method ?? 'GET';
    callOrder.push(`${method} ${urlStr.split('?')[0]}`);

    // Simulate expired syncToken returning 410, triggering clean full-fetch retry
    if (urlStr.includes('/people/me/connections') && urlStr.includes('syncToken=stale-token')) {
      return makeJsonResponse({ error: { message: 'Sync token expired' } }, 410);
    }

    if (urlStr.includes('/people/me/connections')) {
      return makeJsonResponse({
        nextSyncToken: 'fresh-sync-token-2',
        connections: [
          {
            resourceName: 'people/c-maya',
            etag: 'etag-m2',
            names: [{ displayName: 'Maya Tamang' }],
            birthdays: [{ date: newMayaAd }],
            photos: [{ url: 'https://lh3.googleusercontent.com/maya.jpg', default: false }],
          },
          {
            resourceName: 'people/c-sita',
            etag: 'etag-s2',
            names: [{ displayName: 'Sita Gurung' }],
            // Different remote birthday & remote custom photo -> BS & custom photo protection must prompt conflict!
            birthdays: [{ date: { year: 1998, month: 11, day: 1 } }],
            photos: [{ url: 'https://lh3.googleusercontent.com/sita-new.jpg', default: false }],
          },
          {
            resourceName: 'people/c-rohan',
            etag: 'etag-r1',
            names: [{ displayName: 'Rohan Thapa' }],
            birthdays: [{ date: { year: 2000, month: 1, day: 1 } }],
            photos: [{ default: true }],
          },
          {
            resourceName: 'people/c-bikash',
            etag: 'etag-b2',
            metadata: { deleted: true },
          },
        ],
      });
    }

    if (urlStr.endsWith('/people/c-rohan?personFields=names%2Cbirthdays%2Cphotos%2CphoneNumbers%2Crelations%2Cbiographies%2Cmetadata')) {
      return makeJsonResponse({
        resourceName: 'people/c-rohan',
        etag: 'etag-r1',
        names: [{ displayName: 'Rohan Old' }],
        birthdays: [{ date: { year: 2000, month: 1, day: 1 } }],
        photos: [{ default: true }],
      });
    }

    if (urlStr.includes('/people/c-rohan:updateContact') && method === 'PATCH') {
      inFlightPatches += 1;
      maxConcurrentPatches = Math.max(maxConcurrentPatches, inFlightPatches);
      await new Promise((r) => setTimeout(r, 10));
      inFlightPatches -= 1;
      const body = JSON.parse(String(init?.body ?? '{}'));
      assert.deepEqual(body.birthdays[0].date, pushTargetAd);
      return makeJsonResponse({
        resourceName: 'people/c-rohan',
        etag: 'etag-r2',
        names: [{ displayName: 'Rohan Thapa' }],
        birthdays: [{ date: pushTargetAd }],
        photos: [{ default: true }],
      });
    }

    return makeJsonResponse({ error: { message: `Unhandled mock URL: ${method} ${urlStr}` } }, 404);
  }) as typeof fetch;

  try {
    const syncResult = await runTwoWayContactsSync({
      accessToken: 'test-token',
      birthdays: localBirthdays,
      existingConflicts: [],
      syncToken: 'stale-token',
      conflictStrategy: 'ask',
      photoOverwritePreference: 'ask',
      todayBs,
      todayAd,
    });

    assert.equal(syncResult.nextSyncToken, 'fresh-sync-token-2');
    assert.equal(maxConcurrentPatches, 1);
    assert.equal(syncResult.stats.pulledUpdates, 1);
    assert.equal(syncResult.stats.pushedUpdates, 1);

    // Maya pulled AD change -> BS updated
    const maya = syncResult.birthdays.find((b) => b.id === 'b-ad-update')!;
    assert.equal(maya.bsDay, 2);
    assert.equal(maya.googlePhotoUrl, 'https://lh3.googleusercontent.com/maya.jpg');

    // Sita BS birthday & custom photo protected -> conflict entries created, original BS preserved
    const sita = syncResult.birthdays.find((b) => b.id === 'b-bs-protected')!;
    assert.equal(sita.bsMonth, 5);
    assert.equal(sita.bsDay, 10);
    assert.equal(sita.googleContact?.syncStatus, 'conflict');
    assert.ok(syncResult.conflicts.some((c: ContactSyncConflict) => c.birthdayId === 'b-bs-protected' && c.kind === 'birthday'));
    assert.ok(syncResult.conflicts.some((c: ContactSyncConflict) => c.birthdayId === 'b-bs-protected' && c.kind === 'photo'));

    // Rohan pushed sequentially to Google
    const rohan = syncResult.birthdays.find((b) => b.id === 'b-push-1')!;
    assert.equal(rohan.googleContact?.syncStatus, 'synced');
    assert.equal(rohan.googleContact?.etag, 'etag-r2');

    // Bikash flagged missing-remote WITHOUT deleting local record
    const bikash = syncResult.birthdays.find((b) => b.id === 'b-deleted-remote')!;
    assert.equal(bikash.name, 'Bikash Lama');
    assert.equal(bikash.googleContact?.syncStatus, 'missing-remote');
    assert.ok(syncResult.conflicts.some((c: ContactSyncConflict) => c.birthdayId === 'b-deleted-remote' && c.kind === 'missing-remote'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Linking, creating, conflict resolution, disconnect preservation, and v3 backup validation work cleanly', async () => {
  const originalFetch = globalThis.fetch;
  const todayBs = { year: 2083, month: 3, day: 1 };
  const todayAd = bsToAd(todayBs);

  const localBirthday: Birthday = {
    id: 'b-local',
    name: 'Prakash Adhikari',
    bsBirthYear: 2054,
    bsMonth: 7,
    bsDay: 5,
    phone: '+9779801112233',
    relationship: 'Brother',
    note: 'Family',
    customPhotoDataUrl: 'data:image/jpeg;base64,/9j/CUSTOM',
    photoPreference: 'custom',
    remindDaysBefore: 3,
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.includes('/people:createContact') && init?.method === 'POST') {
      return makeJsonResponse({
        resourceName: 'people/c-created-1',
        etag: 'etag-c1',
        names: [{ displayName: 'Prakash Adhikari' }],
        birthdays: [{ date: bsToAd({ year: 2054, month: 7, day: 5 }) }],
        photos: [{ default: true }],
      });
    }
    return makeJsonResponse({}, 404);
  }) as typeof fetch;

  try {
    const exported = await exportBirthdayAsNewGoogleContact({
      accessToken: 'tok',
      birthday: localBirthday,
      todayBs,
      todayAd,
    });
    assert.equal(exported.googleContact?.resourceName, 'people/c-created-1');
    assert.equal(exported.googleContact?.syncStatus, 'synced');

    // Link existing keeping Nepaayu BS
    const linked = await linkBirthdayToExistingGoogleContact({
      accessToken: 'tok',
      birthday: localBirthday,
      contact: {
        resourceName: 'people/c-exist',
        etag: 'etag-e1',
        deleted: false,
        name: 'Prakash Adhikari',
        birthday: { year: 1997, month: 10, day: 21 },
        photoDefault: false,
        photoUrl: 'https://lh3.googleusercontent.com/prakash.jpg',
        photoKey: 'https://lh3.googleusercontent.com/prakash.jpg',
      },
      direction: 'link-keep-nepaayu',
      todayBs,
      todayAd,
    });
    assert.equal(linked.bsMonth, 7);
    assert.equal(linked.photoPreference, 'custom');

    // Conflict resolution: unlink keeps local BS & phone
    const unlinked = await resolveContactConflictAction({
      accessToken: null,
      birthday: linked,
      conflict: {
        id: 'c1',
        birthdayId: linked.id,
        resourceName: 'people/c-exist',
        contactName: linked.name,
        kind: 'birthday',
        detectedAt: '2026-06-15T00:00:00.000Z',
        nepaayuSummary: 'Kartik 5, 2054 BS',
        googleSummary: 'Oct 21, 1997',
      },
      choice: 'unlink',
      todayBs,
      todayAd,
    });
    assert.equal(unlinked.googleContact, undefined);
    assert.equal(unlinked.name, 'Prakash Adhikari');

    // Disconnect cleanup preserves birthdays, phones, custom photos
    const cleaned = clearGoogleLinksPreservingBirthdays([exported]);
    assert.equal(cleaned.length, 1);
    assert.equal(cleaned[0].googleContact, undefined);
    assert.equal(cleaned[0].customPhotoDataUrl, 'data:image/jpeg;base64,/9j/CUSTOM');
    assert.equal(cleaned[0].phone, '+9779801112233');

    // Backup v3 validation rejects unsafe photo URL & preserves Google Contact metadata
    assert.equal(
      isValidBirthdayRecord({
        ...exported,
        googlePhotoUrl: 'javascript:alert(1)',
      }),
      false,
    );
    const payload = createStructuredBackupPayload({
      birthdays: [exported],
      customHolidays: [],
      customReminders: [],
      preferences: { ...DEFAULT_PREFERENCES },
      sections: { birthdays: true, holidays: true, reminders: true, preferences: true },
    });
    assert.equal(payload.version, BACKUP_VERSION);
    const parsed = parseBackupJson(JSON.stringify(payload));
    assert.equal(parsed.ok, true);
    assert.equal(parsed.birthdays[0].googleContact?.resourceName, 'people/c-created-1');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
