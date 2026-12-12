import {
  strFromU8,
  strToU8,
  unzipSync,
  zipSync,
  type Zippable,
} from 'fflate';

import {
  BackupDocument,
  parseBackupDocument,
  validateBackupData,
} from '@/domain/backup/backupFormat';
import {
  isSafeSingerPhotoPath,
  isSupportedImageBytes,
} from '@/domain/singerPhotos/paths';

export const MAX_BACKUP_PACKAGE_BYTES = 100 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;
const MANIFEST_NAME = 'manifest.json';

export type BackupPhotoFile = {
  path: string;
  bytes: Uint8Array;
};

export type BackupPackage = {
  document: BackupDocument;
  photos: BackupPhotoFile[];
  skippedPhotoCount: number;
};

async function zipAsync(entries: Zippable): Promise<Uint8Array> {
  // fflate's asynchronous API uses Web Workers, which React Native does not
  // provide. Yield once, then run the synchronous ZIP pass. Pictures are
  // already compressed, so this work is small and does not freeze the UI.
  await new Promise((resolve) => setTimeout(resolve, 0));
  return zipSync(entries, { level: 0 });
}

async function unzipAsync(bytes: Uint8Array): Promise<Record<string, Uint8Array>> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  return unzipSync(bytes);
}

export async function buildBackupZip(
  document: BackupDocument,
  photos: BackupPhotoFile[],
): Promise<Uint8Array> {
  validateBackupData(document.data);
  const entries: Zippable = {
    [MANIFEST_NAME]: [strToU8(JSON.stringify(document)), { level: 6 }],
  };
  const seen = new Set<string>();
  for (const photo of photos) {
    if (!isSafeSingerPhotoPath(photo.path) || seen.has(photo.path)) {
      throw new Error('A singer picture path is invalid or duplicated.');
    }
    seen.add(photo.path);
    if (!isSupportedImageBytes(photo.bytes)) {
      throw new Error(`Picture ${photo.path} is not a supported image.`);
    }
    entries[photo.path] = [photo.bytes, { level: 0 }];
  }
  return zipAsync(entries);
}

export async function parseBackupZip(bytes: Uint8Array): Promise<BackupPackage> {
  if (bytes.byteLength > MAX_BACKUP_PACKAGE_BYTES) {
    throw new Error('This backup package is too large to restore.');
  }
  let entries: Record<string, Uint8Array>;
  try {
    entries = await unzipAsync(bytes);
  } catch {
    throw new Error('This file is not a readable ZIP backup package.');
  }

  const manifestBytes = entries[MANIFEST_NAME];
  if (!manifestBytes) {
    throw new Error('The backup package is missing its manifest.');
  }
  if (manifestBytes.byteLength > MAX_MANIFEST_BYTES) {
    throw new Error('The backup manifest is too large.');
  }

  let manifestText: string;
  try {
    manifestText = strFromU8(manifestBytes);
  } catch {
    throw new Error('The backup manifest is not valid UTF-8.');
  }

  const document = parseBackupDocument(manifestText);
  const photos: BackupPhotoFile[] = [];
  let skippedPhotoCount = 0;

  for (const singer of document.data.singers) {
    if (!singer.photoPath) continue;
    const photoBytes = entries[singer.photoPath];
    if (
      !photoBytes ||
      photoBytes.byteLength === 0 ||
      photoBytes.byteLength > MAX_PHOTO_BYTES ||
      !isSupportedImageBytes(photoBytes)
    ) {
      singer.photoPath = null;
      skippedPhotoCount += 1;
      continue;
    }
    photos.push({ path: singer.photoPath, bytes: photoBytes });
  }

  return { document, photos, skippedPhotoCount };
}


export type ParsedBackupSource = {
  kind: 'zip' | 'json';
  document: BackupDocument;
  package: BackupPackage | null;
  photoCount: number;
  skippedPhotoCount: number;
};

export async function parseBackupBytes(bytes: Uint8Array): Promise<ParsedBackupSource> {
  if (bytes.byteLength >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const parsed = await parseBackupZip(bytes);
    return {
      kind: 'zip',
      document: parsed.document,
      package: parsed,
      photoCount: parsed.photos.length,
      skippedPhotoCount: parsed.skippedPhotoCount,
    };
  }
  let text: string;
  try {
    text = strFromU8(bytes);
  } catch {
    throw new Error('This backup is not valid UTF-8 or a ZIP package.');
  }
  const document = parseBackupDocument(text);
  return {
    kind: 'json',
    document,
    package: null,
    photoCount: 0,
    skippedPhotoCount: 0,
  };
}
