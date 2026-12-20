import { File } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import { strToU8 } from 'fflate';

import { getCreatorModeEnabled } from '@/db/dataSync';
import { getAppMode } from '@/db/settings';
import type { AppMode } from '@/domain/appMode';
import { getCreatorCode } from '@/domain/creatorCode';
import { getSongLyrics } from '@/db/lyrics';
import { markCreatorPatchUploaded } from '@/db/creatorPatches';
import { getSong, listSongSingerRows } from '@/db/songs';
import {
  CREATOR_PATCH_FORMAT,
  CREATOR_PATCH_FOLDER_URL,
  CREATOR_PATCH_LATEST_FILE,
  CREATOR_PATCH_VERSION,
  creatorPatchFileName,
  parseCreatorPatchLatest,
  type CreatorPatch,
  type CreatorPatchAssignment,
  type CreatorPatchSinger,
} from '@/domain/creatorPatch';
import { extractDriveFolderId } from '@/domain/updates/updateManifest';
import { writeCacheBytes } from '@/lib/files';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

export type CreatorPatchUploadResult = { patch: number };

export function isCreatorPatchSyncConfigured(mode: AppMode): boolean {
  return Boolean(
    process.env.EXPO_PUBLIC_DATA_SYNC_CLIENT_ID?.trim() &&
      process.env.EXPO_PUBLIC_DATA_SYNC_CLIENT_SECRET?.trim() &&
      process.env.EXPO_PUBLIC_DATA_SYNC_REFRESH_TOKEN?.trim() &&
      getCreatorCode(mode) &&
      CREATOR_PATCH_FOLDER_URL,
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
  if (!response.ok) throw new Error(`Google Drive lookup failed (HTTP ${response.status}).`);
  const payload = (await response.json()) as { files?: { id?: string; name?: string }[] };
  const matches = (payload.files ?? []).filter((file) => file.id && file.name === name);
  if (matches.length > 1) {
    throw new Error(`There is more than one ${name} in the creator patch folder.`);
  }
  return matches[0]?.id ?? null;
}

async function readLatestPatch(token: string, folderId: string): Promise<number> {
  const fileId = await findFile(token, folderId, CREATOR_PATCH_LATEST_FILE);
  if (!fileId) return 0;
  const response = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok) {
    throw new Error(`Could not read ${CREATOR_PATCH_LATEST_FILE} (HTTP ${response.status}).`);
  }
  const latest = parseCreatorPatchLatest(JSON.parse(await response.text()));
  return latest.latestPatch;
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

async function uploadJson(
  token: string,
  folderId: string,
  name: string,
  value: unknown,
): Promise<void> {
  const file = await writeCacheBytes(name, strToU8(`${JSON.stringify(value, null, 2)}\n`));
  await uploadFile(token, folderId, file, name, 'application/json');
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Creator-mode hook: uploads one numbered patch containing exactly one song.
 * The immutable patch is written first; the latest pointer is written last.
 */
export async function syncCreatorPatchAfterSave(
  appVersion: string,
  songId: number,
  previous: { title: string | null; artist: string | null },
): Promise<CreatorPatchUploadResult | null> {
  const mode = (await getAppMode()) ?? 'musician';
  if (!(await getCreatorModeEnabled(mode))) return null;
  const job = queue.then(async () => {
    if (!CREATOR_PATCH_FOLDER_URL) {
      throw new Error('The creator patch folder URL is not configured.');
    }
    const folderId = extractDriveFolderId(CREATOR_PATCH_FOLDER_URL);
    const token = await accessToken();
    const latestPatch = await readLatestPatch(token, folderId);
    const patchNumber = latestPatch + 1;
    const song = await getSong(songId);
    if (!song) throw new Error('The saved song could not be loaded for the creator patch.');
    const lyrics = await getSongLyrics(songId);
    const rows = await listSongSingerRows(songId);
    const singerRows = [...rows.active, ...rows.archived].filter(
      (row) => row.assignedKey != null,
    );
    const singers: CreatorPatchSinger[] = singerRows.map((row) => ({
      singerId: row.singerId,
      name: row.singerName,
      archivedAt: row.archived ? (row.archivedAt ?? null) : null,
    }));
    const assignments: CreatorPatchAssignment[] = singerRows.map((row) => ({
      singerId: row.singerId,
      key: row.assignedKey!,
    }));
    const patch: CreatorPatch = {
      format: CREATOR_PATCH_FORMAT,
      version: CREATOR_PATCH_VERSION,
      patch: patchNumber,
      createdAt: new Date().toISOString(),
      appVersion,
      operation: 'upsert',
      creatorRole: mode,
      song: {
        id: song.id,
        title: song.title,
        artist: song.artist,
        bpm: song.bpm,
        timeSignature: song.timeSignature,
        originalKey: song.originalKey,
        transposeValue: song.transposeValue,
        intro: song.intro,
        verse: song.verse,
        preChorus: song.preChorus,
        chorus: song.chorus,
        instrumental: song.instrumental,
        bridge: song.bridge,
        outro: song.outro,
        lyrics,
        createdAt: song.createdAt,
        updatedAt: song.updatedAt,
      },
      previousTitle: previous.title,
      previousArtist: previous.artist,
      singers,
      assignments,
    };
    const fileName = creatorPatchFileName(patchNumber);
    await uploadJson(token, folderId, fileName, patch);
    const latest = {
      format: CREATOR_PATCH_FORMAT,
      version: CREATOR_PATCH_VERSION,
      latestPatch: patchNumber,
      latestFileName: fileName,
      updatedAt: new Date().toISOString(),
    };
    await uploadJson(token, folderId, CREATOR_PATCH_LATEST_FILE, latest);
    // A creator's own save is already the newest patch. Tag the song locally
    // and advance the applied patch number so a Pull is not needed to see
    // the verified check next to their own work.
    await markCreatorPatchUploaded(songId, patchNumber, mode);
    return { patch: patchNumber };
  });
  queue = job.catch(() => undefined);
  return job;
}
