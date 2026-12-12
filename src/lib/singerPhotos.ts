import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { isSafeSingerPhotoPath, SINGER_PHOTOS_DIR } from '@/domain/singerPhotos/paths';

const MAX_DECODE_EDGE = 1024;
const MAX_AVATAR_EDGE = 512;

export function resolveSingerPhotoUri(photoPath: string | null | undefined): string | null {
  if (!isSafeSingerPhotoPath(photoPath)) return null;
  try {
    return new File(Paths.document, photoPath).uri;
  } catch {
    return null;
  }
}

function singerPhotosDirectory(): Directory {
  const directory = new Directory(Paths.document, SINGER_PHOTOS_DIR);
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }
  return directory;
}

function removeIfPresent(uri: string | null | undefined) {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Temporary picker/cache files may be inaccessible; cleanup is best-effort.
  }
}

async function renderFinal(
  decoded: Awaited<ReturnType<ReturnType<typeof ImageManipulator.manipulate>['renderAsync']>>,
  crop: { originX: number; originY: number; width: number; height: number } | null,
  target: number,
  format: SaveFormat,
) {
  const context = ImageManipulator.manipulate(decoded);
  if (crop) context.crop(crop);
  context.resize({ width: target, height: target });
  const finalRef = await context.renderAsync();
  return finalRef.saveAsync({ compress: 0.8, format });
}

async function storeSingerPhotoAsset(
  singerId: number,
  asset: ImagePicker.ImagePickerAsset,
): Promise<string | null> {
  let storedFile: File | null = null;
  let storedUri: string | null = null;
  try {
    // Decode at a bounded size first so camera originals never occupy full memory.
    const decoded = await ImageManipulator.manipulate(asset.uri, {
      maxWidth: MAX_DECODE_EDGE,
      maxHeight: MAX_DECODE_EDGE,
    }).renderAsync();

    const side = Math.min(decoded.width, decoded.height);
    if (!Number.isFinite(side) || side < 1) {
      throw new Error('The selected image could not be read.');
    }
    const crop =
      decoded.width === decoded.height
        ? null
        : {
            originX: Math.max(0, Math.floor((decoded.width - side) / 2)),
            originY: Math.max(0, Math.floor((decoded.height - side) / 2)),
            width: side,
            height: side,
          };
    const target = Math.max(1, Math.min(MAX_AVATAR_EDGE, side));

    let saved;
    let extension: 'webp' | 'jpg';
    try {
      saved = await renderFinal(decoded, crop, target, SaveFormat.WEBP);
      extension = 'webp';
    } catch {
      saved = await renderFinal(decoded, crop, target, SaveFormat.JPEG);
      extension = 'jpg';
    }
    storedUri = saved.uri;

    const directory = singerPhotosDirectory();
    const fileName = `${singerId}-${Crypto.randomUUID()}.${extension}`;
    storedFile = new File(directory, fileName);
    const renderedFile = new File(saved.uri);
    await renderedFile.move(storedFile);
    storedUri = null;
    return `${SINGER_PHOTOS_DIR}/${fileName}`;
  } catch (error) {
    if (storedFile?.exists) {
      try {
        storedFile.delete();
      } catch {
        // Best-effort cleanup.
      }
    }
    removeIfPresent(storedUri);
    removeIfPresent(asset.uri);
    throw error instanceof Error ? error : new Error(String(error));
  } finally {
    // The picked source is a temporary picker copy or an unsafe content URI.
    removeIfPresent(asset.uri);
  }
}

/**
 * Opens the Android photo picker with a square crop, downsamples while decoding,
 * and stores one compressed image in persistent document storage.
 */
export async function pickAndStoreSingerPhoto(singerId: number): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: false,
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.9,
    exif: false,
  });
  if (result.canceled) return null;
  return storeSingerPhotoAsset(singerId, result.assets[0]);
}

/**
 * Opens the device camera for a new singer profile picture. Permission is
 * requested at the point of use; the processed file is stored the same way as
 * a gallery image.
 */
export async function takeAndStoreSingerPhoto(singerId: number): Promise<string | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Camera permission is required to take a singer picture.');
  }
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.9,
    exif: false,
  });
  if (result.canceled) return null;
  return storeSingerPhotoAsset(singerId, result.assets[0]);
}

export function deleteSingerPhotoFile(photoPath: string | null | undefined): void {
  if (!isSafeSingerPhotoPath(photoPath)) return;
  try {
    const file = new File(Paths.document, photoPath);
    if (file.exists) file.delete();
  } catch {
    // A missing file is already effectively removed.
  }
}

export async function cleanupOrphanedSingerPhotos(referencedPaths: string[]): Promise<number> {
  const directory = new Directory(Paths.document, SINGER_PHOTOS_DIR);
  if (!directory.exists) return 0;
  const referenced = new Set(referencedPaths);
  let removed = 0;
  try {
    for (const entry of directory.list()) {
      if (!(entry instanceof File)) continue;
      const relative = `${SINGER_PHOTOS_DIR}/${entry.name}`;
      if (!referenced.has(relative)) {
        try {
          entry.delete();
          removed += 1;
        } catch {
          // Leave files we cannot remove; the next cleanup can retry.
        }
      }
    }
  } catch {
    return removed;
  }
  return removed;
}

export async function getSingerPhotoSize(photoPath: string | null | undefined): Promise<number> {
  if (!isSafeSingerPhotoPath(photoPath)) return 0;
  try {
    const file = new File(Paths.document, photoPath);
    return file.exists ? file.size : 0;
  } catch {
    return 0;
  }
}
