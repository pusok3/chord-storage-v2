import { strToU8 } from 'fflate';
import { File } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';

import { createBackupZipFromLibrary } from '@/db/backup';
import { getCreatorModeEnabled } from '@/db/dataSync';
import {
  DATA_BACKUP_FILE,
  DATA_SYNC_FILE,
  DATA_SYNC_FOLDER_URL,
  parseDataSyncManifest,
  type DataSyncManifest,
} from '@/domain/dataSync';
import { extractDriveFolderId } from '@/domain/updates/updateManifest';
import { writeCacheBytes } from '@/lib/files';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

export type CreatorSyncResult = {
  revision: number;
  sha256: string;
};

export function isCreatorDataSyncConfigured(): boolean {
  return Boolean(
    process.env.EXPO_PUBLIC_DATA_SYNC_CLIENT_ID?.trim() &&
      process.env.EXPO_PUBLIC_DATA_SYNC_CLIENT_SECRET?.trim() &&
      process.env.EXPO_PUBLIC_DATA_SYNC_REFRESH_TOKEN?.trim() &&
      process.env.EXPO_PUBLIC_CREATOR_MODE_KEY?.trim(),
  );
}

async function accessToken(): Promise<string> {
  const clientId = process.env.EXPO_PUBLIC_DATA_SYNC_CLIENT_ID?.trim();
  const clientSecret = process.env.EXPO_PUBLIC_DATA_SYNC_CLIENT_SECRET?.trim();
  const refreshToken = process.env.EXPO_PUBLIC_DATA_SYNC_REFRESH_TOKEN?.trim();
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Creator sync is not configured in this build.');
  }
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  let payload: { access_token?: string; error_description?: string; error?: string };
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    throw new Error('Google OAuth returned an invalid response.');
  }
  if (!response.ok || !payload.access_token) {
    throw new Error(
      `Creator Google authorization failed: ${payload.error_description ?? payload.error ?? response.status}.`,
    );
  }
  return payload.access_token;
}

async function findFile(token: string, folderId: string, name: string): Promise<string | null> {
  const escaped = name.replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `name = '${escaped}' and '${folderId}' in parents and trashed = false`,
    fields: 'files(id,name)',
    pageSize: '10',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  const response = await fetch(`${DRIVE_API}/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error(`Google Drive lookup failed (HTTP ${response.status}).`);
  }
  const payload = (await response.json()) as { files?: { id?: string; name?: string }[] };
  const matches = (payload.files ?? []).filter((file) => file.id && file.name === name);
  if (matches.length > 1) {
    throw new Error(`There is more than one ${name} in the creator data folder.`);
  }
  return matches[0]?.id ?? null;
}

async function ensureFile(
  token: string,
  folderId: string,
  name: string,
  mimeType: string,
): Promise<string> {
  const existing = await findFile(token, folderId, name);
  if (existing) return existing;
  const response = await fetch(`${DRIVE_API}/files?fields=id`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name, mimeType, parents: [folderId] }),
  });
  const payload = (await response.json()) as { id?: string };
  if (!response.ok || !payload.id) {
    throw new Error(`Could not create ${name} in Google Drive (HTTP ${response.status}).`);
  }
  return payload.id;
}

async function uploadFile(
  token: string,
  folderId: string,
  file: File,
  name: string,
  mimeType: string,
): Promise<void> {
  const fileId = await ensureFile(token, folderId, name, mimeType);
  const sessionResponse = await fetch(
    `${UPLOAD_API}/${encodeURIComponent(fileId)}?uploadType=resumable&fields=id,name,size`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name, mimeType }),
    },
  );
  const location = sessionResponse.headers.get('Location') ?? sessionResponse.headers.get('location');
  if (!sessionResponse.ok || !location) {
    throw new Error(`Could not start ${name} upload (HTTP ${sessionResponse.status}).`);
  }
  const result = await FileSystem.uploadAsync(location, file.uri, {
    httpMethod: 'PUT',
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers: { 'Content-Type': mimeType },
  });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Google Drive upload failed for ${name} (HTTP ${result.status}).`);
  }
}

async function readRemoteManifest(
  token: string,
  folderId: string,
): Promise<{ revision: number; manifest: DataSyncManifest | null }> {
  const fileId = await findFile(token, folderId, DATA_SYNC_FILE);
  if (!fileId) return { revision: 0, manifest: null };
  const response = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok) throw new Error(`Could not read ${DATA_SYNC_FILE} (HTTP ${response.status}).`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(await response.text());
  } catch {
    throw new Error(`${DATA_SYNC_FILE} is not valid JSON.`);
  }
  const manifest = parseDataSyncManifest(parsed);
  return { revision: manifest.revision, manifest };
}

let queue: Promise<unknown> = Promise.resolve();

/** Creator-mode hook: uploads one full backup after a song save. */
export async function syncCreatorBackupAfterSave(
  appVersion: string,
  song: { id: number; title: string },
): Promise<CreatorSyncResult | null> {
  if (!(await getCreatorModeEnabled())) return null;
  const job = queue.then(async () => {
    const folderId = extractDriveFolderId(DATA_SYNC_FOLDER_URL);
    const token = await accessToken();
    const current = await readRemoteManifest(token, folderId);
    const backup = await createBackupZipFromLibrary(appVersion);
    const backupFile = await writeCacheBytes(DATA_BACKUP_FILE, backup.bytes);
    const sha256 = (await new File(backupFile.uri).digest('SHA-256')).toLowerCase();
    await uploadFile(token, folderId, backupFile, DATA_BACKUP_FILE, 'application/zip');
    const revision = current.revision + 1;
    const manifest: DataSyncManifest = {
      revision,
      backupFileName: DATA_BACKUP_FILE,
      sha256,
      updatedAt: new Date().toISOString(),
      songId: song.id,
      songTitle: song.title,
      appVersion,
    };
    const manifestFile = await writeCacheBytes(
      DATA_SYNC_FILE,
      strToU8(`${JSON.stringify(manifest, null, 2)}\n`),
    );
    await uploadFile(token, folderId, manifestFile, DATA_SYNC_FILE, 'application/json');
    return { revision, sha256 };
  });
  queue = job.catch(() => undefined);
  return job;
}
