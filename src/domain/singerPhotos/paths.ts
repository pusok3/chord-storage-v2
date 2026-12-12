export const SINGER_PHOTOS_DIR = 'singer-photos';
export const SINGER_PHOTO_PATTERN = /^singer-photos\/[A-Za-z0-9._-]+\.(webp|jpe?g|png)$/i;

/**
 * Only a flat file directly inside singer-photos may be referenced. This keeps
 * both runtime file access and ZIP restore paths inside the private photo store.
 */
export function isSafeSingerPhotoPath(value: string | null | undefined): value is string {
  if (!value) return false;
  if (value.startsWith('/') || value.includes('\\') || value.includes('..')) return false;
  return SINGER_PHOTO_PATTERN.test(value);
}

export function isSupportedImageBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  // PNG
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return true;
  }
  // WebP
  return (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  );
}
