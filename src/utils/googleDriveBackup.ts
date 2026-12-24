import type { BackupPayload, DriveBackupFileInfo } from '../types/calendar';

export const DRIVE_BACKUP_FILE_NAME = 'nepaayu-calendar-backup.json';
export const DRIVE_GZIP_FILE_NAME = 'nepaayu-calendar-backup.json.gz';
const GZIP_THRESHOLD_BYTES = 64 * 1024; // Compress backups larger than 64 KB when supported

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Your Google Drive session expired. Please reconnect your Google account.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export function formatByteSize(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function compressGzipIfSupported(jsonText: string): Promise<{ blob: Blob; isGzip: boolean }> {
  const encoder = new TextEncoder();
  const rawBytes = encoder.encode(jsonText);
  if (rawBytes.byteLength < GZIP_THRESHOLD_BYTES || typeof CompressionStream === 'undefined') {
    return {
      blob: new Blob([rawBytes], { type: 'application/json' }),
      isGzip: false,
    };
  }
  try {
    const stream = new Blob([rawBytes]).stream().pipeThrough(new CompressionStream('gzip'));
    const compressedBlob = await new Response(stream).blob();
    if (compressedBlob.size < rawBytes.byteLength) {
      return { blob: compressedBlob, isGzip: true };
    }
  } catch {
    // Fall back cleanly to uncompressed JSON if gzip stream is unavailable in this WebView.
  }
  return {
    blob: new Blob([rawBytes], { type: 'application/json' }),
    isGzip: false,
  };
}

async function readResponseAsText(res: Response): Promise<string> {
  const buffer = await res.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const hasGzipMagic = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (hasGzipMagic && typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).text();
  }
  return new TextDecoder().decode(bytes);
}

async function assertDriveOk(res: Response): Promise<void> {
  if (res.status === 401 || res.status === 403) {
    throw new DriveAuthExpiredError(
      res.status === 401
        ? 'Google Drive session expired. Please reconnect your Google account.'
        : 'Google Drive permission is missing or was revoked. Please reconnect.',
    );
  }
  if (!res.ok) {
    let detail = `Google Drive request failed (${res.status}).`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson.error?.message) {
        detail = errJson.error.message;
      }
    } catch {
      // Keep fallback message
    }
    throw new Error(detail);
  }
}

export async function listDriveBackups(accessToken: string): Promise<DriveBackupFileInfo[]> {
  const url = new URL('https://www.googleapis.com/drive/v3/files');
  url.searchParams.set('spaces', 'appDataFolder');
  url.searchParams.set('pageSize', '20');
  url.searchParams.set('orderBy', 'modifiedTime desc');
  url.searchParams.set('fields', 'files(id,name,modifiedTime,size,appProperties)');

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  await assertDriveOk(res);

  const data = (await res.json()) as {
    files?: Array<{
      id: string;
      name: string;
      modifiedTime?: string;
      size?: string;
      appProperties?: Record<string, string>;
    }>;
  };

  return (data.files ?? [])
    .filter((f) => f.id && f.name)
    .map((f) => ({
      id: f.id,
      name: f.name,
      modifiedTime: f.modifiedTime ?? '',
      sizeBytes: f.size ? Number.parseInt(f.size, 10) : null,
      appProperties: f.appProperties,
    }));
}

export async function uploadDriveBackup(params: {
  accessToken: string;
  payload: BackupPayload;
  existingFileId?: string | null;
}): Promise<DriveBackupFileInfo> {
  const { accessToken, payload, existingFileId } = params;
  const jsonText = JSON.stringify(payload);
  const { blob, isGzip } = await compressGzipIfSupported(jsonText);
  const fileName = isGzip ? DRIVE_GZIP_FILE_NAME : DRIVE_BACKUP_FILE_NAME;

  const metadata: Record<string, unknown> = {
    name: fileName,
    mimeType: isGzip ? 'application/gzip' : 'application/json',
    appProperties: {
      app: 'nepaayu-calendar',
      schema: payload.schema,
      version: String(payload.version),
      scope: payload.scope,
      compressed: isGzip ? 'gzip' : 'none',
      birthdaysCount: String(payload.birthdays?.length ?? 0),
      holidaysCount: String(payload.customHolidays?.length ?? 0),
      remindersCount: String(payload.customReminders?.length ?? 0),
      includesPreferences: payload.preferences ? '1' : '0',
    },
  };

  if (!existingFileId) {
    metadata.parents = ['appDataFolder'];
  }

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json; charset=UTF-8' }),
  );
  form.append('file', blob, fileName);

  const endpoint = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,name,modifiedTime,size,appProperties`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size,appProperties';

  const res = await fetch(endpoint, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: form,
  });
  await assertDriveOk(res);

  const created = (await res.json()) as {
    id: string;
    name: string;
    modifiedTime?: string;
    size?: string;
    appProperties?: Record<string, string>;
  };

  return {
    id: created.id,
    name: created.name,
    modifiedTime: created.modifiedTime ?? new Date().toISOString(),
    sizeBytes: created.size ? Number.parseInt(created.size, 10) : blob.size,
    appProperties: created.appProperties,
  };
}

export async function downloadDriveBackup(accessToken: string, fileId: string): Promise<string> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  await assertDriveOk(res);
  return await readResponseAsText(res);
}

export async function deleteDriveBackup(accessToken: string, fileId: string): Promise<void> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  await assertDriveOk(res);
}
