import {
  CREATOR_PATCH_FORMAT,
  CREATOR_PATCH_LATEST_FILE,
  creatorPatchFileName,
  parseCreatorPatch,
  parseCreatorPatchLatest,
} from '@/domain/creatorPatch';

const song = {
  id: 7,
  title: 'Song',
  artist: 'Artist',
  bpm: 120,
  timeSignature: '4/4',
  originalKey: 'D',
  transposeValue: 0,
  intro: 'D',
  verse: 'D-A',
  preChorus: '',
  chorus: 'G-D',
  instrumental: '',
  bridge: '',
  outro: '',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-02',
};

describe('creator patch payloads', () => {
  it('parses a numbered song patch and its latest pointer', () => {
    const patch = parseCreatorPatch({
      format: CREATOR_PATCH_FORMAT,
      version: 1,
      patch: 3,
      operation: 'upsert',
      song,
      previousTitle: 'Old title',
      singers: [{ singerId: 2, name: 'Grace', archivedAt: null }],
      assignments: [{ singerId: 2, key: 'E' }],
    });
    expect(patch.patch).toBe(3);
    expect(patch.song.title).toBe('Song');
    expect(patch.assignments[0].key).toBe('E');
    expect(patch.creatorRole).toBe('musician');
    expect(creatorPatchFileName(3)).toBe('creator-patch-000003.json');

    const latest = parseCreatorPatchLatest({
      format: CREATOR_PATCH_FORMAT,
      version: 1,
      latestPatch: 3,
      latestFileName: creatorPatchFileName(3),
    });
    expect(latest.latestPatch).toBe(3);
    expect(CREATOR_PATCH_LATEST_FILE).toBe('creator-latest.json');
  });

  it('rejects invalid patch numbers and filenames', () => {
    expect(() =>
      parseCreatorPatch({
        format: CREATOR_PATCH_FORMAT,
        version: 1,
        patch: 0,
        song,
        singers: [],
        assignments: [],
      }),
    ).toThrow();
    expect(() =>
      parseCreatorPatchLatest({
        format: CREATOR_PATCH_FORMAT,
        version: 1,
        latestPatch: 2,
        latestFileName: '../patch.json',
      }),
    ).toThrow();
  });

  it('keeps optional lyrics in new patches and accepts older patches without them', () => {
    const withLyrics = parseCreatorPatch({
      format: CREATOR_PATCH_FORMAT,
      version: 1,
      patch: 4,
      operation: 'upsert',
      song: { ...song, lyrics: 'Amazing grace\nHow sweet the sound' },
      singers: [],
      assignments: [],
    });
    expect(withLyrics.song.lyrics).toBe('Amazing grace\nHow sweet the sound');

    const older = parseCreatorPatch({
      format: CREATOR_PATCH_FORMAT,
      version: 1,
      patch: 3,
      operation: 'upsert',
      song,
      singers: [],
      assignments: [],
    });
    expect(older.song.lyrics).toBeUndefined();
  });

  it('separates singer and musician creator verification streams', () => {
    const singerPatch = parseCreatorPatch({
      format: CREATOR_PATCH_FORMAT,
      version: 1,
      patch: 6,
      operation: 'upsert',
      creatorRole: 'singer',
      song,
      singers: [],
      assignments: [],
    });
    expect(singerPatch.creatorRole).toBe('singer');
    expect(() =>
      parseCreatorPatch({
        format: CREATOR_PATCH_FORMAT,
        version: 1,
        patch: 6,
        operation: 'upsert',
        creatorRole: 'admin',
        song,
        singers: [],
        assignments: [],
      }),
    ).toThrow();
  });
});
