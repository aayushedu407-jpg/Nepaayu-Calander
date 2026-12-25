export const PHOTO_REF_PREFIX = 'idb-photo://';
const DB_NAME = 'nepaayu_media_v1';
const DB_VERSION = 1;
const STORE_NAME = 'photos';

const photoMemoryCache = new Map<string, string>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
let idbDisabled = false;

function sanitizeKeyPart(part: string): string {
  return part.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function isIdbPhotoRef(val: unknown): val is string {
  return typeof val === 'string' && /^idb-photo:\/\/[a-zA-Z0-9:._-]+$/.test(val);
}

export function toIdbPhotoRef(key: string): string {
  return `${PHOTO_REF_PREFIX}${key}`;
}

export function fromIdbPhotoRef(ref: string): string {
  return ref.startsWith(PHOTO_REF_PREFIX) ? ref.slice(PHOTO_REF_PREFIX.length) : ref;
}

export function makeBirthdayCustomPhotoKey(id: string): string {
  return `bday:${sanitizeKeyPart(id)}:custom`;
}

export function makeBirthdayGooglePhotoKey(id: string): string {
  return `bday:${sanitizeKeyPart(id)}:google`;
}

export function makeReminderPhotoKey(id: string): string {
  return `rem:${sanitizeKeyPart(id)}:photo`;
}

export function isIndexedDbAvailable(): boolean {
  if (idbDisabled) return false;
  try {
    return typeof globalThis !== 'undefined' && Boolean(globalThis.indexedDB);
  } catch {
    return false;
  }
}

export function cachePhotoInMemory(key: string, dataUrl: string): void {
  photoMemoryCache.set(key, dataUrl);
}

export function removePhotoFromMemoryCache(key: string): void {
  photoMemoryCache.delete(key);
}

export function getCachedPhoto(key: string): string | null {
  return photoMemoryCache.get(key) ?? null;
}

/**
 * Resolves an image value synchronously using the in-memory cache when given an `idb-photo://` reference.
 * Returns null if an IDB reference is not yet hydrated in memory so callers never bind `idb-photo://` to <img src>.
 */
export function resolveCachedPhotoValue(val: string | undefined): string | null {
  if (!val) return null;
  if (isIdbPhotoRef(val)) {
    return photoMemoryCache.get(fromIdbPhotoRef(val)) ?? null;
  }
  return val;
}

export function clearPhotoMemoryCache(): void {
  photoMemoryCache.clear();
}

function openPhotoDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        idbDisabled = true;
        resolve(null);
      };
      request.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      idbDisabled = true;
      resolve(null);
    }
  });

  return dbPromise;
}

export async function putPhotoBlob(key: string, dataUrl: string): Promise<boolean> {
  photoMemoryCache.set(key, dataUrl);
  const db = await openPhotoDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(dataUrl, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function getPhotoBlob(key: string): Promise<string | null> {
  const cached = photoMemoryCache.get(key);
  if (cached) return cached;

  const db = await openPhotoDb();
  if (!db) return null;

  return new Promise<string | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const val = typeof req.result === 'string' ? req.result : null;
        if (val) {
          photoMemoryCache.set(key, val);
        }
        resolve(val);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function resolvePhotoValueAsync(val: string | undefined): Promise<string | undefined> {
  if (!val) return undefined;
  if (!isIdbPhotoRef(val)) return val;
  const loaded = await getPhotoBlob(fromIdbPhotoRef(val));
  return loaded ?? undefined;
}

export async function deletePhotoBlob(key: string): Promise<void> {
  photoMemoryCache.delete(key);
  const db = await openPhotoDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function pruneUnusedPhotoBlobs(
  keyPrefix: string,
  activeKeys: Set<string>,
): Promise<void> {
  for (const cachedKey of Array.from(photoMemoryCache.keys())) {
    if (cachedKey.startsWith(keyPrefix) && !activeKeys.has(cachedKey)) {
      photoMemoryCache.delete(cachedKey);
    }
  }

  const db = await openPhotoDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      if (typeof store.getAllKeys !== 'function') {
        resolve();
        return;
      }
      const req = store.getAllKeys();
      req.onsuccess = () => {
        const keys = Array.isArray(req.result) ? req.result : [];
        for (const rawKey of keys) {
          if (
            typeof rawKey === 'string' &&
            rawKey.startsWith(keyPrefix) &&
            !activeKeys.has(rawKey)
          ) {
            store.delete(rawKey);
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}
