import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export async function writeCacheFile(fileName: string, content: string): Promise<File> {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '-');
  const file = new File(Paths.cache, safeName);
  if (file.exists) file.delete();
  file.create({ intermediates: true, overwrite: true });
  await file.write(content);
  return file;
}

export async function writeCacheBytes(fileName: string, content: Uint8Array): Promise<File> {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '-');
  const file = new File(Paths.cache, safeName);
  if (file.exists) file.delete();
  file.create({ intermediates: true, overwrite: true });
  await file.write(content);
  return file;
}

export async function shareFile(
  file: File,
  mimeType: string,
  dialogTitle: string,
  uti?: string,
): Promise<void> {
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('Sharing is not available on this device.');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType,
    dialogTitle,
    UTI: uti,
  });
}
