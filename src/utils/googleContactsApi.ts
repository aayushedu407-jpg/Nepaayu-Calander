import type { GregorianBirthdayDate } from '../types/calendar';
import {
  isSafeHttpOrDataPhotoUrl,
  isValidGregorianBirthdayDate,
  sanitizePhoneNumber,
} from './contactBirthdays';

const PEOPLE_API_BASE = 'https://people.googleapis.com/v1';
const PERSON_FIELDS = 'names,birthdays,photos,phoneNumbers,relations,biographies,metadata';
const MUTATION_PERSON_FIELDS = 'names,birthdays,photos,phoneNumbers,relations,biographies,metadata';

export class ContactsAuthExpiredError extends Error {
  constructor(message = 'Your Google Contacts session expired. Please reconnect your Google account.') {
    super(message);
    this.name = 'ContactsAuthExpiredError';
  }
}

export class ContactsSyncTokenExpiredError extends Error {
  constructor(message = 'Google Contacts incremental sync token expired.') {
    super(message);
    this.name = 'ContactsSyncTokenExpiredError';
  }
}

export class ContactsPreconditionError extends Error {
  constructor(message = 'This Google Contact changed on another device. Please review and sync again.') {
    super(message);
    this.name = 'ContactsPreconditionError';
  }
}

export interface PeoplePerson {
  resourceName?: string;
  etag?: string;
  metadata?: {
    deleted?: boolean;
    sources?: Array<{ type?: string; id?: string }>;
  };
  names?: Array<{
    displayName?: string;
    givenName?: string;
    familyName?: string;
    metadata?: { primary?: boolean };
  }>;
  birthdays?: Array<{
    date?: { year?: number; month?: number; day?: number };
    text?: string;
    metadata?: { primary?: boolean; source?: { type?: string } };
  }>;
  photos?: Array<{
    url?: string;
    default?: boolean;
    metadata?: { primary?: boolean; source?: { type?: string } };
  }>;
  phoneNumbers?: Array<{
    value?: string;
    type?: string;
    formattedType?: string;
    metadata?: { primary?: boolean };
  }>;
  relations?: Array<{
    person?: string;
    type?: string;
    formattedType?: string;
    metadata?: { primary?: boolean };
  }>;
  biographies?: Array<{
    value?: string;
    contentType?: string;
    metadata?: { primary?: boolean };
  }>;
}

export interface GoogleContactSummary {
  resourceName: string;
  etag?: string;
  deleted: boolean;
  name: string;
  phone?: string;
  relationship?: string;
  note?: string;
  birthday: GregorianBirthdayDate | null;
  photoUrl?: string;
  photoDefault: boolean;
  photoKey: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  input: string,
  init: RequestInit,
  maxRetries = 2,
): Promise<Response> {
  let attempt = 0;
  while (true) {
    const res = await fetch(input, init);
    if (res.status === 429 || (res.status >= 500 && res.status <= 503)) {
      if (attempt < maxRetries) {
        const retryAfterRaw = res.headers.get('Retry-After');
        const retryAfterSec = retryAfterRaw ? Number.parseInt(retryAfterRaw, 10) : NaN;
        const baseDelay = Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(8000, retryAfterSec * 1000)
          : 450 * Math.pow(2, attempt);
        const jitter = Math.floor(Math.random() * 180);
        await sleep(baseDelay + jitter);
        attempt += 1;
        continue;
      }
    }
    return res;
  }
}

async function assertPeopleOk(res: Response): Promise<void> {
  if (res.status === 401 || res.status === 403) {
    throw new ContactsAuthExpiredError(
      res.status === 401
        ? 'Google Contacts session expired. Please reconnect your Google account.'
        : 'Google Contacts permission is missing or was revoked. Please reconnect.',
    );
  }
  if (res.status === 410) {
    throw new ContactsSyncTokenExpiredError();
  }

  if (!res.ok) {
    let detail = `Google Contacts request failed (${res.status}).`;
    let statusCodeText = '';
    try {
      const errJson = (await res.json()) as {
        error?: { message?: string; status?: string };
      };
      if (errJson.error?.message) detail = errJson.error.message;
      if (errJson.error?.status) statusCodeText = errJson.error.status;
    } catch {
      // Keep fallback message
    }
    if (
      res.status === 409 ||
      res.status === 412 ||
      statusCodeText === 'FAILED_PRECONDITION' ||
      statusCodeText === 'ABORTED' ||
      /etag|precondition|stale/i.test(detail)
    ) {
      throw new ContactsPreconditionError(detail);
    }
    throw new Error(detail);
  }
}

