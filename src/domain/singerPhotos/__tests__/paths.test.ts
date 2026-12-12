import {
  isSafeSingerPhotoPath,
  isSupportedImageBytes,
} from '@/domain/singerPhotos/paths';

describe('singer photo paths', () => {
  it('accepts only flat files inside singer-photos with image extensions', () => {
    expect(isSafeSingerPhotoPath('singer-photos/1-abc.webp')).toBe(true);
    expect(isSafeSingerPhotoPath('singer-photos/12-uuid.jpg')).toBe(true);
    expect(isSafeSingerPhotoPath('singer-photos/1.png')).toBe(true);
    expect(isSafeSingerPhotoPath('singer-photos/../secret.webp')).toBe(false);
    expect(isSafeSingerPhotoPath('/singer-photos/1.webp')).toBe(false);
    expect(isSafeSingerPhotoPath('singer-photos/nested/1.webp')).toBe(false);
    expect(isSafeSingerPhotoPath('singer-photos/1.gif')).toBe(false);
    expect(isSafeSingerPhotoPath(null)).toBe(false);
  });

  it('recognizes supported compressed image signatures', () => {
    const jpeg = new Uint8Array(16);
    jpeg.set([0xff, 0xd8, 0xff, 0xe0]);
    const png = new Uint8Array(16);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const webp = new Uint8Array(16);
    webp.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(isSupportedImageBytes(jpeg)).toBe(true);
    expect(isSupportedImageBytes(png)).toBe(true);
    expect(isSupportedImageBytes(webp)).toBe(true);
    expect(isSupportedImageBytes(new Uint8Array(16))).toBe(false);
  });
});
