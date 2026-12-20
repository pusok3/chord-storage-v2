import { SINGER_PHOTOS_DIR } from '@/domain/singerPhotos/paths';

/**
 * Default profile pictures for the eight starter singers. The key is the
 * normalized singer name and the value is the file beneath assets/images/singers.
 */
export const DEFAULT_SINGER_PHOTO_FILE_NAMES: Record<string, string> = {
  'ate pam': 'ate-pam.jpg',
  chin: 'chin.jpg',
  jhoanah: 'jhoanah.jpg',
  princess: 'princess.jpg',
  jun: 'jun.jpg',
  jonathan: 'jonathan.jpg',
  nicole: 'nicole.jpg',
  godwin: 'godwin.jpg',
};

function normalizeSingerName(name: string): string {
  return name.trim().toLowerCase();
}

export function defaultSingerPhotoPath(name: string): string | null {
  const fileName = DEFAULT_SINGER_PHOTO_FILE_NAMES[normalizeSingerName(name)];
  return fileName ? `${SINGER_PHOTOS_DIR}/default-${fileName}` : null;
}