function pickPrimary<T extends { metadata?: { primary?: boolean } }>(
  list: T[] | undefined,
): T | undefined {
  if (!list || list.length === 0) return undefined;
  return list.find((item) => item.metadata?.primary) ?? list[0];
}

export function extractGoogleContactSummary(person: PeoplePerson): GoogleContactSummary | null {
  const resourceName = person.resourceName?.trim();
  if (!resourceName || !resourceName.startsWith('people/')) return null;

  const deleted = person.metadata?.deleted === true;
  const primaryName = pickPrimary(person.names);
  const displayName =
    primaryName?.displayName?.trim() ||
    [primaryName?.givenName?.trim(), primaryName?.familyName?.trim()].filter(Boolean).join(' ') ||
    'Unnamed Contact';

  const primaryPhone = pickPrimary(person.phoneNumbers);
  const cleanedPhone = sanitizePhoneNumber(primaryPhone?.value);

  const primaryRel = pickPrimary(person.relations);
  const relText = primaryRel?.formattedType?.trim() || primaryRel?.type?.trim() || undefined;

  const primaryBio = pickPrimary(person.biographies);
  const noteText = primaryBio?.value?.trim() || undefined;

  // Pick valid structured birthday
  let parsedBirthday: GregorianBirthdayDate | null = null;
  if (person.birthdays && person.birthdays.length > 0) {
    const ordered = [
      ...person.birthdays.filter((b) => b.metadata?.primary),
      ...person.birthdays.filter((b) => !b.metadata?.primary),
    ];
    for (const b of ordered) {
      const d = b.date;
      if (d && typeof d.month === 'number' && typeof d.day === 'number') {
        const candidate: GregorianBirthdayDate = {
          year: typeof d.year === 'number' && d.year > 0 ? d.year : null,
          month: d.month,
          day: d.day,
        };
        if (isValidGregorianBirthdayDate(candidate)) {
          parsedBirthday = candidate;
          break;
        }
      }
    }
  }

  // Pick photo (non-default HTTPS if available)
  const photos = person.photos ?? [];
  const customPhoto = photos.find((p) => !p.default && isSafeHttpOrDataPhotoUrl(p.url));
  const primaryPhoto = pickPrimary(photos);
  const chosenPhoto = customPhoto ?? primaryPhoto;
  const rawPhotoUrl = chosenPhoto?.url;
  const photoDefault = chosenPhoto ? Boolean(chosenPhoto.default) : true;
  const safePhotoUrl = isSafeHttpOrDataPhotoUrl(rawPhotoUrl) ? rawPhotoUrl : undefined;

  return {
    resourceName,
    etag: person.etag,
    deleted,
    name: displayName,
    phone: cleanedPhone || undefined,
    relationship: relText,
    note: noteText,
    birthday: parsedBirthday,
    photoUrl: safePhotoUrl,
    photoDefault,
    photoKey: photoDefault ? 'default' : safePhotoUrl ?? 'none',
  };
}

