import { strToU8, zipSync } from 'fflate';

import {
  createBackupDocument,
  type BackupData,
} from '@/domain/backup/backupFormat';
import {
  buildBackupZip,
  parseBackupBytes,
} from '@/domain/backup/backupPackage';

const NOW = '2026-01-01T00:00:00.000Z';

function data(photoPath: string | null = null): BackupData {
  return {
    songs: [
      {
        id: 1,
        title: 'Song',
        artist: 'Artist',
        bpm: 120,
        timeSignature: '4/4',
        originalKey: 'D',
        transposeValue: 0,
        intro: 'D-G',
        verse: '',
        preChorus: '',
        chorus: '',
        instrumental: '',
        bridge: '',
        outro: '',
        isHome: true,
        homeAddedAt: NOW,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    singers: [
      {
        id: 1,
        name: 'Grace',
        archivedAt: null,
        photoPath,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    assignments: [
      {
        id: 1,
        songId: 1,
        singerId: 1,
        assignedKey: 'E',
        legacyCurrentKeyId: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    importBatches: [],
    legacyCurrentKeys: [],
    settings: { theme_mode: 'system', active_singer_id: '1' },
    lineups: [
      {
        id: 1,
        date: '2026-12-13',
        mode: 'single',
        songLeaderId: 1,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    lineupSongs: [
      {
        id: 1,
        lineupId: 1,
        songId: 1,
        songLeaderId: 1,
        position: 0,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
  };
}

function jpegBytes(size = 128): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return bytes;
}

describe('ZIP backup package', () => {
  it('round-trips the manifest and picture bytes without Base64', async () => {
    const path = 'singer-photos/1-grace.jpg';
    const document = createBackupDocument(data(path), '2.0.0');
    const zipBytes = await buildBackupZip(document, [{ path, bytes: jpegBytes() }]);
    expect(zipBytes[0]).toBe(0x50);
    expect(zipBytes[1]).toBe(0x4b);

    const parsed = await parseBackupBytes(zipBytes);
    expect(parsed.kind).toBe('zip');
    expect(parsed.photoCount).toBe(1);
    expect(parsed.skippedPhotoCount).toBe(0);
    expect(parsed.document.data.singers[0].photoPath).toBe(path);
    expect(parsed.package?.photos[0].bytes.byteLength).toBe(128);
    expect(parsed.document.data.lineups[0].date).toBe('2026-12-13');
    expect(parsed.document.data.lineupSongs[0].songId).toBe(1);
    expect(parsed.document.schemaVersion).toBe(4);
  });

  it('falls back gracefully when a referenced picture is absent or corrupt', async () => {
    const missingPath = 'singer-photos/1-missing.jpg';
    const missingDocument = createBackupDocument(data(missingPath), '2.0.0');
    const missingZip = await buildBackupZip(missingDocument, []);
    const missing = await parseBackupBytes(missingZip);
    expect(missing.photoCount).toBe(0);
    expect(missing.skippedPhotoCount).toBe(1);
    expect(missing.document.data.singers[0].photoPath).toBeNull();

    const corruptPath = 'singer-photos/1-corrupt.jpg';
    const corruptDocument = createBackupDocument(data(corruptPath), '2.0.0');
    const corruptZip = zipSync({
      'manifest.json': strToU8(JSON.stringify(corruptDocument)),
      [corruptPath]: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
    });
    const corrupt = await parseBackupBytes(corruptZip);
    expect(corrupt.photoCount).toBe(0);
    expect(corrupt.skippedPhotoCount).toBe(1);
    expect(corrupt.document.data.singers[0].photoPath).toBeNull();
  });

  it('still accepts a legacy JSON backup without pictures', async () => {
    const legacy = createBackupDocument(data(null), '1.1.0');
    (legacy as { version: number }).version = 1;
    (legacy as { schemaVersion: number }).schemaVersion = 1;
    const parsed = await parseBackupBytes(strToU8(JSON.stringify(legacy)));
    expect(parsed.kind).toBe('json');
    expect(parsed.photoCount).toBe(0);
    expect(parsed.package).toBeNull();
    expect(parsed.document.data.singers[0].photoPath).toBeNull();
  });

  it('rejects a traversing picture path before writing anything', async () => {
    const bad = data('../outside.jpg');
    expect(() => createBackupDocument(bad, '2.0.0')).not.toThrow();
    await expect(
      buildBackupZip(createBackupDocument(bad, '2.0.0'), []),
    ).rejects.toThrow();
  });
});
