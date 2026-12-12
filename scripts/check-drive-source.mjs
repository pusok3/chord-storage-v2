#!/usr/bin/env node
/**
 * Read-only diagnostic for the public Google Drive update folder.
 * Prints no API key. Usage: npm run check:drive-source
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'release.config.json'), 'utf8'));
const key = process.env.EXPO_PUBLIC_GOOGLE_DRIVE_API_KEY?.trim() ?? '';
const folderId = config.folderId;

if (!key) {
  console.error('EXPO_PUBLIC_GOOGLE_DRIVE_API_KEY is not set. Put it in .env.release.local.');
  process.exit(2);
}

const params = new URLSearchParams({
  q: `'${folderId}' in parents and trashed = false`,
  fields: 'files(id,name,size,mimeType,modifiedTime)',
  pageSize: '100',
  supportsAllDrives: 'true',
  includeItemsFromAllDrives: 'true',
  key,
});

console.log(`Checking public Drive folder ${folderId}…`);
console.log(`API key: configured (${key.length} characters; value not printed)`);
const response = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
if (!response.ok) {
  const body = await response.text();
  console.error(`Drive API failed (HTTP ${response.status}): ${body.slice(0, 500)}`);
  process.exit(1);
}
const data = await response.json();
const files = Array.isArray(data.files) ? data.files : [];
console.log(`Folder listing succeeded: ${files.length} file(s).`);
for (const file of files) {
  console.log(`- ${file.name}${file.size ? ` (${file.size} bytes)` : ''}`);
}

const manifestFile = files.find((file) => file.name === config.manifestFileName);
if (!manifestFile) {
  console.error(`Missing ${config.manifestFileName}.`);
  process.exit(1);
}
const mediaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(manifestFile.id)}?alt=media&supportsAllDrives=true&key=${encodeURIComponent(key)}`;
const manifestResponse = await fetch(mediaUrl);
if (!manifestResponse.ok) {
  console.error(`Could not read ${config.manifestFileName}: HTTP ${manifestResponse.status}`);
  process.exit(1);
}
const manifest = await manifestResponse.json();
console.log('Manifest:');
console.log(JSON.stringify(manifest, null, 2));

const expectedApk = String(manifest.apkFileName ?? '');
if (!files.some((file) => file.name === expectedApk)) {
  console.error(`Manifest points to ${expectedApk}, but that file is not in the folder.`);
  console.error(`The release tool uploads it as ${config.apkFileName}.`);
  process.exit(1);
}
const apk = files.find((file) => file.name === expectedApk);
console.log(`APK found: ${apk.name} (${apk.size ?? 'unknown'} bytes).`);
console.log('Drive update source is readable and consistent.');
