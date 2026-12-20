import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { DEFAULT_SINGER_PHOTO_FILE_NAMES } from '@/domain/singerPhotos/defaults';
import { SINGER_PHOTOS_DIR } from '@/domain/singerPhotos/paths';

const PHOTO_MODULES: Record<string, number> = {
  'ate pam': require('../../assets/images/singers/ate-pam.jpg'),
  chin: require('../../assets/images/singers/chin.jpg'),
  jhoanah: require('../../assets/images/singers/jhoanah.jpg'),
  princess: require('../../assets/images/singers/princess.jpg'),
  jun: require('../../assets/images/singers/jun.jpg'),
  jonathan: require('../../assets/images/singers/jonathan.jpg'),
  nicole: require('../../assets/images/singers/nicole.jpg'),
  godwin: require('../../assets/images/singers/godwin.jpg'),
};

/**
 * Copies bundled default pictures into document storage when they are missing.
 * The database photo_path points at these stable default-*.jpg names.
 */
export async function ensureDefaultSingerPhotoFiles(): Promise<void> {
  const directory = new Directory(Paths.document, SINGER_PHOTOS_DIR);
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }

  for (const [name, fileName] of Object.entries(DEFAULT_SINGER_PHOTO_FILE_NAMES)) {
    const destination = new File(Paths.document, SINGER_PHOTOS_DIR, `default-${fileName}`);
    if (destination.exists && destination.size > 0) continue;
    try {
      // In a release Android build a bundled asset resolves to a drawable
      // resource name (not a file:// URI). Let expo-image decode that resource,
      // then write a normal JPEG copy into document storage.
      const loaded = await Image.loadAsync(PHOTO_MODULES[name]);
      const rendered = await ImageManipulator.manipulate(loaded).renderAsync();
      const saved = await rendered.saveAsync({ compress: 0.9, format: SaveFormat.JPEG });
      const source = new File(saved.uri);
      if (!source.exists) continue;
      if (destination.exists) destination.delete();
      await source.move(destination);
    } catch {
      // Best effort: a missing default picture should never block app start.
    }
  }
}
