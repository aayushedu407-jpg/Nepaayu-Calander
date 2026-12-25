import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeBackupCollection } from '../hooks/useGoogleDriveBackup';
import type { Birthday, CustomReminder } from '../types/calendar';
import { isSafeHttpOrDataPhotoUrl, resolveBirthdayPhotoUrl } from './contactBirthdays';
import {
  clearPhotoMemoryCache,
  isIdbPhotoRef,
  makeBirthdayCustomPhotoKey,
  makeReminderPhotoKey,
  toIdbPhotoRef,
} from './photoStore';
import {
  createStructuredBackupPayload,
  DEFAULT_PREFERENCES,
  getSampleBirthdays,
  isValidBirthdayRecord,
  isValidReminderRecord,
  loadBirthdays,
  offloadBirthdaysPhotosForStorage,
  offloadRemindersPhotosForStorage,
  parseBackupJson,
  STORAGE_KEYS,
} from './storage';

const SAMPLE_JPEG_DATA_URL = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
const SAMPLE_PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function withMockWindowStorage(
  initial: Record<string, string>,
  fn: (backing: Map<string, string>) => void,
): void {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const backing = new Map<string, string>(Object.entries(initial));
  const localStorage = {
    getItem: (k: string) => backing.get(k) ?? null,
    setItem: (k: string, v: string) => {
      backing.set(k, String(v));
    },
    removeItem: (k: string) => {
      backing.delete(k);
    },
    clear: () => {
      backing.clear();
    },
  };
  (globalThis as { window: unknown }).window = { localStorage };
  try {
    fn(backing);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
}

test('loadBirthdays starts empty on fresh install without injecting fake contacts', () => {
  withMockWindowStorage({}, (backing) => {
    const loaded = loadBirthdays();
    assert.deepEqual(loaded, []);
    assert.equal(backing.get(STORAGE_KEYS.seeded), '1');
    assert.equal(backing.get(STORAGE_KEYS.birthdays), undefined);
  });

  const samples = getSampleBirthdays();
  assert.equal(samples.length, 4);
});

test('loadBirthdays preserves existing saved user birthdays', () => {
  const existing: Birthday[] = [
    {
      id: 'bday-user-1',
      name: 'Nisha Karki',
      bsBirthYear: 2054,
      bsMonth: 5,
      bsDay: 14,
      remindDaysBefore: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  withMockWindowStorage(
    { [STORAGE_KEYS.birthdays]: JSON.stringify(existing) },
    () => {
      const loaded = loadBirthdays();
      assert.equal(loaded.length, 1);
      assert.equal(loaded[0].name, 'Nisha Karki');
    },
  );
});

test('photo offloading replaces inline base64 blobs with lightweight idb-photo refs and resolves from cache', () => {
  clearPhotoMemoryCache();
  const persisted = new Map<string, string>();

  const birthdays: Birthday[] = [
    {
      id: 'b1',
      name: 'Mina Tamang',
      bsMonth: 4,
      bsDay: 10,
      remindDaysBefore: 1,
      customPhotoDataUrl: SAMPLE_JPEG_DATA_URL,
      googlePhotoDataUrl: SAMPLE_PNG_DATA_URL,
      photoPreference: 'custom',
      createdAt: '2026-04-14T00:00:00.000Z',
    },
  ];

  const { slimBirthdays, activeKeys, offloadedAny } = offloadBirthdaysPhotosForStorage(
    birthdays,
    (k, v) => persisted.set(k, v),
    true,
  );

  assert.equal(offloadedAny, true);
  assert.equal(isIdbPhotoRef(slimBirthdays[0].customPhotoDataUrl), true);
  assert.equal(isIdbPhotoRef(slimBirthdays[0].googlePhotoDataUrl), true);
  assert.equal(activeKeys.size, 2);
  assert.equal(persisted.get(makeBirthdayCustomPhotoKey('b1')), SAMPLE_JPEG_DATA_URL);

  // Storage validator accepts idb-photo:// only when explicitly allowed for localStorage hydration.
  assert.equal(isValidBirthdayRecord(slimBirthdays[0], { allowIdbRefs: true }), true);
  assert.equal(isValidBirthdayRecord(slimBirthdays[0]), false);

  // Never feed raw idb-photo:// into <img>; resolveBirthdayPhotoUrl must resolve from memory cache.
  assert.equal(isSafeHttpOrDataPhotoUrl(slimBirthdays[0].customPhotoDataUrl), false);
  assert.equal(resolveBirthdayPhotoUrl(slimBirthdays[0]), SAMPLE_JPEG_DATA_URL);

  // Backup payload resolves idb-photo:// back into full inline base64 so backups stay portable.
  const payload = createStructuredBackupPayload({
    birthdays: slimBirthdays,
    customHolidays: [],
    customReminders: [],
    preferences: DEFAULT_PREFERENCES,
    sections: { birthdays: true, holidays: false, reminders: false, preferences: false },
  });
  assert.equal(payload.birthdays?.[0].customPhotoDataUrl, SAMPLE_JPEG_DATA_URL);
  assert.equal(payload.birthdays?.[0].googlePhotoDataUrl, SAMPLE_PNG_DATA_URL);

  clearPhotoMemoryCache();
});

test('reminder photo offloading handles reminders cleanly and strips uncached refs from external JSON parsing', () => {
  clearPhotoMemoryCache();
  const persisted = new Map<string, string>();

  const reminders: CustomReminder[] = [
    {
      id: 'rem-1',
      title: 'Passport appointment',
      bsYear: 2083,
      bsMonth: 2,
      bsDay: 8,
      photoDataUrl: SAMPLE_JPEG_DATA_URL,
      createdAt: '2026-04-14T00:00:00.000Z',
    },
  ];

  const { slimReminders, activeKeys, offloadedAny } = offloadRemindersPhotosForStorage(
    reminders,
    (k, v) => persisted.set(k, v),
    true,
  );

  assert.equal(offloadedAny, true);
  assert.equal(slimReminders[0].photoDataUrl, toIdbPhotoRef(makeReminderPhotoKey('rem-1')));
  assert.equal(activeKeys.has(makeReminderPhotoKey('rem-1')), true);
  assert.equal(isValidReminderRecord(slimReminders[0], { allowIdbRefs: true }), true);
  assert.equal(isValidReminderRecord(slimReminders[0]), false);

  const parsed = parseBackupJson(
    JSON.stringify({
      schema: 'nepali-patro-backup',
      version: 3,
      scope: 'full',
      customReminders: slimReminders,
    }),
  );
  // Slim unhydrated idb-photo:// record inside external backup is safely rejected instead of corrupting restores.
  assert.equal(parsed.ok, false);
  clearPhotoMemoryCache();
});

test('mergeBackupCollection preserves concurrent items on merge and swaps on replace', () => {
  const existing = [
    { id: '1', label: 'old-1' },
    { id: '2', label: 'concurrent-2' },
  ];
  const incoming = [
    { id: '1', label: 'new-1' },
    { id: '3', label: 'new-3' },
  ];

  const merged = mergeBackupCollection(existing, incoming, 'merge');
  assert.deepEqual(merged, [
    { id: '1', label: 'new-1' },
    { id: '2', label: 'concurrent-2' },
    { id: '3', label: 'new-3' },
  ]);

  const replaced = mergeBackupCollection(existing, incoming, 'replace');
  assert.deepEqual(replaced, incoming);
});