export async function fetchGoogleContactsConnections(params: {
  accessToken: string;
  syncToken?: string | null;
  pageSize?: number;
}): Promise<{
  contacts: GoogleContactSummary[];
  nextSyncToken: string | null;
  isIncremental: boolean;
}> {
  const { accessToken, syncToken, pageSize = 200 } = params;
  const useIncremental = Boolean(syncToken);

  const runPagedFetch = async (tokenToUse: string | null): Promise<{
    contacts: GoogleContactSummary[];
    nextSyncToken: string | null;
    isIncremental: boolean;
  }> => {
    const collected: GoogleContactSummary[] = [];
    let pageToken: string | undefined;
    let latestSyncToken: string | null = null;

    do {
      const url = new URL(`${PEOPLE_API_BASE}/people/me/connections`);
      url.searchParams.set('personFields', PERSON_FIELDS);
      url.searchParams.set('pageSize', String(pageSize));
      url.searchParams.set('requestSyncToken', 'true');
      url.searchParams.set('sortOrder', 'FIRST_NAME_ASCENDING');
      if (tokenToUse) {
        url.searchParams.set('syncToken', tokenToUse);
      }
      if (pageToken) {
        url.searchParams.set('pageToken', pageToken);
      }

      const res = await fetchWithRetry(url.toString(), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      await assertPeopleOk(res);

      const data = (await res.json()) as {
        connections?: PeoplePerson[];
        nextPageToken?: string;
        nextSyncToken?: string;
      };

      for (const p of data.connections ?? []) {
        const summary = extractGoogleContactSummary(p);
        if (summary) collected.push(summary);
      }

      pageToken = data.nextPageToken;
      if (data.nextSyncToken) {
        latestSyncToken = data.nextSyncToken;
      }
    } while (pageToken);

    return {
      contacts: collected,
      nextSyncToken: latestSyncToken,
      isIncremental: Boolean(tokenToUse),
    };
  };

  if (useIncremental && syncToken) {
    try {
      return await runPagedFetch(syncToken);
    } catch (err) {
      if (err instanceof ContactsSyncTokenExpiredError) {
        return await runPagedFetch(null);
      }
      throw err;
    }
  }

  return await runPagedFetch(null);
}

export async function searchGoogleContacts(
  accessToken: string,
  query: string,
  pageSize = 30,
): Promise<GoogleContactSummary[]> {
  const url = new URL(`${PEOPLE_API_BASE}/people:searchContacts`);
  url.searchParams.set('query', query.trim());
  url.searchParams.set('readMask', PERSON_FIELDS);
  url.searchParams.set('pageSize', String(pageSize));

  const res = await fetchWithRetry(url.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await assertPeopleOk(res);

  const data = (await res.json()) as {
    results?: Array<{ person?: PeoplePerson }>;
  };

  const out: GoogleContactSummary[] = [];
  for (const item of data.results ?? []) {
    if (!item.person) continue;
    const summary = extractGoogleContactSummary(item.person);
    if (summary && !summary.deleted) {
      out.push(summary);
    }
  }
  return out;
}

export async function getGoogleContact(
  accessToken: string,
  resourceName: string,
): Promise<PeoplePerson> {
  const url = new URL(`${PEOPLE_API_BASE}/${resourceName}`);
  url.searchParams.set('personFields', PERSON_FIELDS);

  const res = await fetchWithRetry(url.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await assertPeopleOk(res);
  return (await res.json()) as PeoplePerson;
}

function splitNameParts(fullName: string): { givenName: string; familyName?: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { givenName: parts[0] ?? 'Contact' };
  const familyName = parts.pop();
  return {
    givenName: parts.join(' '),
    familyName,
  };
}

function buildBirthdayPayload(
  birthday: GregorianBirthdayDate | null | undefined,
): PeoplePerson['birthdays'] {
  if (!birthday) return [];
  return [
    {
      date: {
        ...(typeof birthday.year === 'number' && birthday.year > 0 ? { year: birthday.year } : {}),
        month: birthday.month,
        day: birthday.day,
      },
    },
  ];
}

export async function createGoogleContact(params: {
  accessToken: string;
  name: string;
  birthday: GregorianBirthdayDate | null;
  phone?: string;
  note?: string;
}): Promise<GoogleContactSummary> {
  const { accessToken, name, birthday, phone, note } = params;
  const { givenName, familyName } = splitNameParts(name);

  const body: PeoplePerson = {
    names: [{ givenName, ...(familyName ? { familyName } : {}) }],
    ...(birthday ? { birthdays: buildBirthdayPayload(birthday) } : {}),
    ...(phone?.trim() ? { phoneNumbers: [{ value: phone.trim(), type: 'mobile' }] } : {}),
    ...(note?.trim() ? { biographies: [{ value: note.trim(), contentType: 'TEXT_PLAIN' }] } : {}),
  };

  const url = new URL(`${PEOPLE_API_BASE}/people:createContact`);
  url.searchParams.set('personFields', MUTATION_PERSON_FIELDS);

  const res = await fetchWithRetry(url.toString(), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  await assertPeopleOk(res);

  const created = (await res.json()) as PeoplePerson;
  const summary = extractGoogleContactSummary(created);
  if (!summary) {
    throw new Error('Google Contacts did not return a valid contact record.');
  }
  return summary;
}

export async function updateGoogleContactBirthdayAndDetails(params: {
  accessToken: string;
  resourceName: string;
  name?: string;
  birthday?: GregorianBirthdayDate | null;
  phone?: string;
  note?: string;
}): Promise<GoogleContactSummary> {
  const { accessToken, resourceName, name, birthday, phone, note } = params;

  // Fetch latest etag and preserve existing contact fields not managed by Nepaayu
  const existing = await getGoogleContact(accessToken, resourceName);
  const updateFields: string[] = [];
  const patchBody: PeoplePerson = {
    etag: existing.etag,
  };

  if (name !== undefined && name.trim()) {
    const { givenName, familyName } = splitNameParts(name);
    patchBody.names = [{ givenName, ...(familyName ? { familyName } : {}) }];
    updateFields.push('names');
  }

  if (birthday !== undefined) {
    patchBody.birthdays = buildBirthdayPayload(birthday);
    updateFields.push('birthdays');
  }

  if (phone !== undefined) {
    const cleaned = phone.trim();
    if (cleaned) {
      const restPhones = (existing.phoneNumbers ?? []).slice(1);
      patchBody.phoneNumbers = [{ value: cleaned, type: existing.phoneNumbers?.[0]?.type ?? 'mobile' }, ...restPhones];
      updateFields.push('phoneNumbers');
    }
  }

  if (note !== undefined) {
    patchBody.biographies = note.trim()
      ? [{ value: note.trim(), contentType: 'TEXT_PLAIN' }]
      : [];
    updateFields.push('biographies');
  }

  if (updateFields.length === 0) {
    const summary = extractGoogleContactSummary(existing);
    if (!summary) throw new Error('Invalid Google Contact record.');
    return summary;
  }

  const url = new URL(`${PEOPLE_API_BASE}/${resourceName}:updateContact`);
  url.searchParams.set('updatePersonFields', updateFields.join(','));
  url.searchParams.set('personFields', MUTATION_PERSON_FIELDS);

  const res = await fetchWithRetry(url.toString(), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(patchBody),
  });
  await assertPeopleOk(res);

  const updated = (await res.json()) as PeoplePerson;
  const summary = extractGoogleContactSummary(updated);
  if (!summary) {
    throw new Error('Google Contacts returned an invalid contact update.');
  }
  return summary;
}

function stripDataUrlPrefix(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

export async function updateGoogleContactPhoto(params: {
  accessToken: string;
  resourceName: string;
  photoDataUrl: string;
}): Promise<GoogleContactSummary> {
  const { accessToken, resourceName, photoDataUrl } = params;
  const photoBytes = stripDataUrlPrefix(photoDataUrl);
  if (!photoBytes) {
    throw new Error('Invalid image payload for Google Contact photo upload.');
  }

  const res = await fetchWithRetry(`${PEOPLE_API_BASE}/${resourceName}:updateContactPhoto`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      photoBytes,
      personFields: MUTATION_PERSON_FIELDS,
    }),
  });
  await assertPeopleOk(res);

  const payload = (await res.json()) as { person?: PeoplePerson };
  if (payload.person) {
    const summary = extractGoogleContactSummary(payload.person);
    if (summary) return summary;
  }
  const refreshed = await getGoogleContact(accessToken, resourceName);
  const summary = extractGoogleContactSummary(refreshed);
  if (!summary) throw new Error('Could not reload Google Contact after photo update.');
  return summary;
}

export async function deleteGoogleContactPhoto(params: {
  accessToken: string;
  resourceName: string;
}): Promise<GoogleContactSummary> {
  const { accessToken, resourceName } = params;
  const url = new URL(`${PEOPLE_API_BASE}/${resourceName}:deleteContactPhoto`);
  url.searchParams.set('personFields', MUTATION_PERSON_FIELDS);

  const res = await fetchWithRetry(url.toString(), {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  await assertPeopleOk(res);

  const payload = (await res.json()) as { person?: PeoplePerson };
  if (payload.person) {
    const summary = extractGoogleContactSummary(payload.person);
    if (summary) return summary;
  }
  const refreshed = await getGoogleContact(accessToken, resourceName);
  const summary = extractGoogleContactSummary(refreshed);
  if (!summary) throw new Error('Could not reload Google Contact after deleting photo.');
  return summary;
}

/**
 * Best-effort local thumbnail cache of a Google Contacts avatar so photos remain visible offline.
 * Returns undefined cleanly if CORS or offline restrictions prevent pixel readback.
 */
export async function cacheGooglePhotoAsDataUrl(
  photoUrl: string | undefined,
  maxEdgePx = 240,
): Promise<string | undefined> {
  if (!photoUrl || !isSafeHttpOrDataPhotoUrl(photoUrl) || photoUrl.startsWith('data:')) {
    return photoUrl?.startsWith('data:') ? photoUrl : undefined;
  }
  if (typeof document === 'undefined' || typeof fetch === 'undefined') {
    return undefined;
  }
  try {
    const res = await fetch(photoUrl, { referrerPolicy: 'no-referrer' });
    if (!res.ok) return undefined;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return undefined;

    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('load failed'));
        el.src = objectUrl;
      });
      const scale = Math.min(1, maxEdgePx / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round((img.width || 1) * scale));
      const h = Math.max(1, Math.round((img.height || 1) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return undefined;
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      return dataUrl.length <= 160_000 ? dataUrl : undefined;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return undefined;
  }
}
