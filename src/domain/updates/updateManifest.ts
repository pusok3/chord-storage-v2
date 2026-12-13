const FALLBACK_UPDATE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1mF5QCPMw6D9D268604xhsR2fuC46P2-J?usp=sharing';

export const DEFAULT_UPDATE_FOLDER_URL =
  process.env.EXPO_PUBLIC_UPDATE_FOLDER_URL?.trim() || FALLBACK_UPDATE_FOLDER_URL;

/** The original official folder; saved URLs for it are migrated to the new default. */
export const LEGACY_UPDATE_FOLDER_URL =
  'https://drive.google.com/drive/folders/15uFptXQ7aM-Wa8xwe7pKmeHEqxw35qq3?usp=sharing';
export const LEGACY_UPDATE_FOLDER_ID = '15uFptXQ7aM-Wa8xwe7pKmeHEqxw35qq3';

export const UPDATE_FOLDER_SETTING_KEY = 'update_folder_url';

export type UpdateManifest = {
  versionCode: number;
  versionName: string;
  apkFileName: string;
  sha256: string;
  releaseNotes: string;
};

export type InstalledVersion = {
  versionCode: number;
  versionName: string;
};

export type UpdateComparison = 'newer' | 'same' | 'older';

const FOLDER_ID_PATTERN = /^[A-Za-z0-9_-]{10,}$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/i;
const MANIFEST_KEYS = new Set([
  'versionCode',
  'versionName',
  'apkFileName',
  'sha256',
  'releaseNotes',
]);

/** Accepts only an HTTPS Google Drive folder URL and returns its folder ID. */
export function extractDriveFolderId(input: string): string {
  const value = input.trim();
  if (!value) throw new Error('Enter a Google Drive folder URL.');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Enter a valid Google Drive folder URL.');
  }
  if (url.protocol !== 'https:') {
    throw new Error('The update folder must use HTTPS.');
  }
  if (url.hostname !== 'drive.google.com' && url.hostname !== 'www.drive.google.com') {
    throw new Error('Use a folder URL from Google Drive.');
  }
  const match = url.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([^/]+)\/?$/);
  const folderId = match?.[1] ?? '';
  if (!FOLDER_ID_PATTERN.test(folderId)) {
    throw new Error('The Google Drive folder URL is missing a valid folder ID.');
  }
  return folderId;
}

export function normalizeUpdateFolderUrl(input: string): string {
  extractDriveFolderId(input);
  return input.trim();
}

export function parseUpdateManifest(value: unknown): UpdateManifest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('The update file is not a valid JSON object.');
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!MANIFEST_KEYS.has(key)) {
      throw new Error(`The update file has an unexpected field: ${key}.`);
    }
  }
  const versionCode = Number(record.versionCode);
  if (!Number.isSafeInteger(versionCode) || versionCode < 1) {
    throw new Error('The update file has an invalid version code.');
  }
  if (typeof record.versionName !== 'string' || !record.versionName.trim()) {
    throw new Error('The update file has an invalid version name.');
  }
  if (
    typeof record.apkFileName !== 'string' ||
    !record.apkFileName.trim() ||
    record.apkFileName.includes('/') ||
    record.apkFileName.includes('\\') ||
    !record.apkFileName.toLowerCase().endsWith('.apk')
  ) {
    throw new Error('The update file has an invalid APK file name.');
  }
  if (typeof record.sha256 !== 'string' || !SHA256_PATTERN.test(record.sha256.trim())) {
    throw new Error('The update file has an invalid SHA-256 checksum.');
  }
  if (typeof record.releaseNotes !== 'string') {
    throw new Error('The update file is missing release notes.');
  }
  return {
    versionCode,
    versionName: record.versionName.trim(),
    apkFileName: record.apkFileName.trim(),
    sha256: record.sha256.trim().toLowerCase(),
    releaseNotes: record.releaseNotes.trim(),
  };
}

export function compareVersions(
  installed: InstalledVersion,
  remote: UpdateManifest,
): UpdateComparison {
  if (remote.versionCode > installed.versionCode) return 'newer';
  if (remote.versionCode === installed.versionCode) return 'same';
  return 'older';
}
