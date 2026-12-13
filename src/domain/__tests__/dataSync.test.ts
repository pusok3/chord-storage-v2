import { parseDataSyncManifest } from '@/domain/dataSync';

describe('creator data manifest', () => {
  it('accepts a valid revision', () => {
    const manifest = parseDataSyncManifest({
      revision: 3,
      backupFileName: 'data-backup.zip',
      sha256: 'a'.repeat(64),
      updatedAt: '2026-12-13T00:00:00.000Z',
      songId: 7,
      songTitle: 'Song',
    });
    expect(manifest.revision).toBe(3);
    expect(manifest.songTitle).toBe('Song');
  });

  it('rejects bad revisions, filenames, and checksums', () => {
    expect(() =>
      parseDataSyncManifest({
        revision: 0,
        backupFileName: 'data-backup.zip',
        sha256: 'a'.repeat(64),
        updatedAt: 'today',
      }),
    ).toThrow();
    expect(() =>
      parseDataSyncManifest({
        revision: 1,
        backupFileName: '../data.zip',
        sha256: 'a'.repeat(64),
        updatedAt: 'today',
      }),
    ).toThrow();
    expect(() =>
      parseDataSyncManifest({
        revision: 1,
        backupFileName: 'data-backup.zip',
        sha256: 'short',
        updatedAt: 'today',
      }),
    ).toThrow();
  });
});
