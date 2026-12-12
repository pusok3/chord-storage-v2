import {
  createBackupDocument,
  parseBackupDocument,
  type BackupData,
} from '@/domain/backup/backupFormat';
import { subsetBackupForSongs } from '@/domain/backup/backupSubset';

const NOW = '2026-01-01T00:00:00.000Z';

function song(id: number, title: string): BackupData['songs'][number] {
  return {
    id,
    title,
    artist: 'Artist',
    bpm: null,
    timeSignature: null,
    originalKey: 'C',
    transposeValue: 0,
    intro: '',
    verse: '',
    preChorus: '',
    chorus: '',
    instrumental: '',
    bridge: '',
    outro: '',
    isHome: false,
    homeAddedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function data(): BackupData {
  return {
    songs: [song(1, 'First'), song(2, 'Second')],
    singers: [
      {
        id: 1,
        name: 'Grace',
        archivedAt: null,
        photoPath: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    assignments: [
      {
        id: 1,
        songId: 1,
        singerId: 1,
        assignedKey: 'D',
        legacyCurrentKeyId: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: 2,
        songId: 2,
        singerId: 1,
        assignedKey: 'E',
        legacyCurrentKeyId: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    importBatches: [],
    legacyCurrentKeys: [],
    settings: { theme_mode: 'system' },
    lineups: [],
    lineupSongs: [],
  };
}

describe('selected-song backup scope', () => {
  it('marks a selected-song export without changing unrelated data shape', () => {
    const document = subsetBackupForSongs(
      createBackupDocument(data(), '3.7.0'),
      [1],
    );
    expect(document.exportScope).toBe('songs');
    expect(document.data.songs.map((row) => row.id)).toEqual([1]);
    expect(document.data.assignments.map((row) => row.songId)).toEqual([1]);
    expect(document.data.lineups).toEqual([]);
  });

  it('pulls in all songs when a singer is selected', () => {
    const document = subsetBackupForSongs(
      createBackupDocument(data(), '3.7.1'),
      [],
      [1],
    );
    expect(document.exportScope).toBe('songs');
    expect(document.data.songs.map((row) => row.id)).toEqual([1, 2]);
    expect(document.data.assignments).toHaveLength(2);
    expect(document.data.singers.map((row) => row.id)).toEqual([1]);
  });

  it('can export a singer profile even when they have no song assignments', () => {
    const noAssignments = data();
    noAssignments.assignments = [];
    const document = subsetBackupForSongs(
      createBackupDocument(noAssignments, '3.7.1'),
      [],
      [1],
    );
    expect(document.data.songs).toEqual([]);
    expect(document.data.singers.map((row) => row.id)).toEqual([1]);
  });

  it('defaults older full exports to full-library replacement', () => {
    const document = createBackupDocument(data(), '3.7.0');
    delete document.exportScope;
    const parsed = parseBackupDocument(JSON.stringify(document));
    expect(parsed.exportScope).toBeUndefined();
  });

  it('round-trips the selected scope and rejects invalid scope values', () => {
    const document = createBackupDocument(data(), '3.7.0', 'songs');
    expect(parseBackupDocument(JSON.stringify(document)).exportScope).toBe('songs');
    expect(() =>
      parseBackupDocument(JSON.stringify({ ...document, exportScope: 'partial' })),
    ).toThrow();
  });
});
