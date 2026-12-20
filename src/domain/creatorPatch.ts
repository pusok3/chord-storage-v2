import type { KeyName } from '@/domain/music/notes';
import type { AppMode } from '@/domain/appMode';

export const CREATOR_PATCH_FORMAT = 'chord-storage-creator-patch';
export const CREATOR_PATCH_LATEST_FILE = 'creator-latest.json';
export const CREATOR_PATCH_VERSION = 1;
export const CREATOR_PATCH_LOCAL_KEY = 'creator_patch_last_applied';

export const CREATOR_PATCH_FOLDER_URL =
  process.env.EXPO_PUBLIC_CREATOR_PATCH_FOLDER_URL?.trim() ?? '';

export type CreatorPatchSinger = {
  singerId: number;
  name: string;
  archivedAt: string | null;
};

export type CreatorPatchAssignment = {
  singerId: number;
  key: KeyName;
};

export type CreatorPatchSong = {
  id: number;
  title: string;
  artist: string;
  bpm: number | null;
  timeSignature: string | null;
  originalKey: KeyName;
  transposeValue: number;
  intro: string;
  verse: string;
  preChorus: string;
  chorus: string;
  instrumental: string;
  bridge: string;
  outro: string;
  /** Added with singer mode; absent from patches made before schema v6. */
  lyrics?: string;
  createdAt: string;
  updatedAt: string;
};

export type CreatorPatch = {
  format: typeof CREATOR_PATCH_FORMAT;
  version: number;
  patch: number;
  createdAt: string;
  appVersion: string;
  operation: 'upsert';
  /** Which role's creator stream this patch belongs to. */
  creatorRole: AppMode;
  song: CreatorPatchSong;
  previousTitle: string | null;
  previousArtist: string | null;
  singers: CreatorPatchSinger[];
  assignments: CreatorPatchAssignment[];
};

export type CreatorPatchLatest = {
  format: typeof CREATOR_PATCH_FORMAT;
  version: number;
  latestPatch: number;
  latestFileName: string;
  updatedAt: string;
};

export function creatorPatchFileName(patch: number): string {
  return `creator-patch-${String(patch).padStart(6, '0')}.json`;
}

function positiveInt(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function parseCreatorPatch(value: unknown): CreatorPatch {
  if (!value || typeof value !== 'object') throw new Error('The creator patch is invalid.');
  const row = value as Record<string, unknown>;
  const song = row.song as Record<string, unknown> | undefined;
  if (row.format !== CREATOR_PATCH_FORMAT || Number(row.version) !== CREATOR_PATCH_VERSION) {
    throw new Error('Unsupported creator patch format.');
  }
  const patch = positiveInt(row.patch);
  if (patch == null) throw new Error('The creator patch number is invalid.');
  if (!song || positiveInt(song.id) == null) throw new Error('The creator song is invalid.');
  if (typeof song.title !== 'string' || !song.title.trim()) {
    throw new Error('The creator song title is missing.');
  }
  const keyFields = ['originalKey'] as const;
  for (const field of keyFields) {
    if (typeof song[field] !== 'string') throw new Error('The creator song key is invalid.');
  }
  const sections = [
    'intro',
    'verse',
    'preChorus',
    'chorus',
    'instrumental',
    'bridge',
    'outro',
  ] as const;
  if (sections.some((field) => typeof song[field] !== 'string')) {
    throw new Error('The creator song sections are invalid.');
  }
  if (!Array.isArray(row.assignments) || !Array.isArray(row.singers)) {
    throw new Error('The creator patch assignments are invalid.');
  }
  if (
    row.creatorRole != null &&
    row.creatorRole !== 'musician' &&
    row.creatorRole !== 'singer'
  ) {
    throw new Error('The creator patch role is invalid.');
  }
  return {
    format: CREATOR_PATCH_FORMAT,
    version: CREATOR_PATCH_VERSION,
    patch,
    createdAt: String(row.createdAt ?? ''),
    appVersion: String(row.appVersion ?? ''),
    operation: 'upsert',
    creatorRole: row.creatorRole === 'singer' ? 'singer' : 'musician',
    song: {
      id: positiveInt(song.id)!,
      title: song.title.trim(),
      artist: String(song.artist ?? ''),
      bpm: song.bpm == null || song.bpm === '' ? null : Number(song.bpm),
      timeSignature: song.timeSignature == null ? null : String(song.timeSignature),
      originalKey: song.originalKey as KeyName,
      transposeValue: Number(song.transposeValue ?? 0),
      intro: String(song.intro),
      verse: String(song.verse),
      preChorus: String(song.preChorus),
      chorus: String(song.chorus),
      instrumental: String(song.instrumental),
      bridge: String(song.bridge),
      outro: String(song.outro),
      ...(typeof song.lyrics === 'string' ? { lyrics: song.lyrics } : {}),
      createdAt: String(song.createdAt ?? ''),
      updatedAt: String(song.updatedAt ?? ''),
    },
    previousTitle: typeof row.previousTitle === 'string' ? row.previousTitle : null,
    previousArtist: typeof row.previousArtist === 'string' ? row.previousArtist : null,
    singers: row.singers.map((item) => {
      const singer = item as Record<string, unknown>;
      const singerId = positiveInt(singer.singerId);
      if (singerId == null || typeof singer.name !== 'string' || !singer.name.trim()) {
        throw new Error('The creator patch contains an invalid singer.');
      }
      return {
        singerId,
        name: singer.name.trim(),
        archivedAt: singer.archivedAt == null ? null : String(singer.archivedAt),
      };
    }),
    assignments: row.assignments.map((item) => {
      const assignment = item as Record<string, unknown>;
      const singerId = positiveInt(assignment.singerId);
      if (singerId == null || typeof assignment.key !== 'string') {
        throw new Error('The creator patch contains an invalid key assignment.');
      }
      return { singerId, key: assignment.key as KeyName };
    }),
  };
}

export function parseCreatorPatchLatest(value: unknown): CreatorPatchLatest {
  if (!value || typeof value !== 'object') throw new Error('Creator patch metadata is invalid.');
  const row = value as Record<string, unknown>;
  const latestPatch = positiveInt(row.latestPatch);
  const fileName = typeof row.latestFileName === 'string' ? row.latestFileName.trim() : '';
  if (
    row.format !== CREATOR_PATCH_FORMAT ||
    Number(row.version) !== CREATOR_PATCH_VERSION ||
    latestPatch == null ||
    !/^creator-patch-\d{6}\.json$/.test(fileName)
  ) {
    throw new Error('Creator patch metadata is invalid.');
  }
  return {
    format: CREATOR_PATCH_FORMAT,
    version: CREATOR_PATCH_VERSION,
    latestPatch,
    latestFileName: fileName,
    updatedAt: String(row.updatedAt ?? ''),
  };
}
