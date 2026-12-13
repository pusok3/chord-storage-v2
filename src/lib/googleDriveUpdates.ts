import { extractDriveFolderId } from '@/domain/updates/updateManifest';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const REQUEST_TIMEOUT_MS = 20_000;

export type DriveFile = {
  id: string;
  name: string;
  size: number | null;
  mimeType: string | null;
  modifiedTime: string | null;
};

export type UpdateErrorCode =
  | 'configuration'
  | 'network'
  | 'not_found'
  | 'permission'
  | 'invalid_response';

export class UpdateServiceError extends Error {
  code: UpdateErrorCode;

  constructor(code: UpdateErrorCode, message: string) {
    super(message);
    this.name = 'UpdateServiceError';
    this.code = code;
  }
}

function apiKey(): string {
  const key = process.env.EXPO_PUBLIC_GOOGLE_DRIVE_API_KEY?.trim() ?? '';
  if (!key) {
    throw new UpdateServiceError(
      'configuration',
      'Update checks need a Google Drive API key in this build. See docs/UPDATES.md.',
    );
  }
  return key;
}

export function isDriveApiConfigured(): boolean {
  return Boolean(process.env.EXPO_PUBLIC_GOOGLE_DRIVE_API_KEY?.trim());
}

async function driveFetch(url: string): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    return response;
  } catch {
    if (controller.signal.aborted) {
      throw new UpdateServiceError('network', 'Google Drive took too long to respond.');
    }
    throw new UpdateServiceError(
      'network',
      "Couldn't reach Google Drive. Check your internet connection.",
    );
  } finally {
    clearTimeout(timeout);
  }
}

function responseError(status: number): UpdateServiceError {
  if (status === 401 || status === 403) {
    return new UpdateServiceError(
      'permission',
      'Google Drive denied access. Check that the folder is shared as “Anyone with the link” and the API key is valid.',
    );
  }
  if (status === 404) {
    return new UpdateServiceError(
      'not_found',
      'The Google Drive folder or file was not found.',
    );
  }
  return new UpdateServiceError(
    'network',
    `Google Drive returned an error (HTTP ${status}).`,
  );
}

export async function listDriveFiles(
  folderUrl: string,
  fileName: string,
): Promise<DriveFile[]> {
  const folderId = extractDriveFolderId(folderUrl);
  const key = apiKey();
  const escapedName = fileName.replace(/'/g, "\\'");
  const query = `name = '${escapedName}' and '${folderId}' in parents and trashed = false`;
  const params = new URLSearchParams({
    q: query,
    fields: 'files(id,name,size,mimeType,modifiedTime)',
    pageSize: '10',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    key,
  });
  const response = await driveFetch(`${DRIVE_API}/files?${params.toString()}`);
  if (!response.ok) throw responseError(response.status);
  let payload: { files?: Record<string, unknown>[] };
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    throw new UpdateServiceError('invalid_response', 'Google Drive returned an invalid response.');
  }
  return (payload.files ?? []).map((file) => ({
    id: String(file.id ?? ''),
    name: String(file.name ?? ''),
    size: file.size == null ? null : Number(file.size),
    mimeType: file.mimeType == null ? null : String(file.mimeType),
    modifiedTime: file.modifiedTime == null ? null : String(file.modifiedTime),
  })).filter((file) => file.id && file.name === fileName);
}

export async function readDriveTextFile(
  folderUrl: string,
  fileName: string,
): Promise<string> {
  const files = await listDriveFiles(folderUrl, fileName);
  if (files.length === 0) {
    throw new UpdateServiceError(
      'not_found',
      `${fileName} was not found in the configured Google Drive folder.`,
    );
  }
  if (files.length > 1) {
    throw new UpdateServiceError(
      'invalid_response',
      `There is more than one ${fileName} in the update folder. Keep only one.`,
    );
  }
  const key = apiKey();
  const params = new URLSearchParams({
    alt: 'media',
    supportsAllDrives: 'true',
    key,
  });
  const response = await driveFetch(
    `${DRIVE_API}/files/${encodeURIComponent(files[0].id)}?${params.toString()}`,
  );
  if (!response.ok) throw responseError(response.status);
  return response.text();
}

export async function findDriveFile(
  folderUrl: string,
  fileName: string,
): Promise<{ file: DriveFile; downloadUrl: string }> {
  const files = await listDriveFiles(folderUrl, fileName);
  if (files.length === 0) {
    throw new UpdateServiceError(
      'not_found',
      `${fileName} was not found in the configured Google Drive folder.`,
    );
  }
  if (files.length > 1) {
    throw new UpdateServiceError(
      'invalid_response',
      `There is more than one ${fileName} in the update folder. Keep only one.`,
    );
  }
  const file = files[0];
  if (file.size == null || !Number.isFinite(file.size) || file.size <= 0) {
    throw new UpdateServiceError(
      'invalid_response',
      'Google Drive did not report a valid file size.',
    );
  }
  const params = new URLSearchParams({
    alt: 'media',
    supportsAllDrives: 'true',
    key: apiKey(),
  });
  return {
    file,
    downloadUrl: `${DRIVE_API}/files/${encodeURIComponent(file.id)}?${params.toString()}`,
  };
}

export async function findDriveApk(
  folderUrl: string,
  fileName: string,
): Promise<{ file: DriveFile; downloadUrl: string }> {
  const files = await listDriveFiles(folderUrl, fileName);
  if (files.length === 0) {
    throw new UpdateServiceError(
      'not_found',
      `${fileName} was not found in the configured Google Drive folder.`,
    );
  }
  if (files.length > 1) {
    throw new UpdateServiceError(
      'invalid_response',
      `There is more than one ${fileName} in the update folder. Keep only one.`,
    );
  }
  const file = files[0];
  if (file.size == null || !Number.isFinite(file.size) || file.size <= 0) {
    throw new UpdateServiceError('invalid_response', 'Google Drive did not report a valid APK size.');
  }
  const params = new URLSearchParams({
    alt: 'media',
    supportsAllDrives: 'true',
    key: apiKey(),
  });
  return {
    file,
    downloadUrl: `${DRIVE_API}/files/${encodeURIComponent(file.id)}?${params.toString()}`,
  };
}
