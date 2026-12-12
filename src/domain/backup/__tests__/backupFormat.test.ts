import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  createBackupDocument,
  parseBackupDocument,
  type BackupData,
} from '@/domain/backup/backupFormat';

const NOW = '2026-01-01T00:00:00.000Z';

function validData(): BackupData {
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
        homeAddedAt: '2026-01-01T00:00:00.000Z',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    singers: [
      { id: 1, name: 'Singer A', archivedAt: null, photoPath: null, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 2, name: 'Singer B', archivedAt: '2026-02-01T00:00:00.000Z', photoPath: null, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-02-01T00:00:00.000Z' },
    ],
    assignments: [
      { id: 1, songId: 1, singerId: 1, assignedKey: 'E', legacyCurrentKeyId: 1, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 2, songId: 1, singerId: 2, assignedKey: 'F#', legacyCurrentKeyId: null, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
    ],
    importBatches: [
      { id: 1, fileName: 'legacy.csv', fileSha256: 'abc', importedAt: '2026-01-01T00:00:00.000Z', sourceRowCount: 1 },
    ],
    legacyCurrentKeys: [
      {
        id: 1,
        batchId: 1,
        songId: 1,
        sourceRowNumber: 1,
        legacyCurrentKey: 'E',
        legacyOriginalKey: 'D',
        conversionSourceKey: 'E',
        sourceKeyCorrected: false,
        targetOriginalKey: 'D',
        confidence: 'normal',
        reviewState: 'not_required',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    settings: { theme_mode: 'system', active_singer_id: '1' },
    lineups: [],
    lineupSongs: [],
  };
}

describe('full backup format', () => {
  it('round-trips a valid document with archived singers and pending legacy keys', () => {
    const document = createBackupDocument(validData(), '1.0.0');
    expect(document.format).toBe(BACKUP_FORMAT);
    expect(document.version).toBe(BACKUP_VERSION);
    const parsed = parseBackupDocument(JSON.stringify(document));
    expect(parsed.data.singers).toHaveLength(2);
    expect(parsed.data.singers[1].archivedAt).not.toBeNull();
    expect(parsed.data.legacyCurrentKeys).toHaveLength(1);
  });

  it('defaults transpose values in pre-v4 backups', () => {
    const document = JSON.parse(
      JSON.stringify(createBackupDocument(validData(), '3.0.0')),
    );
    document.version = 3;
    document.schemaVersion = 3;
    delete document.data.songs[0].transposeValue;
    const parsed = parseBackupDocument(JSON.stringify(document));
    expect(parsed.data.songs[0].transposeValue).toBe(0);
  });

  it('rejects invalid transpose values', () => {
    const data = validData();
    data.songs[0].transposeValue = 13;
    expect(() =>
      parseBackupDocument(JSON.stringify(createBackupDocument(data, '3.1.0'))),
    ).toThrow();
  });

  it('rejects unsupported formats and flat musical keys', () => {
    const document = createBackupDocument(validData(), '1.0.0');
    expect(() => parseBackupDocument(JSON.stringify({ ...document, format: 'other' }))).toThrow();
    const flatKey = validData();
    flatKey.songs[0].originalKey = 'Bb';
    expect(() => parseBackupDocument(JSON.stringify(createBackupDocument(flatKey, '1.0.0')))).toThrow();
  });

  it('rejects duplicate assignments and broken references', () => {
    const duplicate = validData();
    duplicate.assignments.push({ ...duplicate.assignments[0], id: 3 });
    expect(() => parseBackupDocument(JSON.stringify(createBackupDocument(duplicate, '1.0.0')))).toThrow();

    const broken = validData();
    broken.assignments[0].singerId = 999;
    expect(() => parseBackupDocument(JSON.stringify(createBackupDocument(broken, '1.0.0')))).toThrow();
  });

  it('restores legacy version 1 JSON without picture fields', () => {
    const data = validData();
    const legacy = JSON.parse(JSON.stringify(createBackupDocument(data, '1.1.0')));
    legacy.version = 1;
    legacy.schemaVersion = 1;
    for (const singer of legacy.data.singers) delete singer.photoPath;
    for (const key of ['lineups', 'lineupSongs']) delete legacy.data[key];
    const parsed = parseBackupDocument(JSON.stringify(legacy));
    expect(parsed.data.singers.every((singer) => singer.photoPath === null)).toBe(true);
    expect(parsed.data.lineups).toEqual([]);
    expect(parsed.data.lineupSongs).toEqual([]);
  });

  it('round-trips dated lineups with both leadership modes', () => {
    const data = validData();
    data.songs.push({
      ...data.songs[0],
      id: 2,
      title: 'Second Song',
    });
    data.singers.push({
      id: 3,
      name: 'Singer C',
      archivedAt: null,
      photoPath: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    data.lineups = [
      {
        id: 1,
        date: '2026-12-13',
        mode: 'single',
        songLeaderId: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 2,
        date: '2026-12-20',
        mode: 'multiple',
        songLeaderId: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    data.lineupSongs = [
      {
        id: 1,
        lineupId: 1,
        songId: 1,
        songLeaderId: 1,
        position: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 2,
        lineupId: 2,
        songId: 1,
        songLeaderId: 3,
        position: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 3,
        lineupId: 2,
        songId: 2,
        songLeaderId: 2,
        position: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const document = createBackupDocument(data, '2.1.0');
    expect(document.version).toBe(4);
    expect(document.schemaVersion).toBe(4);
    const parsed = parseBackupDocument(JSON.stringify(document));
    expect(parsed.data.lineups).toHaveLength(2);
    expect(parsed.data.lineupSongs).toHaveLength(3);
    expect(parsed.data.lineups[0].songLeaderId).toBe(1);
    expect(parsed.data.lineups[1].mode).toBe('multiple');
  });

  it('rejects invalid or duplicate lineup relationships', () => {
    const data = validData();
    data.lineups = [
      {
        id: 1,
        date: '2026-12-13',
        mode: 'single',
        songLeaderId: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    expect(() => parseBackupDocument(JSON.stringify(createBackupDocument(data, '2.1.0')))).toThrow();

    const duplicateDate = validData();
    duplicateDate.lineups = [
      {
        id: 1,
        date: '2026-12-13',
        mode: 'single',
        songLeaderId: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 2,
        date: '2026-12-13',
        mode: 'single',
        songLeaderId: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    expect(() => parseBackupDocument(JSON.stringify(createBackupDocument(duplicateDate, '2.1.0')))).toThrow();

    const duplicateSong = validData();
    duplicateSong.lineups = [
      {
        id: 1,
        date: '2026-12-13',
        mode: 'multiple',
        songLeaderId: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    duplicateSong.lineupSongs = [
      { id: 1, lineupId: 1, songId: 1, songLeaderId: 1, position: 0, createdAt: NOW, updatedAt: NOW },
      { id: 2, lineupId: 1, songId: 1, songLeaderId: 1, position: 1, createdAt: NOW, updatedAt: NOW },
    ];
    expect(() => parseBackupDocument(JSON.stringify(createBackupDocument(duplicateSong, '2.1.0')))).toThrow();
  });

  it('accepts older version 2 backups without lineups', () => {
    const document = JSON.parse(JSON.stringify(createBackupDocument(validData(), '2.0.0')));
    document.version = 2;
    document.schemaVersion = 2;
    delete document.data.lineups;
    delete document.data.lineupSongs;
    const parsed = parseBackupDocument(JSON.stringify(document));
    expect(parsed.data.lineups).toEqual([]);
    expect(parsed.data.lineupSongs).toEqual([]);
  });

  it('accepts safe picture paths and rejects traversal or duplicate paths', () => {
    const data = validData();
    data.singers[0].photoPath = 'singer-photos/1-abcd.webp';
    const parsed = parseBackupDocument(JSON.stringify(createBackupDocument(data, '2.0.0')));
    expect(parsed.data.singers[0].photoPath).toBe('singer-photos/1-abcd.webp');

    const unsafe = validData();
    unsafe.singers[0].photoPath = 'singer-photos/../../secret.webp';
    expect(() => parseBackupDocument(JSON.stringify(createBackupDocument(unsafe, '2.0.0')))).toThrow();

    const duplicate = validData();
    duplicate.singers[0].photoPath = 'singer-photos/shared.webp';
    duplicate.singers[1].photoPath = 'singer-photos/shared.webp';
    expect(() => parseBackupDocument(JSON.stringify(createBackupDocument(duplicate, '2.0.0')))).toThrow();
  });

  it('rejects duplicate singer names case-insensitively', () => {
    const data = validData();
    data.singers[1].name = 'singer a';
    expect(() => parseBackupDocument(JSON.stringify(createBackupDocument(data, '1.0.0')))).toThrow();
  });
});
